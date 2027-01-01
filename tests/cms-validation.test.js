const assert = require('node:assert/strict');
const { test } = require('node:test');
const { CmsValidationError, validateCmsPayload } = require('../backend/services/cms.validation');

const course = overrides => ({
  category_id: 1,
  title: 'Accessible course content',
  slug: 'accessible-course-content',
  level: 'Intermediate',
  duration: '3 months',
  mode: ['Online', 'Classroom'],
  fee: '12500',
  discounted_fee: '10000',
  short_description: 'A concise course overview for prospective learners.',
  description: 'A longer course description with practical learning details.',
  image_url: '/api/public/media/23',
  trainer_id: 7,
  prerequisites: 'Basic computer skills',
  learning_outcomes: ['Build a project'],
  syllabus: [{ title: 'Foundations', lessons: 'Tools and concepts' }],
  faqs: [{ q: 'How long?', a: 'Three months.' }],
  is_featured: false,
  status: 'draft',
  is_visible: true,
  sort_order: 0,
  ...overrides
});

test('course CMS validation accepts trainer relations and structured course content', () => {
  const result = validateCmsPayload('courses', course());
  assert.equal(result.trainer_id, 7);
  assert.equal(result.trainer_name, '');
  assert.deepEqual(result.learning_outcomes, ['Build a project']);
  assert.deepEqual(result.syllabus, [{ title: 'Foundations', lessons: 'Tools and concepts' }]);
  assert.deepEqual(result.faqs, [{ q: 'How long?', a: 'Three months.' }]);
});

test('course CMS validation permits an unassigned trainer and rejects invalid associations and prices', () => {
  assert.equal(validateCmsPayload('courses', course({ trainer_id: null })).trainer_id, null);
  assert.throws(() => validateCmsPayload('courses', course({ trainer_id: 'not-an-id' })), CmsValidationError);
  assert.throws(() => validateCmsPayload('courses', course({ fee: '12,500' })), error => {
    assert.ok(error instanceof CmsValidationError);
    assert.ok(error.errors.fee);
    return true;
  });
});
