const express = require('express');
const bcrypt = require('bcrypt');
const { getConnectionPool } = require('../config/database');
const { requireRole } = require('../middleware/auth');
const { requireCsrf } = require('../middleware/csrf');
const { multipartUpload } = require('../middleware/privateUpload');
const { storePrivateUpload, resolvePrivateUpload, removePrivateUpload } = require('../services/private-files');
const { validatePassword, validatePhone, validateName } = require('../auth/validation');

const router = express.Router();
const student = requireRole('student');
const admin = requireRole('admin');
const idOk = value => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
const str = (value, max, required = false) => {
  if (typeof value !== 'string') throw Object.assign(new Error('Invalid text field.'), { statusCode: 400 });
  const result = value.trim();
  if ((required && !result) || result.length > max) throw Object.assign(new Error(required ? 'This field is required.' : `Text must be at most ${max} characters.`), { statusCode: 400 });
  return result;
};
const fail = (res, status, message) => res.status(status).json({ status: 'error', message });
const dateValue = value => {
  if (value == null || value === '') return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw Object.assign(new Error('Invalid date.'), { statusCode: 400 });
  return date.toISOString().slice(0, 19).replace('T', ' ');
};
const pool = () => getConnectionPool();
const assignmentUpload = multipartUpload({ fieldName: 'attachment', maxBytes: 5 * 1024 * 1024, allowMissing: true });
const profileUpload = multipartUpload({ fieldName: 'avatar', textFieldName: null, maxBytes: 2 * 1024 * 1024, imageOnly: true });

// Assignments and private student submissions.
router.get('/assignments', student, async (req, res, next) => {
  try {
    const [rows] = await pool().execute(`SELECT a.id,a.course_id,a.module_id,c.title AS course_title,a.title,a.description,a.instructions,a.due_at,a.max_marks,a.allow_resubmission,a.created_at,
      s.id AS submission_id,s.answer,s.status AS submission_status,s.marks,s.feedback,s.submitted_at,s.attachment_name
      FROM lms_assignments a JOIN courses c ON c.id=a.course_id
      JOIN course_enrollments e ON e.course_id=a.course_id AND e.student_id=? AND e.enrollment_status IN ('active','completed')
      LEFT JOIN lms_submissions s ON s.assignment_id=a.id AND s.student_id=?
      WHERE a.status='published' ORDER BY a.due_at IS NULL,a.due_at,a.id`, [req.authUser.id, req.authUser.id]);
    res.json({ items: rows });
  } catch (e) { next(e); }
});
router.post('/assignments/:id/submissions', student, requireCsrf, assignmentUpload, async (req, res, next) => {
  let savedFile = null;
  try {
    if (!idOk(req.params.id)) return fail(res, 400, 'Invalid assignment.');
    const answer = str(req.body?.answer || '', 20000);
    if (!answer && !req.upload) return fail(res, 400, 'Enter an answer or attach a file.');
    const [[assignment]] = await pool().execute(`SELECT a.*,e.id AS enrollment_id FROM lms_assignments a JOIN course_enrollments e ON e.course_id=a.course_id AND e.student_id=? AND e.enrollment_status IN ('active','completed') WHERE a.id=? AND a.status='published'`, [req.authUser.id, req.params.id]);
    if (!assignment) return fail(res, 404, 'Assignment is unavailable to this student.');
    const [[existing]] = await pool().execute('SELECT id FROM lms_submissions WHERE assignment_id=? AND student_id=?', [req.params.id, req.authUser.id]);
    if (existing && !assignment.allow_resubmission) return fail(res, 409, 'Resubmission is not allowed for this assignment.');
    const late = assignment.due_at && new Date(assignment.due_at) < new Date();
    const [[previous]] = existing ? await pool().execute('SELECT attachment_path,attachment_name FROM lms_submissions WHERE id=?', [existing.id]) : [[null]];
    if (req.upload) savedFile = await storePrivateUpload(req.upload, 'assignments');
    const fileName = req.upload ? req.upload.originalName : null;
    if (existing) {
      await pool().execute(`UPDATE lms_submissions SET answer=?,status=?,marks=NULL,feedback=NULL,reviewed_at=NULL,submitted_at=UTC_TIMESTAMP(),attachment_name=COALESCE(?,attachment_name),attachment_path=COALESCE(?,attachment_path) WHERE id=?`, [answer, late ? 'late' : 'resubmitted', fileName, savedFile, existing.id]);
      if (savedFile && previous?.attachment_path) await removePrivateUpload(previous.attachment_path, 'assignments').catch(() => {});
    } else {
      await pool().execute(`INSERT INTO lms_submissions(assignment_id,student_id,answer,status,attachment_name,attachment_path) VALUES(?,?,?,?,?,?)`, [req.params.id, req.authUser.id, answer, late ? 'late' : 'submitted', fileName, savedFile]);
    }
    res.status(existing ? 200 : 201).json({ status: 'ok', message: 'Submission saved.', attachmentName: req.upload?.originalName || previous?.attachment_name || null });
  } catch (e) {
    if (savedFile) await removePrivateUpload(savedFile, 'assignments').catch(() => {});
    next(e);
  }
});

