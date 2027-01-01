const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const {
  applyMigrationStatement,
  ensureTrainerForeignKey,
  ensureTrainerIdColumn,
  ensureTrainerIndex
} = require('../scripts/migrate');

const migrationName = '012_course_trainer_association.sql';

function expectedForeignKey() {
  return {
    constraint_type: 'FOREIGN KEY',
    column_name: 'trainer_id',
    ordinal_position: 1,
    referenced_table_schema: 'test_schema',
    referenced_table_name: 'academy_trainers',
    referenced_column_name: 'id',
    delete_rule: 'SET NULL',
    update_rule: 'NO ACTION',
    same_schema: 1
  };
}

function mockPool(initial = {}) {
  const state = {
    column: initial.column || null,
    indexes: initial.indexes || [],
    foreignKey: initial.foreignKey || [],
    ddl: [],
    dml: []
  };
  return {
    state,
    async execute(sql) {
      if (sql.includes('information_schema.columns')) return [state.column ? [state.column] : []];
      if (sql.includes('information_schema.statistics')) return [state.indexes];
      if (sql.includes('information_schema.table_constraints')) return [state.foreignKey];
      throw new Error(`Unexpected metadata query: ${sql}`);
    },
    async query(sql) {
      state.ddl.push(sql);
      if (sql.includes('ADD COLUMN IF NOT EXISTS trainer_id')) {
        if (!state.column) state.column = { column_type: 'bigint unsigned', is_nullable: 'YES', column_default: null, extra: '' };
      } else if (sql.includes('ADD INDEX IF NOT EXISTS ix_courses_trainer')) {
        if (!state.indexes.length) state.indexes = [{ column_name: 'trainer_id', seq_in_index: 1, non_unique: 1 }];
      } else if (sql.includes('ADD CONSTRAINT fk_courses_trainer')) {
        if (state.foreignKey.length) throw new Error('Duplicate constraint race');
        state.foreignKey = [expectedForeignKey()];
      } else {
        state.dml.push(sql);
      }
      return [[], []];
    }
  };
}

test('migration 012 can resume when its column and index were already added', async () => {
  const pool = mockPool({
    column: { column_type: 'bigint unsigned', is_nullable: 'YES', column_default: null, extra: '' },
    indexes: [{ column_name: 'trainer_id', seq_in_index: 1, non_unique: 1 }]
  });

  await applyMigrationStatement(pool, migrationName, 'ALTER TABLE courses ADD COLUMN IF NOT EXISTS trainer_id BIGINT UNSIGNED NULL AFTER trainer_name');
  await applyMigrationStatement(pool, migrationName, 'ALTER TABLE courses ADD INDEX IF NOT EXISTS ix_courses_trainer (trainer_id)');
  await applyMigrationStatement(pool, migrationName, 'ALTER TABLE courses ADD CONSTRAINT fk_courses_trainer FOREIGN KEY (trainer_id) REFERENCES academy_trainers(id) ON DELETE SET NULL');

  assert.equal(pool.state.ddl.length, 1, 'only the missing foreign key should be created');
  assert.deepEqual(pool.state.foreignKey, [expectedForeignKey()]);
});

test('migration 012 creates each missing schema object as its own operation', async () => {
  const pool = mockPool();
  await applyMigrationStatement(pool, migrationName, 'ALTER TABLE courses ADD COLUMN IF NOT EXISTS trainer_id BIGINT UNSIGNED NULL AFTER trainer_name');
  await applyMigrationStatement(pool, migrationName, 'ALTER TABLE courses ADD INDEX IF NOT EXISTS ix_courses_trainer (trainer_id)');
  await applyMigrationStatement(pool, migrationName, 'ALTER TABLE courses ADD CONSTRAINT fk_courses_trainer FOREIGN KEY (trainer_id) REFERENCES academy_trainers(id) ON DELETE SET NULL');

  assert.equal(pool.state.ddl.length, 3);
  assert.deepEqual(pool.state.column, { column_type: 'bigint unsigned', is_nullable: 'YES', column_default: null, extra: '' });
  assert.deepEqual(pool.state.indexes, [{ column_name: 'trainer_id', seq_in_index: 1, non_unique: 1 }]);
  assert.deepEqual(pool.state.foreignKey, [expectedForeignKey()]);
});

test('migration 012 skips an exact existing foreign key with expected delete and update rules', async () => {
  const pool = mockPool({ foreignKey: [expectedForeignKey()] });
  await ensureTrainerForeignKey(pool);
  assert.equal(pool.state.ddl.length, 0);
});

test('migration 012 adds a missing foreign key', async () => {
  const pool = mockPool();
  await ensureTrainerForeignKey(pool);
  assert.equal(pool.state.ddl.length, 1);
  assert.deepEqual(pool.state.foreignKey, [expectedForeignKey()]);
});

test('migration 012 rejects conflicting existing column, index, and foreign key definitions', async () => {
  await assert.rejects(
    ensureTrainerIdColumn(mockPool({ column: { column_type: 'bigint', is_nullable: 'YES', column_default: null, extra: '' } })),
    /existing courses\.trainer_id column does not match/
  );
  await assert.rejects(
    ensureTrainerIndex(mockPool({ indexes: [{ column_name: 'other_column', seq_in_index: 1, non_unique: 1 }] })),
    /existing ix_courses_trainer index does not match/
  );
  await assert.rejects(
    ensureTrainerForeignKey(mockPool({ foreignKey: [{ ...expectedForeignKey(), referenced_table_name: 'other_trainers' }] })),
    /existing fk_courses_trainer foreign key does not match/
  );
  await assert.rejects(
    ensureTrainerForeignKey(mockPool({ foreignKey: [{ ...expectedForeignKey(), delete_rule: 'CASCADE' }] })),
    /existing fk_courses_trainer foreign key does not match/
  );
  await assert.rejects(
    ensureTrainerForeignKey(mockPool({ foreignKey: [{ ...expectedForeignKey(), update_rule: 'CASCADE' }] })),
    /existing fk_courses_trainer foreign key does not match/
  );
});

test('migration 012 preserves unique-name-only trainer backfill', async () => {
  const migration = await fs.readFile(
    path.resolve(__dirname, '..', 'database', 'migrations', migrationName),
    'utf8'
  );
  assert.match(migration, /GROUP BY name\s+HAVING COUNT\(\*\) = 1/);
  assert.match(migration, /WHERE c\.trainer_id IS NULL AND c\.trainer_name <> ''/);
});
