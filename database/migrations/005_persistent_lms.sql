CREATE TABLE IF NOT EXISTS lms_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  course_id BIGINT UNSIGNED NOT NULL,
  module_id BIGINT UNSIGNED NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  instructions TEXT NOT NULL,
  due_at DATETIME NULL,
  max_marks DECIMAL(8,2) NOT NULL DEFAULT 100,
  allow_resubmission TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('published','archived') NOT NULL DEFAULT 'published',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id), KEY ix_lms_assignments_course_due (course_id,status,due_at),
  CONSTRAINT fk_lms_assignments_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_lms_assignments_module FOREIGN KEY (module_id) REFERENCES course_modules(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS lms_submissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  assignment_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  answer TEXT NOT NULL,
  attachment_name VARCHAR(255) NULL,
  attachment_path VARCHAR(512) NULL,
  status ENUM('submitted','late','reviewed','resubmitted') NOT NULL DEFAULT 'submitted',
  marks DECIMAL(8,2) NULL,
  feedback TEXT NULL,
  submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(id), UNIQUE KEY uq_lms_submission_assignment_student(assignment_id,student_id),
  KEY ix_lms_submissions_student_status(student_id,status),
  CONSTRAINT fk_lms_submissions_assignment FOREIGN KEY(assignment_id) REFERENCES lms_assignments(id) ON DELETE CASCADE,
  CONSTRAINT fk_lms_submissions_student FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS lms_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, student_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NULL, lesson_id BIGINT UNSIGNED NULL,
  title VARCHAR(180) NOT NULL DEFAULT '', body TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(id), KEY ix_lms_notes_student_updated(student_id,updated_at),
  CONSTRAINT fk_lms_notes_student FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_lms_notes_course FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE SET NULL,
  CONSTRAINT fk_lms_notes_lesson FOREIGN KEY(lesson_id) REFERENCES course_lessons(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS lms_notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, student_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NULL, title VARCHAR(180) NOT NULL, body TEXT NOT NULL,
  kind VARCHAR(40) NOT NULL DEFAULT 'update', target VARCHAR(80) NOT NULL DEFAULT 'dashboard',
  read_at DATETIME NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(id), KEY ix_lms_notifications_student_read(student_id,read_at,created_at),
  CONSTRAINT fk_lms_notifications_student FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_lms_notifications_course FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS lms_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, course_id BIGINT UNSIGNED NULL,
  title VARCHAR(180) NOT NULL, description TEXT NOT NULL,
  event_type ENUM('class','announcement','schedule','other') NOT NULL DEFAULT 'other',
  starts_at DATETIME NOT NULL, ends_at DATETIME NULL, created_by_admin_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(id), KEY ix_lms_events_starts(starts_at), KEY ix_lms_events_course_starts(course_id,starts_at),
  CONSTRAINT fk_lms_events_course FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_lms_events_admin FOREIGN KEY(created_by_admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS lms_certificates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, student_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NOT NULL, certificate_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(id), UNIQUE KEY uq_lms_certificate_student_course(student_id,course_id),
  UNIQUE KEY uq_lms_certificate_code(certificate_code),
  CONSTRAINT fk_lms_certificates_student FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_lms_certificates_course FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO lms_certificates (student_id, course_id, certificate_code, issued_at)
  SELECT cc.student_id, cc.course_id, UPPER(REPLACE(UUID(), '-', '')), cc.completed_at
  FROM course_completions cc;

CREATE TABLE IF NOT EXISTS lms_support_tickets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, student_id BIGINT UNSIGNED NOT NULL,
  category VARCHAR(40) NOT NULL, subject VARCHAR(180) NOT NULL,
  status ENUM('open','in_progress','resolved','closed') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(id), KEY ix_lms_tickets_student_status(student_id,status,updated_at), KEY ix_lms_tickets_status(status,updated_at),
  CONSTRAINT fk_lms_tickets_student FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS lms_ticket_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, ticket_id BIGINT UNSIGNED NOT NULL,
  author_type ENUM('student','admin') NOT NULL, student_id BIGINT UNSIGNED NULL,
  admin_id BIGINT UNSIGNED NULL, body TEXT NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(id), KEY ix_lms_ticket_messages_ticket(ticket_id,created_at),
  CONSTRAINT fk_lms_ticket_messages_ticket FOREIGN KEY(ticket_id) REFERENCES lms_support_tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_lms_ticket_messages_student FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE SET NULL,
  CONSTRAINT fk_lms_ticket_messages_admin FOREIGN KEY(admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
