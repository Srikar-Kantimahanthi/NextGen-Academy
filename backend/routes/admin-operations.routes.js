const express = require('express');
const bcrypt = require('bcrypt');
const { normalizeEmail, validateEmail, validateName, validatePassword } = require('../auth/validation');
const rateLimit = require('express-rate-limit');
const path = require('node:path');
const fs = require('node:fs/promises');
const { getConnectionPool } = require('../config/database');
const { requireRole } = require('../middleware/auth');
const { requireCsrf } = require('../middleware/csrf');
const { multipartUpload } = require('../middleware/privateUpload');
const { storePrivateUpload, resolvePrivateUpload, removePrivateUpload } = require('../services/private-files');
const { recordAdminActivity } = require('../services/admin-activity');

const router = express.Router();
const adminOnly = requireRole('admin');
function requirePermission(key) {
  return async (req,res,next)=>{
    try {
      if(req.authUser.role==='super_admin')return next();
      if(key==='permissions.manage')return res.status(403).json({status:'error',message:'Only super administrators can manage administrator permissions.'});
      const [rows]=await getConnectionPool().execute('SELECT 1 FROM admin_permissions WHERE admin_id=? AND permission_key=? LIMIT 1',[req.authUser.id,key]);
      if(!rows.length)return res.status(403).json({status:'error',message:'This administrator is not permitted to perform that action.'});
      next();
    }catch(e){next(e);}
  };
}
const statuses = new Set(['new', 'contacted', 'follow_up', 'converted', 'closed']);
const permissionCatalog=['dashboard.view','students.view','students.manage','enquiries.view','enquiries.manage','courses.manage','trainers.view','trainers.manage','batches.view','batches.manage','cms.manage','media.manage','activity.view','settings.view','settings.manage','permissions.manage'];
const publicEnquiryLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false, message: { status: 'error', message: 'Please wait before submitting another enquiry.' } });
const definitions = {
  trainers: { table: 'academy_trainers', fields: ['name','slug','image_url','designation','email','phone','biography','qualifications','expertise','experience','social_links','status','sort_order'], json: ['expertise','social_links'], select: 'SELECT * FROM academy_trainers ORDER BY sort_order,id' },
  batches: { table: 'academy_batches', fields: ['course_id','trainer_id','name','description','starts_at','ends_at','schedule','capacity','status'], select: `SELECT b.*,c.title AS course_title,t.name AS trainer_name,(SELECT COUNT(*) FROM academy_batch_enrollments e WHERE e.batch_id=b.id AND e.status='active') AS enrolled FROM academy_batches b JOIN courses c ON c.id=b.course_id LEFT JOIN academy_trainers t ON t.id=b.trainer_id ORDER BY b.starts_at,b.id` },
  testimonials: { table: 'academy_testimonials', fields: ['name','course_title','quote','image_url','rating','status','sort_order'], select: 'SELECT * FROM academy_testimonials ORDER BY sort_order,id' },
  blog_categories: { table: 'academy_blog_categories', fields: ['name','slug','status','sort_order'], select: 'SELECT c.*,(SELECT COUNT(*) FROM academy_blog_posts p WHERE p.category_id=c.id) post_count FROM academy_blog_categories c ORDER BY c.sort_order,c.id' },
  placements: { table: 'academy_placements', fields: ['student_name','company','designation','course_title','description','image_url','placed_at','status','sort_order'], select: 'SELECT * FROM academy_placements ORDER BY sort_order,id' },
  blogs: { table: 'academy_blog_posts', fields: ['category_id','title','slug','excerpt','content','author','image_url','published_at','status','sort_order'], select: 'SELECT p.*,c.name AS category FROM academy_blog_posts p LEFT JOIN academy_blog_categories c ON c.id=p.category_id ORDER BY p.sort_order,p.id' },
  announcements: { table: 'academy_announcements', fields: ['title','body','starts_at','ends_at','status','sort_order'], select: 'SELECT * FROM academy_announcements ORDER BY sort_order,id' }
};

function validId(value) { return /^\d+$/.test(String(value)) && Number(value) > 0 && Number.isSafeInteger(Number(value)); }
function normalizeSortOrder(body, fields) {
  if (fields.includes('sort_order')
    && (body.sort_order == null || (typeof body.sort_order === 'string' && body.sort_order.trim() === ''))) {
    body.sort_order = 0;
  }
  return body;
}
function recordActivity(connection, actor, action, entity, id, metadata = {}) {
  return recordAdminActivity(connection, actor, action, entity, id, metadata);
}
function bodyText(value, max, required = false) {
  if (typeof value !== 'string') return required ? null : '';
  const normalized = value.trim();
  return normalized.length <= max && (!required || normalized.length > 0) ? normalized : null;
}
function validateManagementRecord(kind,b){
  const requiredStrings={trainers:['name','slug','biography'],batches:['name','description','starts_at','ends_at','schedule'],testimonials:['name','quote'],placements:['student_name','company','designation','description'],blogs:['title','slug','content'],blog_categories:['name','slug'],announcements:['title','body']}[kind]||[];
  for(const key of requiredStrings)if(!bodyText(b[key],key==='biography'||key==='description'||key==='quote'||key==='content'||key==='body'?20000:180,true))return `${key} is required or too long.`;
  if(kind==='trainers'){
    if(typeof b.expertise==='string')b.expertise=b.expertise.split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
    if(typeof b.social_links==='string')b.social_links=Object.fromEntries(b.social_links.split(/\r?\n/).map(value=>value.trim()).filter(Boolean).map((url,index)=>{let key=`social${index+1}`;try{key=new URL(url).hostname.replace(/^www\./,'').split('.')[0]||key;}catch{}return [key,url];}));
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.slug)||b.email&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)||b.email.length>254))return 'Trainer slug or email is invalid.';
    if(!Array.isArray(b.expertise)||!b.expertise.every(x=>typeof x==='string'&&x.length<=120)||!b.social_links||typeof b.social_links!=='object'||Array.isArray(b.social_links))return 'Trainer expertise and social links must use valid structured values.';
    if(!['draft','published','archived'].includes(b.status))return 'Invalid trainer publication status.';
  }
  if(kind==='batches'){
    if(!validId(b.course_id)||!(b.trainer_id==null||b.trainer_id===''||validId(b.trainer_id))||!Number.isInteger(Number(b.capacity))||Number(b.capacity)<1||Number(b.capacity)>5000)return 'Choose valid course, trainer, and capacity values.';
    const starts=Date.parse(b.starts_at),ends=Date.parse(b.ends_at);if(!Number.isFinite(starts)||!Number.isFinite(ends)||ends<=starts)return 'Batch end date must be after its start date.';
    if(!['upcoming','active','completed','cancelled'].includes(b.status))return 'Invalid batch status. Archived batches cannot be edited.';
  }
  if(kind==='testimonials'&&(!Number.isInteger(Number(b.rating))||Number(b.rating)<1||Number(b.rating)>5||!['draft','published','archived'].includes(b.status)))return 'Rating or testimonial status is invalid.';
  if(['placements','blogs','announcements'].includes(kind)&&!['draft','published','archived'].includes(b.status))return 'Invalid publication status.';
  if(kind==='blogs'&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.slug))return 'Blog slug is invalid.';
  if(kind==='blog_categories'&&(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.slug)||!['draft','published','archived'].includes(b.status)))return 'Blog category slug or status is invalid.';
  if(kind==='blogs'&&!(b.category_id==null||b.category_id===''||validId(b.category_id)))return 'Choose a valid blog category.';
  if(kind==='announcements'&&b.starts_at&&b.ends_at&&Date.parse(b.ends_at)<=Date.parse(b.starts_at))return 'Announcement end date must follow its start date.';
  return '';
}
function errorResponse(response,error,next) {
  if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({status:'error',message:'A record with those unique values already exists.'});
  if (error.code === 'ER_NO_REFERENCED_ROW_2') return response.status(400).json({status:'error',message:'A selected related record does not exist.'});
  next(error);
}

