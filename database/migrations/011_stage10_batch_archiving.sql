ALTER TABLE academy_batches
  MODIFY COLUMN status ENUM('upcoming','active','completed','cancelled','archived') NOT NULL DEFAULT 'upcoming';
