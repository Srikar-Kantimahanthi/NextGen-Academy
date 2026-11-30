const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { test } = require('node:test');
const { multipartUpload } = require('../backend/middleware/privateUpload');
const { resolvePrivateUpload } = require('../backend/services/private-files');

const boundary = 'nextgen-test-boundary';
const pdf = Buffer.from('%PDF-1.4\nprivate test\n%%EOF');

function makeMultipart({ fieldName = 'attachment', filename = 'assignment.pdf', mime = 'application/pdf', payload = pdf, textField = 'answer', textValue = 'Answer' } = {}) {
  const chunks = [];
  if (textField) chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${textField}"\r\n\r\n${textValue}\r\n`));
  if (fieldName) chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`), payload, Buffer.from('\r\n'));
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return Buffer.concat(chunks);
}

function parseUpload(options, body, contentType = `multipart/form-data; boundary=${boundary}`) {
  return new Promise(resolve => {
    const request = new PassThrough();
    request.headers = { 'content-type': contentType };
    request.body = undefined;
    multipartUpload(options)(request, {}, error => resolve({ error, request }));
    request.end(body);
  });
}

test('private multipart parser accepts validated PDFs and preserves text submissions', async () => {
  const { error, request } = await parseUpload({ fieldName: 'attachment', maxBytes: 1024 }, makeMultipart());
  assert.equal(error, undefined);
  assert.equal(request.body.answer, 'Answer');
  assert.equal(request.upload.originalName, 'assignment.pdf');
  assert.equal(request.upload.mimeType, 'application/pdf');
  assert.deepEqual(request.upload.buffer, pdf);
});

test('private multipart parser rejects extension, MIME and content mismatches', async () => {
  const wrongExtension = await parseUpload({ fieldName: 'attachment', maxBytes: 1024 }, makeMultipart({ filename: 'payload.exe' }));
  assert.equal(wrongExtension.error.statusCode, 400);
  const wrongMime = await parseUpload({ fieldName: 'attachment', maxBytes: 1024 }, makeMultipart({ mime: 'image/png' }));
  assert.equal(wrongMime.error.statusCode, 400);
  const wrongContents = await parseUpload({ fieldName: 'attachment', maxBytes: 1024 }, makeMultipart({ payload: Buffer.from('plain text') }));
  assert.equal(wrongContents.error.statusCode, 400);
});

test('private multipart parser enforces byte limits and rejects unsafe paths', async () => {
  const oversized = await parseUpload({ fieldName: 'attachment', maxBytes: 10 }, makeMultipart());
  assert.equal(oversized.error.statusCode, 413);
  assert.equal(resolvePrivateUpload('../assignment.pdf', 'assignments'), null);
  assert.equal(resolvePrivateUpload('not-a-generated-name.pdf', 'profiles'), null);
});

test('profile upload parser accepts only the configured image formats', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64');
  const result = await parseUpload({ fieldName: 'avatar', textFieldName: null, maxBytes: 1024, imageOnly: true }, makeMultipart({ fieldName: 'avatar', filename: 'profile.png', mime: 'image/png', payload: png, textField: null }));
  assert.equal(result.error, undefined);
  assert.equal(result.request.upload.mimeType, 'image/png');
  const wrong = await parseUpload({ fieldName: 'avatar', textFieldName: null, maxBytes: 1024, imageOnly: true }, makeMultipart({ fieldName: 'avatar', filename: 'profile.svg', mime: 'image/svg+xml', payload: Buffer.from('<svg/>'), textField: null }));
  assert.equal(wrong.error.statusCode, 400);
});