router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});

router.get('/admin/batches/options',adminOnly,requirePermission('batches.view'),async(_req,res,next)=>{
  try{
    const pool=getConnectionPool();
    const [[courses],[trainers]]=await Promise.all([
      pool.execute('SELECT id,title,status FROM courses ORDER BY title,id'),
      pool.execute("SELECT id,name,status FROM academy_trainers WHERE status <> 'archived' ORDER BY name,id")
    ]);
    res.json({courses,trainers});
  }catch(error){next(error);}
});

router.post('/public/enquiries', publicEnquiryLimit, async (req,res,next)=>{
  try {
    const b=req.body||{}; const name=bodyText(b.name,100,true); const email=bodyText(b.email,254,true)?.toLowerCase();
    if (typeof b.website === 'string' && b.website.trim()) return res.status(201).json({status:'ok',message:'Your enquiry has been received.'});
    const phone=bodyText(b.phone,24,true)?.replace(/[\s()-]/g,''); const subject=bodyText(b.subject||'',160); const message=bodyText(b.message,5000,true);
    const courseTitle=bodyText(b.courseTitle||b.course||'',160); const errors={};
    if(!name||name.length<2)errors.name='Enter your name.';
    if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))errors.email='Enter a valid email.';
    if(!phone||!/^(?:\+?91)?[6-9][0-9]{9}$/.test(phone))errors.phone='Enter a valid Indian mobile number.';
    if(subject===null)errors.subject='Subject is too long.';
    if(!message||message.length<10)errors.message='Enter a message of at least 10 characters.';
    if(Object.keys(errors).length)return res.status(400).json({status:'error',fieldErrors:errors});
    const [courses]=courseTitle?await getConnectionPool().execute('SELECT id,title FROM courses WHERE slug=? OR title=? LIMIT 1',[courseTitle,courseTitle]):[[]];
    const [result]=await getConnectionPool().execute('INSERT INTO academy_enquiries(name,email,phone,subject,course_id,course_title,message) VALUES(?,?,?,?,?,?,?)',[name,email,phone,subject,courses[0]?.id||null,courses[0]?.title||courseTitle,message]);
    res.status(201).json({status:'ok',id:result.insertId,message:'Your enquiry has been received.'});
  }catch(error){next(error);}
});

router.get('/admin/dashboard',adminOnly,requirePermission('dashboard.view'),async(req,res,next)=>{
  try{
    const p=getConnectionPool();
    const [[students]]=await p.execute('SELECT COUNT(*) total, SUM(is_active=1) active FROM students');
    const [[courses]]=await p.execute("SELECT COUNT(*) total,SUM(status='published' AND is_visible=1) published FROM courses");
    const [[enquiries]]=await p.execute("SELECT COUNT(*) total,SUM(status='new') new_count FROM academy_enquiries");
    const [[batches]]=await p.execute("SELECT COUNT(*) total,SUM(status='active') active,SUM(status='upcoming') upcoming FROM academy_batches");
    const [[trainers]]=await p.execute('SELECT COUNT(*) total FROM academy_trainers');
    const [[enrollments]]=await p.execute("SELECT COUNT(*) total FROM course_enrollments WHERE enrollment_status IN ('active','completed')");
    const [activities]=await p.execute('SELECT l.id,l.action,l.entity_type,l.entity_id,l.created_at,a.name AS admin_name,l.metadata FROM admin_activity_logs l LEFT JOIN admins a ON a.id=l.admin_id ORDER BY l.created_at DESC LIMIT 10');
    res.json({students,courses,enquiries,batches,trainers,enrollments:enrollments.total,recentActivities:activities});
  }catch(e){next(e);}
});

router.get('/admin/students',adminOnly,requirePermission('students.view'),async(req,res,next)=>{
  try{
    const q=String(req.query.q||'').trim().slice(0,100); const status=String(req.query.status||'');const from=String(req.query.from||'');const to=String(req.query.to||'');
    if((from&&!/^\d{4}-\d{2}-\d{2}$/.test(from))||(to&&!/^\d{4}-\d{2}-\d{2}$/.test(to))||(from&&to&&from>to))return res.status(400).json({status:'error',message:'Choose a valid registration date range.'});
    const where=[];const args=[];
    if(q){where.push('(s.name LIKE ? OR s.email LIKE ? OR s.phone LIKE ?)');args.push(`%${q}%`,`%${q}%`,`%${q}%`);}
    if(['active','inactive','suspended'].includes(status)){where.push("COALESCE(ast.status,IF(s.is_active=1,'active','inactive'))=?");args.push(status);}
    if(from){where.push('s.created_at>=?');args.push(`${from} 00:00:00`);}if(to){where.push('s.created_at<?');const next=new Date(`${to}T00:00:00Z`);next.setUTCDate(next.getUTCDate()+1);args.push(`${next.toISOString().slice(0,10)} 00:00:00`);}
    const [items]=await getConnectionPool().execute(`SELECT s.id,s.name,s.email,s.phone,s.is_active,s.is_verified,s.created_at,la.last_login_at,COALESCE(ast.status,IF(s.is_active=1,'active','inactive')) AS account_status,
      (SELECT COUNT(*) FROM course_enrollments e WHERE e.student_id=s.id) enrollment_count
      FROM students s LEFT JOIN student_login_activity la ON la.student_id=s.id LEFT JOIN admin_student_account_status ast ON ast.student_id=s.id ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY s.created_at DESC LIMIT 500`,args);
    res.json({items:items.map(x=>({...x,is_active:Boolean(x.is_active),is_verified:Boolean(x.is_verified)}))});
  }catch(e){next(e);}
});

