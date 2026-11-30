const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
const PHONE_PATTERN = /^\+?[0-9](?:[0-9\s().-]{6,20})$/;

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validateEmail(value) {
  const email = normalizeEmail(value);
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

function validatePhone(value) {
  if (typeof value !== 'string') return false;
  const phone = value.trim();
  const digits = phone.replace(/\D/g, '');
  return phone.length <= 24 && PHONE_PATTERN.test(phone) && digits.length >= 10 && digits.length <= 15;
}

function validatePassword(value) {
  return typeof value === 'string'
    && value.length >= 12
    && Buffer.byteLength(value, 'utf8') <= 72;
}

function validateName(value) {
  if (typeof value !== 'string') return false;
  const name = value.trim();
  return name.length >= 2 && name.length <= 100 && /^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u.test(name);
}

module.exports = {
  normalizeEmail,
  validateEmail,
  validatePhone,
  validatePassword,
  validateName
};