async function sendSubmissionAttachment(req, res, next, studentId = null) {
  try {
    if (!idOk(req.params.id)) return fail(res, 400, 'Invalid submission.');
    const params = studentId ? [req.params.id, studentId] : [req.params.id];
    const [rows] = await pool().execute(`SELECT attachment_path,attachment_name FROM lms_submissions WHERE id=?${studentId ? ' AND student_id=?' : ''} LIMIT 1`, params);
    if (!rows[0] || !rows[0].attachment_path) return fail(res, 404, 'Attachment not found.');
    const target = resolvePrivateUpload(rows[0].attachment_path, 'assignments');
    if (!target) return fail(res, 404, 'Attachment not found.');
    res.set('X-Content-Type-Options', 'nosniff');
    res.download(target, rows[0].attachment_name || 'assignment-attachment', error => { if (error && !res.headersSent) next(error); });
  } catch (error) { next(error); }
}
router.get('/submissions/:id/attachment', student, (req, res, next) => sendSubmissionAttachment(req, res, next, req.authUser.id));
router.get('/admin/submissions/:id/attachment', admin, (req, res, next) => sendSubmissionAttachment(req, res, next));
router.get('/admin/assignments', admin, async (req, res, next) => {
  try {
    const [rows] = await pool().execute(`SELECT a.*,c.title AS course_title FROM lms_assignments a JOIN courses c ON c.id=a.course_id ORDER BY a.created_at DESC`);
    res.json({ items: rows });
  } catch (e) { next(e); }
});
router.post('/admin/assignments', admin, requireCsrf, async (req, res, next) => {
  try {
    const courseId = req.body?.courseId;
    if (!idOk(courseId)) return fail(res, 400, 'A valid course is required.');
    const title = str(req.body.title, 180, true), description = str(req.body.description || '', 10000), instructions = str(req.body.instructions || '', 10000);
    const dueAt = dateValue(req.body.dueAt), marks = Number(req.body.maxMarks ?? 100);
    if (!Number.isFinite(marks) || marks <= 0 || marks > 100000) return fail(res, 400, 'Maximum marks must be greater than 0.');
    const moduleId = req.body.moduleId || null;
    if (moduleId && !idOk(moduleId)) return fail(res, 400, 'Invalid module.');
    if (moduleId) { const [[m]] = await pool().execute('SELECT id FROM course_modules WHERE id=? AND course_id=?', [moduleId, courseId]); if (!m) return fail(res, 400, 'Module does not belong to the selected course.'); }
    const [result] = await pool().execute(`INSERT INTO lms_assignments(course_id,module_id,title,description,instructions,due_at,max_marks,allow_resubmission) VALUES(?,?,?,?,?,?,?,?)`, [courseId,moduleId,title,description,instructions,dueAt,marks,req.body.allowResubmission ? 1 : 0]);
    const [enrolled] = await pool().execute(`SELECT student_id FROM course_enrollments WHERE course_id=? AND enrollment_status IN ('active','completed')`, [courseId]);
    for (const row of enrolled) await pool().execute(`INSERT INTO lms_notifications(student_id,course_id,title,body,kind,target) VALUES(?,?,?,?,?,?)`, [row.student_id,courseId,'New assignment',title,'assignment','assignments']);
    res.status(201).json({ status:'ok', id:result.insertId });
  } catch(e) { next(e); }
});
router.put('/admin/assignments/:id', admin, requireCsrf, async (req,res,next) => {
  try {
    if (!idOk(req.params.id)) return fail(res,400,'Invalid assignment.');
    const title=str(req.body.title,180,true), description=str(req.body.description||'',10000), instructions=str(req.body.instructions||'',10000), dueAt=dateValue(req.body.dueAt), marks=Number(req.body.maxMarks??100);
    const status=req.body.status==='archived'?'archived':'published';
    if (!Number.isFinite(marks)||marks<=0||marks>100000) return fail(res,400,'Invalid maximum marks.');
    const [r]=await pool().execute(`UPDATE lms_assignments SET title=?,description=?,instructions=?,due_at=?,max_marks=?,allow_resubmission=?,status=? WHERE id=?`,[title,description,instructions,dueAt,marks,req.body.allowResubmission?1:0,status,req.params.id]);
    if(!r.affectedRows) return fail(res,404,'Assignment not found.'); res.json({status:'ok'});
  } catch(e){next(e);}
});
router.delete('/admin/assignments/:id', admin, requireCsrf, async(req,res,next)=>{
  try { if(!idOk(req.params.id))return fail(res,400,'Invalid assignment.'); const [r]=await pool().execute(`UPDATE lms_assignments SET status='archived' WHERE id=?`,[req.params.id]); if(!r.affectedRows)return fail(res,404,'Assignment not found.');res.json({status:'ok'}); }catch(e){next(e);}
});
router.get('/admin/submissions', admin, async(req,res,next)=>{
  try { const [rows]=await pool().execute(`SELECT s.*,a.title AS assignment_title,a.max_marks,a.course_id,c.title AS course_title,st.name AS student_name,st.email AS student_email FROM lms_submissions s JOIN lms_assignments a ON a.id=s.assignment_id JOIN courses c ON c.id=a.course_id JOIN students st ON st.id=s.student_id ORDER BY s.submitted_at DESC`);res.json({items:rows}); }catch(e){next(e);}
});
router.put('/admin/submissions/:id', admin, requireCsrf, async(req,res,next)=>{
  try {if(!idOk(req.params.id))return fail(res,400,'Invalid submission.');const feedback=str(req.body.feedback||'',10000), marks=Number(req.body.marks);const [[s]]=await pool().execute('SELECT s.id,s.student_id,a.max_marks,a.course_id FROM lms_submissions s JOIN lms_assignments a ON a.id=s.assignment_id WHERE s.id=?',[req.params.id]);if(!s)return fail(res,404,'Submission not found.');if(!Number.isFinite(marks)||marks<0||marks>Number(s.max_marks))return fail(res,400,'Marks must be between zero and the assignment maximum.');await pool().execute(`UPDATE lms_submissions SET marks=?,feedback=?,status='reviewed',reviewed_at=UTC_TIMESTAMP() WHERE id=?`,[marks,feedback,req.params.id]);await pool().execute(`INSERT INTO lms_notifications(student_id,course_id,title,body,kind,target) VALUES(?,?,?,?,?,?)`,[s.student_id,s.course_id,'Assignment reviewed',feedback||'Your assignment has been reviewed.','feedback','assignments']);res.json({status:'ok'});}catch(e){next(e);}
});