router.get('/admin/students/:id',adminOnly,requirePermission('students.view'),async(req,res,next)=>{
  if(!validId(req.params.id))return res.status(400).json({status:'error',message:'Invalid student ID.'});
  try{
    const p=getConnectionPool();const id=Number(req.params.id);
    const [[student]]=await p.execute("SELECT s.id,s.name,s.email,s.phone,s.is_active,s.is_verified,s.created_at,COALESCE(ast.status,IF(s.is_active=1,'active','inactive')) account_status,la.last_login_at FROM students s LEFT JOIN admin_student_account_status ast ON ast.student_id=s.id LEFT JOIN student_login_activity la ON la.student_id=s.id WHERE s.id=?",[id]);
    if(!student)return res.status(404).json({status:'error',message:'Student not found.'});
    const [enrollments]=await p.execute(`SELECT c.id course_id,c.title,e.enrollment_status,e.enrolled_at,e.completed_at,
      (SELECT COUNT(*) FROM course_lessons l JOIN course_modules m ON m.id=l.module_id WHERE m.course_id=c.id AND m.is_published=1 AND l.is_published=1) total_lessons,
      (SELECT COUNT(*) FROM lesson_progress lp WHERE lp.student_id=e.student_id AND lp.course_id=c.id) completed_lessons
      FROM course_enrollments e JOIN courses c ON c.id=e.course_id WHERE e.student_id=? ORDER BY e.enrolled_at DESC`,[id]);
    const [submissions]=await p.execute('SELECT id,assignment_id,status,submitted_at,marks,feedback FROM lms_submissions WHERE student_id=? ORDER BY submitted_at DESC LIMIT 100',[id]);
    const [certificates]=await p.execute('SELECT id,course_id,certificate_code,issued_at FROM lms_certificates WHERE student_id=? ORDER BY issued_at DESC',[id]);
    const [tickets]=await p.execute('SELECT id,subject,status,created_at,updated_at FROM lms_support_tickets WHERE student_id=? ORDER BY created_at DESC',[id]);
    res.json({student:{...student,is_active:Boolean(student.is_active),is_verified:Boolean(student.is_verified)},enrollments:enrollments.map(x=>({...x,progress:x.total_lessons?Math.round(100*x.completed_lessons/x.total_lessons):0})),submissions,certificates,tickets});
  }catch(e){next(e);}
});

router.patch('/admin/students/:id/status',adminOnly,requirePermission('students.manage'),requireCsrf,async(req,res,next)=>{
  if(!validId(req.params.id)||!['active','inactive','suspended'].includes(req.body?.status))return res.status(400).json({status:'error',message:'Choose a valid account status.'});
  const active=req.body.status==='active'?1:0;const p=getConnectionPool();const c=await p.getConnection();
  try{await c.beginTransaction();const [r]=await c.execute('UPDATE students SET is_active=?,auth_version=auth_version+1,updated_at=UTC_TIMESTAMP() WHERE id=?',[active,Number(req.params.id)]);if(!r.affectedRows){await c.rollback();return res.status(404).json({status:'error',message:'Student not found.'});}await c.execute('INSERT INTO admin_student_account_status(student_id,status,changed_by) VALUES(?,?,?) ON DUPLICATE KEY UPDATE status=VALUES(status),changed_by=VALUES(changed_by)',[Number(req.params.id),req.body.status,req.authUser.id]);await recordActivity(c,req.authUser.id,'student.status_changed','student',Number(req.params.id),{status:req.body.status});await c.commit();res.json({status:'ok'});}catch(e){await c.rollback();errorResponse(res,e,next);}finally{c.release();}
});
router.patch('/admin/students/:id/profile',adminOnly,requirePermission('students.manage'),requireCsrf,async(req,res,next)=>{if(!validId(req.params.id))return res.status(400).json({status:'error'});const name=bodyText(req.body?.name,100,true),phone=bodyText(req.body?.phone,24,true);if(!name||name.length<2||!phone||!/^\+?[0-9 ()-]{8,24}$/.test(phone))return res.status(400).json({status:'error',message:'Provide a valid student name and phone number.'});const connection=await getConnectionPool().getConnection();try{await connection.beginTransaction();const [[student]]=await connection.execute('SELECT id FROM students WHERE id=? FOR UPDATE',[Number(req.params.id)]);if(!student){await connection.rollback();return res.status(404).json({status:'error'});}await connection.execute('UPDATE students SET name=?,phone=?,updated_at=UTC_TIMESTAMP() WHERE id=?',[name,phone,Number(req.params.id)]);await recordActivity(connection,req.authUser.id,'student.profile_updated','student',Number(req.params.id),{fields:['name','phone']});await connection.commit();res.json({status:'ok'});}catch(e){await connection.rollback();next(e);}finally{connection.release();}});

router.get('/admin/enquiries/summary',adminOnly,requirePermission('enquiries.view'),async(_req,res,next)=>{
 try{const [[summary]]=await getConnectionPool().execute("SELECT COUNT(*) total,COALESCE(SUM(status='new'),0) new_count FROM academy_enquiries");res.json({total:Number(summary.total),new_count:Number(summary.new_count)});}catch(e){next(e);}
});
router.get('/admin/enquiries/assignees',adminOnly,requirePermission('enquiries.view'),async(_req,res,next)=>{
 try{const [items]=await getConnectionPool().execute('SELECT id,name,is_active FROM admins ORDER BY is_active DESC,name,id');res.json({items:items.map(item=>({...item,is_active:Boolean(item.is_active)}))});}catch(e){next(e);}
});
router.get('/admin/enquiries',adminOnly,requirePermission('enquiries.view'),async(req,res,next)=>{
 try{const q=String(req.query.q||'').trim().slice(0,100);const status=String(req.query.status||'');const where=[];const args=[];if(q){where.push('(e.name LIKE ? OR e.email LIKE ? OR e.phone LIKE ? OR e.subject LIKE ? OR e.message LIKE ?)');args.push(...Array(5).fill(`%${q}%`));}if(statuses.has(status)){where.push('e.status=?');args.push(status);}const [items]=await getConnectionPool().execute(`SELECT e.*,a.name assigned_admin FROM academy_enquiries e LEFT JOIN admins a ON a.id=e.assigned_admin_id ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY e.created_at DESC LIMIT 500`,args);res.json({items});}catch(e){next(e);}
});
router.get('/admin/enquiries/:id',adminOnly,requirePermission('enquiries.view'),async(req,res,next)=>{if(!validId(req.params.id))return res.status(400).json({status:'error'});try{const p=getConnectionPool();const [[item]]=await p.execute('SELECT * FROM academy_enquiries WHERE id=?',[Number(req.params.id)]);if(!item)return res.status(404).json({status:'error'});const [history]=await p.execute('SELECT h.*,a.name admin_name FROM enquiry_history h LEFT JOIN admins a ON a.id=h.admin_id WHERE h.enquiry_id=? ORDER BY h.created_at DESC',[item.id]);res.json({item,history});}catch(e){next(e);}});
router.patch('/admin/enquiries/:id',adminOnly,requirePermission('enquiries.manage'),requireCsrf,async(req,res,next)=>{if(!validId(req.params.id))return res.status(400).json({status:'error'});const b=req.body||{};if(!statuses.has(b.status)||!(b.assignedAdminId==null||validId(b.assignedAdminId))||!(b.followUpAt==null||!Number.isNaN(Date.parse(b.followUpAt))))return res.status(400).json({status:'error',message:'Invalid enquiry update.'});try{if(b.assignedAdminId!=null){const [[admin]]=await getConnectionPool().execute('SELECT id FROM admins WHERE id=?',[Number(b.assignedAdminId)]);if(!admin)return res.status(400).json({status:'error',message:'Choose an existing administrator for assignment.'});}}catch(e){return next(e);}const followUp=b.followUpAt?String(b.followUpAt).replace('T',' ').slice(0,19):null;const c=await getConnectionPool().getConnection();try{await c.beginTransaction();const [r]=await c.execute('UPDATE academy_enquiries SET status=?,assigned_admin_id=?,follow_up_at=? WHERE id=?',[b.status,b.assignedAdminId||null,followUp,Number(req.params.id)]);if(!r.affectedRows){await c.rollback();return res.status(404).json({status:'error'});}await c.execute('INSERT INTO enquiry_history(enquiry_id,admin_id,kind,body,metadata) VALUES(?,?,?,?,?)',[Number(req.params.id),req.authUser.id,'status',bodyText(b.note||'',2000),JSON.stringify({status:b.status,assignedAdminId:b.assignedAdminId||null,followUpAt:followUp})]);await recordActivity(c,req.authUser.id,'enquiry.updated','enquiry',Number(req.params.id),{status:b.status,assignedAdminId:b.assignedAdminId||null,fields:['status','assigned_admin','follow_up','internal_note']});await c.commit();res.json({status:'ok'});}catch(e){await c.rollback();errorResponse(res,e,next);}finally{c.release();}});
router.post('/admin/enquiries/:id/history',adminOnly,requirePermission('enquiries.manage'),requireCsrf,async(req,res,next)=>{if(!validId(req.params.id)||!['note','response'].includes(req.body?.kind))return res.status(400).json({status:'error'});const text=bodyText(req.body.body,5000,true);if(!text)return res.status(400).json({status:'error',message:'Enter a valid note or response.'});const connection=await getConnectionPool().getConnection();try{await connection.beginTransaction();const [[saved]]=await connection.execute('SELECT id FROM academy_enquiries WHERE id=? FOR UPDATE',[Number(req.params.id)]);if(!saved){await connection.rollback();return res.status(404).json({status:'error'});}const [result]=await connection.execute('INSERT INTO enquiry_history(enquiry_id,admin_id,kind,body) VALUES(?,?,?,?)',[Number(req.params.id),req.authUser.id,req.body.kind,text]);await recordActivity(connection,req.authUser.id,`enquiry.${req.body.kind}`,'enquiry',Number(req.params.id));await connection.commit();res.status(201).json({status:'ok',id:result.insertId});}catch(e){await connection.rollback();errorResponse(res,e,next);}finally{connection.release();}});

