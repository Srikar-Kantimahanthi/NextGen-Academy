const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const STATUSES = new Set(['draft', 'published']);
const MODES = new Set(['Online', 'Classroom', 'Corporate']);

class CmsValidationError extends Error {
  constructor(errors) {
    super('CMS input validation failed.');
    this.name = 'CmsValidationError';
    this.errors = errors;
  }
}

function safeUrl(value, field, errors, required = false, image = false) {
  if (value == null || value === '') {
    if (required) errors[field] = 'This field is required.';
    return '';
  }
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f]/.test(value)) {
    errors[field] = 'Enter a valid web URL.';
    return '';
  }
  const url = value.trim();
  const localPrefix = image ? /^(?:\/assets\/images\/|\/api\/public\/media\/[1-9]\d*$)/ : /^\/(?!\/)/;
  if (localPrefix.test(url) && !url.includes('\\')) {
    try {
      if (new URL(url, 'https://cms.invalid').origin === 'https://cms.invalid') return url;
    } catch {
      errors[field] = 'Enter a valid HTTPS URL or permitted site path.';
      return '';
    }
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) return url;
  } catch {
    errors[field] = 'Enter a valid HTTPS URL or permitted site path.';
    return '';
  }
  errors[field] = 'Enter a valid HTTPS URL or permitted site path.';
  return '';
}

function text(body, field, errors, { required = false, min = 0, max = 5000 } = {}) {
  const value = body[field];
  if (value == null && !required) return '';
  if (typeof value !== 'string') {
    errors[field] = 'Enter text for this field.';
    return '';
  }
  const normalized = value.trim();
  if (required && normalized.length < min) errors[field] = `Enter at least ${min} characters.`;
  if (normalized.length > max) errors[field] = `Use no more than ${max} characters.`;
  return normalized;
}

function slug(body, field, errors) {
  const value = text(body, field, errors, { required: true, min: 2, max: 100 }).toLowerCase();
  if (value && !SLUG_PATTERN.test(value)) errors[field] = 'Use lowercase letters, numbers, and single hyphens.';
  return value;
}

function status(body, errors) {
  const value = typeof body.status === 'string' ? body.status.toLowerCase() : '';
  if (!STATUSES.has(value)) errors.status = 'Choose draft or published.';
  return value;
}

function boolean(body, field, errors, defaultValue = false) {
  if (body[field] == null) return defaultValue ? 1 : 0;
  if (body[field] === true || body[field] === 1) return 1;
  if (body[field] === false || body[field] === 0) return 0;
  errors[field] = 'Choose a valid visibility value.';
  return 0;
}

function order(body, errors) {
  const value = body.sort_order == null ? 0 : Number(body.sort_order);
  if (!Number.isInteger(value) || value < 0 || value > 100000) errors.sort_order = 'Order must be a whole number from 0 to 100000.';
  return value;
}

function id(body, field, errors) {
  const value = Number(body[field]);
  if (!Number.isSafeInteger(value) || value < 1) errors[field] = 'Select a valid related record.';
  return value;
}

function list(body, field, errors, maxItems = 30, maxLength = 500) {
  const value = body[field] == null ? [] : body[field];
  if (!Array.isArray(value) || value.length > maxItems) {
    errors[field] = `Provide no more than ${maxItems} items.`;
    return [];
  }
  return value.map((item, index) => {
    if (typeof item !== 'string' || item.trim().length > maxLength) {
      errors[`${field}.${index}`] = `Each item must be text no longer than ${maxLength} characters.`;
      return '';
    }
    return item.trim();
  }).filter(Boolean);
}

function structuredList(body, field, errors, keys, maxItems = 30) {
  const value = body[field] == null ? [] : body[field];
  if (!Array.isArray(value) || value.length > maxItems) {
    errors[field] = `Provide no more than ${maxItems} items.`;
    return [];
  }
  return value.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors[`${field}.${index}`] = 'Enter a valid item.';
      return {};
    }
    const result = {};
    for (const [key, maxLength] of keys) {
      if (typeof item[key] !== 'string' || !item[key].trim() || item[key].trim().length > maxLength) {
        errors[`${field}.${index}.${key}`] = `Enter text up to ${maxLength} characters.`;
      }
      result[key] = typeof item[key] === 'string' ? item[key].trim() : '';
    }
    return result;
  });
}

