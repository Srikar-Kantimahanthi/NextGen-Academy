const express = require('express');
const { getConnectionPool } = require('../config/database');
const { requireRole } = require('../middleware/auth');
const { requireCsrf } = require('../middleware/csrf');
const { CmsValidationError, validateCmsPayload } = require('../services/cms.validation');
const { recordAdminActivity } = require('../services/admin-activity');

const router = express.Router();
const adminOnly = requireRole('admin');
async function cmsPermission(request, response, next) {
  try {
    if (request.authUser.role === 'super_admin') return next();
    const [grants] = await getConnectionPool().execute(
      "SELECT 1 FROM admin_permissions WHERE admin_id=? AND permission_key='cms.manage' LIMIT 1",
      [request.authUser.id]
    );
    if (!grants.length) return response.status(403).json({ status: 'error', message: 'This administrator cannot manage website content.' });
    next();
  } catch (error) { next(error); }
}
const resources = new Set(['pages', 'sections', 'banners', 'categories', 'courses']);
const definitions = {
  pages: {
    table: 'website_pages',
    columns: ['slug', 'title', 'description', 'meta_title', 'meta_description', 'status', 'is_visible', 'sort_order'],
    listSql: 'SELECT id, slug, title, description, meta_title, meta_description, status, is_visible, sort_order, created_at, updated_at FROM website_pages ORDER BY sort_order, id'
  },
  sections: {
    table: 'website_sections',
    columns: ['page_id', 'heading', 'body', 'image_url', 'link_text', 'link_url', 'status', 'is_visible', 'sort_order'],
    listSql: `SELECT s.id, s.page_id, p.title AS page_title, p.slug AS page_slug, s.heading, s.body, s.image_url, s.link_text, s.link_url, s.status, s.is_visible, s.sort_order, s.created_at, s.updated_at
      FROM website_sections s JOIN website_pages p ON p.id = s.page_id ORDER BY s.sort_order, s.id`
  },
  banners: {
    table: 'homepage_banners',
    columns: ['title', 'subtitle', 'image_url', 'link_text', 'link_url', 'status', 'is_visible', 'sort_order'],
    listSql: 'SELECT id, title, subtitle, image_url, link_text, link_url, status, is_visible, sort_order, created_at, updated_at FROM homepage_banners ORDER BY sort_order, id'
  },
  categories: {
    table: 'course_categories',
    columns: ['slug', 'name', 'description', 'status', 'is_visible', 'sort_order'],
    listSql: `SELECT c.id, c.slug, c.name, c.description, c.status, c.is_visible, c.sort_order, c.created_at, c.updated_at,
      (SELECT COUNT(*) FROM courses co WHERE co.category_id = c.id) AS course_count
      FROM course_categories c ORDER BY c.sort_order, c.id`
  },
  courses: {
    table: 'courses',
    columns: ['category_id', 'slug', 'title', 'level', 'duration', 'mode', 'fee', 'discounted_fee', 'short_description', 'description', 'image_url', 'trainer_id', 'trainer_name', 'prerequisites', 'learning_outcomes', 'syllabus', 'faqs', 'is_featured', 'status', 'is_visible', 'sort_order'],
    listSql: `SELECT c.id, c.category_id, cat.name AS category, c.slug, c.title, c.level, c.duration, c.mode, c.fee, c.discounted_fee,
      c.short_description, c.description, c.image_url, c.trainer_id, COALESCE(t.name,c.trainer_name) AS trainer_name, c.prerequisites, c.learning_outcomes, c.syllabus, c.faqs,
      c.is_featured, c.status, c.is_visible, c.sort_order, c.created_at, c.updated_at,
      (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id=c.id AND e.enrollment_status IN ('active','completed')) AS enrollment_count,
      (SELECT COALESCE(ROUND(AVG(
        (SELECT COUNT(*) FROM lesson_progress lp JOIN course_lessons l ON l.id=lp.lesson_id JOIN course_modules m ON m.id=l.module_id
          WHERE lp.student_id=e.student_id AND lp.course_id=c.id AND m.course_id=c.id AND m.is_published=1 AND l.is_published=1) * 100 /
        NULLIF((SELECT COUNT(*) FROM course_lessons l JOIN course_modules m ON m.id=l.module_id
          WHERE m.course_id=c.id AND m.is_published=1 AND l.is_published=1),0)
      ),0),0) FROM course_enrollments e WHERE e.course_id=c.id AND e.enrollment_status IN ('active','completed')) AS average_progress
      FROM courses c JOIN course_categories cat ON cat.id = c.category_id LEFT JOIN academy_trainers t ON t.id=c.trainer_id ORDER BY c.sort_order, c.id`
  }
};

