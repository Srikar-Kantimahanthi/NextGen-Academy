const { getMissingTableName } = require('../utils/mysql-error');

function notFoundHandler(request, response, _next) {
  response.status(404).json({
    status: 'error',
    message: request.baseUrl === '/api' || request.path === '/api' || request.path.startsWith('/api/')
      ? 'API route not found.'
      : 'Page not found.'
  });
}

function errorHandler(error, _request, response, _next) {
  if (error.statusCode === 400 || error.statusCode === 413) {
    return response.status(error.statusCode).json({
      status: 'error',
      message: error.message || 'Invalid request.'
    });
  }
  if (error.code === 'ER_NO_REFERENCED_ROW_2') {
    return response.status(400).json({ status: 'error', message: 'Choose a valid related course or module.' });
  }
  const databaseUnavailable = ['DB_CONFIG_MISSING', 'DB_CONFIG_INVALID', 'DB_UNAVAILABLE', 'ECONNREFUSED', 'ETIMEDOUT', 'EHOSTUNREACH', 'ECONNRESET', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'PROTOCOL_CONNECTION_LOST'].includes(error.code)
    || (typeof error.code === 'string' && error.code.startsWith('ER_'));
  const schemaIncomplete = ['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR', 'ER_BAD_COLUMN_ERROR'].includes(error.code);
  const status = databaseUnavailable
    ? 503
    : 500;

  if (status === 500) {
    console.error('Request failed.');
  } else {
    const details = { code: error.code || 'unknown' };
    const missingTable = getMissingTableName(error);
    if (missingTable) details.missingTable = missingTable;
    console.warn(schemaIncomplete ? 'Database schema is incomplete.' : 'Database operation unavailable.', details);
  }

  response.status(status).json({
    status: 'error',
    message: status === 503
      ? schemaIncomplete
        ? 'Application database schema is incomplete. Contact the site administrator.'
        : 'Service unavailable. Check the server database configuration and connection.'
      : 'An unexpected server error occurred.'
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};
