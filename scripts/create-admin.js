require('dotenv').config({ path: require('node:path').resolve(__dirname, '..', '.env') });

const bcrypt = require('bcrypt');
const { getConnectionPool, closeDatabasePool } = require('../backend/config/database');
const { validateEmail, validateName, normalizeEmail, validatePassword } = require('../backend/auth/validation');

function readLine(prompt) {
  return new Promise((resolve, reject) => {
    const readline = require('node:readline');
    const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
    terminal.question(prompt, value => {
      terminal.close();
      resolve(value);
    });
  });
}

function readHidden(prompt) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    return Promise.reject(new Error('Run this command in an interactive terminal to enter the admin password securely.'));
  }
  return new Promise((resolve, reject) => {
    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    let value = '';
    const onData = chunk => {
      const character = chunk.toString('utf8');
      if (character === '\u0003') {
        cleanup();
        reject(new Error('Admin creation cancelled.'));
      } else if (character === '\r' || character === '\n') {
        cleanup();
        process.stdout.write('\n');
        resolve(value);
      } else if (character === '\u007f' || character === '\b') {
        value = value.slice(0, -1);
      } else if (character >= ' ') {
        value += character;
      }
    };
    const cleanup = () => {
      process.stdin.removeListener('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
    };
    process.stdin.on('data', onData);
  });
}

async function run() {
  const name = (await readLine('Administrator name: ')).trim();
  const email = normalizeEmail(await readLine('Administrator email: '));
  const password = await readHidden('Administrator password (12-72 UTF-8 bytes): ');
  if (!validateName(name) || !validateEmail(email) || !validatePassword(password)) {
    throw new Error('Name, email, or password does not meet the required format.');
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const connection = await getConnectionPool().getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      'INSERT INTO admins (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
      [name, email, passwordHash, 'admin']
    );
    const permissions = ['dashboard.view','students.view','students.manage','enquiries.view','enquiries.manage','courses.manage','trainers.view','trainers.manage','batches.view','batches.manage','cms.manage','media.manage','activity.view','settings.view','settings.manage'];
    for (const permission of permissions) {
      await connection.execute('INSERT INTO admin_permissions(admin_id,permission_key) VALUES(?,?)', [result.insertId, permission]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  console.log('Administrator account created. No password was displayed or logged.');
}

run()
  .catch(error => {
    console.error(error.code === 'ER_DUP_ENTRY' ? 'An administrator already uses that email.' : error.message || 'Administrator creation failed.');
    process.exitCode = 1;
  })
  .finally(closeDatabasePool);
