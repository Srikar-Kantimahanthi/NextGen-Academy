const { getConnectionPool } = require('../config/database');
const { getMissingTableName } = require('../utils/mysql-error');

async function runAssignmentReminderCycle(now = new Date()) {
  const stamp = new Date(now).toISOString().slice(0, 19).replace('T', ' ');
  const oneHour = new Date(new Date(now).getTime() + 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
  const oneDay = new Date(new Date(now).getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
  const pool = getConnectionPool();
  const [soon] = await pool.execute(`SELECT a.id AS assignment_id,a.course_id,a.title,DATE_FORMAT(a.due_at,'%Y-%m-%d %H:%i') AS due_at_utc,e.student_id,'1h' AS reminder_type
    FROM lms_assignments a JOIN course_enrollments e ON e.course_id=a.course_id AND e.enrollment_status IN ('active','completed')
    JOIN students s ON s.id=e.student_id AND s.is_active=1 AND s.is_verified=1
    WHERE a.status='published' AND a.due_at>? AND a.due_at<=?
      AND NOT EXISTS (SELECT 1 FROM lms_submissions sub WHERE sub.assignment_id=a.id AND sub.student_id=e.student_id)`, [stamp, oneHour]);
  const [upcoming] = await pool.execute(`SELECT a.id AS assignment_id,a.course_id,a.title,DATE_FORMAT(a.due_at,'%Y-%m-%d %H:%i') AS due_at_utc,e.student_id,'24h' AS reminder_type
    FROM lms_assignments a JOIN course_enrollments e ON e.course_id=a.course_id AND e.enrollment_status IN ('active','completed')
    JOIN students s ON s.id=e.student_id AND s.is_active=1 AND s.is_verified=1
    WHERE a.status='published' AND a.due_at>? AND a.due_at>? AND a.due_at<=?
      AND NOT EXISTS (SELECT 1 FROM lms_submissions sub WHERE sub.assignment_id=a.id AND sub.student_id=e.student_id)`, [oneHour, stamp, oneDay]);
  let created = 0;
  for (const reminder of [...soon, ...upcoming]) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [insert] = await connection.execute(`INSERT IGNORE INTO lms_assignment_reminders(assignment_id,student_id,reminder_type) VALUES(?,?,?)`, [reminder.assignment_id, reminder.student_id, reminder.reminder_type]);
      if (insert.affectedRows) {
        const hours = reminder.reminder_type === '1h' ? 'within one hour' : 'within 24 hours';
        const due = reminder.due_at_utc;
        await connection.execute(`INSERT INTO lms_notifications(student_id,course_id,title,body,kind,target) VALUES(?,?,?,?,?,?)`, [reminder.student_id, reminder.course_id, 'Assignment deadline reminder', `${reminder.title} is due ${hours} (${due} UTC).`, 'assignment_reminder', 'assignments']);
        created += 1;
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
  return created;
}

function startAssignmentReminderScheduler(intervalMs = 60_000) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await runAssignmentReminderCycle(); }
    catch (error) {
      const details = {
        code: error && typeof error.code === 'string' ? error.code : 'unknown'
      };
      const missingTable = getMissingTableName(error);
      if (missingTable) details.missingTable = missingTable;
      console.error('Assignment reminder cycle failed.', details);
    }
    finally { running = false; }
  };
  void tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}

module.exports = { runAssignmentReminderCycle, startAssignmentReminderScheduler };