// Notes are scoped to the authenticated student and optionally linked to their enrollment/content.
router.get('/notes', student, async(req,res,next)=>{try{const [items]=await pool().execute(`SELECT n.*,c.title AS course_title,l.title AS lesson_title FROM lms_notes n LEFT JOIN courses c ON c.id=n.course_id LEFT JOIN course_lessons l ON l.id=n.lesson_id WHERE n.student_id=? ORDER BY n.updated_at DESC`,[req.authUser.id]);res.json({items});}catch(e){next(e);}});
router.post('/notes',student,requireCsrf,async(req,res,next)=>{try{const title=str(req.body.title||'',180),body=str(req.body.body,20000,true),courseId=req.body.courseId||null,lessonId=req.body.lessonId||null;if(lessonId&&!idOk(lessonId))return fail(res,400,'Invalid lesson.');if(courseId&&!idOk(courseId))return fail(res,400,'Invalid course.');if(courseId){const [[e]]=await pool().execute(`SELECT id FROM course_enrollments WHERE student_id=? AND course_id=? AND enrollment_status IN ('active','completed')`,[req.authUser.id,courseId]);if(!e)return fail(res,403,'Enroll in the course to add a course note.');}if(lessonId){const [[l]]=await pool().execute(`SELECT m.course_id FROM course_lessons l JOIN course_modules m ON m.id=l.module_id WHERE l.id=?`,[lessonId]);if(!l|| (courseId&&Number(l.course_id)!==Number(courseId)))return fail(res,400,'Lesson does not match the selected course.');}const [r]=await pool().execute(`INSERT INTO lms_notes(student_id,course_id,lesson_id,title,body) VALUES(?,?,?,?,?)`,[req.authUser.id,courseId,lessonId,title,body]);res.status(201).json({status:'ok',id:r.insertId});}catch(e){next(e);}});
router.put('/notes/:id',student,requireCsrf,async(req,res,next)=>{try{if(!idOk(req.params.id))return fail(res,400,'Invalid note.');const title=str(req.body.title||'',180),body=str(req.body.body,20000,true);const [r]=await pool().execute(`UPDATE lms_notes SET title=?,body=? WHERE id=? AND student_id=?`,[title,body,req.params.id,req.authUser.id]);if(!r.affectedRows)return fail(res,404,'Note not found.');res.json({status:'ok'});}catch(e){next(e);}});
router.delete('/notes/:id',student,requireCsrf,async(req,res,next)=>{try{if(!idOk(req.params.id))return fail(res,400,'Invalid note.');const [r]=await pool().execute('DELETE FROM lms_notes WHERE id=? AND student_id=?',[req.params.id,req.authUser.id]);if(!r.affectedRows)return fail(res,404,'Note not found.');res.json({status:'ok'});}catch(e){next(e);}});

