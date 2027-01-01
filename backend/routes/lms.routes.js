const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { getConnectionPool } = require('../config/database');
const { requireRole } = require('../middleware/auth');
const { requireCsrf } = require('../middleware/csrf');
const { multipartUpload } = require('../middleware/privateUpload');
const { storePrivateUpload, resolvePrivateUpload, removePrivateUpload } = require('../services/private-files');
const { recordAdminActivity } = require('../services/admin-activity');
const { isAdminDemoEnrollmentEnabled } = require('../services/demo-enrollment-policy');

const router = express.Router();
const studentOnly = requireRole('student');
const adminOnly = requireRole('admin');

async function courseManagerOnly(request, response, next) {
  try {
    if (request.authUser.role === 'super_admin') return next();
    const [grants] = await getConnectionPool().execute(
      "SELECT 1 FROM admin_permissions WHERE admin_id=? AND permission_key='courses.manage' LIMIT 1",
      [request.authUser.id]
    );
    if (!grants.length) {
      return response.status(403).json({ status: 'error', message: 'This administrator cannot manage course enrollments.' });
    }
    next();
  } catch (error) {
    next(error);
  }
}

function logCurriculumActivity(connection, request, action, entity, id, metadata = {}) {
  return recordAdminActivity(connection, request.authUser.id, action, entity, id, metadata);
}

router.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

