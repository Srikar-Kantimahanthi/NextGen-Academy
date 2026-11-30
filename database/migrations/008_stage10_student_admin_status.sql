CREATE TABLE IF NOT EXISTS admin_student_account_status (
  student_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  status ENUM('active','inactive','suspended') NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_admin_student_status_student FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_admin_student_status_admin FOREIGN KEY(changed_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS student_login_activity (
  student_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  last_login_at DATETIME NOT NULL,
  CONSTRAINT fk_student_login_activity_student FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
