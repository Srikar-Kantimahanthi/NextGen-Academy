require('dotenv').config({ path: require('node:path').resolve(__dirname, '..', '.env') });

const fs = require('node:fs/promises');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { getConnectionPool } = require('../backend/config/database');

const TRAINER_MIGRATION = '012_course_trainer_association.sql';

function trainerSchemaConflict(objectDescription) {
  return new Error(`Migration 012 cannot continue: existing ${objectDescription} does not match the expected courses trainer association definition.`);
}

async function ensureTrainerIdColumn(pool) {
  const [columns] = await pool.execute(
    `SELECT column_type, is_nullable, column_default, extra
     FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    ['courses', 'trainer_id']
  );
  if (columns.length) {
    const column = columns[0];
    if (String(column.column_type).toLowerCase() !== 'bigint unsigned'
      || String(column.is_nullable).toUpperCase() !== 'YES'
      || column.column_default != null
      || String(column.extra || '') !== '') {
      throw trainerSchemaConflict('courses.trainer_id column');
    }
    return;
  }

  await pool.query('ALTER TABLE courses ADD COLUMN IF NOT EXISTS trainer_id BIGINT UNSIGNED NULL AFTER trainer_name');
  const [created] = await pool.execute(
    `SELECT column_type, is_nullable, column_default, extra
     FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    ['courses', 'trainer_id']
  );
  if (created.length !== 1 || String(created[0].column_type).toLowerCase() !== 'bigint unsigned'
    || String(created[0].is_nullable).toUpperCase() !== 'YES'
    || created[0].column_default != null || String(created[0].extra || '') !== '') {
    throw trainerSchemaConflict('courses.trainer_id column after add');
  }
}

async function ensureTrainerIndex(pool) {
  const [indexes] = await pool.execute(
    `SELECT column_name, seq_in_index, non_unique
     FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?
     ORDER BY seq_in_index`,
    ['courses', 'ix_courses_trainer']
  );
  if (indexes.length) {
    if (indexes.length !== 1 || indexes[0].column_name !== 'trainer_id'
      || Number(indexes[0].seq_in_index) !== 1 || Number(indexes[0].non_unique) !== 1) {
      throw trainerSchemaConflict('ix_courses_trainer index');
    }
    return;
  }

  await pool.query('ALTER TABLE courses ADD INDEX IF NOT EXISTS ix_courses_trainer (trainer_id)');
  const [created] = await pool.execute(
    `SELECT column_name, seq_in_index, non_unique
     FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?
     ORDER BY seq_in_index`,
    ['courses', 'ix_courses_trainer']
  );
  if (created.length !== 1 || created[0].column_name !== 'trainer_id'
    || Number(created[0].seq_in_index) !== 1 || Number(created[0].non_unique) !== 1) {
    throw trainerSchemaConflict('ix_courses_trainer index after add');
  }
}

async function readTrainerForeignKey(pool) {
  const [rows] = await pool.execute(
    `SELECT tc.constraint_type, kcu.column_name, kcu.ordinal_position,
            kcu.referenced_table_schema, kcu.referenced_table_name,
            kcu.referenced_column_name, rc.delete_rule, rc.update_rule,
            (kcu.referenced_table_schema = DATABASE()) AS same_schema
     FROM information_schema.table_constraints tc
     LEFT JOIN information_schema.key_column_usage kcu
       ON kcu.constraint_schema = tc.constraint_schema
      AND kcu.table_name = tc.table_name
      AND kcu.constraint_name = tc.constraint_name
     LEFT JOIN information_schema.referential_constraints rc
       ON rc.constraint_schema = tc.constraint_schema
      AND rc.table_name = tc.table_name
      AND rc.constraint_name = tc.constraint_name
     WHERE tc.constraint_schema = DATABASE()
       AND tc.table_name = ? AND tc.constraint_name = ?`,
    ['courses', 'fk_courses_trainer']
  );
  return rows;
}

function isExpectedTrainerForeignKey(rows) {
  if (rows.length !== 1) return false;
  const row = rows[0];
  return row.constraint_type === 'FOREIGN KEY'
    && row.column_name === 'trainer_id'
    && Number(row.ordinal_position) === 1
    && Number(row.same_schema) === 1
    && row.referenced_table_name === 'academy_trainers'
    && row.referenced_column_name === 'id'
    && String(row.delete_rule).toUpperCase() === 'SET NULL'
    && String(row.update_rule).toUpperCase() === 'NO ACTION';
}

