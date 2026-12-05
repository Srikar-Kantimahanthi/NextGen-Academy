const { checkDatabaseConnection } = require('../config/database');

function getBackendHealth(_request, response) {
  response.status(200).json({
    status: 'ok',
    service: 'NextGen Academy API'
  });
}

async function getDatabaseHealth(_request, response) {
  try {
    const databaseTarget = await checkDatabaseConnection();
    response.status(200).json({
      status: 'ok',
      database: 'connected',
      ...databaseTarget
    });
  } catch (error) {
    console.warn('MySQL health check did not connect.');
    response.status(200).json({
      status: 'degraded',
      database: 'unavailable'
    });
  }
}

module.exports = {
  getBackendHealth,
  getDatabaseHealth
};
