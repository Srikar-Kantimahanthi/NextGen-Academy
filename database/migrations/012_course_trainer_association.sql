ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS trainer_id BIGINT UNSIGNED NULL AFTER trainer_name;

ALTER TABLE courses
  ADD INDEX IF NOT EXISTS ix_courses_trainer (trainer_id);

ALTER TABLE courses
  ADD CONSTRAINT fk_courses_trainer
  FOREIGN KEY (trainer_id) REFERENCES academy_trainers(id) ON DELETE SET NULL;

UPDATE courses c
JOIN (
  SELECT name, MIN(id) AS id
  FROM academy_trainers
  GROUP BY name
  HAVING COUNT(*) = 1
) t ON t.name = c.trainer_name
SET c.trainer_id = t.id
WHERE c.trainer_id IS NULL AND c.trainer_name <> '';
