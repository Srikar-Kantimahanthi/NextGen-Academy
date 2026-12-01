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
  const databaseUnavailable = [
    'DB_CONFIG_MISSING',
    'DB_CONFIG_INVALID',
    'DB_UNAVAILABLE',
    'ECONNREFUSED',
    'ETIMEDOUT',
    'EHOSTUNREACH',
    'ECONNRESET',
    'ENOTFOUND',
    'ER_ACCESS_DENIED_ERROR',
    'ER_BAD_DB_ERROR',
    'PROTOCOL_CONNECTION_LOST'
  ].includes(error.code);
  const status = databaseUnavailable
    ? 503
    : 500;

  if (status === 500) {
    console.error('Request failed:', {
      code: error.code || null,
      message: error.message || 'Unknown error',
      stack: error.stack
    });
  } else {
    console.warn('Database operation unavailable:', {
      code: error.code || null,
      message: error.message || 'Database connection unavailable'
    });
  }

  response.status(status).json({
    status: 'error',
    message: status === 503
      ? 'Service unavailable. Check the server database configuration and connection.'
      : 'An unexpected server error occurred.'
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};