router.put('/profile',student,requireCsrf,async(req,res,next)=>{try{const name=str(req.body.name,100,true),phone=str(req.body.phone||'',24);if(!validateName(name)||!validatePhone(phone))return fail(res,400,'Enter a valid name and phone number.');const [r]=await pool().execute('UPDATE students SET name=?,phone=?,updated_at=UTC_TIMESTAMP() WHERE id=?',[name,phone,req.authUser.id]);if(!r.affectedRows)return fail(res,404,'Student account not found.');res.json({status:'ok',user:{id:req.authUser.id,name,email:req.authUser.email,phone,type:'student',avatarUrl:req.authUser.avatarUrl}});}catch(e){next(e);}});
router.get('/profile/picture',student,async(req,res,next)=>{try{const [[row]]=await pool().execute('SELECT file_name FROM lms_student_profile_images WHERE student_id=?',[req.authUser.id]);if(!row?.file_name)return fail(res,404,'Profile picture not found.');const target=resolvePrivateUpload(row.file_name,'profiles');if(!target)return fail(res,404,'Profile picture not found.');res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; sandbox"});res.sendFile(target,error=>{if(error&&!res.headersSent)next(error);});}catch(e){next(e);}});
router.put('/profile/picture',student,requireCsrf,profileUpload,async(req,res,next)=>{let savedFile=null;try{savedFile=await storePrivateUpload(req.upload,'profiles');const [[previous]]=await pool().execute('SELECT file_name FROM lms_student_profile_images WHERE student_id=?',[req.authUser.id]);await pool().execute(`INSERT INTO lms_student_profile_images(student_id,file_name) VALUES(?,?) ON DUPLICATE KEY UPDATE file_name=VALUES(file_name)`,[req.authUser.id,savedFile]);if(previous?.file_name)await removePrivateUpload(previous.file_name,'profiles').catch(()=>{});res.json({status:'ok',avatarUrl:'/api/lms/profile/picture'});}catch(e){if(savedFile)await removePrivateUpload(savedFile,'profiles').catch(()=>{});next(e);}});
router.put('/profile/password',student,requireCsrf,async(req,res,next)=>{try{const current=str(req.body.currentPassword,72,true),password=str(req.body.newPassword,72,true);if(!validatePassword(password))return fail(res,400,'Password must be 12 to 72 UTF-8 bytes.');const [[account]]=await pool().execute('SELECT password_hash FROM students WHERE id=?',[req.authUser.id]);if(!account||!await bcrypt.compare(current,account.password_hash))return fail(res,400,'Current password is incorrect.');const hash=await bcrypt.hash(password,12);await pool().execute('UPDATE students SET password_hash=?,auth_version=auth_version+1,updated_at=UTC_TIMESTAMP() WHERE id=?',[hash,req.authUser.id]);res.json({status:'ok',message:'Password updated. Sign in again with your new password.'});}catch(e){next(e);}});

router.get('/notifications',student,async(req,res,next)=>{try{const [[count]]=await pool().execute('SELECT COUNT(*) AS unread FROM lms_notifications WHERE student_id=? AND read_at IS NULL',[req.authUser.id]);const [items]=await pool().execute('SELECT * FROM lms_notifications WHERE student_id=? ORDER BY created_at DESC LIMIT 100',[req.authUser.id]);res.json({unread:Number(count.unread),items});}catch(e){next(e);}});
router.put('/notifications/read-all',student,requireCsrf,async(req,res,next)=>{try{await pool().execute('UPDATE lms_notifications SET read_at=UTC_TIMESTAMP() WHERE student_id=? AND read_at IS NULL',[req.authUser.id]);res.json({status:'ok'});}catch(e){next(e);}});
router.put('/notifications/:id/read',student,requireCsrf,async(req,res,next)=>{try{if(!idOk(req.params.id))return fail(res,400,'Invalid notification.');const [r]=await pool().execute('UPDATE lms_notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE id=? AND student_id=?',[req.params.id,req.authUser.id]);if(!r.affectedRows)return fail(res,404,'Notification not found.');res.json({status:'ok'});}catch(e){next(e);}});
router.post('/admin/notifications',admin,requireCsrf,async(req,res,next)=>{try{const title=str(req.body.title,180,true),body=str(req.body.body,10000,true),courseId=req.body.courseId||null;let ids=[];if(req.body.studentId){if(!idOk(req.body.studentId))return fail(res,400,'Invalid student.');ids=[Number(req.body.studentId)];}else if(courseId){if(!idOk(courseId))return fail(res,400,'Invalid course.');const [rows]=await pool().execute(`SELECT student_id FROM course_enrollments WHERE course_id=? AND enrollment_status IN ('active','completed')`,[courseId]);ids=rows.map(r=>r.student_id);}else{const [rows]=await pool().execute('SELECT id FROM students WHERE is_active=1',[ ]);ids=rows.map(r=>r.id);}for(const studentId of ids)await pool().execute('INSERT INTO lms_notifications(student_id,course_id,title,body,kind,target) VALUES(?,?,?,?,?,?)',[studentId,courseId,title,body,'announcement','announcements']);res.status(201).json({status:'ok',sent:ids.length});}catch(e){next(e);}});

router.get('/calendar',student,async(req,res,next)=>{try{const [rows]=await pool().execute(`SELECT a.id,a.title,a.description,'assignment' AS event_type,a.due_at AS starts_at,NULL AS ends_at,a.course_id FROM lms_assignments a JOIN course_enrollments e ON e.course_id=a.course_id AND e.student_id=? AND e.enrollment_status IN ('active','completed') WHERE a.status='published' AND a.due_at IS NOT NULL UNION ALL SELECT ev.id,ev.title,ev.description,ev.event_type,ev.starts_at,ev.ends_at,ev.course_id FROM lms_events ev WHERE ev.course_id IS NULL OR EXISTS(SELECT 1 FROM course_enrollments e WHERE e.course_id=ev.course_id AND e.student_id=? AND e.enrollment_status IN ('active','completed')) ORDER BY starts_at`,[req.authUser.id,req.authUser.id]);res.json({items:rows});}catch(e){next(e);}});
router.get('/admin/events',admin,async(req,res,next)=>{try{const [items]=await pool().execute('SELECT * FROM lms_events ORDER BY starts_at');res.json({items});}catch(e){next(e);}});
router.post('/admin/events',admin,requireCsrf,async(req,res,next)=>{try{const title=str(req.body.title,180,true),description=str(req.body.description||'',5000),starts=dateValue(req.body.startsAt),ends=dateValue(req.body.endsAt),courseId=req.body.courseId||null,type=['class','announcement','schedule','other'].includes(req.body.eventType)?req.body.eventType:'other';if(!starts)return fail(res,400,'Start time is required.');if(ends&&ends<starts)return fail(res,400,'End time must follow start time.');if(courseId&&!idOk(courseId))return fail(res,400,'Invalid course.');const [r]=await pool().execute('INSERT INTO lms_events(course_id,title,description,event_type,starts_at,ends_at,created_by_admin_id) VALUES(?,?,?,?,?,?,?)',[courseId,title,description,type,starts,ends,req.authUser.id]);if(courseId){const [ss]=await pool().execute(`SELECT student_id FROM course_enrollments WHERE course_id=? AND enrollment_status IN ('active','completed')`,[courseId]);for(const s of ss)await pool().execute('INSERT INTO lms_notifications(student_id,course_id,title,body,kind,target) VALUES(?,?,?,?,?,?)',[s.student_id,courseId,'Course schedule updated',title,'event','calendar']);}res.status(201).json({status:'ok',id:r.insertId});}catch(e){next(e);}});
router.put('/admin/events/:id',admin,requireCsrf,async(req,res,next)=>{try{if(!idOk(req.params.id))return fail(res,400,'Invalid event.');const title=str(req.body.title,180,true),description=str(req.body.description||'',5000),starts=dateValue(req.body.startsAt),ends=dateValue(req.body.endsAt),courseId=req.body.courseId||null,type=['class','announcement','schedule','other'].includes(req.body.eventType)?req.body.eventType:'other';if(!starts)return fail(res,400,'Start time is required.');if(ends&&ends<starts)return fail(res,400,'End time must follow start time.');if(courseId&&!idOk(courseId))return fail(res,400,'Invalid course.');const [r]=await pool().execute('UPDATE lms_events SET course_id=?,title=?,description=?,event_type=?,starts_at=?,ends_at=? WHERE id=?',[courseId,title,description,type,starts,ends,req.params.id]);if(!r.affectedRows)return fail(res,404,'Event not found.');res.json({status:'ok'});}catch(e){next(e);}});
router.delete('/admin/events/:id',admin,requireCsrf,async(req,res,next)=>{try{if(!idOk(req.params.id))return fail(res,400,'Invalid event.');const [r]=await pool().execute('DELETE FROM lms_events WHERE id=?',[req.params.id]);if(!r.affectedRows)return fail(res,404,'Event not found.');res.json({status:'ok'});}catch(e){next(e);}});

router.get('/certificates',student,async(req,res,next)=>{try{const [items]=await pool().execute(`SELECT cert.id,cert.certificate_code,cert.issued_at,c.id AS course_id,c.title AS course_title FROM lms_certificates cert JOIN courses c ON c.id=cert.course_id WHERE cert.student_id=? ORDER BY cert.issued_at DESC`,[req.authUser.id]);res.json({items});}catch(e){next(e);}});
router.get('/certificates/:id/download',student,async(req,res,next)=>{try{if(!idOk(req.params.id))return fail(res,400,'Invalid certificate.');const [[c]]=await pool().execute(`SELECT cert.certificate_code,cert.issued_at,c.title AS course_title,s.name FROM lms_certificates cert JOIN courses c ON c.id=cert.course_id JOIN students s ON s.id=cert.student_id WHERE cert.id=? AND cert.student_id=?`,[req.params.id,req.authUser.id]);if(!c)return fail(res,404,'Certificate not found.');const escapePdf=v=>String(v).replace(/[^\x20-\x7E]/g,' ').replace(/[()\\]/g,'\\$&');const lines=[`NextGen Academy`, `Certificate of Completion`, `This certifies that ${c.name}`, `completed ${c.course_title}`, `Certificate ID: ${c.certificate_code}`, `Issued: ${new Date(c.issued_at).toISOString().slice(0,10)}`];const stream=`BT /F1 20 Tf 72 720 Td (${escapePdf(lines[0])}) Tj /F1 14 Tf 0 -60 Td (${escapePdf(lines[1])}) Tj /F1 12 Tf 0 -55 Td (${escapePdf(lines[2])}) Tj 0 -28 Td (${escapePdf(lines[3])}) Tj 0 -40 Td (${escapePdf(lines[4])}) Tj 0 -22 Td (${escapePdf(lines[5])}) Tj ET`;const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`];let pdf='%PDF-1.4\n', offsets=[0];for(let i=0;i<objs.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${objs[i]}\nendobj\n`;}const xref=Buffer.byteLength(pdf);pdf+=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(n=>`${String(n).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;res.set('Content-Type','application/pdf');res.set('Content-Disposition',`attachment; filename="certificate-${c.certificate_code}.pdf"`);res.send(pdf);}catch(e){next(e);}});

router.get('/support',student,async(req,res,next)=>{try{const [items]=await pool().execute(`SELECT t.*,JSON_ARRAYAGG(JSON_OBJECT('id',m.id,'authorType',m.author_type,'body',m.body,'createdAt',m.created_at)) AS messages FROM lms_support_tickets t LEFT JOIN lms_ticket_messages m ON m.ticket_id=t.id WHERE t.student_id=? GROUP BY t.id ORDER BY t.updated_at DESC`,[req.authUser.id]);res.json({items:items.map(t=>({...t,messages:typeof t.messages==='string'?JSON.parse(t.messages):t.messages}))});}catch(e){next(e);}});
router.post('/support',student,requireCsrf,async(req,res,next)=>{const conn=await pool().getConnection();try{const category=['account','course','technical','billing','other'].includes(req.body.category)?req.body.category:'other',subject=str(req.body.subject,180,true),body=str(req.body.body,10000,true);await conn.beginTransaction();const [r]=await conn.execute('INSERT INTO lms_support_tickets(student_id,category,subject) VALUES(?,?,?)',[req.authUser.id,category,subject]);await conn.execute(`INSERT INTO lms_ticket_messages(ticket_id,author_type,student_id,body) VALUES(?,'student',?,?)`,[r.insertId,req.authUser.id,body]);await conn.commit();res.status(201).json({status:'ok',id:r.insertId});}catch(e){await conn.rollback();next(e);}finally{conn.release();}});
router.post('/support/:id/messages',student,requireCsrf,async(req,res,next)=>{try{if(!idOk(req.params.id))return fail(res,400,'Invalid ticket.');const body=str(req.body.body,10000,true),[[t]]=await pool().execute('SELECT id,status FROM lms_support_tickets WHERE id=? AND student_id=?',[req.params.id,req.authUser.id]);if(!t)return fail(res,404,'Ticket not found.');if(t.status==='closed')return fail(res,409,'This ticket is closed.');await pool().execute(`INSERT INTO lms_ticket_messages(ticket_id,author_type,student_id,body) VALUES(?,'student',?,?)`,[t.id,req.authUser.id,body]);await pool().execute(`UPDATE lms_support_tickets SET updated_at=UTC_TIMESTAMP() WHERE id=?`,[t.id]);res.status(201).json({status:'ok'});}catch(e){next(e);}});
router.get('/admin/support',admin,async(req,res,next)=>{try{const status=req.query.status,valid=['open','in_progress','resolved','closed'];const [items]=status&&valid.includes(status)?await pool().execute(`SELECT t.*,s.name AS student_name,s.email AS student_email FROM lms_support_tickets t JOIN students s ON s.id=t.student_id WHERE t.status=? ORDER BY t.updated_at DESC`,[status]):await pool().execute(`SELECT t.*,s.name AS student_name,s.email AS student_email FROM lms_support_tickets t JOIN students s ON s.id=t.student_id ORDER BY t.updated_at DESC`);res.json({items});}catch(e){next(e);}});
router.get('/admin/support/:id',admin,async(req,res,next)=>{try{if(!idOk(req.params.id))return fail(res,400,'Invalid ticket.');const [[ticket]]=await pool().execute(`SELECT t.*,s.name AS student_name,s.email AS student_email FROM lms_support_tickets t JOIN students s ON s.id=t.student_id WHERE t.id=?`,[req.params.id]);if(!ticket)return fail(res,404,'Ticket not found.');const [messages]=await pool().execute('SELECT * FROM lms_ticket_messages WHERE ticket_id=? ORDER BY created_at,id',[req.params.id]);res.json({ticket,messages});}catch(e){next(e);}});
router.post('/admin/support/:id/messages',admin,requireCsrf,async(req,res,next)=>{const conn=await pool().getConnection();try{if(!idOk(req.params.id))return fail(res,400,'Invalid ticket.');const body=str(req.body.body,10000,true),status=['open','in_progress','resolved','closed'].includes(req.body.status)?req.body.status:'in_progress';await conn.beginTransaction();const [[ticket]]=await conn.execute('SELECT id,student_id FROM lms_support_tickets WHERE id=?',[req.params.id]);if(!ticket){await conn.rollback();return fail(res,404,'Ticket not found.');}await conn.execute(`INSERT INTO lms_ticket_messages(ticket_id,author_type,admin_id,body) VALUES(?,'admin',?,?)`,[ticket.id,req.authUser.id,body]);await conn.execute('UPDATE lms_support_tickets SET status=?,updated_at=UTC_TIMESTAMP() WHERE id=?',[status,ticket.id]);await conn.execute('INSERT INTO lms_notifications(student_id,title,body,kind,target) VALUES(?,?,?,?,?)',[ticket.student_id,'Support replied',body,'support','help']);await conn.commit();res.json({status:'ok'});}catch(e){await conn.rollback();next(e);}finally{conn.release();}});

module.exports = router;
