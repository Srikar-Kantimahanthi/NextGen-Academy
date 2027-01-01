require('dotenv').config({ path: require('node:path').resolve(__dirname, '..', '.env') });

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');

const testDatabase = process.env.LMS_TEST_DB_NAME;

test('database-backed LMS enrollment, progress, completion and admin authorization', {
  skip: testDatabase ? false : 'Set LMS_TEST_DB_NAME to a dedicated nextgen_academy_test_* database.'
}, async () => {
  process.env.NODE_ENV = 'test';
  process.env.TEST_ENROLLMENT_ENABLED = 'true';
  assert.match(testDatabase, /^nextgen_academy_test_[a-z0-9_]+$/i, 'Refusing to use a database not explicitly named for tests.');
  process.env.DB_NAME = testDatabase;
  execFileSync(process.execPath, [path.resolve(__dirname, '..', 'scripts', 'migrate.js')], {
    cwd: path.resolve(__dirname, '..'),
    stdio: 'inherit',
    env: process.env
  });

  const bcrypt = require('bcrypt');
  const app = require('../backend/app');
  const { getConnectionPool, closeDatabasePool } = require('../backend/config/database');
  const { runAssignmentReminderCycle } = require('../backend/services/assignment-reminders');
  const { removePrivateUpload } = require('../backend/services/private-files');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const marker = crypto.randomBytes(6).toString('hex');
  const password = 'LmsIntegrationPassword123!';
  const studentJar = { cookie: '', csrf: '' };
  const otherJar = { cookie: '', csrf: '' };
  const adminJar = { cookie: '', csrf: '' };
  let pool;
  let studentId;
  let otherStudentId;
  let adminId;
  let courseId;
  let moduleId;
  let lessonOneId;
  let lessonTwoId;
  const mediaFiles = [];
  const mediaIds = [];

  function rememberCookie(jar, response) {
    const cookie = response.headers.get('set-cookie');
    if (cookie) jar.cookie = cookie.split(';', 1)[0];
  }

  async function getCsrf(jar) {
    const response = await fetch(`${baseUrl}/api/auth/csrf`, { headers: jar.cookie ? { Cookie: jar.cookie } : {} });
    rememberCookie(jar, response);
    const result = await response.json();
    assert.equal(response.status, 200);
    jar.csrf = result.csrfToken;
  }

  async function request(route, { method = 'GET', body, jar, csrf = true } = {}) {
    const headers = { Accept: 'application/json' };
    if (jar?.cookie) headers.Cookie = jar.cookie;
    if (method !== 'GET' && csrf && jar?.csrf) headers['X-CSRF-Token'] = jar.csrf;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${baseUrl}${route}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual'
    });
    rememberCookie(jar || {}, response);
    return response;
  }

  async function multipartRequest(route, { method = 'POST', fields = {}, file, jar } = {}) {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    if (file) form.append(file.fieldName, new Blob([file.buffer], { type: file.mimeType }), file.filename);
    const headers = { Accept: 'application/json' };
    if (jar?.cookie) headers.Cookie = jar.cookie;
    if (jar?.csrf) headers['X-CSRF-Token'] = jar.csrf;
    const response = await fetch(`${baseUrl}${route}`, { method, headers, body: form, redirect: 'manual' });
    rememberCookie(jar || {}, response);
    return response;
  }

  async function login(type, jar, email, loginPassword = password) {
    await getCsrf(jar);
    const response = await request(`/api/auth/${type}/login`, {
      method: 'POST', jar, body: { email, password: loginPassword }
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    jar.csrf = result.csrfToken;
  }

  try {
    pool = getConnectionPool();
    const studentHash = await bcrypt.hash(password, 4);
    const [student] = await pool.execute(
      'INSERT INTO students (name, email, phone, password_hash, is_active, is_verified) VALUES (?, ?, ?, ?, 1, 1)',
      [`LMS Student ${marker}`, `lms-${marker}@example.test`, '+1 202 555 0101', studentHash]
    );
    studentId = student.insertId;
    const [other] = await pool.execute(
      'INSERT INTO students (name, email, phone, password_hash, is_active, is_verified) VALUES (?, ?, ?, ?, 1, 1)',
      [`Other LMS Student ${marker}`, `lms-other-${marker}@example.test`, '+1 202 555 0102', studentHash]
    );
    otherStudentId = other.insertId;
    const adminHash = await bcrypt.hash(password, 4);
    const [admin] = await pool.execute(
      'INSERT INTO admins (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
      [`LMS Admin ${marker}`, `lms-admin-${marker}@example.test`, adminHash, 'admin']
    );
    adminId = admin.insertId;

    const [category] = await pool.execute(
      `INSERT INTO course_categories (slug, name, description, status, is_visible, sort_order)
        VALUES (?, ?, 'LMS integration test category', 'published', 1, 999)
        ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [`lms-category-${marker}`, `LMS Category ${marker}`]
    );
    const [[categoryRow]] = await pool.execute(
      'SELECT id FROM course_categories WHERE slug = ?',
      [`lms-category-${marker}`]
    );
    const categoryId = categoryRow.id;
    const [course] = await pool.execute(
      `INSERT INTO courses
        (category_id, slug, title, level, duration, mode, fee, short_description, description,
         image_url, prerequisites, learning_outcomes, syllabus, faqs, status, is_visible, sort_order)
        VALUES (?, ?, ?, 'Beginner friendly', '1 month', JSON_ARRAY('Online'), '₹1,000',
          'Integration test course', 'LMS integration test course', '',
          '', JSON_ARRAY('Learn testing'), JSON_ARRAY(), JSON_ARRAY(), 'published', 1, 999)`,
      [categoryId, `lms-course-${marker}`, `LMS Course ${marker}`]
    );
    courseId = course.insertId;
    const [module] = await pool.execute(
      'INSERT INTO course_modules (course_id, title, description, sort_order, is_published) VALUES (?, ?, ?, 0, 1)',
      [courseId, 'Test Module', 'Module for LMS integration']
    );
    moduleId = module.insertId;
    const [lessonOne] = await pool.execute(
      `INSERT INTO course_lessons (module_id, title, description, video_url, resource_url, resource_name, additional_resources, sort_order, is_published)
        VALUES (?, 'Lesson One', 'First lesson', 'https://example.test/video-one.mp4', 'https://example.test/material.pdf', 'Material PDF', JSON_ARRAY(), 0, 1)`,
      [moduleId]
    );
    lessonOneId = lessonOne.insertId;
    const [lessonTwo] = await pool.execute(
      `INSERT INTO course_lessons (module_id, title, description, video_url, resource_url, resource_name, additional_resources, sort_order, is_published)
        VALUES (?, 'Lesson Two', 'Second lesson', '', 'https://example.test/notes.pdf', 'Notes PDF', JSON_ARRAY(), 1, 1)`,
      [moduleId]
    );
    lessonTwoId = lessonTwo.insertId;

    await login('student', studentJar, `lms-${marker}@example.test`);
    await login('student', otherJar, `lms-other-${marker}@example.test`);
    await login('admin', adminJar, `lms-admin-${marker}@example.test`);

    const studentListForStudent = await request('/api/lms/admin/students', { jar: studentJar });
    assert.equal(studentListForStudent.status, 403);
    const studentListForAdmin = await request('/api/lms/admin/students', { jar: adminJar });
    assert.equal(studentListForAdmin.status, 200);
    const studentListData = await studentListForAdmin.json();
    const listedStudent = studentListData.items.find(item => item.id === studentId);
    assert.ok(listedStudent);
    assert.equal(listedStudent.email, `lms-${marker}@example.test`);

    const paidEnroll = await request('/api/lms/enrollments', {
      method: 'POST', jar: studentJar, body: { courseId, studentId: otherStudentId }
    });
    assert.equal(paidEnroll.status, 402);

    const studentTestEnroll = await request('/api/lms/admin/test-enrollments', {
      method: 'POST', jar: studentJar, body: { studentId, courseId }
    });
    assert.equal(studentTestEnroll.status, 403);

    const unpermittedAdminDemoEnroll = await request('/api/lms/admin/test-enrollments', {
      method: 'POST',
      jar: adminJar,
      body: { studentId, courseId, reason: 'Approved client demonstration access' }
    });
    assert.equal(unpermittedAdminDemoEnroll.status, 403);
    await pool.execute(
      'INSERT INTO admin_permissions (admin_id, permission_key) VALUES (?, ?)',
      [adminId, 'courses.manage']
    );

    const missingDemoReason = await request('/api/lms/admin/test-enrollments', {
      method: 'POST', jar: adminJar, body: { studentId, courseId }
    });
    assert.equal(missingDemoReason.status, 400);

    const testEnroll = await request('/api/lms/admin/test-enrollments', {
      method: 'POST', jar: adminJar, body: { studentId, courseId, reason: 'Approved client demonstration access' }
    });
    assert.equal(testEnroll.status, 201);
    const testEnrollData = await testEnroll.json();
    assert.equal(testEnrollData.enrollmentSource, 'test');

    const duplicateTestEnroll = await request('/api/lms/admin/test-enrollments', {
      method: 'POST', jar: adminJar, body: { studentId, courseId, reason: 'Approved client demonstration access' }
    });
    assert.equal(duplicateTestEnroll.status, 409);

    const [testEnrollmentRows] = await pool.execute(
      `SELECT enrollment_source, test_reason, test_granted_by_admin_id
        FROM course_enrollments WHERE student_id = ? AND course_id = ?`,
      [studentId, courseId]
    );
    assert.equal(testEnrollmentRows[0].enrollment_source, 'test');
    assert.equal(testEnrollmentRows[0].test_granted_by_admin_id, adminId);
    assert.equal(testEnrollmentRows[0].test_reason, 'Approved client demonstration access');

    const previousNodeEnv = process.env.NODE_ENV;
    const previousDemoFlag = process.env.ADMIN_DEMO_ENROLLMENT_ENABLED;
    let productionDemoEnrollment;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.ADMIN_DEMO_ENROLLMENT_ENABLED;
      const disabledDemoEnrollment = await request('/api/lms/admin/test-enrollments', {
        method: 'POST',
        jar: adminJar,
        body: { studentId: otherStudentId, courseId, reason: 'Approved client demonstration access' }
      });
      assert.equal(disabledDemoEnrollment.status, 403);

      process.env.ADMIN_DEMO_ENROLLMENT_ENABLED = 'true';
      productionDemoEnrollment = await request('/api/lms/admin/test-enrollments', {
        method: 'POST',
        jar: adminJar,
        body: { studentId: otherStudentId, courseId, reason: 'Approved client demonstration access' }
      });
    } finally {
      process.env.NODE_ENV = previousNodeEnv;
      if (previousDemoFlag === undefined) delete process.env.ADMIN_DEMO_ENROLLMENT_ENABLED;
      else process.env.ADMIN_DEMO_ENROLLMENT_ENABLED = previousDemoFlag;
    }
    assert.equal(productionDemoEnrollment.status, 201);
    const [[productionDemoRecord]] = await pool.execute(
      `SELECT enrollment_source, test_reason, test_granted_by_admin_id
        FROM course_enrollments WHERE student_id=? AND course_id=?`,
      [otherStudentId, courseId]
    );
    assert.equal(productionDemoRecord.enrollment_source, 'test');
    assert.equal(productionDemoRecord.test_reason, 'Approved client demonstration access');
    assert.equal(productionDemoRecord.test_granted_by_admin_id, adminId);
    await pool.execute('DELETE FROM course_enrollments WHERE student_id=? AND course_id=?', [otherStudentId, courseId]);
    await pool.execute('DELETE FROM lms_notifications WHERE student_id=? AND course_id=?', [otherStudentId, courseId]);

    const dashboardBefore = await request('/api/lms/dashboard', { jar: studentJar });
    assert.equal(dashboardBefore.status, 200);
    const dashboardData = await dashboardBefore.json();
    assert.equal(dashboardData.summary.totalEnrolled, 1);
    assert.equal(dashboardData.summary.notStarted, 1);

    const content = await request(`/api/lms/courses/${courseId}`, { jar: studentJar });
    assert.equal(content.status, 200);
    const contentData = await content.json();
    assert.equal(contentData.totalLessons, 2);
    assert.equal(contentData.modules[0].lessons[0].id, lessonOneId);
    assert.equal(contentData.modules[0].lessons[1].id, lessonTwoId);

    const materialBuffer = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
    const materialUpload = await multipartRequest('/api/lms/admin/materials', {
      jar: adminJar,
      file: { fieldName: 'file', filename: 'course-notes.pdf', mimeType: 'application/pdf', buffer: materialBuffer }
    });
    assert.equal(materialUpload.status, 201);
    const uploadedMaterial = await materialUpload.json();
    assert.match(uploadedMaterial.url, /^\/api\/lms\/materials\/\d+$/);
    mediaIds.push(uploadedMaterial.id);
    const [[uploadedMedia]] = await pool.execute('SELECT stored_name FROM academy_media WHERE id=?', [uploadedMaterial.id]);
    mediaFiles.push(uploadedMedia.stored_name);

    const attachMaterial = await request(`/api/lms/admin/lessons/${lessonOneId}`, {
      method: 'PUT',
      jar: adminJar,
      body: {
        moduleId,
        title: 'Lesson One',
        description: 'First lesson',
        videoUrl: 'https://example.test/video-one.mp4',
        resourceUrl: uploadedMaterial.url,
        resourceName: uploadedMaterial.name,
        additionalResources: [],
        sortOrder: 0,
        isPublished: 1
      }
    });
    assert.equal(attachMaterial.status, 200);
    const studentMaterials = await request('/api/lms/materials', { jar: studentJar });
    assert.equal(studentMaterials.status, 200);
    assert.ok((await studentMaterials.json()).items.some(item => item.url === uploadedMaterial.url));
    const otherStudentMaterials = await request('/api/lms/materials', { jar: otherJar });
    assert.equal(otherStudentMaterials.status, 200);
    assert.deepEqual((await otherStudentMaterials.json()).items, []);
    const otherStudentDownload = await request(uploadedMaterial.url, { jar: otherJar });
    assert.equal(otherStudentDownload.status, 404);
    const studentDownload = await request(uploadedMaterial.url, { jar: studentJar });
    assert.equal(studentDownload.status, 200);
    assert.equal(Buffer.from(await studentDownload.arrayBuffer()).toString(), materialBuffer.toString());

    const unauthorized = await request(`/api/lms/courses/${courseId}`, { jar: otherJar });
    assert.equal(unauthorized.status, 403);

    const completeOne = await request(`/api/lms/courses/${courseId}/lessons/${lessonOneId}/complete`, {
      method: 'POST', jar: studentJar, body: {}
    });
    assert.equal(completeOne.status, 200);
    const progressOne = await completeOne.json();
    assert.equal(progressOne.completed, 1);
    assert.equal(progressOne.percentage, 50);

    const completeOneAgain = await request(`/api/lms/courses/${courseId}/lessons/${lessonOneId}/complete`, {
      method: 'POST', jar: studentJar, body: {}
    });
    assert.equal(completeOneAgain.status, 200);

    const completeTwo = await request(`/api/lms/courses/${courseId}/lessons/${lessonTwoId}/complete`, {
      method: 'POST', jar: studentJar, body: {}
    });
    assert.equal(completeTwo.status, 200);
    const progressTwo = await completeTwo.json();
    assert.equal(progressTwo.completed, 2);
    assert.equal(progressTwo.percentage, 100);
    assert.equal(progressTwo.courseCompleted, true);

    const assignmentCreate = await request('/api/lms/admin/assignments', {
      method: 'POST', jar: adminJar,
      body: { courseId, moduleId, title: 'Persistent assignment', description: 'Description', instructions: 'Submit a response', dueAt: '2030-01-01T12:00:00Z', maxMarks: 10, allowResubmission: true }
    });
    assert.equal(assignmentCreate.status, 201);
    const assignmentId = (await assignmentCreate.json()).id;
    const reminderBase = new Date('2030-01-01T00:00:00.000Z');
    assert.equal(await runAssignmentReminderCycle(reminderBase), 1);
    assert.equal(await runAssignmentReminderCycle(reminderBase), 0);
    assert.equal(await runAssignmentReminderCycle(new Date('2030-01-01T11:30:00.000Z')), 1);
    const [[reminderCount]] = await pool.execute('SELECT COUNT(*) AS total FROM lms_assignment_reminders WHERE assignment_id=? AND student_id=?', [assignmentId, studentId]);
    assert.equal(Number(reminderCount.total), 2);
    const [[otherReminderCount]] = await pool.execute('SELECT COUNT(*) AS total FROM lms_assignment_reminders WHERE assignment_id=? AND student_id=?', [assignmentId, otherStudentId]);
    assert.equal(Number(otherReminderCount.total), 0);
    const assignmentsForStudent = await request('/api/lms/assignments', { jar: studentJar });
    assert.equal(assignmentsForStudent.status, 200);
    assert.equal((await assignmentsForStudent.json()).items.length, 1);
    const assignmentsForOther = await request('/api/lms/assignments', { jar: otherJar });
    assert.equal((await assignmentsForOther.json()).items.length, 0);
    const submission = await request(`/api/lms/assignments/${assignmentId}/submissions`, { method: 'POST', jar: studentJar, body: { answer: 'My persistent answer' } });
    assert.equal(submission.status, 201);
    const duplicateSubmission = await request(`/api/lms/assignments/${assignmentId}/submissions`, { method: 'POST', jar: studentJar, body: { answer: 'Second answer' } });
    assert.equal(duplicateSubmission.status, 200);
    const preserveSubmissionEdit = await request(`/api/lms/admin/assignments/${assignmentId}`, { method: 'PUT', jar: adminJar, body: { title: 'Edited persistent assignment', description: 'Updated description', instructions: 'Updated instructions', dueAt: '2030-01-01T12:00:00Z', maxMarks: 20, allowResubmission: true } });
    assert.equal(preserveSubmissionEdit.status, 200);
    const submissionList = await request('/api/lms/admin/submissions', { jar: adminJar });
    assert.equal(submissionList.status, 200);
    const submittedRow = (await submissionList.json()).items.find(item => item.assignment_id === assignmentId);
    const submissionId = submittedRow.id;
    assert.equal(submittedRow.answer, 'Second answer');
    assert.equal(submittedRow.assignment_title, 'Edited persistent assignment');
    const evaluated = await request(`/api/lms/admin/submissions/${submissionId}`, { method: 'PUT', jar: adminJar, body: { marks: 8, feedback: 'Good work.' } });
    assert.equal(evaluated.status, 200);
    const reviewedAssignment = await request('/api/lms/assignments', { jar: studentJar });
    assert.equal((await reviewedAssignment.json()).items[0].marks, '8.00');

    const pdfBytes = Buffer.from('%PDF-1.4\nStage 9.1 test attachment\n%%EOF');
    const attached = await multipartRequest(`/api/lms/assignments/${assignmentId}/submissions`, { jar: studentJar, fields: { answer: 'Answer with a file' }, file: { fieldName: 'attachment', filename: 'work.pdf', mimeType: 'application/pdf', buffer: pdfBytes } });
    assert.equal(attached.status, 200);
    const rejectedExtension = await multipartRequest(`/api/lms/assignments/${assignmentId}/submissions`, { jar: studentJar, fields: { answer: 'bad file' }, file: { fieldName: 'attachment', filename: 'payload.exe', mimeType: 'application/pdf', buffer: pdfBytes } });
    assert.equal(rejectedExtension.status, 400);
    const rejectedMime = await multipartRequest(`/api/lms/assignments/${assignmentId}/submissions`, { jar: studentJar, fields: { answer: 'bad mime' }, file: { fieldName: 'attachment', filename: 'work.pdf', mimeType: 'image/png', buffer: pdfBytes } });
    assert.equal(rejectedMime.status, 400);
    const largePdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5 * 1024 * 1024), Buffer.from('%%EOF')]);
    const rejectedSize = await multipartRequest(`/api/lms/assignments/${assignmentId}/submissions`, { jar: studentJar, fields: { answer: 'large file' }, file: { fieldName: 'attachment', filename: 'large.pdf', mimeType: 'application/pdf', buffer: largePdf } });
    assert.equal(rejectedSize.status, 413);
    const ownerAttachment = await request(`/api/lms/submissions/${submissionId}/attachment`, { jar: studentJar });
    assert.equal(ownerAttachment.status, 200);
    assert.deepEqual(Buffer.from(await ownerAttachment.arrayBuffer()), pdfBytes);
    const otherAttachment = await request(`/api/lms/submissions/${submissionId}/attachment`, { jar: otherJar });
    assert.equal(otherAttachment.status, 404);
    const adminAttachment = await request(`/api/lms/admin/submissions/${submissionId}/attachment`, { jar: adminJar });
    assert.equal(adminAttachment.status, 200);
    const studentAdminAttachment = await request(`/api/lms/admin/submissions/${submissionId}/attachment`, { jar: studentJar });
    assert.equal(studentAdminAttachment.status, 403);

    const noteCreate = await request('/api/lms/notes', { method: 'POST', jar: studentJar, body: { title: 'Persistent note', body: 'A saved note', courseId, lessonId: lessonOneId } });
    assert.equal(noteCreate.status, 201);
    const noteId = (await noteCreate.json()).id;
    assert.equal((await (await request('/api/lms/notes', { jar: studentJar })).json()).items.length, 1);
    const otherNoteUpdate = await request(`/api/lms/notes/${noteId}`, { method: 'PUT', jar: otherJar, body: { title: 'Stolen', body: 'No access' } });
    assert.equal(otherNoteUpdate.status, 404);
    const noteUpdate = await request(`/api/lms/notes/${noteId}`, { method: 'PUT', jar: studentJar, body: { title: 'Updated note', body: 'Persisted after edit' } });
    assert.equal(noteUpdate.status, 200);

    const profileUpdate = await request('/api/lms/profile', { method: 'PUT', jar: studentJar, body: { name: 'Updated Student', phone: '+1 202 555 0130', role: 'admin' } });
    assert.equal(profileUpdate.status, 200);
    const profileRead = await request('/api/auth/student/profile', { jar: studentJar });
    assert.equal((await profileRead.json()).user.name, 'Updated Student');
    const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64');
    const imageUpload = await multipartRequest('/api/lms/profile/picture', { method: 'PUT', jar: studentJar, file: { fieldName: 'avatar', filename: 'profile.png', mimeType: 'image/png', buffer: pngBytes } });
    assert.equal(imageUpload.status, 200);
    const badImage = await multipartRequest('/api/lms/profile/picture', { method: 'PUT', jar: studentJar, file: { fieldName: 'avatar', filename: 'profile.png', mimeType: 'image/png', buffer: Buffer.from('not a png') } });
    assert.equal(badImage.status, 400);
    const badImageMime = await multipartRequest('/api/lms/profile/picture', { method: 'PUT', jar: studentJar, file: { fieldName: 'avatar', filename: 'profile.png', mimeType: 'application/octet-stream', buffer: pngBytes } });
    assert.equal(badImageMime.status, 400);
    const largePng = Buffer.concat([pngBytes, Buffer.alloc(2 * 1024 * 1024)]);
    const oversizedImage = await multipartRequest('/api/lms/profile/picture', { method: 'PUT', jar: studentJar, file: { fieldName: 'avatar', filename: 'large.png', mimeType: 'image/png', buffer: largePng } });
    assert.equal(oversizedImage.status, 413);
    const otherProfileImage = await request('/api/lms/profile/picture', { jar: otherJar });
    assert.equal(otherProfileImage.status, 404);
    const adminProfileImage = await request('/api/lms/profile/picture', { jar: adminJar });
    assert.equal(adminProfileImage.status, 403);

    const notificationCreate = await request('/api/lms/admin/notifications', { method: 'POST', jar: adminJar, body: { title: 'Course notice', body: 'For enrolled students', courseId } });
    assert.equal(notificationCreate.status, 201);
    const studentNotifications = await request('/api/lms/notifications', { jar: studentJar });
    const studentNotificationData = await studentNotifications.json();
    assert.equal(studentNotificationData.unread >= 1, true);
    const markRead = await request(`/api/lms/notifications/${studentNotificationData.items[0].id}/read`, { method: 'PUT', jar: studentJar, body: {} });
    assert.equal(markRead.status, 200);
    const markAllRead = await request('/api/lms/notifications/read-all', { method: 'PUT', jar: studentJar, body: {} });
    assert.equal(markAllRead.status, 200);
    assert.equal((await (await request('/api/lms/notifications', { jar: studentJar })).json()).unread, 0);
    const otherNotifications = await request('/api/lms/notifications', { jar: otherJar });
    assert.equal((await otherNotifications.json()).items.length, 0);

    const eventCreate = await request('/api/lms/admin/events', { method: 'POST', jar: adminJar, body: { title: 'Persistent class', description: 'Schedule', eventType: 'class', courseId, startsAt: '2030-01-02T10:00' } });
    assert.equal(eventCreate.status, 201);
    const eventId = (await eventCreate.json()).id;
    const unauthorizedEventEdit = await request(`/api/lms/admin/events/${eventId}`, { method: 'PUT', jar: studentJar, body: { title: 'Unauthorized', startsAt: '2030-01-02T10:00', eventType: 'class' } });
    assert.equal(unauthorizedEventEdit.status, 403);
    const eventUpdate = await request(`/api/lms/admin/events/${eventId}`, { method: 'PUT', jar: adminJar, body: { title: 'Updated persistent class', description: 'Updated schedule', eventType: 'schedule', courseId, startsAt: '2030-01-03T10:00' } });
    assert.equal(eventUpdate.status, 200);
    assert.equal((await (await request('/api/lms/admin/events', { jar: adminJar })).json()).items.some(item => item.title === 'Updated persistent class'), true);
    assert.equal((await (await request('/api/lms/calendar', { jar: studentJar })).json()).items.some(item => item.title === 'Updated persistent class'), true);
    const eventDelete = await request(`/api/lms/admin/events/${eventId}`, { method: 'DELETE', jar: adminJar });
    assert.equal(eventDelete.status, 200);
    const calendar = await request('/api/lms/calendar', { jar: studentJar });
    assert.equal((await calendar.json()).items.some(item => item.title === 'Updated persistent class'), false);

    const certificateResponse = await request('/api/lms/certificates', { jar: studentJar });
    assert.equal(certificateResponse.status, 200);
    const certificate = (await certificateResponse.json()).items[0];
    assert.ok(certificate.certificate_code);
    const otherCertificates = await request('/api/lms/certificates', { jar: otherJar });
    assert.equal((await otherCertificates.json()).items.length, 0);
    const stolenCertificate = await request(`/api/lms/certificates/${certificate.id}/download`, { jar: otherJar });
    assert.equal(stolenCertificate.status, 404);
    const certificatePdf = await request(`/api/lms/certificates/${certificate.id}/download`, { jar: studentJar });
    assert.equal(certificatePdf.status, 200);
    assert.match(certificatePdf.headers.get('content-type'), /^application\/pdf(?:;|$)/);

    const ticketCreate = await request('/api/lms/support', { method: 'POST', jar: studentJar, body: { category: 'course', subject: 'Persistent ticket', body: 'Please help.' } });
    assert.equal(ticketCreate.status, 201);
    const ticketId = (await ticketCreate.json()).id;
    const otherTicket = await request(`/api/lms/support/${ticketId}/messages`, { method: 'POST', jar: otherJar, body: { body: 'Unauthorized reply' } });
    assert.equal(otherTicket.status, 404);
    const ticketReply = await request(`/api/lms/admin/support/${ticketId}/messages`, { method: 'POST', jar: adminJar, body: { body: 'We can help.', status: 'resolved' } });
    assert.equal(ticketReply.status, 200);
    const ticketHistory = await request('/api/lms/support', { jar: studentJar });
    assert.equal((await ticketHistory.json()).items[0].messages.length, 2);
    assert.equal((await request('/api/lms/notifications/read-all', { method: 'PUT', jar: studentJar, body: {} })).status, 200);

    const dashboardAfter = await request('/api/lms/dashboard', { jar: studentJar });
    const dashboardAfterData = await dashboardAfter.json();
    assert.equal(dashboardAfterData.summary.completedCourses, 1);
    assert.equal(dashboardAfterData.courses[0].progress, 100);

    const adminCreateModule = await request('/api/lms/admin/modules', {
      method: 'POST', jar: adminJar,
      body: { courseId, title: 'Admin Created Module', description: 'Created through LMS admin API', sortOrder: 1, isPublished: 1 }
    });
    assert.equal(adminCreateModule.status, 201);
    const adminCreateResult = await adminCreateModule.json();

    const adminCreateLesson = await request('/api/lms/admin/lessons', {
      method: 'POST', jar: adminJar,
      body: {
        moduleId: adminCreateResult.id,
        title: 'Admin Created Lesson',
        description: 'Created through LMS admin API',
        videoUrl: 'https://example.test/video.mp4',
        resourceUrl: 'https://example.test/resource.pdf',
        resourceName: 'Resource PDF',
        additionalResources: [],
        sortOrder: 0,
        isPublished: 1
      }
    });
    assert.equal(adminCreateLesson.status, 201);
    const adminCreateLessonData = await adminCreateLesson.json();

    const studentEnrollmentView = await request('/api/lms/admin/enrollments', { jar: studentJar });
    assert.equal(studentEnrollmentView.status, 403);

    const invalidProgress = await request(`/api/lms/courses/not-an-id/progress`, { jar: studentJar });
    assert.equal(invalidProgress.status, 400);

    const adminContent = await request(`/api/lms/admin/courses/${courseId}/content`, { jar: adminJar });
    assert.equal(adminContent.status, 200);
    const editModule = await request(`/api/lms/admin/modules/${moduleId}`, {
      method: 'PUT', jar: adminJar,
      body: { title: 'Edited Module Without Losing Progress', description: 'Updated while retaining learning records.', sortOrder: 2, isPublished: 1 }
    });
    assert.equal(editModule.status, 200);
    const editLesson = await request(`/api/lms/admin/lessons/${lessonOneId}`, {
      method: 'PUT', jar: adminJar,
      body: { moduleId, title: 'Edited Lesson With Existing Completion', description: 'Lesson text updated safely.', videoUrl: '', resourceUrl: '', resourceName: '', additionalResources: [], sortOrder: 3, isPublished: 1 }
    });
    assert.equal(editLesson.status, 200);
    const removedMaterialDownload = await request(uploadedMaterial.url, { jar: studentJar });
    assert.equal(removedMaterialDownload.status, 404);
    const [[moduleAuditCount]] = await pool.execute("SELECT COUNT(*) total FROM admin_activity_logs WHERE admin_id=? AND entity_type='module' AND entity_id=? AND action IN ('module.created','module.updated')", [adminId, moduleId]);
    const [[lessonAuditCount]] = await pool.execute("SELECT COUNT(*) total FROM admin_activity_logs WHERE admin_id=? AND entity_type='lesson' AND entity_id=? AND action IN ('lesson.created','lesson.updated')", [adminId, lessonOneId]);
    assert.equal(Number(moduleAuditCount.total), 1, 'A module update should produce exactly one audit entry.');
    assert.equal(Number(lessonAuditCount.total), 2, 'The two lesson updates should each produce exactly one audit entry.');
    const [[newCurriculumAuditCount]] = await pool.execute("SELECT COUNT(*) total FROM admin_activity_logs WHERE admin_id=? AND action IN ('module.created','lesson.created') AND entity_id IN (?,?)", [adminId, adminCreateResult.id, adminCreateLessonData.id]);
    assert.equal(Number(newCurriculumAuditCount.total), 2, 'Creating a module and lesson should produce one event per operation.');
    const curriculumAfterEdit = await (await request(`/api/lms/admin/courses/${courseId}/content`, { jar: adminJar })).json();
    assert.equal(curriculumAfterEdit.modules.find(item => item.id === moduleId).title, 'Edited Module Without Losing Progress');
    assert.equal(curriculumAfterEdit.modules.find(item => item.id === moduleId).lessons.find(item => item.id === lessonOneId).title, 'Edited Lesson With Existing Completion');
    const enrollmentAfterCurriculumEdit = (await (await request('/api/lms/admin/enrollments', { jar: adminJar })).json()).items.find(item => item.courseId === courseId && item.studentId === studentId);
    assert.ok(enrollmentAfterCurriculumEdit);
    assert.equal(enrollmentAfterCurriculumEdit.totalLessons, 3, 'The newly added published lesson remains part of the course.');
    assert.equal(enrollmentAfterCurriculumEdit.completedLessons, 2);
    assert.equal(enrollmentAfterCurriculumEdit.progress, 67, 'Editing and reordering curriculum must preserve the two completed lessons.');
    const [[progressRecordCount]] = await pool.execute('SELECT COUNT(*) AS total FROM lesson_progress WHERE student_id = ? AND course_id = ?', [studentId, courseId]);
    assert.equal(Number(progressRecordCount.total), 2);

    const invalidPassword = await request('/api/lms/profile/password', { method: 'PUT', jar: studentJar, body: { currentPassword: 'incorrect', newPassword: 'LmsChangedPassword456!' } });
    assert.equal(invalidPassword.status, 400);
    const passwordChange = await request('/api/lms/profile/password', { method: 'PUT', jar: studentJar, body: { currentPassword: password, newPassword: 'LmsChangedPassword456!' } });
    assert.equal(passwordChange.status, 200);
    await login('student', studentJar, `lms-${marker}@example.test`, 'LmsChangedPassword456!');
    const profileAfterRelogin = await request('/api/auth/student/profile', { jar: studentJar });
    assert.equal(profileAfterRelogin.status, 200);
    const profileAfterReloginData = await profileAfterRelogin.json();
    assert.equal(profileAfterReloginData.user.name, 'Updated Student');
    assert.equal(profileAfterReloginData.user.avatarUrl, '/api/lms/profile/picture');
    const pictureAfterRelogin = await request('/api/lms/profile/picture', { jar: studentJar });
    assert.equal(pictureAfterRelogin.status, 200);
    assert.deepEqual(Buffer.from(await pictureAfterRelogin.arrayBuffer()), pngBytes);
    assert.equal((await (await request('/api/lms/notes', { jar: studentJar })).json()).items[0].body, 'Persisted after edit');
    assert.equal((await (await request('/api/lms/notifications', { jar: studentJar })).json()).unread, 0);
  } finally {
    const pool = getConnectionPool();
    const [submissionFiles] = await pool.execute(`SELECT s.attachment_path FROM lms_submissions s JOIN lms_assignments a ON a.id=s.assignment_id WHERE a.course_id=? AND s.attachment_path IS NOT NULL`, [courseId]);
    const [profileFiles] = await pool.execute('SELECT file_name FROM lms_student_profile_images WHERE student_id IN (?, ?)', [studentId, otherStudentId]);
    for (const file of submissionFiles) await removePrivateUpload(file.attachment_path, 'assignments');
    for (const file of profileFiles) await removePrivateUpload(file.file_name, 'profiles');
    for (const file of mediaFiles) await removePrivateUpload(file, 'media');
    for (const id of mediaIds) await pool.execute('DELETE FROM academy_media WHERE id=?', [id]);
    await pool.execute('DELETE FROM courses WHERE id = ?', [courseId]);
    await pool.execute('DELETE FROM students WHERE id IN (?, ?)', [studentId, otherStudentId]);
    await pool.execute('DELETE FROM admin_activity_logs WHERE admin_id = ?', [adminId]);
    await pool.execute('DELETE FROM admins WHERE id = ?', [adminId]);
    await pool.execute('DELETE FROM course_categories WHERE slug = ?', [`lms-category-${marker}`]);
    await new Promise(resolve => server.close(resolve));
    await closeDatabasePool();
  }
});
