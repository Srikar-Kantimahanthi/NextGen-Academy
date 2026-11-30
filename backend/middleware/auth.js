const { getConnectionPool } = require('../config/database');

function destroySession(request) {
  if (!request.session) return Promise.resolve();
  return new Promise((resolve, reject) => {
    request.session.destroy(error => error ? reject(error) : resolve());
  });
}

async function findSessionAccount(sessionUser) {
  if (!sessionUser || !['student', 'admin'].includes(sessionUser.type)) return null;
  const query = sessionUser.type === 'student'
    ? `SELECT s.id,s.name,s.email,s.is_active,s.auth_version,s.is_verified,s.phone,pi.file_name AS profile_image_file FROM students s LEFT JOIN lms_student_profile_images pi ON pi.student_id=s.id WHERE s.id=? LIMIT 1`
    : `SELECT id,name,email,is_active,auth_version,role FROM admins WHERE id=? LIMIT 1`;
  const [rows] = await getConnectionPool().execute(query, [sessionUser.id]);
  const account = rows[0];
  if (!account || !account.is_active || account.auth_version !== sessionUser.authVersion) return null;
  if (sessionUser.type === 'student' && !account.is_verified) return null;
  return account;
}

function requireRole(role) {
  return async (request, response, next) => {
    try {
      const sessionUser = request.session && request.session.authUser;
      if (!sessionUser) {
        return response.status(401).json({ status: 'error', message: 'Authentication required.' });
      }
      const account = await findSessionAccount(sessionUser);
      if (!account) {
        await destroySession(request);
        return response.status(401).json({ status: 'error', message: 'Authentication required.' });
      }
      if (sessionUser.type !== role) {
        return response.status(403).json({ status: 'error', message: 'Access denied.' });
      }
      request.authUser = {
        id: account.id,
        type: sessionUser.type,
        email: account.email,
        name: account.name,
        role: account.role || null,
        phone: account.phone || null,
        avatarUrl: account.profile_image_file ? '/api/lms/profile/picture' : ''
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

async function getSessionAccount(request) {
  const sessionUser = request.session && request.session.authUser;
  if (!sessionUser) return null;
  const account = await findSessionAccount(sessionUser);
  if (!account) {
    await destroySession(request);
    return null;
  }
  return {
    id: account.id,
    type: sessionUser.type,
    email: account.email,
    name: account.name,
    role: account.role || null
  };
}

module.exports = { requireRole, getSessionAccount, destroySession };