router.get('/admin/activity',adminOnly,requirePermission('activity.view'),async(req,res,next)=>{try{
  const q=String(req.query.q||'').trim().slice(0,100), action=String(req.query.action||'').trim().slice(0,80);
  const adminId=req.query.adminId?String(req.query.adminId):'', module=String(req.query.module||'').trim().slice(0,80),from=String(req.query.from||''),to=String(req.query.to||'');
  const page=Number(req.query.page||1),limit=Number(req.query.limit||50);
  const validDay=value=>{if(!value)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const parsed=new Date(`${value}T00:00:00Z`);return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;};
  if((adminId&&!validId(adminId))||(module&&!/^[a-z0-9_-]+$/i.test(module))||!validDay(from)||!validDay(to)||(from&&to&&from>to)||!Number.isSafeInteger(page)||page<1||page>1000000||!Number.isSafeInteger(limit)||limit<1||limit>100)return res.status(400).json({status:'error',message:'Invalid activity filters or pagination.'});
  const where=[],args=[];
  if(q){where.push('(l.action LIKE ? OR l.entity_type LIKE ? OR CAST(l.entity_id AS CHAR) LIKE ? OR a.name LIKE ? OR a.email LIKE ?)');args.push(...Array(5).fill(`%${q}%`));}
  if(action){where.push('l.action=?');args.push(action);}if(module){where.push('l.entity_type=?');args.push(module);}if(adminId){where.push('l.admin_id=?');args.push(Number(adminId));}
  if(from){where.push('l.created_at>=?');args.push(`${from} 00:00:00`);}if(to){const next=new Date(`${to}T00:00:00Z`);next.setUTCDate(next.getUTCDate()+1);where.push('l.created_at<?');args.push(`${next.toISOString().slice(0,10)} 00:00:00`);}
  const clause=where.length?`WHERE ${where.join(' AND ')}`:'';const p=getConnectionPool();const [[count]]=await p.execute(`SELECT COUNT(*) total FROM admin_activity_logs l LEFT JOIN admins a ON a.id=l.admin_id ${clause}`,args);
  // TiDB rejects bound placeholders in LIMIT/OFFSET. These values are safe to
  // interpolate because page and limit were validated as bounded integers above.
  const offset=(page-1)*limit;
  const [items]=await p.execute(`SELECT l.id,l.admin_id,l.action,l.entity_type,l.entity_id,l.created_at,a.name admin_name FROM admin_activity_logs l LEFT JOIN admins a ON a.id=l.admin_id ${clause} ORDER BY l.created_at DESC,l.id DESC LIMIT ${limit} OFFSET ${offset}`,args);
  const [[admins],[actions],[modules]]=await Promise.all([
    p.execute('SELECT id,name,email FROM admins ORDER BY name,id'),
    p.execute("SELECT DISTINCT action FROM admin_activity_logs WHERE action<>'' ORDER BY action"),
    p.execute("SELECT DISTINCT entity_type FROM admin_activity_logs WHERE entity_type<>'' ORDER BY entity_type")
  ]);
  res.json({items,pagination:{page,limit,total:Number(count.total),pages:Math.ceil(Number(count.total)/limit)},admins,actions:actions.map(row=>row.action),modules:modules.map(row=>row.entity_type)});
}catch(e){next(e);}});

router.get('/admin/settings',adminOnly,requirePermission('settings.view'),async(_req,res,next)=>{try{const [items]=await getConnectionPool().execute('SELECT setting_key,setting_value,is_public FROM academy_settings ORDER BY setting_key');res.json({items});}catch(e){next(e);}});
router.put('/admin/settings',adminOnly,requirePermission('settings.manage'),requireCsrf,async(req,res,next)=>{const values=req.body?.settings;if(!values||typeof values!=='object'||Array.isArray(values))return res.status(400).json({status:'error',message:'Provide settings.'});const allowed=new Set(['academy_name','logo_url','favicon_url','contact_email','contact_phone','address','facebook_url','instagram_url','linkedin_url','youtube_url','footer_text','seo_title','seo_description']);const entries=Object.entries(values);if(!entries.length||entries.length>30||entries.some(([k,v])=>!allowed.has(k)||typeof v!=='string'||v.length>2048||/[\u0000-\u001f]/.test(v)))return res.status(400).json({status:'error',message:'One or more settings are invalid.'});const urlKeys=new Set(['logo_url','favicon_url','facebook_url','instagram_url','linkedin_url','youtube_url']);for(const [key,value] of entries){if(urlKeys.has(key)&&value){if(/^\/(?!\/)/.test(value)){if(value.includes('\\'))return res.status(400).json({status:'error',message:`${key} must be a safe site path or HTTPS URL.`});}else{try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)return res.status(400).json({status:'error',message:`${key} must be a safe site path or HTTPS URL.`});}catch{return res.status(400).json({status:'error',message:`${key} must be a safe site path or HTTPS URL.`});}}}if(key==='contact_email'&&value&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return res.status(400).json({status:'error',message:'Enter a valid contact email.'});if(key==='contact_phone'&&value&&!/^\+?[0-9 ()-]{8,24}$/.test(value))return res.status(400).json({status:'error',message:'Enter a valid contact phone.'});}const c=await getConnectionPool().getConnection();try{await c.beginTransaction();for(const [k,v] of entries)await c.execute('INSERT INTO academy_settings(setting_key,setting_value,is_public,updated_by) VALUES(?,?,1,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value),updated_by=VALUES(updated_by)',[k,v.trim(),req.authUser.id]);await recordActivity(c,req.authUser.id,'settings.updated','setting',null,{keys:entries.map(([k])=>k)});await c.commit();res.json({status:'ok'});}catch(e){await c.rollback();next(e);}finally{c.release();}});
router.get('/public/settings',async(_req,res,next)=>{try{const [items]=await getConnectionPool().execute('SELECT setting_key,setting_value FROM academy_settings WHERE is_public=1');res.json({settings:Object.fromEntries(items.map(x=>[x.setting_key,x.setting_value]))});}catch(e){next(e);}});

