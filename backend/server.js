require('dotenv').config({ path: require('node:path').resolve(__dirname, '..', '.env') });

const app = require('./app');
const { closeDatabasePool } = require('./config/database');
const { startAssignmentReminderScheduler } = require('./services/assignment-reminders');

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT must be an integer between 1 and 65535.');
  process.exit(1);
}

const server = app.listen(port, () => {
  console.log(`NextGen Academy server is listening on http://localhost:${port}`);
});
const stopReminderScheduler = startAssignmentReminderScheduler();

function shutDown(signal) {
  console.log(`${signal} received. Closing the server.`);
  stopReminderScheduler();
  server.close(async error => {
    if (error) {
      console.error('Could not close the server cleanly:', error);
      process.exitCode = 1;
    }
    try {
      await closeDatabasePool();
    } catch (closeError) {
      console.error('Could not close the database pool cleanly:', closeError);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', () => shutDown('SIGINT'));
process.once('SIGTERM', () => shutDown('SIGTERM'));