function validId(value) {
  return /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function parseResources(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function text(value, max, required = false) {
  if (typeof value !== 'string') {
    if (required) throw Object.assign(new Error('Required text field is missing.'), { statusCode: 400 });
    return '';
  }
  const trimmed = value.trim();
  if (required && !trimmed) throw Object.assign(new Error('Required text field is missing.'), { statusCode: 400 });
  if (trimmed.length > max) throw Object.assign(new Error(`Text must not exceed ${max} characters.`), { statusCode: 400 });
  return trimmed;
}

function booleanValue(value) {
  if (value === true || value === 1 || value === '1') return 1;
  if (value === false || value === 0 || value === '0') return 0;
  throw Object.assign(new Error('Invalid published status.'), { statusCode: 400 });
}

async function requireEnrolledCourse(request, courseId) {
  const pool = getConnectionPool();
  const [rows] = await pool.execute(
    `SELECT c.id, c.slug, c.title, c.level, c.duration, c.image_url, c.status, c.is_visible,
      e.id AS enrollment_id, e.enrollment_status
      FROM courses c
      JOIN course_enrollments e ON e.course_id = c.id
      WHERE c.id = ? AND e.student_id = ? AND e.enrollment_status IN ('active', 'completed')
      LIMIT 1`,
    [courseId, request.authUser.id]
  );
  return rows[0] || null;
}

router.get('/materials', studentOnly, async (request, response, next) => {
  try {
    const [items] = await getConnectionPool().execute(
      `SELECT l.id AS lesson_id,l.title AS lesson_title,
        COALESCE(NULLIF(l.resource_name,''),l.title) AS title,l.resource_url AS url,
        c.title AS course_title,l.updated_at
        FROM course_lessons l
        JOIN course_modules m ON m.id=l.module_id
        JOIN courses c ON c.id=m.course_id
        JOIN course_enrollments e ON e.course_id=c.id
        WHERE e.student_id=? AND e.enrollment_status IN ('active','completed')
          AND c.status='published' AND c.is_visible=1
          AND m.is_published=1 AND l.is_published=1 AND l.resource_url<>''
        ORDER BY c.title,m.sort_order,l.sort_order,l.id`,
      [request.authUser.id]
    );
    response.json({ items });
  } catch (error) {
    next(error);
  }
});

router.get('/materials/:id', studentOnly, async (request, response, next) => {
  if (!validId(request.params.id)) return response.status(404).json({ status: 'error', message: 'Material not found.' });
  try {
    const [[material]] = await getConnectionPool().execute(
      `SELECT media.stored_name,media.mime_type,media.original_name
        FROM academy_media media
        JOIN course_lessons l ON l.resource_url=CONCAT('/api/lms/materials/',media.id)
        JOIN course_modules m ON m.id=l.module_id
        JOIN courses c ON c.id=m.course_id
        JOIN course_enrollments e ON e.course_id=c.id
        WHERE media.id=? AND media.is_private=1 AND media.category='document'
          AND e.student_id=? AND e.enrollment_status IN ('active','completed')
          AND c.status='published' AND c.is_visible=1
          AND m.is_published=1 AND l.is_published=1
        LIMIT 1`,
      [Number(request.params.id), request.authUser.id]
    );
    if (!material) return response.status(404).json({ status: 'error', message: 'Material not found.' });
    const target = resolvePrivateUpload(material.stored_name, 'media');
    if (!target) return response.status(404).json({ status: 'error', message: 'Material not found.' });
    await fs.access(target);
    response.set('Content-Type', material.mime_type);
    response.set('X-Content-Type-Options', 'nosniff');
    response.set('Cache-Control', 'private, no-store');
    response.set('Content-Disposition', `attachment; filename="${path.basename(material.original_name).replace(/["\\\r\n]/g, '_')}"`);
    response.sendFile(target, error => {
      if (error && !response.headersSent) next(error);
    });
  } catch (error) {
    if (error.code === 'ENOENT') return response.status(404).json({ status: 'error', message: 'Material not found.' });
    next(error);
  }
});

async function recalculateProgress(connection, studentId, courseId) {
  const [[lessonRow]] = await connection.execute(
    `SELECT COUNT(*) AS total FROM course_lessons l
      JOIN course_modules m ON m.id = l.module_id
      WHERE m.course_id = ? AND m.is_published = 1 AND l.is_published = 1`,
    [courseId]
  );
  const [[completeRow]] = await connection.execute(
    `SELECT COUNT(*) AS completed FROM lesson_progress lp
      JOIN course_lessons l ON l.id = lp.lesson_id
      JOIN course_modules m ON m.id = l.module_id
      WHERE lp.student_id = ? AND lp.course_id = ? AND m.is_published = 1 AND l.is_published = 1`,
    [studentId, courseId]
  );
  const total = Number(lessonRow.total);
  const completed = Number(completeRow.completed);
  const percentage = total ? Math.round((completed / total) * 100) : 0;

  if (total > 0 && completed >= total) {
    await connection.execute(
      `INSERT INTO course_completions (student_id, course_id) VALUES (?, ?)
        ON DUPLICATE KEY UPDATE completed_at = completed_at`,
      [studentId, courseId]
    );
    await connection.execute(
      `UPDATE course_enrollments SET enrollment_status = 'completed', completed_at = COALESCE(completed_at, UTC_TIMESTAMP())
        WHERE student_id = ? AND course_id = ?`,
      [studentId, courseId]
    );
    const certificateCode = crypto.randomBytes(16).toString('hex').toUpperCase();
    await connection.execute(
      `INSERT INTO lms_certificates (student_id, course_id, certificate_code)
        VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE certificate_code = certificate_code`,
      [studentId, courseId, certificateCode]
    );
    await connection.execute(
      `INSERT INTO lms_notifications (student_id, course_id, title, body, kind, target)
        SELECT ?, ?, 'Course certificate available', c.title, 'certificate', 'certificates'
        FROM courses c WHERE c.id = ? AND NOT EXISTS (
          SELECT 1 FROM lms_notifications n WHERE n.student_id = ? AND n.course_id = ? AND n.kind = 'certificate'
        )`,
      [studentId, courseId, courseId, studentId, courseId]
    );
  } else {
    await connection.execute(
      `DELETE FROM course_completions WHERE student_id = ? AND course_id = ?`,
      [studentId, courseId]
    );
    await connection.execute(
      `UPDATE course_enrollments SET enrollment_status = 'active', completed_at = NULL
        WHERE student_id = ? AND course_id = ?`,
      [studentId, courseId]
    );
  }
  return { total, completed, percentage };
}

router.get('/courses', studentOnly, async (request, response, next) => {
  try {
    const pool = getConnectionPool();
    const [rows] = await pool.execute(
      `SELECT c.id, c.slug, c.title, c.level, c.duration, c.mode, c.fee, c.discounted_fee,
        c.short_description, c.description, c.image_url, c.trainer_name,
        cat.name AS category, c.status, c.is_visible,
        e.id AS enrollment_id, e.enrollment_status, e.enrollment_source, e.enrolled_at, e.completed_at,
        (SELECT COUNT(*) FROM course_modules m JOIN course_lessons l ON l.module_id = m.id
          WHERE m.course_id = c.id AND m.is_published = 1 AND l.is_published = 1) AS total_lessons,
        (SELECT COUNT(*) FROM lesson_progress lp
          JOIN course_lessons l ON l.id = lp.lesson_id
          JOIN course_modules m ON m.id = l.module_id
          WHERE lp.student_id = ? AND lp.course_id = c.id AND m.is_published = 1 AND l.is_published = 1) AS completed_lessons
        FROM courses c
        JOIN course_categories cat ON cat.id = c.category_id
        LEFT JOIN course_enrollments e ON e.course_id = c.id AND e.student_id = ? AND e.enrollment_status <> 'cancelled'
        WHERE c.status = 'published' AND c.is_visible = 1
          AND cat.status = 'published' AND cat.is_visible = 1
        ORDER BY c.sort_order, c.id`,
      [request.authUser.id, request.authUser.id]
    );
    response.json({
      items: rows.map(row => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        category: row.category,
        level: row.level,
        duration: row.duration,
        mode: typeof row.mode === 'string' ? JSON.parse(row.mode || '[]') : (row.mode || []),
        fee: row.fee,
        discountedFee: row.discounted_fee,
        shortDescription: row.short_description,
        description: row.description,
        imageUrl: row.image_url,
        trainerName: row.trainer_name,
        enrolled: Boolean(row.enrollment_id),
        enrollmentStatus: row.enrollment_status,
        enrollmentSource: row.enrollment_source || 'normal',
        enrolledAt: row.enrolled_at,
        completedAt: row.completed_at,
        totalLessons: Number(row.total_lessons),
        completedLessons: Number(row.completed_lessons),
        progress: row.total_lessons ? Math.round((Number(row.completed_lessons) / Number(row.total_lessons)) * 100) : 0
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.post('/enrollments', studentOnly, requireCsrf, async (request, response, next) => {
  const courseId = request.body && request.body.courseId;
  if (!validId(courseId)) return response.status(400).json({ status: 'error', message: 'A valid course ID is required.' });
  const connection = await getConnectionPool().getConnection();
  try {
    await connection.beginTransaction();
    const [courses] = await connection.execute(
      `SELECT c.id, c.title, c.fee, c.discounted_fee FROM courses c
        JOIN course_categories cat ON cat.id = c.category_id
        WHERE c.id = ? AND c.status = 'published' AND c.is_visible = 1
          AND cat.status = 'published' AND cat.is_visible = 1 LIMIT 1`,
      [courseId]
    );
    if (!courses[0]) {
      await connection.rollback();
      return response.status(404).json({ status: 'error', message: 'Course is unavailable.' });
    }
    const feeText = `${courses[0].fee || ''} ${courses[0].discounted_fee || ''}`.trim().toLowerCase();
    const isFree = !feeText || /^(free|₹?\s*0(?:\.00)?|0)$/i.test(feeText);
    if (!isFree) {
      await connection.rollback();
      return response.status(402).json({
        status: 'error',
        message: 'This is a paid course. Payment authorization is required before enrollment.'
      });
    }
    const [existing] = await connection.execute(
      `SELECT id, enrollment_status FROM course_enrollments
        WHERE student_id = ? AND course_id = ? LIMIT 1`,
      [request.authUser.id, courseId]
    );
    if (existing[0] && existing[0].enrollment_status !== 'cancelled') {
      await connection.rollback();
      return response.status(409).json({ status: 'error', message: 'You are already enrolled in this course.' });
    }
    if (existing[0]) {
      await connection.execute(
        `UPDATE course_enrollments SET enrollment_status = 'active', completed_at = NULL, updated_at = UTC_TIMESTAMP()
          WHERE id = ?`,
        [existing[0].id]
      );
    } else {
      await connection.execute(
        `INSERT INTO course_enrollments (student_id, course_id, enrollment_status)
          VALUES (?, ?, 'active')`,
        [request.authUser.id, courseId]
      );
    }
    await connection.execute(
      `INSERT INTO lms_notifications (student_id, course_id, title, body, kind, target)
        VALUES (?, ?, 'Course enrollment confirmed', ?, 'enrollment', 'courses')`,
      [request.authUser.id, courseId, courses[0].title]
    );
    await connection.commit();
    response.status(201).json({ status: 'ok', message: `Enrolled in ${courses[0].title}.`, courseId: Number(courseId) });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.get('/dashboard', studentOnly, async (request, response, next) => {
  try {
    const pool = getConnectionPool();
    const [rows] = await pool.execute(
      `SELECT c.id, c.slug, c.title, c.image_url, c.duration, e.enrollment_status, e.enrollment_source, e.enrolled_at, e.completed_at,
        (SELECT COUNT(*) FROM course_modules m JOIN course_lessons l ON l.module_id = m.id
          WHERE m.course_id = c.id AND m.is_published = 1 AND l.is_published = 1) AS total_lessons,
        (SELECT COUNT(*) FROM lesson_progress lp
          JOIN course_lessons l ON l.id = lp.lesson_id
          JOIN course_modules m ON m.id = l.module_id
          WHERE lp.student_id = ? AND lp.course_id = c.id AND m.is_published = 1 AND l.is_published = 1) AS completed_lessons
        FROM course_enrollments e
        JOIN courses c ON c.id = e.course_id
        JOIN course_categories cat ON cat.id = c.category_id
        WHERE e.student_id = ? AND e.enrollment_status <> 'cancelled'
          AND c.status = 'published' AND c.is_visible = 1
          AND cat.status = 'published' AND cat.is_visible = 1
        ORDER BY e.updated_at DESC, c.sort_order, c.id`,
      [request.authUser.id, request.authUser.id]
    );
    const courses = rows.map(row => {
      const total = Number(row.total_lessons);
      const completed = Number(row.completed_lessons);
      const progress = total ? Math.round((completed / total) * 100) : 0;
      return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        imageUrl: row.image_url,
        duration: row.duration,
        status: row.enrollment_status,
        enrollmentSource: row.enrollment_source || 'normal',
        enrolledAt: row.enrolled_at,
        completedAt: row.completed_at,
        progress,
        completedLessons: completed,
        totalLessons: total
      };
    });
    response.json({
      summary: {
        totalEnrolled: courses.length,
        inProgress: courses.filter(course => course.status === 'active' && course.progress > 0 && course.progress < 100).length,
        completedCourses: courses.filter(course => course.status === 'completed' || course.progress === 100).length,
        notStarted: courses.filter(course => course.progress === 0).length
      },
      courses
    });
  } catch (error) {
    next(error);
  }
});

router.get('/courses/:courseId', studentOnly, async (request, response, next) => {
  if (!validId(request.params.courseId)) return response.status(400).json({ status: 'error', message: 'A valid course ID is required.' });
  try {
    const courseId = Number(request.params.courseId);
    const course = await requireEnrolledCourse(request, courseId);
    if (!course) return response.status(403).json({ status: 'error', message: 'Enroll in this course to access its lessons.' });
    if (course.status !== 'published' || !course.is_visible) return response.status(404).json({ status: 'error', message: 'Course is unavailable.' });
    const pool = getConnectionPool();
    const [modules] = await pool.execute(
      `SELECT id, title, description, sort_order
        FROM course_modules WHERE course_id = ? AND is_published = 1
        ORDER BY sort_order, id`,
      [courseId]
    );
    const [lessons] = await pool.execute(
      `SELECT l.id, l.module_id, l.title, l.description, l.video_url, l.resource_url,
        l.resource_name, l.additional_resources, l.sort_order
        FROM course_lessons l
        JOIN course_modules m ON m.id = l.module_id
        WHERE m.course_id = ? AND m.is_published = 1 AND l.is_published = 1
        ORDER BY m.sort_order, m.id, l.sort_order, l.id`,
      [courseId]
    );
    const [completedRows] = await pool.execute(
      'SELECT lesson_id FROM lesson_progress WHERE student_id = ? AND course_id = ?',
      [request.authUser.id, courseId]
    );
    const completed = new Set(completedRows.map(row => String(row.lesson_id)));
    const flattened = [];
    const moduleItems = modules.map(module => {
      const moduleLessons = lessons.filter(lesson => lesson.module_id === module.id).map(lesson => {
        const item = {
          id: lesson.id,
          title: lesson.title,
          description: lesson.description,
          videoUrl: lesson.video_url,
          resourceUrl: lesson.resource_url,
          resourceName: lesson.resource_name,
          additionalResources: parseResources(lesson.additional_resources),
          sortOrder: lesson.sort_order,
          completed: completed.has(String(lesson.id))
        };
        flattened.push(item);
        return item;
      });
      return { id: module.id, title: module.title, description: module.description, sortOrder: module.sort_order, lessons: moduleLessons };
    });
    const continueLesson = flattened.find(lesson => !lesson.completed) || flattened[0] || null;
    const progress = flattened.length ? Math.round((flattened.filter(lesson => lesson.completed).length / flattened.length) * 100) : 0;
    response.json({
      course: { id: course.id, slug: course.slug, title: course.title, level: course.level, duration: course.duration, imageUrl: course.image_url },
      modules: moduleItems,
      progress,
      completedLessons: flattened.filter(lesson => lesson.completed).length,
      totalLessons: flattened.length,
      continueLessonId: continueLesson ? continueLesson.id : null
    });
  } catch (error) {
    next(error);
  }
});

router.post('/courses/:courseId/lessons/:lessonId/complete', studentOnly, requireCsrf, async (request, response, next) => {
  if (!validId(request.params.courseId) || !validId(request.params.lessonId)) {
    return response.status(400).json({ status: 'error', message: 'Valid course and lesson IDs are required.' });
  }
  const courseId = Number(request.params.courseId);
  const lessonId = Number(request.params.lessonId);
  const connection = await getConnectionPool().getConnection();
  try {
    await connection.beginTransaction();
    const course = await requireEnrolledCourse(request, courseId);
    if (!course) {
      await connection.rollback();
      return response.status(403).json({ status: 'error', message: 'Enroll in this course before updating progress.' });
    }
    const [lessonRows] = await connection.execute(
      `SELECT l.id FROM course_lessons l
        JOIN course_modules m ON m.id = l.module_id
        WHERE l.id = ? AND m.course_id = ? AND m.is_published = 1 AND l.is_published = 1
        LIMIT 1`,
      [lessonId, courseId]
    );
    if (!lessonRows[0]) {
      await connection.rollback();
      return response.status(404).json({ status: 'error', message: 'Lesson is unavailable.' });
    }
    await connection.execute(
      `INSERT INTO lesson_progress (student_id, course_id, lesson_id) VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE completed_at = completed_at`,
      [request.authUser.id, courseId, lessonId]
    );
    const progress = await recalculateProgress(connection, request.authUser.id, courseId);
    await connection.commit();
    response.json({ status: 'ok', ...progress, courseCompleted: progress.percentage === 100 });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.get('/courses/:courseId/progress', studentOnly, async (request, response, next) => {
  if (!validId(request.params.courseId)) return response.status(400).json({ status: 'error', message: 'A valid course ID is required.' });
  try {
    const pool = getConnectionPool();
    const courseId = Number(request.params.courseId);
    if (!await requireEnrolledCourse(request, courseId)) {
      return response.status(403).json({ status: 'error', message: 'Enroll in this course to view progress.' });
    }
    const [[totalRow]] = await pool.execute(
      `SELECT COUNT(*) AS total FROM course_lessons l JOIN course_modules m ON m.id = l.module_id
        WHERE m.course_id = ? AND m.is_published = 1 AND l.is_published = 1`,
      [courseId]
    );
    const [[completeRow]] = await pool.execute(
      `SELECT COUNT(*) AS completed FROM lesson_progress lp
        JOIN course_lessons l ON l.id = lp.lesson_id
        JOIN course_modules m ON m.id = l.module_id
        WHERE lp.student_id = ? AND lp.course_id = ? AND m.is_published = 1 AND l.is_published = 1`,
      [request.authUser.id, courseId]
    );
    const total = Number(totalRow.total);
    const completed = Number(completeRow.completed);
    response.json({ totalLessons: total, completedLessons: completed, percentage: total ? Math.round((completed / total) * 100) : 0 });
  } catch (error) {
    next(error);
  }
});

router.post('/admin/test-enrollments', adminOnly, courseManagerOnly, requireCsrf, async (request, response, next) => {
  if (!isAdminDemoEnrollmentEnabled()) {
    return response.status(403).json({
      status: 'error',
      message: 'Admin demo enrollment is disabled.'
    });
  }
  const studentId = request.body && request.body.studentId;
  const courseId = request.body && request.body.courseId;
  const reason = request.body && typeof request.body.reason === 'string'
    ? request.body.reason.trim()
    : '';
  if (!validId(studentId) || !validId(courseId)) {
    return response.status(400).json({ status: 'error', message: 'Valid student and course IDs are required.' });
  }
  if (reason.length < 8 || reason.length > 255) {
    return response.status(400).json({ status: 'error', message: 'A demo enrollment reason between 8 and 255 characters is required.' });
  }
  const connection = await getConnectionPool().getConnection();
  try {
    await connection.beginTransaction();
    const [students] = await connection.execute(
      'SELECT id FROM students WHERE id = ? AND is_active = 1 AND is_verified = 1 LIMIT 1',
      [studentId]
    );
    if (!students[0]) {
      await connection.rollback();
      return response.status(404).json({ status: 'error', message: 'Active verified student not found.' });
    }
    const [courses] = await connection.execute(
      `SELECT c.id, c.title FROM courses c
        JOIN course_categories cat ON cat.id = c.category_id
        WHERE c.id = ? AND c.status = 'published' AND c.is_visible = 1
          AND cat.status = 'published' AND cat.is_visible = 1 LIMIT 1`,
      [courseId]
    );
    if (!courses[0]) {
      await connection.rollback();
      return response.status(404).json({ status: 'error', message: 'Published course not found.' });
    }
    const [existing] = await connection.execute(
      `SELECT id, enrollment_status, enrollment_source FROM course_enrollments
        WHERE student_id = ? AND course_id = ? LIMIT 1`,
      [studentId, courseId]
    );
    if (existing[0]) {
      await connection.rollback();
      return response.status(409).json({ status: 'error', message: 'This student is already enrolled in the course.' });
    }
    await connection.execute(
      `INSERT INTO course_enrollments
        (student_id, course_id, enrollment_status, enrollment_source, test_reason, test_granted_by_admin_id)
        VALUES (?, ?, 'active', 'test', ?, ?)`,
      [studentId, courseId, reason, request.authUser.id]
    );
    await connection.execute(
      `INSERT INTO lms_notifications (student_id, course_id, title, body, kind, target)
        VALUES (?, ?, 'Course enrollment confirmed', ?, 'enrollment', 'courses')`,
      [studentId, courseId, courses[0].title]
    );
    await connection.commit();
    response.status(201).json({
      status: 'ok',
      message: 'Admin-authorized demo enrollment created. No payment or payment transaction was created.',
      studentId: Number(studentId),
      courseId: Number(courseId),
      enrollmentSource: 'test'
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.post('/admin/modules', adminOnly, requireCsrf, async (request, response, next) => {
  const courseId = request.body && request.body.courseId;
  if (!validId(courseId)) return response.status(400).json({ status: 'error', message: 'A valid course ID is required.' });
  const connection = await getConnectionPool().getConnection();
  try {
    const title = text(request.body.title, 160, true);
    const description = text(request.body.description, 5000);
    const sortOrder = Number.isSafeInteger(Number(request.body.sortOrder)) ? Math.max(0, Number(request.body.sortOrder)) : 0;
    const published = booleanValue(request.body.isPublished === undefined ? 1 : request.body.isPublished);
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO course_modules (course_id, title, description, sort_order, is_published) VALUES (?, ?, ?, ?, ?)`,
      [courseId, title, description, sortOrder, published]
    );
    await logCurriculumActivity(connection, request, 'module.created', 'module', result.insertId, { courseId: Number(courseId), published: Boolean(published), sortOrder });
    await connection.commit();
    response.status(201).json({ status: 'ok', id: result.insertId });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally { connection.release(); }
});

router.put('/admin/modules/:id', adminOnly, requireCsrf, async (request, response, next) => {
  if (!validId(request.params.id)) return response.status(400).json({ status: 'error', message: 'A valid module ID is required.' });
  const connection = await getConnectionPool().getConnection();
  try {
    const title = text(request.body.title, 160, true);
    const description = text(request.body.description, 5000);
    const sortOrder = Number.isSafeInteger(Number(request.body.sortOrder)) ? Math.max(0, Number(request.body.sortOrder)) : 0;
    const published = booleanValue(request.body.isPublished === undefined ? 1 : request.body.isPublished);
    await connection.beginTransaction();
    const [[current]] = await connection.execute('SELECT course_id,is_published FROM course_modules WHERE id=? FOR UPDATE', [request.params.id]);
    if (!current) { await connection.rollback(); return response.status(404).json({ status: 'error', message: 'Module not found.' }); }
    await connection.execute(
      `UPDATE course_modules SET title = ?, description = ?, sort_order = ?, is_published = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?`,
      [title, description, sortOrder, published, request.params.id]
    );
    const action = Boolean(current.is_published) !== Boolean(published) ? (published ? 'module.published' : 'module.unpublished') : 'module.updated';
    await logCurriculumActivity(connection, request, action, 'module', Number(request.params.id), { courseId: Number(current.course_id), published: Boolean(published), sortOrder });
    await connection.commit();
    response.json({ status: 'ok' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally { connection.release(); }
});

router.delete('/admin/modules/:id', adminOnly, requireCsrf, async (request, response, next) => {
  if (!validId(request.params.id)) return response.status(400).json({ status: 'error', message: 'A valid module ID is required.' });
  const connection = await getConnectionPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[current]] = await connection.execute('SELECT course_id FROM course_modules WHERE id=? FOR UPDATE', [request.params.id]);
    if (!current) { await connection.rollback(); return response.status(404).json({ status: 'error', message: 'Module not found.' }); }
    const [[lessons]] = await connection.execute('SELECT COUNT(*) total FROM course_lessons WHERE module_id=?', [request.params.id]);
    await connection.execute('DELETE FROM course_modules WHERE id = ?', [request.params.id]);
    await logCurriculumActivity(connection, request, 'module.deleted', 'module', Number(request.params.id), { courseId: Number(current.course_id), lessonCount: Number(lessons.total) });
    await connection.commit();
    response.json({ status: 'ok' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally { connection.release(); }
});

async function validateLessonPayload(body) {
  const moduleId = body && body.moduleId;
  if (!validId(moduleId)) throw Object.assign(new Error('A valid module ID is required.'), { statusCode: 400 });
  const title = text(body.title, 180, true);
  const description = text(body.description, 10000);
  const videoUrl = text(body.videoUrl, 2048);
  const resourceUrl = text(body.resourceUrl, 2048);
  const resourceName = text(body.resourceName, 180);
  if (videoUrl && !/^https?:\/\//i.test(videoUrl) && !/^\/uploads\//i.test(videoUrl)) {
    throw Object.assign(new Error('Video URL must be HTTP(S) or a local secure upload URL.'), { statusCode: 400 });
  }
  if (resourceUrl && !/^https?:\/\//i.test(resourceUrl) && !/^\/uploads\//i.test(resourceUrl)
    && !/^\/api\/lms\/materials\/\d+$/.test(resourceUrl)) {
    throw Object.assign(new Error('Resource URL must be HTTP(S) or a local secure upload URL.'), { statusCode: 400 });
  }
  const resources = Array.isArray(body.additionalResources) ? body.additionalResources.slice(0, 20).map(resource => ({
    name: text(resource.name, 180),
    url: text(resource.url, 2048)
  })) : [];
  for (const resource of resources) {
    if (!resource.name || !/^https?:\/\//i.test(resource.url)) {
      throw Object.assign(new Error('Additional resources require a name and HTTP(S) URL.'), { statusCode: 400 });
    }
  }
  const sortOrder = Number.isSafeInteger(Number(body.sortOrder)) ? Math.max(0, Number(body.sortOrder)) : 0;
  const published = booleanValue(body.isPublished === undefined ? 1 : body.isPublished);
  return { moduleId, title, description, videoUrl, resourceUrl, resourceName, resources, sortOrder, published };
}

router.post('/admin/materials', adminOnly, requireCsrf,
  multipartUpload({ fieldName: 'file', textFieldName: null, maxBytes: 10 * 1024 * 1024 }),
  async (request, response, next) => {
    if (!request.upload || !['.pdf', '.txt'].includes(request.upload.extension)) {
      return response.status(400).json({ status: 'error', message: 'Upload a PDF or TXT learning material.' });
    }
    let storedName;
    let connection;
    let transactionStarted = false;
    try {
      connection = await getConnectionPool().getConnection();
      storedName = await storePrivateUpload(request.upload, 'media');
      await connection.beginTransaction();
      transactionStarted = true;
      const [result] = await connection.execute(
        `INSERT INTO academy_media
          (original_name,stored_name,mime_type,file_size,category,is_private,uploaded_by)
          VALUES(?,?,?,?, 'document',1,?)`,
        [request.upload.originalName, storedName, request.upload.mimeType, request.upload.buffer.length, request.authUser.id]
      );
      await logCurriculumActivity(connection, request, 'material.uploaded', 'media', result.insertId, {
        extension: request.upload.extension,
        fileSize: request.upload.buffer.length
      });
      await connection.commit();
      transactionStarted = false;
      response.status(201).json({
        status: 'ok',
        id: result.insertId,
        name: request.upload.originalName,
        url: `/api/lms/materials/${result.insertId}`
      });
    } catch (error) {
      if (transactionStarted) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          console.error('Could not roll back a learning material upload.', { code: rollbackError.code || 'unknown' });
        }
      }
      if (storedName) {
        try {
          await removePrivateUpload(storedName, 'media');
        } catch (cleanupError) {
          console.error('Could not remove an unregistered learning material.', { code: cleanupError.code || 'unknown' });
        }
      }
      next(error);
    } finally { connection?.release(); }
  });

router.post('/admin/lessons', adminOnly, requireCsrf, async (request, response, next) => {
  const connection = await getConnectionPool().getConnection();
  try {
    const lesson = await validateLessonPayload(request.body);
    await connection.beginTransaction();
    const [[module]] = await connection.execute('SELECT course_id FROM course_modules WHERE id=? FOR UPDATE', [lesson.moduleId]);
    if (!module) { await connection.rollback(); return response.status(404).json({ status: 'error', message: 'Module not found.' }); }
    const [result] = await connection.execute(
      `INSERT INTO course_lessons
        (module_id, title, description, video_url, resource_url, resource_name, additional_resources, sort_order, is_published)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [lesson.moduleId, lesson.title, lesson.description, lesson.videoUrl, lesson.resourceUrl, lesson.resourceName,
        JSON.stringify(lesson.resources), lesson.sortOrder, lesson.published]
    );
    await logCurriculumActivity(connection, request, 'lesson.created', 'lesson', result.insertId, { courseId: Number(module.course_id), moduleId: Number(lesson.moduleId), published: Boolean(lesson.published), sortOrder: lesson.sortOrder });
    await connection.commit();
    response.status(201).json({ status: 'ok', id: result.insertId });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally { connection.release(); }
});

router.put('/admin/lessons/:id', adminOnly, requireCsrf, async (request, response, next) => {
  if (!validId(request.params.id)) return response.status(400).json({ status: 'error', message: 'A valid lesson ID is required.' });
  const connection = await getConnectionPool().getConnection();
  try {
    const lesson = await validateLessonPayload(request.body);
    await connection.beginTransaction();
    const [[current]] = await connection.execute(`SELECT l.module_id,l.is_published,m.course_id FROM course_lessons l
      JOIN course_modules m ON m.id=l.module_id WHERE l.id=? FOR UPDATE`, [request.params.id]);
    if (!current) { await connection.rollback(); return response.status(404).json({ status: 'error', message: 'Lesson not found.' }); }
    const [[targetModule]] = await connection.execute('SELECT course_id FROM course_modules WHERE id=?', [lesson.moduleId]);
    if (!targetModule) { await connection.rollback(); return response.status(400).json({ status: 'error', message: 'Choose an existing module.' }); }
    await connection.execute(
      `UPDATE course_lessons SET module_id = ?, title = ?, description = ?, video_url = ?, resource_url = ?,
        resource_name = ?, additional_resources = ?, sort_order = ?, is_published = ?, updated_at = UTC_TIMESTAMP()
        WHERE id = ?`,
      [lesson.moduleId, lesson.title, lesson.description, lesson.videoUrl, lesson.resourceUrl, lesson.resourceName,
        JSON.stringify(lesson.resources), lesson.sortOrder, lesson.published, request.params.id]
    );
    const action = Boolean(current.is_published) !== Boolean(lesson.published) ? (lesson.published ? 'lesson.published' : 'lesson.unpublished') : 'lesson.updated';
    await logCurriculumActivity(connection, request, action, 'lesson', Number(request.params.id), { courseId: Number(targetModule.course_id), moduleId: Number(lesson.moduleId), previousModuleId: Number(current.module_id), published: Boolean(lesson.published), sortOrder: lesson.sortOrder });
    await connection.commit();
    response.json({ status: 'ok' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally { connection.release(); }
});

router.delete('/admin/lessons/:id', adminOnly, requireCsrf, async (request, response, next) => {
  if (!validId(request.params.id)) return response.status(400).json({ status: 'error', message: 'A valid lesson ID is required.' });
  const connection = await getConnectionPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[current]] = await connection.execute(`SELECT l.module_id,m.course_id FROM course_lessons l
      JOIN course_modules m ON m.id=l.module_id WHERE l.id=? FOR UPDATE`, [request.params.id]);
    if (!current) { await connection.rollback(); return response.status(404).json({ status: 'error', message: 'Lesson not found.' }); }
    await connection.execute('DELETE FROM course_lessons WHERE id = ?', [request.params.id]);
    await logCurriculumActivity(connection, request, 'lesson.deleted', 'lesson', Number(request.params.id), { courseId: Number(current.course_id), moduleId: Number(current.module_id) });
    await connection.commit();
    response.json({ status: 'ok' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally { connection.release(); }
});

router.get('/admin/courses/:courseId/content', adminOnly, async (request, response, next) => {
  if (!validId(request.params.courseId)) return response.status(400).json({ status: 'error', message: 'A valid course ID is required.' });
  try {
    const pool = getConnectionPool();
    const [modules] = await pool.execute(
      `SELECT id, title, description, sort_order, is_published FROM course_modules
        WHERE course_id = ? ORDER BY sort_order, id`,
      [request.params.courseId]
    );
    const [lessons] = await pool.execute(
      `SELECT l.id, l.module_id, l.title, l.description, l.video_url, l.resource_url, l.resource_name,
        l.additional_resources, l.sort_order, l.is_published
        FROM course_lessons l JOIN course_modules m ON m.id = l.module_id
        WHERE m.course_id = ? ORDER BY m.sort_order, m.id, l.sort_order, l.id`,
      [request.params.courseId]
    );
    response.json({ modules: modules.map(module => ({
      id: module.id,
      title: module.title,
      description: module.description,
      sortOrder: module.sort_order,
      isPublished: Boolean(module.is_published),
      lessons: lessons.filter(lesson => lesson.module_id === module.id).map(lesson => ({
        id: lesson.id,
        moduleId: lesson.module_id,
        title: lesson.title,
        description: lesson.description,
        videoUrl: lesson.video_url,
        resourceUrl: lesson.resource_url,
        resourceName: lesson.resource_name,
        additionalResources: parseResources(lesson.additional_resources),
        sortOrder: lesson.sort_order,
        isPublished: Boolean(lesson.is_published)
      }))
    })) });
  } catch (error) {
    next(error);
  }
});

router.get('/admin/students', adminOnly, async (_request, response, next) => {
  try {
    const [rows] = await getConnectionPool().execute(
      `SELECT s.id, s.name, s.email, s.phone, s.is_active, s.is_verified, s.created_at,
        (SELECT COUNT(*) FROM course_enrollments e
          WHERE e.student_id = s.id AND e.enrollment_status <> 'cancelled') AS enrollment_count
        FROM students s
        ORDER BY s.id DESC`
    );
    response.json({
      items: rows.map(row => ({
        id: Number(row.id),
        name: row.name,
        email: row.email,
        phone: row.phone,
        isActive: Boolean(row.is_active),
        isVerified: Boolean(row.is_verified),
        createdAt: row.created_at,
        enrollmentCount: Number(row.enrollment_count)
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.get('/admin/enrollments', adminOnly, async (_request, response, next) => {
  try {
    const [rows] = await getConnectionPool().execute(
      `SELECT e.id, e.student_id, s.name AS student_name, s.email AS student_email,
        e.course_id, c.title AS course_title, e.enrollment_status, e.enrollment_source, e.test_reason,
        e.test_granted_by_admin_id, e.enrolled_at, e.completed_at,
        (SELECT COUNT(*) FROM course_lessons l JOIN course_modules m ON m.id = l.module_id
          WHERE m.course_id = e.course_id AND m.is_published = 1 AND l.is_published = 1) AS total_lessons,
        (SELECT COUNT(*) FROM lesson_progress lp
          JOIN course_lessons l ON l.id = lp.lesson_id
          JOIN course_modules m ON m.id = l.module_id
          WHERE lp.student_id = e.student_id AND lp.course_id = e.course_id
            AND m.is_published = 1 AND l.is_published = 1) AS completed_lessons
        FROM course_enrollments e
        JOIN students s ON s.id = e.student_id
        JOIN courses c ON c.id = e.course_id
        WHERE e.enrollment_status <> 'cancelled'
        ORDER BY e.enrolled_at DESC`
    );
    response.json({ items: rows.map(row => ({
      id: row.id,
      studentId: row.student_id,
      studentName: row.student_name,
      studentEmail: row.student_email,
      courseId: row.course_id,
      courseTitle: row.course_title,
      status: row.enrollment_status,
      enrollmentSource: row.enrollment_source || 'normal',
      testReason: row.test_reason,
      enrolledAt: row.enrolled_at,
      completedAt: row.completed_at,
      totalLessons: Number(row.total_lessons),
      completedLessons: Number(row.completed_lessons),
      progress: row.total_lessons ? Math.round((Number(row.completed_lessons) / Number(row.total_lessons)) * 100) : 0
    })) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