router.post('/admin/media',adminOnly,requirePermission('media.manage'),requireCsrf,multipartUpload({fieldName:'file',textFieldName:null,maxBytes:10*1024*1024}),async(req,res,next)=>{
  const isPrivate=String(req.query.private||'false')==='true';
  if(!req.upload)return res.status(400).json({status:'error',message:'A supported file is required.'});
  if(!isPrivate&&!req.upload.mimeType.startsWith('image/'))return res.status(400).json({status:'error',message:'Public media must be an image.'});
  let storedName;
  try{storedName=await storePrivateUpload(req.upload,'media');const [result]=await getConnectionPool().execute('INSERT INTO academy_media(original_name,stored_name,mime_type,file_size,category,is_private,uploaded_by) VALUES(?,?,?,?,?,?,?)',[req.upload.originalName,storedName,req.upload.mimeType,req.upload.buffer.length,req.upload.mimeType.startsWith('image/')?'image':'document',isPrivate?1:0,req.authUser.id]);await recordActivity(getConnectionPool(),req.authUser.id,'media.uploaded','media',result.insertId,{category:req.upload.mimeType.startsWith('image/')?'image':'document',private:isPrivate});res.status(201).json({status:'ok',id:result.insertId,url:isPrivate?`/api/admin/media/${result.insertId}/file`:`/api/public/media/${result.insertId}`});}catch(e){if(storedName)await removePrivateUpload(storedName,'media').catch(()=>{});next(e);}
});
router.get('/admin/media',adminOnly,requirePermission('media.manage'),async(req,res,next)=>{try{const q=String(req.query.q||'').slice(0,100);const [items]=await getConnectionPool().execute("SELECT id,original_name,mime_type,file_size,category,is_private,uploaded_by,created_at FROM academy_media WHERE (?='' OR original_name LIKE ? OR mime_type LIKE ?) ORDER BY created_at DESC LIMIT 500",[q,`%${q}%`,`%${q}%`]);res.json({items:items.map(x=>({...x,is_private:Boolean(x.is_private),url:x.is_private?`/api/admin/media/${x.id}/file`:`/api/public/media/${x.id}`}))});}catch(e){next(e);}});
async function sendMediaFile(id,admin,res,next,attachment=false){try{const [[item]]=await getConnectionPool().execute('SELECT stored_name,mime_type,original_name,is_private,category FROM academy_media WHERE id=?',[id]);if(!item||(!admin&&(item.is_private||item.category!=='image')))return res.status(404).json({status:'error',message:'Media not found.'});const target=resolvePrivateUpload(item.stored_name,'media');if(!target)return res.status(404).json({status:'error'});await fs.access(target);res.set('Content-Type',item.mime_type);res.set('X-Content-Type-Options','nosniff');res.set('Cache-Control',item.is_private?'private, no-store':'public, max-age=3600');res.set('Content-Disposition',`${attachment?'attachment':'inline'}; filename="${path.basename(item.original_name).replace(/["\\\r\n]/g,'_')}"`);res.sendFile(target);}catch(e){if(e.code==='ENOENT')return res.status(404).json({status:'error',message:'Media file not found.'});next(e);}}
router.get('/admin/media/:id/file',adminOnly,requirePermission('media.manage'),async(req,res,next)=>{if(!validId(req.params.id))return res.status(400).json({status:'error'});return sendMediaFile(Number(req.params.id),true,res,next,true);});
router.get('/public/media/:id',async(req,res,next)=>{if(!validId(req.params.id))return res.status(404).end();return sendMediaFile(Number(req.params.id),false,res,next);});
router.delete('/admin/media/:id',adminOnly,requirePermission('media.manage'),requireCsrf,async(req,res,next)=>{if(!validId(req.params.id))return res.status(400).json({status:'error'});try{const pool=getConnectionPool();const [[item]]=await pool.execute('SELECT id,stored_name FROM academy_media WHERE id=?',[Number(req.params.id)]);if(!item)return res.status(404).json({status:'error'});const ref=`/api/public/media/${item.id}`;const checks=await Promise.all([
  pool.execute('SELECT COUNT(*) n FROM courses WHERE image_url=?',[ref]),pool.execute('SELECT COUNT(*) n FROM homepage_banners WHERE image_url=?',[ref]),pool.execute('SELECT COUNT(*) n FROM website_sections WHERE image_url=?',[ref]),pool.execute('SELECT COUNT(*) n FROM academy_trainers WHERE image_url=?',[ref]),pool.execute('SELECT COUNT(*) n FROM academy_blog_posts WHERE image_url=?',[ref]),pool.execute('SELECT COUNT(*) n FROM academy_testimonials WHERE image_url=?',[ref]),pool.execute('SELECT COUNT(*) n FROM academy_placements WHERE image_url=?',[ref]),pool.execute('SELECT COUNT(*) n FROM course_lessons WHERE resource_url=?',[`/api/lms/materials/${item.id}`])
]);if(checks.some(([rows])=>Number(rows[0].n)>0))return res.status(409).json({status:'error',message:'Media is referenced by academy content and cannot be deleted.'});await pool.execute('DELETE FROM academy_media WHERE id=?',[item.id]);await removePrivateUpload(item.stored_name,'media');await recordActivity(pool,req.authUser.id,'media.deleted','media',item.id);res.status(204).end();}catch(e){next(e);}});

router.get('/admin/accounts',adminOnly,requirePermission('permissions.manage'),async(_req,res,next)=>{try{const [items]=await getConnectionPool().execute(`SELECT a.id,a.name,a.email,a.role,a.is_active,a.created_at,la.last_login_at,
  (SELECT COUNT(*) FROM admin_permissions p WHERE p.admin_id=a.id) permission_count FROM admins a LEFT JOIN admin_login_activity la ON la.admin_id=a.id ORDER BY a.name,a.id`);res.json({items:items.map(x=>({...x,is_active:Boolean(x.is_active)}))});}catch(e){next(e);}});
