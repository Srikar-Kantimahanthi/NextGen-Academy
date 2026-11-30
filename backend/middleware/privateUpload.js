const path = require('node:path');

const ASSIGNMENT_TYPES = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg'
};
const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

function uploadError(status, message) {
  const error = new Error(message);
  error.statusCode = status;
  return error;
}

function matchesSignature(buffer, ext) {
  if (ext === '.pdf') return buffer.length >= 12 && buffer.subarray(0, 5).toString('ascii') === '%PDF-' && buffer.subarray(-5).toString('ascii').includes('%%EOF');
  if (ext === '.png') return buffer.length >= 33
    && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    && buffer.toString('ascii', 12, 16) === 'IHDR'
    && buffer.readUInt32BE(16) > 0 && buffer.readUInt32BE(20) > 0
    && buffer.readUInt32BE(16) <= 8192 && buffer.readUInt32BE(20) <= 8192;
  if (ext === '.jpg' || ext === '.jpeg') return buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff && buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9;
  if (ext === '.webp') return buffer.length >= 20 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP' && buffer.readUInt32LE(4) + 8 <= buffer.length;
  if (ext === '.txt') return buffer.length > 0 && !buffer.includes(0) && !buffer.toString('utf8').includes('\uFFFD');
  return false;
}

function safeOriginalName(filename) {
  const base = path.basename(String(filename || '')).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 180);
  return base || 'attachment';
}

function multipartUpload({ fieldName, textFieldName = 'answer', maxBytes, allowMissing = false, imageOnly = false }) {
  return (req, _res, next) => {
    const contentType = req.headers['content-type'] || '';
    if (/^application\/json(?:\s*;|$)/i.test(contentType)) return next();
    const boundaryMatch = /^multipart\/form-data\s*;\s*boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
    if (!boundaryMatch) return next(uploadError(400, 'Use a valid multipart form upload.'));
    const boundary = Buffer.from(`--${boundaryMatch[1] || boundaryMatch[2]}`);
    const totalLimit = maxBytes + 64 * 1024;
    const chunks = [];
    let size = 0;
    let finished = false;
    req.on('data', chunk => {
      if (finished) return;
      size += chunk.length;
      if (size > totalLimit) {
        finished = true;
        next(uploadError(413, 'Upload exceeds the allowed size.'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', error => {
      if (!finished) { finished = true; next(error); }
    });
    req.on('end', () => {
      if (finished) return;
      finished = true;
      try {
        const data = Buffer.concat(chunks);
        const parts = [];
        let cursor = data.indexOf(boundary);
        while (cursor !== -1) {
          cursor += boundary.length;
          if (data.subarray(cursor, cursor + 2).toString() === '--') break;
          if (data.subarray(cursor, cursor + 2).toString() === '\r\n') cursor += 2;
          const headerEnd = data.indexOf(Buffer.from('\r\n\r\n'), cursor);
          if (headerEnd === -1) throw uploadError(400, 'Malformed multipart upload.');
          const nextBoundary = data.indexOf(boundary, headerEnd + 4);
          if (nextBoundary === -1) throw uploadError(400, 'Malformed multipart upload.');
          let partEnd = nextBoundary;
          if (data.subarray(partEnd - 2, partEnd).toString() === '\r\n') partEnd -= 2;
          const headers = data.subarray(cursor, headerEnd).toString('latin1');
          const disposition = /content-disposition:\s*form-data;\s*name="([^"]+)"(?:;\s*filename="([^"]*)")?/i.exec(headers);
          if (!disposition) throw uploadError(400, 'Malformed multipart field.');
          const name = disposition[1];
          const payload = data.subarray(headerEnd + 4, partEnd);
          const filename = disposition[2];
          if (filename !== undefined) {
            if (name !== fieldName || req.upload) throw uploadError(400, 'Unexpected or duplicate upload field.');
            const ext = path.extname(filename).toLowerCase();
            const allowed = imageOnly ? IMAGE_TYPES : ASSIGNMENT_TYPES;
            const expectedMime = allowed[ext];
            const mimeMatch = /^content-type:\s*([^\r\n]+)/im.exec(headers);
            const mime = mimeMatch ? mimeMatch[1].trim().toLowerCase() : '';
            if (!expectedMime || mime !== expectedMime || !matchesSignature(payload, ext)) {
              throw uploadError(400, 'File extension, MIME type, or file contents are not supported.');
            }
            if (payload.length === 0 || payload.length > maxBytes) throw uploadError(413, 'File is empty or exceeds the allowed size.');
            req.upload = { buffer: payload, extension: ext, mimeType: mime, originalName: safeOriginalName(filename) };
          } else {
            if (!textFieldName || name !== textFieldName || Object.prototype.hasOwnProperty.call(req.body || {}, name)) throw uploadError(400, 'Unexpected multipart field.');
            req.body ||= {};
            req.body[name] = payload.toString('utf8');
          }
          parts.push(name);
          if (parts.length > 2) throw uploadError(400, 'Too many multipart fields.');
          cursor = nextBoundary;
        }
        if (!req.upload && !allowMissing) throw uploadError(400, 'A file is required.');
        next();
      } catch (error) { next(error); }
    });
  };
}

module.exports = { multipartUpload, uploadError };