async function logCmsActivity(request, action, kind, id, connection = getConnectionPool(), metadata = {}) {
  await recordAdminActivity(connection, request.authUser.id, action, kind, id, metadata);
}

router.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

function parseJson(value, fallback = []) {
  if (Array.isArray(value) || (value && typeof value === 'object')) return value;
  if (typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function publicCourse(row) {
  return {
    id: row.slug,
    slug: row.slug,
    title: row.title,
    category: row.category,
    level: row.level,
    duration: row.duration,
    mode: parseJson(row.mode),
    fee: row.fee,
    discountedFee: row.discounted_fee,
    short: row.short_description,
    overview: row.description,
    image: row.image_url,
    trainer: row.trainer_name,
    prerequisites: row.prerequisites,
    outcomes: parseJson(row.learning_outcomes),
    modules: parseJson(row.syllabus),
    faqs: parseJson(row.faqs),
    featured: Boolean(row.is_featured)
  };
}

function publicSection(row) {
  return {
    id: row.id,
    heading: row.heading,
    body: row.body,
    imageUrl: row.image_url,
    linkText: row.link_text,
    linkUrl: row.link_url,
    sortOrder: row.sort_order
  };
}

function validId(value) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function handleRouteError(response, error, next) {
  if (error instanceof CmsValidationError) {
    return response.status(400).json({
      status: 'error',
      message: 'Please correct the highlighted fields.',
      fieldErrors: error.errors
    });
  }
  if (error.code === 'ER_DUP_ENTRY') {
    return response.status(409).json({ status: 'error', message: 'A record with that name or slug already exists.' });
  }
  if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') {
    return response.status(409).json({ status: 'error', message: 'This category is still used by one or more courses.' });
  }
  if (error.code === 'ER_NO_REFERENCED_ROW_2') {
    return response.status(400).json({ status: 'error', message: 'Choose a valid related page or category.' });
  }
  return next(error);
}

async function getPublicSections(pageId) {
  const [rows] = await getConnectionPool().execute(
    `SELECT id, heading, body, image_url, link_text, link_url, sort_order
      FROM website_sections
      WHERE page_id = ? AND status = 'published' AND is_visible = 1
      ORDER BY sort_order, id`,
    [pageId]
  );
  return rows.map(publicSection);
}

router.get('/public/courses', async (_request, response, next) => {
  try {
    const [rows] = await getConnectionPool().execute(
      `SELECT c.slug, c.title, cat.name AS category, c.level, c.duration, c.mode, c.fee, c.discounted_fee,
        c.short_description, c.description, c.image_url, COALESCE(t.name,c.trainer_name) AS trainer_name, c.prerequisites,
        c.learning_outcomes, c.syllabus, c.faqs, c.is_featured
        FROM courses c
        JOIN course_categories cat ON cat.id = c.category_id LEFT JOIN academy_trainers t ON t.id=c.trainer_id
        WHERE c.status = 'published' AND c.is_visible = 1
          AND cat.status = 'published' AND cat.is_visible = 1
        ORDER BY c.sort_order, c.id`
    );
    response.json({ items: rows.map(publicCourse) });
  } catch (error) {
    next(error);
  }
});

router.get('/public/categories', async (_request, response, next) => {
  try {
    const [rows] = await getConnectionPool().execute(
      `SELECT slug, name, description
        FROM course_categories
        WHERE status = 'published' AND is_visible = 1
        ORDER BY sort_order, id`
    );
    response.json({ items: rows });
  } catch (error) {
    next(error);
  }
});

router.get('/public/pages', async (_request, response, next) => {
  try {
    const [rows] = await getConnectionPool().execute(
      `SELECT slug, title, meta_title, meta_description
        FROM website_pages
        WHERE status = 'published' AND is_visible = 1
        ORDER BY sort_order, id`
    );
    response.json({ items: rows });
  } catch (error) {
    next(error);
  }
});

router.get('/public/homepage', async (_request, response, next) => {
  try {
    const pool = getConnectionPool();
    const [[pageRows], [bannerRows]] = await Promise.all([
      pool.execute(`SELECT id, slug, title, description, meta_title, meta_description FROM website_pages WHERE slug = 'home' AND status = 'published' AND is_visible = 1 LIMIT 1`),
      pool.execute(`SELECT id, title, subtitle, image_url, link_text, link_url FROM homepage_banners WHERE status = 'published' AND is_visible = 1 ORDER BY sort_order, id`)
    ]);
    const page = pageRows[0] || null;
    response.json({
      page,
      banners: bannerRows.map(row => ({ id: row.id, title: row.title, subtitle: row.subtitle, imageUrl: row.image_url, linkText: row.link_text, linkUrl: row.link_url })),
      sections: page ? await getPublicSections(page.id) : []
    });
  } catch (error) {
    next(error);
  }
});

router.get('/public/pages/:slug', async (request, response, next) => {
  const slug = request.params.slug;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return response.json({ page: null, sections: [] });
  }
  try {
    const [rows] = await getConnectionPool().execute(
      `SELECT id, slug, title, description, meta_title, meta_description
        FROM website_pages
        WHERE slug = ? AND status = 'published' AND is_visible = 1
        LIMIT 1`,
      [slug]
    );
    const page = rows[0] || null;
    response.json(page
      ? { page: { slug: page.slug, title: page.title, description: page.description, metaTitle: page.meta_title, metaDescription: page.meta_description }, sections: await getPublicSections(page.id) }
      : { page: null, sections: [] });
  } catch (error) {
    next(error);
  }
});