router.post('/admin/accounts',adminOnly,requirePermission('permissions.manage'),requireCsrf,async(req,res,next)=>{
  const name=typeof req.body?.name==='string'?req.body.name.trim():'',email=normalizeEmail(req.body?.email),password=req.body?.password,role=req.body?.role||'admin';
  if(!validateName(name)||!validateEmail(email)||!validatePassword(password)||!['admin','super_admin'].includes(role))return res.status(400).json({status:'error',message:'Provide a valid name, email, role, and password of 12 to 72 UTF-8 bytes.'});
  const c=await getConnectionPool().getConnection();try{await c.beginTransaction();const hash=await bcrypt.hash(password,12);const [result]=await c.execute('INSERT INTO admins(name,email,password_hash,role,is_active) VALUES(?,?,?,?,1)',[name,email,hash,role]);
    if(role==='admin')for(const permission of ['dashboard.view','students.view','students.manage','enquiries.view','enquiries.manage','courses.manage','trainers.view','trainers.manage','batches.view','batches.manage','cms.manage','media.manage','activity.view','settings.view','settings.manage'])await c.execute('INSERT INTO admin_permissions(admin_id,permission_key,granted_by) VALUES(?,?,?)',[result.insertId,permission,req.authUser.id]);
    await recordActivity(c,req.authUser.id,'admin.created','admin',result.insertId,{role});await c.commit();res.status(201).json({status:'ok',id:result.insertId});
  }catch(e){await c.rollback();errorResponse(res,e,next);}finally{c.release();}
});
router.patch('/admin/accounts/:id',adminOnly,requirePermission('permissions.manage'),requireCsrf,async(req,res,next)=>{
  if(!validId(req.params.id))return res.status(400).json({status:'error',message:'Invalid administrator ID.'});
  const id=Number(req.params.id),name=typeof req.body?.name==='string'?req.body.name.trim():'',email=normalizeEmail(req.body?.email),role=req.body?.role,isActive=req.body?.is_active;
  if(!validateName(name)||!validateEmail(email)||!['admin','super_admin'].includes(role)||typeof isActive!=='boolean')return res.status(400).json({status:'error',message:'Provide a valid name, email, role, and active status.'});
  const c=await getConnectionPool().getConnection();try{await c.beginTransaction();const [activeSuperAdmins]=await c.execute("SELECT id FROM admins WHERE role='super_admin' AND is_active=1 ORDER BY id FOR UPDATE");const [[target]]=await c.execute('SELECT id,role,is_active FROM admins WHERE id=? FOR UPDATE',[id]);if(!target){await c.rollback();return res.status(404).json({status:'error',message:'Administrator not found.'});}
    if(target.role==='super_admin'&&target.is_active&&(!isActive||role!=='super_admin')&&activeSuperAdmins.filter(a=>Number(a.id)!==id).length===0){await c.rollback();return res.status(409).json({status:'error',message:'The last active super administrator must remain active with the super administrator role.'});}
    await c.execute('UPDATE admins SET name=?,email=?,role=?,is_active=?,auth_version=auth_version+1,updated_at=UTC_TIMESTAMP() WHERE id=?',[name,email,role,isActive?1:0,id]);
    await recordActivity(c,req.authUser.id,'admin.updated','admin',id,{role,is_active:isActive});await c.commit();res.json({status:'ok'});
  }catch(e){await c.rollback();errorResponse(res,e,next);}finally{c.release();}
});
router.get('/admin/permissions/accounts',adminOnly,requirePermission('permissions.manage'),async(_req,res,next)=>{try{const [items]=await getConnectionPool().execute("SELECT id,name,email,role,is_active FROM admins ORDER BY name");res.json({items:items.map(x=>({id:x.id,name:x.name,email:x.email,role:x.role,is_active:Boolean(x.is_active)})),permissions:permissionCatalog});}catch(e){next(e);}});
router.get('/admin/permissions/:adminId',adminOnly,requirePermission('permissions.manage'),async(req,res,next)=>{if(!validId(req.params.adminId))return res.status(400).json({status:'error'});try{const [items]=await getConnectionPool().execute('SELECT permission_key FROM admin_permissions WHERE admin_id=? ORDER BY permission_key',[Number(req.params.adminId)]);res.json({permissions:items.map(x=>x.permission_key)});}catch(e){next(e);}});
router.put('/admin/permissions/:adminId',adminOnly,requirePermission('permissions.manage'),requireCsrf,async(req,res,next)=>{if(!validId(req.params.adminId)||!Array.isArray(req.body?.permissions)||req.body.permissions.some(p=>!permissionCatalog.includes(p)))return res.status(400).json({status:'error',message:'Select valid permissions.'});const c=await getConnectionPool().getConnection();try{await c.beginTransaction();const [[target]]=await c.execute("SELECT id,role FROM admins WHERE id=? FOR UPDATE",[Number(req.params.adminId)]);if(!target||target.role!=='admin'){await c.rollback();return res.status(404).json({status:'error',message:'Only existing standard administrator accounts can be managed here.'});}await c.execute('DELETE FROM admin_permissions WHERE admin_id=?',[target.id]);for(const permission of new Set(req.body.permissions))await c.execute('INSERT INTO admin_permissions(admin_id,permission_key,granted_by) VALUES(?,?,?)',[target.id,permission,req.authUser.id]);await recordActivity(c,req.authUser.id,'admin.permissions_updated','admin',target.id,{permissionCount:new Set(req.body.permissions).size});await c.commit();res.json({status:'ok'});}catch(e){await c.rollback();next(e);}finally{c.release();}});

router.get('/public/trainers',async(_req,res,next)=>{try{const [items]=await getConnectionPool().execute("SELECT id,name,slug,image_url,designation,biography,qualifications,expertise,experience,social_links FROM academy_trainers WHERE status='published' ORDER BY sort_order,id");res.json({items});}catch(e){next(e);}});
router.get('/public/batches',async(_req,res,next)=>{try{const [items]=await getConnectionPool().execute("SELECT b.id,b.name,b.description,b.starts_at,b.ends_at,b.schedule,b.status,c.slug course_slug,c.title course_title,t.name trainer_name FROM academy_batches b JOIN courses c ON c.id=b.course_id LEFT JOIN academy_trainers t ON t.id=b.trainer_id WHERE b.status IN ('upcoming','active') ORDER BY b.starts_at");res.json({items});}catch(e){next(e);}});
router.get('/public/blog-categories',async(_req,res,next)=>{try{const [items]=await getConnectionPool().execute("SELECT name,slug FROM academy_blog_categories WHERE status='published' ORDER BY sort_order,id");res.json({items});}catch(e){next(e);}});
router.get('/public/content/:kind',async(req,res,next)=>{const map={blogs:"SELECT p.title,p.slug,p.excerpt,p.content,p.author,p.image_url,p.published_at,p.sort_order,c.name AS category FROM academy_blog_posts p LEFT JOIN academy_blog_categories c ON c.id=p.category_id WHERE p.status='published'",testimonials:"SELECT name,course_title,quote,image_url,rating,sort_order FROM academy_testimonials WHERE status='published'",placements:"SELECT student_name,company,designation,course_title,description,image_url,placed_at,sort_order FROM academy_placements WHERE status='published'",announcements:"SELECT title,body,starts_at,ends_at,sort_order FROM academy_announcements WHERE status='published' AND (starts_at IS NULL OR starts_at<=UTC_TIMESTAMP()) AND (ends_at IS NULL OR ends_at>UTC_TIMESTAMP())"};if(!map[req.params.kind])return res.status(404).json({status:'error'});try{const [items]=await getConnectionPool().execute(`${map[req.params.kind]} ORDER BY sort_order`,[]);res.json({items});}catch(e){next(e);}});

