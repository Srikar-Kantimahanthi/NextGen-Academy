CREATE TABLE IF NOT EXISTS admin_activity_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id BIGINT UNSIGNED NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  metadata JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id), KEY ix_admin_activity_created (created_at), KEY ix_admin_activity_admin (admin_id, created_at), KEY ix_admin_activity_entity (entity_type, entity_id, created_at),
  CONSTRAINT fk_admin_activity_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS admin_permissions (
  admin_id BIGINT UNSIGNED NOT NULL,
  permission_key VARCHAR(80) NOT NULL,
  granted_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (admin_id, permission_key),
  CONSTRAINT fk_admin_permission_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE,
  CONSTRAINT fk_admin_permission_grantor FOREIGN KEY (granted_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_enquiries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL, email VARCHAR(254) NOT NULL, phone VARCHAR(24) NOT NULL,
  subject VARCHAR(160) NOT NULL DEFAULT '', course_id BIGINT UNSIGNED NULL, course_title VARCHAR(160) NOT NULL DEFAULT '', message TEXT NOT NULL,
  status ENUM('new','contacted','follow_up','converted','closed') NOT NULL DEFAULT 'new', assigned_admin_id BIGINT UNSIGNED NULL,
  follow_up_at DATETIME NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id), KEY ix_enquiry_status_created (status, created_at), KEY ix_enquiry_email (email), KEY ix_enquiry_assignee (assigned_admin_id, status),
  CONSTRAINT fk_enquiry_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  CONSTRAINT fk_enquiry_admin FOREIGN KEY (assigned_admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS enquiry_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, enquiry_id BIGINT UNSIGNED NOT NULL, admin_id BIGINT UNSIGNED NULL,
  kind ENUM('note','response','status','assignment','follow_up') NOT NULL, body TEXT NOT NULL, metadata JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (id), KEY ix_enquiry_history (enquiry_id, created_at),
  CONSTRAINT fk_enquiry_history_enquiry FOREIGN KEY (enquiry_id) REFERENCES academy_enquiries(id) ON DELETE CASCADE,
  CONSTRAINT fk_enquiry_history_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_trainers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, name VARCHAR(100) NOT NULL, slug VARCHAR(120) NOT NULL, image_url VARCHAR(2048) NOT NULL DEFAULT '',
  designation VARCHAR(120) NOT NULL DEFAULT '', email VARCHAR(254) NOT NULL DEFAULT '', phone VARCHAR(24) NOT NULL DEFAULT '', biography TEXT NOT NULL,
  qualifications TEXT NOT NULL, expertise JSON NOT NULL, experience VARCHAR(120) NOT NULL DEFAULT '', social_links JSON NOT NULL,
  status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft', sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(id), UNIQUE KEY uq_academy_trainers_slug(slug), KEY ix_trainers_public(status,sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_batches (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, course_id BIGINT UNSIGNED NOT NULL, trainer_id BIGINT UNSIGNED NULL, name VARCHAR(140) NOT NULL,
  description TEXT NOT NULL, starts_at DATETIME NOT NULL, ends_at DATETIME NOT NULL, schedule VARCHAR(500) NOT NULL DEFAULT '', capacity SMALLINT UNSIGNED NOT NULL,
  status ENUM('upcoming','active','completed','cancelled') NOT NULL DEFAULT 'upcoming', created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, PRIMARY KEY(id), KEY ix_batch_status_dates(status,starts_at), KEY ix_batch_course(course_id),
  CONSTRAINT fk_academy_batch_course FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_academy_batch_trainer FOREIGN KEY(trainer_id) REFERENCES academy_trainers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_batch_enrollments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, batch_id BIGINT UNSIGNED NOT NULL, student_id BIGINT UNSIGNED NOT NULL,
  status ENUM('active','transferred','withdrawn','completed') NOT NULL DEFAULT 'active', enrolled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(id), UNIQUE KEY uq_batch_student(batch_id,student_id), KEY ix_batch_enrollment_student(student_id,status),
  CONSTRAINT fk_batch_enrollment_batch FOREIGN KEY(batch_id) REFERENCES academy_batches(id) ON DELETE RESTRICT,
  CONSTRAINT fk_batch_enrollment_student FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_blog_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, name VARCHAR(100) NOT NULL, slug VARCHAR(120) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(id), UNIQUE KEY uq_blog_category_slug(slug), UNIQUE KEY uq_blog_category_name(name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_blog_posts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, category_id BIGINT UNSIGNED NULL, title VARCHAR(180) NOT NULL, slug VARCHAR(180) NOT NULL,
  excerpt VARCHAR(1000) NOT NULL DEFAULT '', content MEDIUMTEXT NOT NULL, author VARCHAR(120) NOT NULL DEFAULT '', image_url VARCHAR(2048) NOT NULL DEFAULT '',
  published_at DATETIME NULL, status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft', sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(id), UNIQUE KEY uq_blog_post_slug(slug), KEY ix_blog_public(status,published_at,sort_order),
  CONSTRAINT fk_blog_category FOREIGN KEY(category_id) REFERENCES academy_blog_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_testimonials (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, name VARCHAR(100) NOT NULL, course_title VARCHAR(160) NOT NULL DEFAULT '', quote TEXT NOT NULL,
  image_url VARCHAR(2048) NOT NULL DEFAULT '', rating TINYINT UNSIGNED NOT NULL DEFAULT 5, status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  sort_order INT UNSIGNED NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(id), KEY ix_testimonials_public(status,sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_placements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, student_name VARCHAR(100) NOT NULL, company VARCHAR(140) NOT NULL, designation VARCHAR(140) NOT NULL,
  course_title VARCHAR(160) NOT NULL DEFAULT '', description TEXT NOT NULL, image_url VARCHAR(2048) NOT NULL DEFAULT '', placed_at DATE NULL,
  status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft', sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(id), KEY ix_placements_public(status,sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_announcements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, title VARCHAR(180) NOT NULL, body TEXT NOT NULL, starts_at DATETIME NULL, ends_at DATETIME NULL,
  status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft', sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(id), KEY ix_announcements_public(status,starts_at,ends_at,sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_settings (
  setting_key VARCHAR(100) NOT NULL, setting_value TEXT NOT NULL, is_public TINYINT(1) NOT NULL DEFAULT 1,
  updated_by BIGINT UNSIGNED NULL, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(setting_key), CONSTRAINT fk_setting_admin FOREIGN KEY(updated_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS academy_media (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, original_name VARCHAR(180) NOT NULL, stored_name VARCHAR(100) NOT NULL, mime_type VARCHAR(100) NOT NULL,
  file_size INT UNSIGNED NOT NULL, category ENUM('image','document') NOT NULL, is_private TINYINT(1) NOT NULL DEFAULT 0,
  uploaded_by BIGINT UNSIGNED NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(id), UNIQUE KEY uq_media_stored_name(stored_name), KEY ix_media_category(category,created_at),
  CONSTRAINT fk_media_admin FOREIGN KEY(uploaded_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS admin_login_activity (
  admin_id BIGINT UNSIGNED NOT NULL PRIMARY KEY, last_login_at DATETIME NOT NULL,
  CONSTRAINT fk_admin_login_activity_admin FOREIGN KEY(admin_id) REFERENCES admins(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
