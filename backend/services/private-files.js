const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const privateRoot = path.resolve(__dirname, '..', 'uploads', 'private');
const UUID_FILENAME = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|txt|png|jpe?g|webp)$/i;

function directoryFor(kind) {
  if (!['assignments', 'profiles', 'media'].includes(kind)) throw new Error('Unsupported private file category.');
  return path.join(privateRoot, kind);
}

async function storePrivateUpload(upload, kind) {
  const directory = directoryFor(kind);
  const filename = `${crypto.randomUUID()}${upload.extension}`;
  const destination = path.resolve(directory, filename);
  if (!destination.startsWith(`${directory}${path.sep}`)) throw new Error('Unsafe private file path.');
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(destination, upload.buffer, { flag: 'wx', mode: 0o600 });
  return filename;
}

function resolvePrivateUpload(filename, kind) {
  if (typeof filename !== 'string' || !UUID_FILENAME.test(filename)) return null;
  const directory = directoryFor(kind);
  const resolved = path.resolve(directory, filename);
  return resolved.startsWith(`${directory}${path.sep}`) ? resolved : null;
}

async function removePrivateUpload(filename, kind) {
  const target = resolvePrivateUpload(filename, kind);
  if (!target) return;
  await fs.rm(target, { force: true });
}

module.exports = { privateRoot, storePrivateUpload, resolvePrivateUpload, removePrivateUpload };
