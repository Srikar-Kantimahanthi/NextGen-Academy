'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const content = require('../frontend/admin/js/course-content');
const detailContent = require('../frontend/js/course-detail-content');
const { CmsValidationError, validateCmsPayload } = require('../backend/services/cms.validation');

const coursePayload = overrides => ({
  category_id: 1,
  title: 'Course content test',
  slug: 'course-content-test',
  level: 'Intermediate',
  duration: '3 months',
  mode: ['Online'],
  fee: '12000',
  discounted_fee: '',
  short_description: 'Course content for automated tests.',
  description: 'Course description used to exercise course content persistence.',
  image_url: '',
  trainer_id: null,
  prerequisites: 'Basic computer skills\nCuriosity about technology',
  learning_outcomes: ['Build an application', 'Explain core concepts'],
  syllabus: [
    { title: 'Foundations', lessons: 'Tools and core concepts' },
    { title: 'Project', lessons: 'Build and review an application' }
  ],
  faqs: [
    { q: 'How long is the course?', a: 'Three months.' },
    { q: 'Is it online?', a: 'Yes, online classes are available.' }
  ],
  is_featured: false,
  status: 'draft',
  is_visible: true,
  sort_order: 0,
  ...overrides
});

test('new course payload accepts all four structured content sections', () => {
  const saved = validateCmsPayload('courses', coursePayload());
  assert.equal(saved.prerequisites, 'Basic computer skills\nCuriosity about technology');
  assert.deepEqual(saved.learning_outcomes, ['Build an application', 'Explain core concepts']);
  assert.deepEqual(saved.syllabus, coursePayload().syllabus);
  assert.deepEqual(saved.faqs, coursePayload().faqs);
});

test('editing unrelated course fields preserves stored content after refresh', () => {
  const original = validateCmsPayload('courses', coursePayload());
  const loadedFromDatabase = {
    prerequisites: original.prerequisites,
    learning_outcomes: JSON.stringify(original.learning_outcomes),
    syllabus: JSON.stringify(original.syllabus),
    faqs: JSON.stringify(original.faqs)
  };
  const reloadedEntries = Object.fromEntries(Object.entries(loadedFromDatabase).map(([name, value]) => [name, content.entriesFor(name, value)]));
  const refreshedPayload = coursePayload({
    title: 'Updated title only',
    slug: 'course-content-test',
    prerequisites: content.serialize('prerequisites', reloadedEntries.prerequisites),
    learning_outcomes: content.serialize('learning_outcomes', reloadedEntries.learning_outcomes),
    syllabus: content.serialize('syllabus', reloadedEntries.syllabus),
    faqs: content.serialize('faqs', reloadedEntries.faqs)
  });
  const updated = validateCmsPayload('courses', refreshedPayload);
  assert.equal(updated.title, 'Updated title only');
  assert.equal(updated.prerequisites, original.prerequisites);
  assert.deepEqual(updated.learning_outcomes, original.learning_outcomes);
  assert.deepEqual(updated.syllabus, original.syllabus);
  assert.deepEqual(updated.faqs, original.faqs);
});

test('admins can add and remove individual entries from every content section', () => {
  const prerequisites = content.removeEntry(['Basic skills', 'Previous experience'], 0);
  const outcomes = content.removeEntry(['Outcome one', 'Outcome two'], 0);
  const modules = content.removeEntry(coursePayload().syllabus, 1);
  const faqs = content.removeEntry(coursePayload().faqs, 0);
  const updated = validateCmsPayload('courses', coursePayload({
    prerequisites: content.serialize('prerequisites', prerequisites),
    learning_outcomes: content.serialize('learning_outcomes', outcomes),
    syllabus: content.serialize('syllabus', modules),
    faqs: content.serialize('faqs', faqs)
  }));
  assert.deepEqual(updated.learning_outcomes, ['Outcome two']);
  assert.deepEqual(updated.syllabus, [coursePayload().syllabus[0]]);
  assert.deepEqual(updated.faqs, [coursePayload().faqs[1]]);
  assert.equal(updated.prerequisites, 'Previous experience');
});

test('all four course content sections may be empty', () => {
  const saved = validateCmsPayload('courses', coursePayload({
    prerequisites: '', learning_outcomes: [], syllabus: [], faqs: []
  }));
  assert.equal(saved.prerequisites, '');
  assert.deepEqual(saved.learning_outcomes, []);
  assert.deepEqual(saved.syllabus, []);
  assert.deepEqual(saved.faqs, []);
  assert.deepEqual(content.entriesFor('prerequisites', saved.prerequisites), []);
});

