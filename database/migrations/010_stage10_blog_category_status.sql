ALTER TABLE academy_blog_categories
  ADD COLUMN status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  ADD COLUMN sort_order INT UNSIGNED NOT NULL DEFAULT 0;