router.get('/admin/:resource', adminOnly, cmsPermission, async (request, response, next) => {
  const definition = definitions[request.params.resource];
  if (!resources.has(request.params.resource)) return response.status(404).json({ status: 'error', message: 'CMS resource not found.' });
  try {
    const [items] = await getConnectionPool().execute(definition.listSql);
    response.json({ items });
  } catch (error) {
    next(error);
  }
});

router.post('/admin/:resource', adminOnly, cmsPermission, requireCsrf, async (request, response, next) => {
  const kind = request.params.resource;
  if (!resources.has(kind)) return response.status(404).json({ status: 'error', message: 'CMS resource not found.' });
  try {
    const definition = definitions[kind];
    const values = validateCmsPayload(kind, request.body);
    const columns = definition.columns;
      if (kind === 'courses') {
        const [[trainer]] = values.trainer_id == null ? [[null]] : await getConnectionPool().execute("SELECT id,name FROM academy_trainers WHERE id=? AND status<>'archived'", [values.trainer_id]);
        values.trainer_name = trainer?.name || '';
      }
      const params = columns.map(column => {
      const value = values[column];
      return ['mode', 'learning_outcomes', 'syllabus', 'faqs'].includes(column) ? JSON.stringify(value) : value;
    });
    if (kind === 'courses') {
      const connection = await getConnectionPool().getConnection();
      try {
        await connection.beginTransaction();
        const [insertResult] = await connection.execute(
          `INSERT INTO ${definition.table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, params
        );
        await logCmsActivity(request, 'course.created', kind, insertResult.insertId, connection, { publicationStatus: values.status, visible: Boolean(values.is_visible) });
        await connection.commit();
        return response.status(201).json({ status: 'ok', id: insertResult.insertId });
      } catch (error) {
        await connection.rollback();
        return handleRouteError(response, error, next);
      } finally { connection.release(); }
    }
    const [result] = await getConnectionPool().execute(
      `INSERT INTO ${definition.table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      params
    );
    await logCmsActivity(request, `${kind}.created`, kind, result.insertId);
    response.status(201).json({ status: 'ok', id: result.insertId });
  } catch (error) {
    handleRouteError(response, error, next);
  }
});

router.put('/admin/:resource/:id', adminOnly, cmsPermission, requireCsrf, async (request, response, next) => {
  const kind = request.params.resource;
  if (!resources.has(kind)) return response.status(404).json({ status: 'error', message: 'CMS resource not found.' });
  if (!validId(request.params.id)) return response.status(400).json({ status: 'error', message: 'A valid record ID is required.' });
  try {
    const definition = definitions[kind];
    const values = validateCmsPayload(kind, request.body);
    const columns = definition.columns;
      if (kind === 'courses') {
        const [[trainer]] = values.trainer_id == null ? [[null]] : await getConnectionPool().execute("SELECT id,name FROM academy_trainers WHERE id=? AND status<>'archived'", [values.trainer_id]);
        values.trainer_name = trainer?.name || '';
      }
      const params = columns.map(column => {
      const value = values[column];
      return ['mode', 'learning_outcomes', 'syllabus', 'faqs'].includes(column) ? JSON.stringify(value) : value;
    });
    if (kind === 'courses') {
      const connection = await getConnectionPool().getConnection();
      try {
        await connection.beginTransaction();
        const [[current]] = await connection.execute('SELECT status,is_visible,trainer_id,trainer_name FROM courses WHERE id=? FOR UPDATE', [Number(request.params.id)]);
        if (!current) { await connection.rollback(); return response.status(404).json({ status: 'error', message: 'CMS record not found.' }); }
        if (values.trainer_id == null && current.trainer_id == null) values.trainer_name = current.trainer_name;
        const [result] = await connection.execute(
          `UPDATE ${definition.table} SET ${columns.map(column => `${column} = ?`).join(', ')}, updated_at = UTC_TIMESTAMP() WHERE id = ?`,
          [...params, Number(request.params.id)]
        );
        const wasPublic = current.status === 'published' && Boolean(current.is_visible);
        const isPublic = values.status === 'published' && Boolean(values.is_visible);
        const action = !wasPublic && isPublic ? 'course.published' : wasPublic && !isPublic ? 'course.unpublished' : 'course.updated';
        await logCmsActivity(request, action, kind, Number(request.params.id), connection, { fields: columns });
        await connection.commit();
        return response.json({ status: 'ok' });
      } catch (error) {
        await connection.rollback();
        return handleRouteError(response, error, next);
      } finally { connection.release(); }
    }
    const [result] = await getConnectionPool().execute(
      `UPDATE ${definition.table} SET ${columns.map(column => `${column} = ?`).join(', ')}, updated_at = UTC_TIMESTAMP() WHERE id = ?`,
      [...params, Number(request.params.id)]
    );
    if (!result.affectedRows) return response.status(404).json({ status: 'error', message: 'CMS record not found.' });
    await logCmsActivity(request, `${kind}.updated`, kind, Number(request.params.id));
    response.json({ status: 'ok' });
  } catch (error) {
    handleRouteError(response, error, next);
  }
});

router.post('/admin/courses/:id/archive', adminOnly, cmsPermission, requireCsrf, async (request, response, next) => {
  if (!validId(request.params.id)) return response.status(400).json({ status: 'error', message: 'A valid record ID is required.' });
  const connection = await getConnectionPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[current]] = await connection.execute('SELECT id FROM courses WHERE id=? FOR UPDATE', [Number(request.params.id)]);
    if (!current) { await connection.rollback(); return response.status(404).json({ status: 'error', message: 'Course not found.' }); }
    await connection.execute(
      "UPDATE courses SET status='draft', is_visible=0, updated_at=UTC_TIMESTAMP() WHERE id=?",
      [Number(request.params.id)]
    );
    await logCmsActivity(request, 'course.archived', 'course', Number(request.params.id), connection);
    await connection.commit();
    response.json({ status: 'ok', message: 'Course archived; enrollment and progress records are preserved.' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally { connection.release(); }
});

router.delete('/admin/:resource/:id', adminOnly, cmsPermission, requireCsrf, async (request, response, next) => {
  const kind = request.params.resource;
  if (!resources.has(kind)) return response.status(404).json({ status: 'error', message: 'CMS resource not found.' });
  if (!validId(request.params.id)) return response.status(400).json({ status: 'error', message: 'A valid record ID is required.' });
  try {
    if (kind === 'courses') {
      const connection = await getConnectionPool().getConnection();
      try {
        await connection.beginTransaction();
        const [[usage]] = await connection.execute(
          `SELECT (SELECT COUNT(*) FROM course_enrollments WHERE course_id = ?) AS enrollments,
            (SELECT COUNT(*) FROM course_modules WHERE course_id = ?) AS modules`,
          [Number(request.params.id), Number(request.params.id)]
        );
        if (Number(usage.enrollments) || Number(usage.modules)) {
          await connection.rollback();
          return response.status(409).json({ status: 'error', message: 'This course has academic records. Archive it to preserve enrollment and learning history.' });
        }
        const [result] = await connection.execute('DELETE FROM courses WHERE id = ?', [Number(request.params.id)]);
        if (!result.affectedRows) { await connection.rollback(); return response.status(404).json({ status: 'error', message: 'CMS record not found.' }); }
        await logCmsActivity(request, 'course.deleted', kind, Number(request.params.id), connection);
        await connection.commit();
        return response.status(204).end();
      } catch (error) {
        await connection.rollback();
        return handleRouteError(response, error, next);
      } finally { connection.release(); }
    }
    const [result] = await getConnectionPool().execute(
      `DELETE FROM ${definitions[kind].table} WHERE id = ?`,
      [Number(request.params.id)]
    );
    if (!result.affectedRows) return response.status(404).json({ status: 'error', message: 'CMS record not found.' });
    await logCmsActivity(request, `${kind}.deleted`, kind, Number(request.params.id));
    response.status(204).end();
  } catch (error) {
    handleRouteError(response, error, next);
  }
});

module.exports = router;