test('incomplete modules and FAQs are rejected by backend validation', () => {
  assert.throws(() => validateCmsPayload('courses', coursePayload({ syllabus: [{ title: 'No lessons', lessons: '' }] })), CmsValidationError);
  assert.throws(() => validateCmsPayload('courses', coursePayload({ faqs: [{ q: 'Question only', a: '' }] })), CmsValidationError);
});

test('public course detail renderer displays saved content and escapes text', () => {
  const html = detailContent.render({
    prerequisites: 'Basic skills\nA <safe> learning mindset',
    outcomes: ['Build APIs & apps'],
    modules: [{ title: 'Foundations', lessons: 'Practice <b>daily</b>' }],
    faqs: [{ q: 'Can I learn online?', a: 'Yes & at your own pace.' }]
  });
  assert.match(html, /Learning outcomes/);
  assert.match(html, /Course curriculum/);
  assert.match(html, /Prerequisites/);
  assert.match(html, /Frequently asked questions/);
  assert.match(html, /A &lt;safe&gt; learning mindset/);
  assert.match(html, /Practice &lt;b&gt;daily&lt;\/b&gt;/);
  assert.match(html, /Yes &amp; at your own pace\./);
});

test('public renderer omits empty content sections', () => {
  assert.equal(detailContent.render({ prerequisites: '', outcomes: [], modules: [], faqs: [] }).trim(), '');
});

test('repeatable content is capped at 30 entries', () => {
  const entries = Array.from({ length: 30 }, (_, index) => `Outcome ${index + 1}`);
  assert.equal(content.addEntry('learning_outcomes', entries).length, 30);
});

test('adding rows creates editable entries for text, modules, and FAQ pairs', () => {
  assert.deepEqual(content.addEntry('prerequisites', []), ['']);
  assert.deepEqual(content.addEntry('learning_outcomes', []), ['']);
  assert.deepEqual(content.addEntry('syllabus', []), [{ title: '', lessons: '' }]);
  assert.deepEqual(content.addEntry('faqs', []), [{ q: '', a: '' }]);
  assert.deepEqual(content.arrayValue('["Online","Classroom"]'), ['Online', 'Classroom']);
});

test('course preview normalizes database JSON strings into saved modules and FAQ pairs', () => {
  const sections = content.previewSections({
    prerequisites: 'Basic computer skills\nCuriosity about technology',
    learning_outcomes: '["Build an application"]',
    syllabus: '[{"title":"Foundations","lessons":"Tools and core concepts"}]',
    faqs: '[{"q":"How long is the course?","a":"Three months."}]'
  });
  assert.deepEqual(sections.prerequisites, ['Basic computer skills', 'Curiosity about technology']);
  assert.deepEqual(sections.learning_outcomes, ['Build an application']);
  assert.deepEqual(sections.syllabus, [{ title: 'Foundations', lessons: 'Tools and core concepts' }]);
  assert.deepEqual(sections.faqs, [{ q: 'How long is the course?', a: 'Three months.' }]);
});

test('course preview gives empty content sections empty arrays', () => {
  assert.deepEqual(content.previewSections({ syllabus: '[]', faqs: null }).syllabus, []);
  assert.deepEqual(content.previewSections({ syllabus: '[]', faqs: null }).faqs, []);
});

