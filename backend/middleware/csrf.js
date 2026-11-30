const crypto = require('node:crypto');

function requireCsrf(request, response, next) {
  const expected = request.session && request.session.csrfToken;
  const provided = request.get('x-csrf-token');
  if (!expected || typeof provided !== 'string') {
    return response.status(403).json({ status: 'error', message: 'Request verification failed. Refresh the page and try again.' });
  }
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  if (expectedBuffer.length !== providedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, providedBuffer)) {
    return response.status(403).json({ status: 'error', message: 'Request verification failed. Refresh the page and try again.' });
  }
  next();
}

module.exports = { requireCsrf };