for(const [kind,def] of Object.entries(definitions)){
 const basePermission=kind==='trainers'?'trainers':kind==='batches'?'batches':'cms';
 router.get(`/admin/${kind}`,adminOnly,requirePermission(`${basePermission}.${basePermission==='cms'?'manage':'view'}`),async(_req,res,next)=>{try{const [items]=await getConnectionPool().execute(def.select);res.json({items});}catch(e){next(e);}});
 router.post(`/admin/${kind}`,adminOnly,requirePermission(`${basePermission}.manage`),requireCsrf,async(req,res,next)=>{const b=req.body||{};if(kind==='batches')b.trainer_id=b.trainer_id||null;normalizeSortOrder(b,def.fields);const validation=validateManagementRecord(kind,b);if(validation)return res.status(400).json({status:'error',message:validation});for(const f of def.fields){if(b[f]===undefined)return res.status(400).json({status:'error',message:`${f} is required.`});}const cols=def.fields,params=cols.map(f=>def.json?.includes(f)?JSON.stringify(b[f]):b[f]);if(kind==='batches'){const connection=await getConnectionPool().getConnection();try{await connection.beginTransaction();const [result]=await connection.execute(`INSERT INTO ${def.table}(${cols.join(',')}) VALUES(${cols.map(()=>'?').join(',')})`,params);await recordActivity(connection,req.authUser.id,'batch.created','batch',result.insertId,{courseId:Number(b.course_id),trainerId:b.trainer_id?Number(b.trainer_id):null,status:b.status});await connection.commit();return res.status(201).json({status:'ok',id:result.insertId});}catch(error){await connection.rollback();return errorResponse(res,error,next);}finally{connection.release();}}try{const [r]=await getConnectionPool().execute(`INSERT INTO ${def.table}(${cols.join(',')}) VALUES(${cols.map(()=>'?').join(',')})`,params);await recordActivity(getConnectionPool(),req.authUser.id,`${kind}.created`,kind,r.insertId);res.status(201).json({status:'ok',id:r.insertId});}catch(e){errorResponse(res,e,next);}});
 router.put(`/admin/${kind}/:id`,adminOnly,requirePermission(`${basePermission}.manage`),requireCsrf,async(req,res,next)=>{
  if(!validId(req.params.id))return res.status(400).json({status:'error'});
  const b=req.body||{};
  if(kind==='batches')b.trainer_id=b.trainer_id||null;
  normalizeSortOrder(b,def.fields);
  const validation=validateManagementRecord(kind,b);
  if(validation)return res.status(400).json({status:'error',message:validation});
  for(const f of def.fields)if(b[f]===undefined)return res.status(400).json({status:'error',message:`${f} is required.`});
  const cols=def.fields,params=cols.map(f=>def.json?.includes(f)?JSON.stringify(b[f]):b[f]);
  if(kind==='batches'){
   const connection=await getConnectionPool().getConnection();
   try{
    await connection.beginTransaction();
    const [[batch]]=await connection.execute('SELECT id,status FROM academy_batches WHERE id=? FOR UPDATE',[Number(req.params.id)]);
    if(!batch){await connection.rollback();return res.status(404).json({status:'error'});}
    if(batch.status==='archived'){await connection.rollback();return res.status(409).json({status:'error',message:'Archived batches cannot be edited.'});}
    const [[active]]=await connection.execute("SELECT COUNT(*) total FROM academy_batch_enrollments WHERE batch_id=? AND status='active'",[batch.id]);
    if(Number(b.capacity)<Number(active.total)){await connection.rollback();return res.status(409).json({status:'error',message:'Capacity cannot be lower than the active student count.'});}
    await connection.execute(`UPDATE ${def.table} SET ${cols.map(f=>`${f}=?`).join(',')},updated_at=UTC_TIMESTAMP() WHERE id=?`,[...params,batch.id]);
    await recordActivity(connection,req.authUser.id,'batch.updated','batch',batch.id,{fields:def.fields,status:b.status,courseId:Number(b.course_id),trainerId:b.trainer_id?Number(b.trainer_id):null});
    await connection.commit();
    return res.json({status:'ok'});
   }catch(error){await connection.rollback();return errorResponse(res,error,next);}
   finally{connection.release();}
  }
  try{const [r]=await getConnectionPool().execute(`UPDATE ${def.table} SET ${cols.map(f=>`${f}=?`).join(',')},updated_at=UTC_TIMESTAMP() WHERE id=?`,[...params,Number(req.params.id)]);if(!r.affectedRows)return res.status(404).json({status:'error'});await recordActivity(getConnectionPool(),req.authUser.id,`${kind}.updated`,kind,Number(req.params.id));res.json({status:'ok'});}catch(e){errorResponse(res,e,next);}
 });
 router.delete(`/admin/${kind}/:id`,adminOnly,requirePermission(`${basePermission}.manage`),requireCsrf,async(req,res,next)=>{if(!validId(req.params.id))return res.status(400).json({status:'error'});try{const defNoDelete=new Set(['batches']);if(defNoDelete.has(kind))return res.status(409).json({status:'error',message:'Archive or cancel this record to preserve history.'});const [r]=await getConnectionPool().execute(`UPDATE ${def.table} SET status='archived',updated_at=UTC_TIMESTAMP() WHERE id=?`,[Number(req.params.id)]);if(!r.affectedRows)return res.status(404).json({status:'error'});await recordActivity(getConnectionPool(),req.authUser.id,`${kind}.archived`,kind,Number(req.params.id));res.status(204).end();}catch(e){errorResponse(res,e,next);}});
}

router.post('/admin/batches/:id/archive',adminOnly,requirePermission('batches.manage'),requireCsrf,async(req,res,next)=>{
 if(!validId(req.params.id))return res.status(400).json({status:'error',message:'A valid batch ID is required.'});
 const connection=await getConnectionPool().getConnection();
 try{
  await connection.beginTransaction();
  const [[batch]]=await connection.execute('SELECT id,status FROM academy_batches WHERE id=? FOR UPDATE',[Number(req.params.id)]);
  if(!batch){await connection.rollback();return res.status(404).json({status:'error',message:'Batch not found.'});}
  if(batch.status!=='completed'){await connection.rollback();return res.status(409).json({status:'error',message:'Only completed batches can be archived.'});}
  const [[active]]=await connection.execute("SELECT COUNT(*) total FROM academy_batch_enrollments WHERE batch_id=? AND status='active'",[batch.id]);
  if(Number(active.total)){await connection.rollback();return res.status(409).json({status:'error',message:'Complete or transfer active student assignments before archiving.'});}
  await connection.execute("UPDATE academy_batches SET status='archived',updated_at=UTC_TIMESTAMP() WHERE id=?",[batch.id]);
  await recordActivity(connection,req.authUser.id,'batch.archived','batch',batch.id);
  await connection.commit();
  res.json({status:'ok'});
 }catch(error){await connection.rollback();next(error);}
 finally{connection.release();}
});

