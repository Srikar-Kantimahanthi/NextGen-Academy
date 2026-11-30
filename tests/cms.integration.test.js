require('dotenv').config({ path: require('node:path').resolve(__dirname, '..', '.env') });

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');

const testDatabase = process.env.CMS_TEST_DB_NAME;

test('database-backed CMS lifecycle and published-content boundaries', {
  skip: testDatabase ? false : 'Set CMS_TEST_DB_NAME to a dedicated nextgen_academy_test_* database.'
}, async () => {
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
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const marker = crypto.randomBytes(6).toString('hex');
  const accountPassword = 'CmsIntegrationPassword123!';
  const adminEmail = `cms-admin-${marker}@example.test`;
  const studentEmail = `cms-student-${marker}@example.test`;
  const sessionIds = new Set();
  const adminJar = { cookie: '', csrf: '' };
  const studentJar = { cookie: '', csrf: '' };
  const created = { pageIds: [], sectionIds: [], bannerIds: [], categoryIds: [], courseIds: [], moduleIds: [], lessonIds: [] };
  let adminId;
  let studentId;

  function rememberCookie(jar, response) {
    const cookie = response.headers.get('set-cookie');
    if (!cookie) return;
    jar.cookie = cookie.split(';', 1)[0];
    const value = decodeURIComponent(jar.cookie.slice('nga.sid='.length));
    const separator = value.lastIndexOf('.');
    if (value.startsWith('s:') && separator > 2) sessionIds.add(value.slice(2, separator));
  }

  async function getCsrf(jar) {
    const response = await fetch(`${baseUrl}/api/auth/csrf`, {
      headers: jar.cookie ? { Cookie: jar.cookie } : {}
    });
    rememberCookie(jar, response);
    const result = await response.json();
    assert.equal(response.status, 200);
    jar.csrf = result.csrfToken;
  }

  async function request(route, { method = 'GET', body, jar, includeCsrf = true } = {}) {
    const headers = { Accept: 'application/json' };
    if (jar?.cookie) headers.Cookie = jar.cookie;
    if (method !== 'GET' && includeCsrf && jar?.csrf) headers['X-CSRF-Token'] = jar.csrf;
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

  async function login(type, jar, email) {
    await getCsrf(jar);
    const response = await request(`/api/auth/${type}/login`, {
      method: 'POST', jar, body: { email, password: accountPassword }
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    jar.csrf = result.csrfToken;
  }

  try {
    const pool = getConnectionPool();
    const adminHash = await bcrypt.hash(accountPassword, 4);
    const [adminResult] = await pool.execute(
      'INSERT INTO admins (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
      ['CMS Integration Administrator', adminEmail, adminHash, 'admin']
    );
    adminId = adminResult.insertId;
    await pool.execute("INSERT INTO admin_permissions(admin_id,permission_key) VALUES(?,'cms.manage')", [adminId]);
    const studentHash = await bcrypt.hash(accountPassword, 4);
    const [studentResult] = await pool.execute(
      'INSERT INTO students (name, email, phone, password_hash, is_active, is_verified) VALUES (?, ?, ?, ?, 1, 1)',
      ['CMS Integration Student', studentEmail, '+1 202 555 0184', studentHash]
    );
    studentId = studentResult.insertId;

    let response = await request('/api/cms/admin/pages');
    assert.equal(response.status, 401, 'Anonymous administrator reads must be rejected.');
    response = await request('/api/cms/admin/pages', { method: 'POST', body: {} });
    assert.equal(response.status, 401, 'Anonymous CMS writes must be rejected.');
    response = await request('/api/cms/public/courses');
    assert.equal(response.status, 200);
    assert.ok((await response.json()).items.length > 0, 'Migration should seed the existing public course catalogue.');

    await login('student', studentJar, studentEmail);
    response = await request('/api/cms/admin/pages', { method: 'POST', jar: studentJar, body: {} });
    assert.equal(response.status, 403, 'Student sessions must not access administrator CMS APIs.');

    await login('admin', adminJar, adminEmail);
    response = await request('/api/cms/admin/pages', { method: 'POST', jar: adminJar, body: {} , includeCsrf: false });
    assert.equal(response.status, 403, 'Administrator mutations still require CSRF verification.');
    response = await request('/api/cms/admin/pages', {
      method: 'POST', jar: adminJar,
      body: { title: 'Invalid CMS Page', slug: `invalid');drop-table-${marker}`, description: '', status: 'published', is_visible: true, sort_order: 0 }
    });
    assert.equal(response.status, 400, 'Invalid slugs must be rejected before reaching SQL.');

    const pageBody = {
      title: 'CMS Integration Page',
      slug: `cms-test-${marker}`,
      description: 'Public page content used by the CMS integration test.',
      meta_title: 'CMS Test Page',
      meta_description: 'CMS integration test content.',
      status: 'published',
      is_visible: true,
      sort_order: 30
    };
    response = await request('/api/cms/admin/pages', { method: 'POST', jar: adminJar, body: pageBody });
    assert.equal(response.status, 201);
    let result = await response.json();
    const pageId = Number(result.id);
    created.pageIds.push(pageId);

    response = await request(`/api/cms/public/pages/${pageBody.slug}`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).page.title, pageBody.title);
    response = await request(`/api/cms/admin/pages/${pageId}`, {
      method: 'PUT', jar: adminJar,
      body: { ...pageBody, title: 'Updated CMS Integration Page' }
    });
    assert.equal(response.status, 200);
    response = await request(`/api/cms/public/pages/${pageBody.slug}`);
    assert.equal((await response.json()).page.title, 'Updated CMS Integration Page');
    response = await request(`/api/cms/admin/pages/${pageId}`, {
      method: 'PUT', jar: adminJar,
      body: { ...pageBody, status: 'draft' }
    });
    assert.equal(response.status, 200);
    response = await request(`/api/cms/public/pages/${pageBody.slug}`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).page, null, 'Draft page content must not be returned by public page APIs.');
    response = await request(`/api/cms/admin/pages/${pageId}`, { method: 'PUT', jar: adminJar, body: pageBody });
    assert.equal(response.status, 200);

    response = await request('/api/cms/admin/sections', {
      method: 'POST', jar: adminJar,
      body: {
        page_id: pageId, heading: 'Published section', body: 'Safe CMS text content.',
        image_url: '/assets/images/hero-classroom.svg', link_text: 'Explore', link_url: '/courses.html',
        status: 'published', is_visible: true, sort_order: 1
      }
    });
    assert.equal(response.status, 201);
    result = await response.json();
    const sectionId = Number(result.id);
    created.sectionIds.push(sectionId);
    response = await request(`/api/cms/public/pages/${pageBody.slug}`);
    assert.equal((await response.json()).sections.length, 1);

    response = await request(`/api/cms/admin/sections/${sectionId}`, {
      method: 'PUT', jar: adminJar,
      body: {
        page_id: pageId, heading: 'Draft section', body: 'Hidden from public pages.',
        status: 'draft', is_visible: true, sort_order: 2
      }
    });
    assert.equal(response.status, 200);
    response = await request(`/api/cms/public/pages/${pageBody.slug}`);
    assert.equal((await response.json()).sections.length, 0, 'Draft sections must be absent from public page responses.');

    response = await request('/api/cms/admin/categories', {
      method: 'POST', jar: adminJar,
      body: { name: `CMS Category ${marker}`, slug: `cms-category-${marker}`, description: 'CMS test category', status: 'published', is_visible: true, sort_order: 50 }
    });
    assert.equal(response.status, 201);
    const categoryId = Number((await response.json()).id);
    created.categoryIds.push(categoryId);
    response = await request('/api/cms/public/categories');
    assert.ok((await response.json()).items.some(item => item.slug === `cms-category-${marker}`));
    response = await request(`/api/cms/admin/categories/${categoryId}`, {
      method: 'PUT', jar: adminJar,
      body: { name: `CMS Category ${marker}`, slug: `cms-category-${marker}`, description: 'Updated category', status: 'published', is_visible: false, sort_order: 51 }
    });
    assert.equal(response.status, 200);
    response = await request('/api/cms/public/categories');
    assert.ok(!(await response.json()).items.some(item => item.slug === `cms-category-${marker}`), 'Hidden categories must not be public.');
    response = await request(`/api/cms/admin/categories/${categoryId}`, {
      method: 'PUT', jar: adminJar,
      body: { name: `CMS Category ${marker}`, slug: `cms-category-${marker}`, description: 'Updated category', status: 'published', is_visible: true, sort_order: 51 }
    });
    assert.equal(response.status, 200);

    response = await request('/api/cms/admin/courses', {
      method: 'POST', jar: adminJar,
      body: {
        category_id: categoryId, slug: `cms-course-${marker}`, title: 'CMS Integration Course',
        level: 'Beginner', duration: '8 weeks', mode: ['Online'], fee: '100',
        short_description: 'A CMS integration course description.', description: 'Course details for the CMS integration test.',
        image_url: '/assets/images/course-java.svg', trainer_name: 'Test Trainer', prerequisites: 'None',
        learning_outcomes: ['Build a test application'],
        syllabus: [{ title: 'Foundations', lessons: 'Safe content handling' }],
        faqs: [{ q: 'Is this published?', a: 'Yes, while status is published.' }],
        is_featured: false, status: 'published', is_visible: true, sort_order: 50
      }
    });
    assert.equal(response.status, 201);
    const courseId = Number((await response.json()).id);
    created.courseIds.push(courseId);
    const [[courseCreateAudit]] = await pool.execute("SELECT COUNT(*) total FROM admin_activity_logs WHERE admin_id=? AND action='course.created' AND entity_id=?", [adminId, courseId]);
    assert.equal(Number(courseCreateAudit.total), 1, 'Course creation should write one attributed audit event.');
    response = await request('/api/lms/admin/modules', {
      method: 'POST', jar: adminJar,
      body: { courseId, title: 'CMS Analytics Module', description: 'Generated analytics fixture.', sortOrder: 0, isPublished: 1 }
    });
    assert.equal(response.status, 201);
    const moduleId = Number((await response.json()).id);
    created.moduleIds.push(moduleId);
    response = await request('/api/lms/admin/lessons', {
      method: 'POST', jar: adminJar,
      body: { moduleId, title: 'CMS Analytics Lesson', description: 'Generated progress fixture.', sortOrder: 0, isPublished: 1 }
    });
    assert.equal(response.status, 201);
    const lessonId = Number((await response.json()).id);
    created.lessonIds.push(lessonId);
    const [[curriculumAuditCount]] = await pool.execute("SELECT COUNT(*) total FROM admin_activity_logs WHERE admin_id=? AND entity_id IN (?,?) AND action IN ('module.created','lesson.created')", [adminId, moduleId, lessonId]);
    assert.equal(Number(curriculumAuditCount.total), 2, 'Module and lesson creation each should have one audit event.');
    await pool.execute('INSERT INTO course_enrollments (student_id, course_id, enrollment_status) VALUES (?, ?, \'active\')', [studentId, courseId]);
    await pool.execute('INSERT INTO lesson_progress (student_id, course_id, lesson_id) VALUES (?, ?, ?)', [studentId, courseId, lessonId]);
    const courseList = await request('/api/cms/admin/courses', { jar: adminJar });
    assert.equal(courseList.status, 200);
    const analytics = (await courseList.json()).items.find(item => Number(item.id) === courseId);
    assert.equal(Number(analytics.enrollment_count), 1);
    assert.equal(Number(analytics.average_progress), 100);
    response = await request(`/api/cms/admin/categories/${categoryId}`, { method: 'DELETE', jar: adminJar });
    assert.equal(response.status, 409, 'Categories referenced by courses must not be deleted.');
    response = await request('/api/cms/public/courses');
    assert.ok((await response.json()).items.some(item => item.slug === `cms-course-${marker}`));

    response = await request(`/api/cms/admin/courses/${courseId}`, {
      method: 'PUT', jar: adminJar,
      body: {
        category_id: categoryId, slug: `cms-course-${marker}`, title: 'CMS Integration Course',
        level: 'Beginner', duration: '8 weeks', mode: ['Online'], fee: '100',
        short_description: 'A CMS integration course description.', description: 'Updated hidden course details.',
        image_url: '/assets/images/course-java.svg', trainer_name: 'Test Trainer', prerequisites: 'None',
        learning_outcomes: [], syllabus: [], faqs: [],
        is_featured: false, status: 'draft', is_visible: true, sort_order: 50
      }
    });
    assert.equal(response.status, 200);
    const [[unpublishAudit]] = await pool.execute("SELECT COUNT(*) total FROM admin_activity_logs WHERE admin_id=? AND action='course.unpublished' AND entity_id=?", [adminId, courseId]);
    assert.equal(Number(unpublishAudit.total), 1, 'A public-to-draft transition should have one explicit unpublish event.');
    response = await request('/api/cms/public/courses');
    assert.ok(!(await response.json()).items.some(item => item.slug === `cms-course-${marker}`), 'Draft courses must not appear publicly.');
    response = await request(`/api/cms/admin/courses/${courseId}/archive`, { method: 'POST', jar: adminJar, body: {} });
    assert.equal(response.status, 200, 'Courses can be archived without deleting their records.');
    const [[courseArchiveAudit]] = await pool.execute("SELECT COUNT(*) total FROM admin_activity_logs WHERE admin_id=? AND action='course.archived' AND entity_id=?", [adminId, courseId]);
    assert.equal(Number(courseArchiveAudit.total), 1);
    const adminCourses = await request('/api/cms/admin/courses', { jar: adminJar });
    const archivedCourse = (await adminCourses.json()).items.find(item => Number(item.id) === courseId);
    assert.ok(archivedCourse);
    assert.equal(archivedCourse.status, 'draft');
    assert.equal(Number(archivedCourse.is_visible), 0);
    response = await request('/api/cms/public/courses');
    assert.ok(!(await response.json()).items.some(item => item.slug === `cms-course-${marker}`), 'Archived courses must remain private.');
    const [[preservedAcademicRecords]] = await pool.execute(
      `SELECT (SELECT COUNT(*) FROM course_enrollments WHERE course_id = ?) AS enrollments,
        (SELECT COUNT(*) FROM lesson_progress WHERE course_id = ?) AS progress`, [courseId, courseId]
    );
    assert.equal(Number(preservedAcademicRecords.enrollments), 1);
    assert.equal(Number(preservedAcademicRecords.progress), 1, 'Archiving must preserve existing student progress.');

    response = await request('/api/cms/admin/banners', {
      method: 'POST', jar: adminJar,
      body: { title: 'CMS Test Banner', subtitle: 'A banner shown only when published.', image_url: 'javascript:alert(1)', link_text: '', link_url: '', status: 'published', is_visible: true, sort_order: 50 }
    });
    assert.equal(response.status, 400, 'Unsafe image URLs must be rejected.');
    response = await request('/api/cms/admin/banners', {
      method: 'POST', jar: adminJar,
      body: { title: 'CMS Test Banner', subtitle: 'A banner shown only when published.', image_url: '/assets/images/hero-classroom.svg', link_text: 'Explore', link_url: '/courses.html', status: 'published', is_visible: true, sort_order: 50 }
    });
    assert.equal(response.status, 201);
    const bannerId = Number((await response.json()).id);
    created.bannerIds.push(bannerId);
    response = await request('/api/cms/public/homepage');
    assert.ok((await response.json()).banners.some(item => item.title === 'CMS Test Banner'));
    response = await request(`/api/cms/admin/banners/${bannerId}`, {
      method: 'PUT', jar: adminJar,
      body: { title: 'CMS Test Banner', subtitle: 'Draft banner is hidden.', image_url: '/assets/images/hero-classroom.svg', link_text: '', link_url: '', status: 'draft', is_visible: true, sort_order: 50 }
    });
    assert.equal(response.status, 200);
    response = await request('/api/cms/public/homepage');
    assert.ok(!(await response.json()).banners.some(item => item.title === 'CMS Test Banner'), 'Draft banners must not appear on the homepage.');
    response = await request(`/api/cms/admin/banners/${bannerId}`, {
      method: 'PUT', jar: adminJar,
      body: { title: 'CMS Test Banner', subtitle: 'A banner shown only when published.', image_url: '/assets/images/hero-classroom.svg', link_text: 'Explore', link_url: '/courses.html', status: 'published', is_visible: true, sort_order: 50 }
    });
    assert.equal(response.status, 200);

    response = await request(`/api/cms/admin/banners/${bannerId}`, { method: 'DELETE', jar: adminJar });
    assert.equal(response.status, 204);
    response = await request(`/api/cms/admin/sections/${sectionId}`, { method: 'DELETE', jar: adminJar });
    assert.equal(response.status, 204);
    response = await request(`/api/cms/admin/courses/${courseId}`, { method: 'DELETE', jar: adminJar });
    assert.equal(response.status, 409, 'Courses with enrollment records cannot be deleted.');
    response = await request(`/api/cms/admin/categories/${categoryId}`, { method: 'DELETE', jar: adminJar });
    assert.equal(response.status, 409, 'Categories referenced by the retained course cannot be deleted.');
    response = await request(`/api/cms/admin/pages/${pageId}`, { method: 'DELETE', jar: adminJar });
    assert.equal(response.status, 204, 'Deleting a page should cascade its sections.');
    created.pageIds = [];
    created.sectionIds = [];
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    try {
      const pool = getConnectionPool();
      const ids = [...sessionIds];
      if (ids.length) await pool.execute(`DELETE FROM sessions WHERE session_id IN (${ids.map(() => '?').join(',')})`, ids);
      if (created.sectionIds.length) await pool.execute(`DELETE FROM website_sections WHERE id IN (${created.sectionIds.map(() => '?').join(',')})`, created.sectionIds);
      if (created.courseIds.length) await pool.execute(`DELETE FROM courses WHERE id IN (${created.courseIds.map(() => '?').join(',')})`, created.courseIds);
      if (created.bannerIds.length) await pool.execute(`DELETE FROM homepage_banners WHERE id IN (${created.bannerIds.map(() => '?').join(',')})`, created.bannerIds);
      if (created.pageIds.length) await pool.execute(`DELETE FROM website_pages WHERE id IN (${created.pageIds.map(() => '?').join(',')})`, created.pageIds);
      if (created.categoryIds.length) await pool.execute(`DELETE FROM course_categories WHERE id IN (${created.categoryIds.map(() => '?').join(',')})`, created.categoryIds);
      if (studentId) await pool.execute('DELETE FROM students WHERE id = ?', [studentId]);
      if (adminId) await pool.execute('DELETE FROM admin_activity_logs WHERE admin_id = ?', [adminId]);
      if (adminId) await pool.execute('DELETE FROM admins WHERE id = ?', [adminId]);
    } finally {
      await closeDatabasePool();
    }
  }
});