async function ensureTrainerForeignKey(pool) {
  const existing = await readTrainerForeignKey(pool);
  if (existing.length) {
    if (!isExpectedTrainerForeignKey(existing)) throw trainerSchemaConflict('fk_courses_trainer foreign key');
    return;
  }

  try {
    await pool.query(
      'ALTER TABLE courses ADD CONSTRAINT fk_courses_trainer FOREIGN KEY (trainer_id) REFERENCES academy_trainers(id) ON DELETE SET NULL'
    );
  } catch (error) {
    // A concurrent migrator may have added the constraint after our first catalog read.
    const raced = await readTrainerForeignKey(pool);
    if (isExpectedTrainerForeignKey(raced)) return;
    if (raced.length) throw trainerSchemaConflict('fk_courses_trainer foreign key');
    throw error;
  }

  const created = await readTrainerForeignKey(pool);
  if (!isExpectedTrainerForeignKey(created)) throw trainerSchemaConflict('fk_courses_trainer foreign key after add');
}

async function applyMigrationStatement(pool, migrationName, statement) {
  if (migrationName === TRAINER_MIGRATION) {
    if (/^ALTER\s+TABLE\s+`?courses`?\s+ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?`?trainer_id`?/i.test(statement)) {
      await ensureTrainerIdColumn(pool);
      return;
    }
    if (/^ALTER\s+TABLE\s+`?courses`?\s+ADD\s+(?:INDEX|KEY)\s+(?:IF\s+NOT\s+EXISTS\s+)?`?ix_courses_trainer`?/i.test(statement)) {
      await ensureTrainerIndex(pool);
      return;
    }
    if (/^ALTER\s+TABLE\s+`?courses`?\s+ADD\s+CONSTRAINT\s+`?fk_courses_trainer`?\s+FOREIGN\s+KEY/i.test(statement)) {
      await ensureTrainerForeignKey(pool);
      return;
    }
  }
  await pool.query(statement);
}

async function run() {
  const databaseName = process.env.DB_NAME;
  if (!databaseName || !/^[A-Za-z0-9_]+$/.test(databaseName)) {
    throw new Error('DB_NAME must be configured and contain only letters, numbers, or underscores.');
  }
  const migrationCredentialsConfigured = Boolean(process.env.DB_MIGRATION_USER || process.env.DB_MIGRATION_PASSWORD);
  if (migrationCredentialsConfigured && (!process.env.DB_MIGRATION_USER || process.env.DB_MIGRATION_PASSWORD === undefined)) {
    throw new Error('Set both DB_MIGRATION_USER and DB_MIGRATION_PASSWORD, or leave both unset.');
  }
  const runtimeUser = process.env.DB_USER;
  const runtimePassword = process.env.DB_PASSWORD;
  const config = {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: migrationCredentialsConfigured ? process.env.DB_MIGRATION_USER : runtimeUser,
    password: migrationCredentialsConfigured ? process.env.DB_MIGRATION_PASSWORD : runtimePassword,
    ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2' } : undefined
  };
  if (!config.host || !config.user || config.password === undefined
    || !Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error('Configure DB_HOST, DB_PORT, DB_USER, and DB_PASSWORD before running migrations.');
  }

  const bootstrap = await mysql.createConnection(config);
  try {
    await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  } finally {
    await bootstrap.end();
  }

  process.env.DB_USER = config.user;
  process.env.DB_PASSWORD = config.password;
  const pool = getConnectionPool();
  try {
    await pool.execute(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        migration_name VARCHAR(190) NOT NULL PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    );
    const migrationDirectory = path.resolve(__dirname, '..', 'database', 'migrations');
    const migrations = (await fs.readdir(migrationDirectory))
      .filter(name => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
      .sort();
    for (const migrationName of migrations) {
      const [existing] = await pool.execute('SELECT migration_name FROM schema_migrations WHERE migration_name = ?', [migrationName]);
      if (existing.length) continue;
      const contents = await fs.readFile(path.join(migrationDirectory, migrationName), 'utf8');
      const statements = contents.split(';').map(statement => statement.trim()).filter(Boolean);
      for (const statement of statements) await applyMigrationStatement(pool, migrationName, statement);
      await pool.execute('INSERT INTO schema_migrations (migration_name) VALUES (?)', [migrationName]);
      console.log(`Applied ${migrationName}`);
    }
    console.log('Database migrations completed.');
  } finally {
    await pool.end();
    process.env.DB_USER = runtimeUser;
    process.env.DB_PASSWORD = runtimePassword;
  }
}

if (require.main === module) {
  run().catch(error => {
    console.error(error.message || 'Database migration failed.');
    process.exitCode = 1;
  });
}

module.exports = {
  applyMigrationStatement,
  ensureTrainerForeignKey,
  ensureTrainerIdColumn,
  ensureTrainerIndex,
  isExpectedTrainerForeignKey,
  run
};
