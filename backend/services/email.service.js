const nodemailer = require('nodemailer');

let transporter;
let transporterKey;

function getTransporter() {
  const keys = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM'];
  const configured = keys.filter(key => process.env[key]);
  if (configured.length === 0) return null;
  if (configured.length !== keys.length) {
    const error = new Error('SMTP configuration is incomplete.');
    error.code = 'MAIL_CONFIG_INCOMPLETE';
    throw error;
  }

  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    const error = new Error('SMTP_PORT must be a valid port.');
    error.code = 'MAIL_CONFIG_INVALID';
    throw error;
  }
  if (process.env.NODE_ENV === 'production' && !process.env.APP_BASE_URL) {
    const error = new Error('APP_BASE_URL must be configured for production email links.');
    error.code = 'MAIL_CONFIG_INCOMPLETE';
    throw error;
  }
  try {
    const baseUrl = new URL(process.env.APP_BASE_URL || 'http://localhost:3000');
    if (!['http:', 'https:'].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password
      || baseUrl.search || baseUrl.hash || baseUrl.pathname !== '/'
      || (process.env.NODE_ENV === 'production' && baseUrl.protocol !== 'https:')) {
      throw new Error('APP_BASE_URL must be an HTTPS origin in production.');
    }
  } catch (_error) {
    const error = new Error('APP_BASE_URL is invalid.');
    error.code = 'MAIL_CONFIG_INVALID';
    throw error;
  }
  const configKey = [...keys, process.env.SMTP_PORT || '587', process.env.SMTP_SECURE || 'false'].map(key => key).join('\0');
  if (transporter && configKey === transporterKey) return transporter;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true',
    requireTLS: process.env.NODE_ENV === 'production',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
  });
  transporterKey = configKey;
  return transporter;
}

function isEmailConfigured() {
  return Boolean(getTransporter());
}

async function sendAccountEmail({ to, subject, text, html }) {
  const mailer = getTransporter();
  if (!mailer) {
    const error = new Error('Email delivery is not configured.');
    error.code = 'MAIL_NOT_CONFIGURED';
    throw error;
  }
  await mailer.sendMail({ from: process.env.MAIL_FROM, to, subject, text, html });
}

module.exports = { isEmailConfigured, sendAccountEmail };