router.get('/admin/batches/:id/eligible-students',adminOnly,requirePermission('batches.view'),async(req,res,next)=>{
 if(!validId(req.params.id))return res.status(400).json({status:'error',message:'A valid batch ID is required.'});
 try{
  const pool=getConnectionPool();
  const [[batch]]=await pool.execute('SELECT id,course_id,status FROM academy_batches WHERE id=?',[Number(req.params.id)]);
  if(!batch)return res.status(404).json({status:'error',message:'Batch not found.'});
  if(!['upcoming','active'].includes(batch.status))return res.json({items:[]});
  const [items]=await pool.execute(`SELECT s.id,s.name,s.email FROM students s
    JOIN course_enrollments ce ON ce.student_id=s.id AND ce.course_id=? AND ce.enrollment_status IN ('active','completed')
    WHERE s.is_active=1 AND NOT EXISTS(SELECT 1 FROM academy_batch_enrollments be WHERE be.batch_id=? AND be.student_id=s.id)
    ORDER BY s.name,s.id`,[batch.course_id,batch.id]);
  res.json({items});
 }catch(error){next(error);}
});
router.get('/admin/batches/:id/enrollments',adminOnly,requirePermission('batches.view'),async(req,res,next)=>{if(!validId(req.params.id))return res.status(400).json({status:'error'});try{const [items]=await getConnectionPool().execute('SELECT e.id,e.student_id,e.status,e.enrolled_at,s.name,s.email FROM academy_batch_enrollments e JOIN students s ON s.id=e.student_id WHERE e.batch_id=? ORDER BY e.enrolled_at DESC',[Number(req.params.id)]);res.json({items});}catch(e){next(e);}});
router.patch('/admin/batches/:id/enrollments/:enrollmentId',adminOnly,requirePermission('batches.manage'),requireCsrf,async(req,res,next)=>{const batchId=Number(req.params.id),enrollmentId=Number(req.params.enrollmentId),status=req.body?.status,targetBatchId=Number(req.body?.targetBatchId);if(!validId(batchId)||!validId(enrollmentId)||!['withdrawn','completed','transferred'].includes(status)||(status==='transferred'&&!validId(targetBatchId)))return res.status(400).json({status:'error',message:'Choose a valid enrollment action.'});const c=await getConnectionPool().getConnection();try{await c.beginTransaction();const [[membership]]=await c.execute("SELECT e.id,e.student_id,e.status FROM academy_batch_enrollments e WHERE e.id=? AND e.batch_id=? FOR UPDATE",[enrollmentId,batchId]);if(!membership||membership.status!=='active'){await c.rollback();return res.status(404).json({status:'error',message:'Active enrollment was not found.'});}if(status==='transferred'){const [[target]]=await c.execute("SELECT id,course_id,capacity,status FROM academy_batches WHERE id=? FOR UPDATE",[targetBatchId]);if(!target||target.id===batchId||!['upcoming','active'].includes(target.status)){await c.rollback();return res.status(400).json({status:'error',message:'Choose another open batch.'});}const [[seats]]=await c.execute("SELECT COUNT(*) n FROM academy_batch_enrollments WHERE batch_id=? AND status='active'",[targetBatchId]);if(Number(seats.n)>=target.capacity){await c.rollback();return res.status(409).json({status:'error',message:'Target batch is full.'});}const [[eligible]]=await c.execute("SELECT id FROM course_enrollments WHERE student_id=? AND course_id=? AND enrollment_status IN ('active','completed')",[membership.student_id,target.course_id]);if(!eligible){await c.rollback();return res.status(400).json({status:'error',message:'Student is not enrolled in the target course.'});}const [[exists]]=await c.execute('SELECT id FROM academy_batch_enrollments WHERE batch_id=? AND student_id=?',[targetBatchId,membership.student_id]);if(exists){await c.rollback();return res.status(409).json({status:'error',message:'A batch enrollment record already exists for the target.'});}await c.execute("UPDATE academy_batch_enrollments SET status='transferred' WHERE id=?",[enrollmentId]);await c.execute('INSERT INTO academy_batch_enrollments(batch_id,student_id) VALUES(?,?)',[targetBatchId,membership.student_id]);}else await c.execute('UPDATE academy_batch_enrollments SET status=? WHERE id=?',[status,enrollmentId]);await recordActivity(c,req.authUser.id,`batch.student_${status}`,'batch',batchId,{studentId:membership.student_id,targetBatchId:status==='transferred'?targetBatchId:null});await c.commit();res.json({status:'ok'});}catch(e){await c.rollback();errorResponse(res,e,next);}finally{c.release();}});
router.post('/admin/batches/:id/enrollments',adminOnly,requirePermission('batches.manage'),requireCsrf,async(req,res,next)=>{const batchId=Number(req.params.id),studentId=Number(req.body?.studentId);if(!validId(batchId)||!validId(studentId))return res.status(400).json({status:'error'});const c=await getConnectionPool().getConnection();try{await c.beginTransaction();const [[batch]]=await c.execute('SELECT id,course_id,capacity,status FROM academy_batches WHERE id=? FOR UPDATE',[batchId]);if(!batch||!['upcoming','active'].includes(batch.status)){await c.rollback();return res.status(404).json({status:'error',message:'Batch is unavailable.'});}const [[student]]=await c.execute('SELECT id,is_active FROM students WHERE id=?',[studentId]);if(!student||!student.is_active){await c.rollback();return res.status(400).json({status:'error',message:'Student is not eligible.'});}const [[existing]]=await c.execute('SELECT id FROM academy_batch_enrollments WHERE batch_id=? AND student_id=?',[batchId,studentId]);if(existing){await c.rollback();return res.status(409).json({status:'error',message:'This student already has a batch assignment record.'});}const [[count]]=await c.execute("SELECT COUNT(*) total FROM academy_batch_enrollments WHERE batch_id=? AND status='active'",[batchId]);if(Number(count.total)>=batch.capacity){await c.rollback();return res.status(409).json({status:'error',message:'Batch capacity has been reached.'});}const [[courseEnrollment]]=await c.execute("SELECT id FROM course_enrollments WHERE student_id=? AND course_id=? AND enrollment_status IN ('active','completed')",[studentId,batch.course_id]);if(!courseEnrollment){await c.rollback();return res.status(400).json({status:'error',message:'Student must have an active course enrollment.'});}await c.execute("INSERT INTO academy_batch_enrollments(batch_id,student_id) VALUES(?,?)",[batchId,studentId]);await recordActivity(c,req.authUser.id,'batch.student_enrolled','batch',batchId,{studentId});await c.commit();res.status(201).json({status:'ok'});}catch(e){await c.rollback();errorResponse(res,e,next);}finally{c.release();}});

router.normalizeSortOrder=normalizeSortOrder;
module.exports=router;
