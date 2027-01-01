ALTER TABLE course_enrollments
  ADD COLUMN enrollment_source ENUM('normal', 'test') NOT NULL DEFAULT 'normal' AFTER enrollment_status;

ALTER TABLE course_enrollments
  ADD COLUMN test_reason VARCHAR(255) NULL AFTER completed_at;

ALTER TABLE course_enrollments
  ADD COLUMN test_granted_by_admin_id BIGINT UNSIGNED NULL AFTER test_reason;

ALTER TABLE course_enrollments
  ADD KEY ix_course_enrollments_source (enrollment_source, enrolled_at);

ALTER TABLE course_enrollments
  ADD CONSTRAINT fk_course_enrollments_test_admin
    FOREIGN KEY (test_granted_by_admin_id) REFERENCES admins (id) ON DELETE SET NULL;