function finish(errors, values) {
  if (Object.keys(errors).length) throw new CmsValidationError(errors);
  return values;
}

function validateCmsPayload(kind, body) {
  const errors = {};
  const values = {};
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new CmsValidationError({ body: 'Provide a JSON object.' });
  }

  values.status = status(body, errors);
  values.is_visible = boolean(body, 'is_visible', errors, true);
  values.sort_order = order(body, errors);

  if (kind === 'pages') {
    values.title = text(body, 'title', errors, { required: true, min: 2, max: 160 });
    values.slug = slug(body, 'slug', errors);
    values.description = text(body, 'description', errors, { max: 5000 });
    values.meta_title = text(body, 'meta_title', errors, { max: 160 });
    values.meta_description = text(body, 'meta_description', errors, { max: 320 });
  } else if (kind === 'sections') {
    values.page_id = id(body, 'page_id', errors);
    values.heading = text(body, 'heading', errors, { required: true, min: 2, max: 160 });
    values.body = text(body, 'body', errors, { required: true, min: 2, max: 10000 });
    values.image_url = safeUrl(body.image_url, 'image_url', errors, false, true);
    values.link_text = text(body, 'link_text', errors, { max: 80 });
    values.link_url = safeUrl(body.link_url, 'link_url', errors);
  } else if (kind === 'banners') {
    values.title = text(body, 'title', errors, { required: true, min: 2, max: 160 });
    values.subtitle = text(body, 'subtitle', errors, { required: true, min: 2, max: 500 });
    values.image_url = safeUrl(body.image_url, 'image_url', errors, false, true);
    values.link_text = text(body, 'link_text', errors, { max: 80 });
    values.link_url = safeUrl(body.link_url, 'link_url', errors);
  } else if (kind === 'categories') {
    values.name = text(body, 'name', errors, { required: true, min: 2, max: 80 });
    values.slug = slug(body, 'slug', errors);
    values.description = text(body, 'description', errors, { max: 1000 });
  } else if (kind === 'courses') {
    values.category_id = id(body, 'category_id', errors);
    values.title = text(body, 'title', errors, { required: true, min: 3, max: 160 });
    values.slug = slug(body, 'slug', errors);
    values.level = text(body, 'level', errors, { required: true, min: 2, max: 60 });
    values.duration = text(body, 'duration', errors, { required: true, min: 1, max: 60 });
    values.mode = list(body, 'mode', errors, 3, 20);
    if (!values.mode.length || values.mode.some(item => !MODES.has(item))) errors.mode = 'Choose at least one supported training mode.';
    values.fee = text(body, 'fee', errors, { required: true, min: 1, max: 40 });
    values.discounted_fee = text(body, 'discounted_fee', errors, { max: 40 });
    if (values.fee && !/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(values.fee)) errors.fee = 'Enter a valid non-negative price.';
    if (values.discounted_fee && !/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(values.discounted_fee)) errors.discounted_fee = 'Enter a valid non-negative discounted price.';
    values.short_description = text(body, 'short_description', errors, { required: true, min: 10, max: 500 });
    values.description = text(body, 'description', errors, { required: true, min: 10, max: 10000 });
    values.image_url = safeUrl(body.image_url, 'image_url', errors, false, true);
    values.trainer_id = body.trainer_id == null || body.trainer_id === '' ? null : id(body, 'trainer_id', errors);
    values.trainer_name = '';
    values.prerequisites = text(body, 'prerequisites', errors, { max: 2000 });
    values.learning_outcomes = list(body, 'learning_outcomes', errors, 30, 500);
    values.syllabus = structuredList(body, 'syllabus', errors, [['title', 120], ['lessons', 2000]]);
    values.faqs = structuredList(body, 'faqs', errors, [['q', 500], ['a', 2000]]);
    values.is_featured = boolean(body, 'is_featured', errors);
  } else {
    throw new Error('Unsupported CMS resource.');
  }
  return finish(errors, values);
}

module.exports = { CmsValidationError, validateCmsPayload };
