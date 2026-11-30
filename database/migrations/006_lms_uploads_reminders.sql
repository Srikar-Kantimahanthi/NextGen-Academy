CREATE TABLE IF NOT EXISTS lms_student_profile_images (
  student_id BIGINT UNSIGNED NOT NULL,
  file_name VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id),
  CONSTRAINT fk_lms_student_profile_images_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS lms_assignment_reminders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  assignment_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  reminder_type ENUM('24h','1h') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_lms_assignment_reminder (assignment_id, student_id, reminder_type),
  KEY ix_lms_assignment_reminders_created (created_at),
  CONSTRAINT fk_lms_assignment_reminders_assignment FOREIGN KEY (assignment_id) REFERENCES lms_assignments(id) ON DELETE CASCADE,
  CONSTRAINT fk_lms_assignment_reminders_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