test('course create, edit, removal, empty save, and public refresh work through the CMS API', async () => {
  const databasePath = require.resolve('../backend/config/database');
  const routePath = require.resolve('../backend/routes/cms.routes');
  const priorDatabaseModule = require.cache[databasePath];
  const priorRouteModule = require.cache[routePath];
  const courses = new Map();
  let nextId = 1;
  const pool = {
    async execute(sql, params = []) {
      if (sql.includes('FROM admins WHERE id=? LIMIT 1')) {
        return [[{ id: 71, name: 'Mock Super Admin', email: 'super@example.test', role: 'super_admin', is_active: 1, auth_version: 1 }], []];
      }
      if (sql.includes('FROM courses c') && sql.includes('WHERE c.status = \'published\'')) {
        const rows = [...courses.values()].filter(course => course.status === 'published' && course.is_visible).map(course => ({
          slug: course.slug, title: course.title, category: 'Development', level: course.level, duration: course.duration,
          mode: course.mode, fee: course.fee, discounted_fee: course.discounted_fee, short_description: course.short_description,
          description: course.description, image_url: course.image_url, trainer_name: course.trainer_name,
          prerequisites: course.prerequisites, learning_outcomes: course.learning_outcomes, syllabus: course.syllabus,
          faqs: course.faqs, is_featured: course.is_featured
        }));
        return [rows, []];
      }
      throw new Error(`Unexpected mocked pool query: ${sql}`);
    },
    async getConnection() {
      return {
        beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
        async execute(sql, params = []) {
          if (sql.startsWith('INSERT INTO courses')) {
            const columns = sql.match(/INSERT INTO courses \((.*?)\) VALUES/s)[1].split(',').map(column => column.trim());
            const row = Object.fromEntries(columns.map((column, index) => [column, params[index]]));
            row.id = nextId++;
            courses.set(row.id, row);
            return [{ insertId: row.id, affectedRows: 1 }, []];
          }
          if (sql.startsWith('SELECT status,is_visible,trainer_id,trainer_name FROM courses')) {
            const row = courses.get(Number(params[0]));
            return [row ? [{ status: row.status, is_visible: row.is_visible, trainer_id: row.trainer_id, trainer_name: row.trainer_name }] : [], []];
          }
          if (sql.startsWith('UPDATE courses SET')) {
            const row = courses.get(Number(params.at(-1)));
            const columns = sql.match(/UPDATE courses SET ([\s\S]*?), updated_at/)[1].split(',').map(item => item.split('=')[0].trim());
            columns.forEach((column, index) => { row[column] = params[index]; });
            return [{ affectedRows: 1 }, []];
          }
          if (sql.startsWith('INSERT INTO admin_activity_logs')) return [{ affectedRows: 1 }, []];
          throw new Error(`Unexpected mocked connection query: ${sql}`);
        }
      };
    }
  };
  require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: { getConnectionPool: () => pool } };
  delete require.cache[routePath];
  const router = require(routePath);
  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use((request, _response, next) => {
    request.session = { authUser: { id: 71, type: 'admin', authVersion: 1 }, csrfToken: 'mock-csrf' };
    next();
  });
  app.use('/api/cms', router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const api = async (path, method = 'GET', body) => {
    const response = await fetch(base + path, {
      method,
      headers: method === 'GET' ? {} : { 'content-type': 'application/json', 'x-csrf-token': 'mock-csrf' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  };
  try {
    const createdContent = coursePayload({ status: 'published' });
    let response = await api('/api/cms/admin/courses', 'POST', createdContent);
    assert.equal(response.status, 201);
    const id = response.body.id;
    response = await api('/api/cms/public/courses');
    assert.equal(response.status, 200);
    let persisted = response.body.items[0];
    assert.equal(persisted.prerequisites, createdContent.prerequisites);
    assert.deepEqual(persisted.outcomes, createdContent.learning_outcomes);
    assert.deepEqual(persisted.modules, createdContent.syllabus);
    assert.deepEqual(persisted.faqs, createdContent.faqs);

    const changed = coursePayload({
      title: 'Edited without losing content',
      status: 'published',
      prerequisites: content.serialize('prerequisites', content.removeEntry(content.entriesFor('prerequisites', persisted.prerequisites), 0)),
      learning_outcomes: content.serialize('learning_outcomes', content.removeEntry(persisted.outcomes, 0)),
      syllabus: content.serialize('syllabus', content.removeEntry(persisted.modules, 0)),
      faqs: content.serialize('faqs', content.removeEntry(persisted.faqs, 0))
    });
    response = await api(`/api/cms/admin/courses/${id}`, 'PUT', changed);
    assert.equal(response.status, 200);
    response = await api('/api/cms/public/courses');
    persisted = response.body.items[0];
    assert.equal(persisted.title, 'Edited without losing content');
    assert.equal(persisted.prerequisites, 'Curiosity about technology');
    assert.deepEqual(persisted.outcomes, ['Explain core concepts']);
    assert.deepEqual(persisted.modules, [createdContent.syllabus[1]]);
    assert.deepEqual(persisted.faqs, [createdContent.faqs[1]]);

    response = await api(`/api/cms/admin/courses/${id}`, 'PUT', coursePayload({
      title: 'Empty course content', status: 'published', prerequisites: '', learning_outcomes: [], syllabus: [], faqs: []
    }));
    assert.equal(response.status, 200);
    response = await api('/api/cms/public/courses');
    persisted = response.body.items[0];
    assert.equal(persisted.prerequisites, '');
    assert.deepEqual(persisted.outcomes, []);
    assert.deepEqual(persisted.modules, []);
    assert.deepEqual(persisted.faqs, []);
  } finally {
    await new Promise(resolve => server.close(resolve));
    delete require.cache[routePath];
    if (priorRouteModule) require.cache[routePath] = priorRouteModule;
    if (priorDatabaseModule) require.cache[databasePath] = priorDatabaseModule;
    else delete require.cache[databasePath];
  }
});
