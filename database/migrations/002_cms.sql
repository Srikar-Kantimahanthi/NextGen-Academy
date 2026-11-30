CREATE TABLE IF NOT EXISTS website_pages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(100) NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  meta_title VARCHAR(160) NOT NULL DEFAULT '',
  meta_description VARCHAR(320) NOT NULL DEFAULT '',
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_website_pages_slug (slug),
  KEY ix_website_pages_public (status, is_visible, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS website_sections (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  page_id BIGINT UNSIGNED NOT NULL,
  heading VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  image_url VARCHAR(2048) NOT NULL DEFAULT '',
  link_text VARCHAR(80) NOT NULL DEFAULT '',
  link_url VARCHAR(2048) NOT NULL DEFAULT '',
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_website_sections_page_public (page_id, status, is_visible, sort_order),
  CONSTRAINT fk_website_sections_page FOREIGN KEY (page_id) REFERENCES website_pages (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS homepage_banners (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(160) NOT NULL,
  subtitle VARCHAR(500) NOT NULL,
  image_url VARCHAR(2048) NOT NULL DEFAULT '',
  link_text VARCHAR(80) NOT NULL DEFAULT '',
  link_url VARCHAR(2048) NOT NULL DEFAULT '',
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_homepage_banners_public (status, is_visible, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS course_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(100) NOT NULL,
  name VARCHAR(80) NOT NULL,
  description VARCHAR(1000) NOT NULL DEFAULT '',
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_course_categories_slug (slug),
  UNIQUE KEY uq_course_categories_name (name),
  KEY ix_course_categories_public (status, is_visible, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS courses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id BIGINT UNSIGNED NOT NULL,
  slug VARCHAR(100) NOT NULL,
  title VARCHAR(160) NOT NULL,
  level VARCHAR(60) NOT NULL,
  duration VARCHAR(60) NOT NULL,
  mode JSON NOT NULL,
  fee VARCHAR(40) NOT NULL,
  discounted_fee VARCHAR(40) NOT NULL DEFAULT '',
  short_description VARCHAR(500) NOT NULL,
  description TEXT NOT NULL,
  image_url VARCHAR(2048) NOT NULL DEFAULT '',
  trainer_name VARCHAR(100) NOT NULL DEFAULT '',
  prerequisites TEXT NOT NULL,
  learning_outcomes JSON NOT NULL,
  syllabus JSON NOT NULL,
  faqs JSON NOT NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_courses_slug (slug),
  KEY ix_courses_public (status, is_visible, sort_order),
  KEY ix_courses_category_public (category_id, status, is_visible, sort_order),
  CONSTRAINT fk_courses_category FOREIGN KEY (category_id) REFERENCES course_categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO website_pages (slug, title, description, meta_title, meta_description, status, is_visible, sort_order)
VALUES ('home', 'NextGen Academy', 'Practical technology learning and instructor-led sample programmes.', 'NextGen Academy', 'Build practical technology skills at NextGen Academy.', 'published', 1, 0)
ON DUPLICATE KEY UPDATE slug = VALUES(slug);

INSERT INTO homepage_banners (title, subtitle, image_url, link_text, link_url, status, is_visible, sort_order)
SELECT 'Build skills for what is next.', 'Learn in-demand technology with a clear, hands-on approach.', '/assets/images/hero-classroom.svg', 'Explore courses', '/courses.html', 'published', 1, 0
WHERE NOT EXISTS (SELECT 1 FROM homepage_banners WHERE title = 'Build skills for what is next.' AND sort_order = 0);

INSERT INTO course_categories (slug, name, description, status, is_visible, sort_order)
VALUES
  ('development', 'Development', 'Software development and full-stack programmes.', 'published', 1, 0),
  ('data-ai', 'Data & AI', 'Data preparation, analytics and machine learning.', 'published', 1, 1),
  ('quality-engineering', 'Quality Engineering', 'Software testing and automation.', 'published', 1, 2),
  ('cloud-infrastructure', 'Cloud & Infrastructure', 'Cloud services, infrastructure and DevOps.', 'published', 1, 3)
ON DUPLICATE KEY UPDATE slug = VALUES(slug);

INSERT INTO courses
  (category_id, slug, title, level, duration, mode, fee, short_description, description, image_url, trainer_name, prerequisites, learning_outcomes, syllabus, faqs, is_featured, status, is_visible, sort_order)
VALUES
  ((SELECT id FROM course_categories WHERE slug = 'development'), 'java-full-stack', 'Java Full Stack Development', 'Beginner friendly', '6 months', JSON_ARRAY('Online', 'Classroom'), '₹48,000', 'Build robust web applications with Java, Spring Boot, databases and modern frontend fundamentals.', 'Learn to design, build and test full-stack web applications with Java through guided labs and a practical project.', '/assets/images/course-java.svg', 'Rohan Mehta', 'No prior Java experience is required.', JSON_ARRAY('Write object-oriented Java and readable application code', 'Build REST APIs using Spring Boot', 'Model relational data and query it with SQL'), JSON_ARRAY(JSON_OBJECT('title', 'Programming foundations', 'lessons', 'Java syntax, control flow, methods and Git.'), JSON_OBJECT('title', 'Spring Boot APIs', 'lessons', 'Dependency injection, REST design and validation.')), JSON_ARRAY(), 1, 'published', 1, 0),
  ((SELECT id FROM course_categories WHERE slug = 'development'), 'python-full-stack', 'Python Full Stack Development', 'Beginner friendly', '5 months', JSON_ARRAY('Online', 'Classroom'), '₹42,000', 'Go from Python foundations to APIs and polished, data-backed web application projects.', 'Explore a practical full-stack path using Python, web APIs, relational data and guided project work.', '/assets/images/course-python.svg', 'Meera Nair', 'No professional programming experience required.', JSON_ARRAY('Use Python data structures, functions and modules', 'Build server-rendered applications and REST APIs'), JSON_ARRAY(JSON_OBJECT('title', 'Python foundations', 'lessons', 'Syntax, collections, functions and modules.'), JSON_OBJECT('title', 'Application development', 'lessons', 'Routing, templates, forms and REST APIs.')), JSON_ARRAY(), 1, 'published', 1, 1),
  ((SELECT id FROM course_categories WHERE slug = 'data-ai'), 'data-science', 'Data Science & Analytics', 'Intermediate', '5 months', JSON_ARRAY('Online', 'Classroom'), '₹46,000', 'Turn raw datasets into useful analysis with Python, statistics, visualisation and machine learning.', 'Build a sound data-science workflow, from preparing data to communicating analysis and limitations.', '/assets/images/course-data.svg', 'Arjun Rao', 'Basic numeracy and some exposure to spreadsheets or programming are recommended.', JSON_ARRAY('Prepare and explore datasets with Python', 'Explain statistical concepts and model evaluation'), JSON_ARRAY(JSON_OBJECT('title', 'Python for analysis', 'lessons', 'Jupyter, NumPy, pandas and data cleaning.'), JSON_OBJECT('title', 'Statistics and exploration', 'lessons', 'Distributions, sampling and data quality.')), JSON_ARRAY(), 1, 'published', 1, 2),
  ((SELECT id FROM course_categories WHERE slug = 'quality-engineering'), 'software-testing', 'Software Testing & Automation', 'Beginner friendly', '4 months', JSON_ARRAY('Online', 'Classroom'), '₹36,000', 'Develop a quality mindset through test design, web testing, API checks and automation fundamentals.', 'Learn to uncover risks early and communicate software behaviour clearly through testing practice.', '/assets/images/course-testing.svg', 'Kavya Iyer', 'No testing experience required.', JSON_ARRAY('Design clear, risk-based test cases', 'Test REST API requests and responses'), JSON_ARRAY(JSON_OBJECT('title', 'Testing foundations', 'lessons', 'Quality principles, test levels and risk.'), JSON_OBJECT('title', 'API and data checks', 'lessons', 'HTTP, JSON, REST API testing and SQL checks.')), JSON_ARRAY(), 1, 'published', 1, 3),
  ((SELECT id FROM course_categories WHERE slug = 'cloud-infrastructure'), 'aws-cloud', 'AWS Cloud Computing', 'Intermediate', '3 months', JSON_ARRAY('Online', 'Classroom'), '₹34,000', 'Understand cloud architecture, core AWS services, identity, networking and deployment concepts.', 'Build a practical mental model for cloud systems and learn how AWS services fit together.', '/assets/images/course-cloud.svg', 'Sanjay Kulkarni', 'General IT familiarity is useful. Cloud experience is not required.', JSON_ARRAY('Explain core cloud computing concepts', 'Describe common compute, storage and network services'), JSON_ARRAY(JSON_OBJECT('title', 'Cloud fundamentals', 'lessons', 'Cloud models, regions and shared responsibility.'), JSON_OBJECT('title', 'Networking and identity', 'lessons', 'Virtual networks, access roles and least privilege.')), JSON_ARRAY(), 1, 'published', 1, 4),
  ((SELECT id FROM course_categories WHERE slug = 'cloud-infrastructure'), 'devops-engineering', 'DevOps Engineering', 'Intermediate', '4 months', JSON_ARRAY('Online', 'Classroom'), '₹39,000', 'Explore Linux, version control, containers, CI/CD and monitoring through practical workflows.', 'Understand collaboration and automation practices that help teams deliver software reliably.', '/assets/images/course-devops.svg', 'Sanjay Kulkarni', 'Basic command-line and software-development familiarity are recommended.', JSON_ARRAY('Navigate Linux and version-control workflows', 'Design a basic CI/CD pipeline'), JSON_ARRAY(JSON_OBJECT('title', 'Linux and Git workflows', 'lessons', 'Shell fundamentals, Git branching and collaboration.'), JSON_OBJECT('title', 'CI/CD fundamentals', 'lessons', 'Build automation, checks and release stages.')), JSON_ARRAY(), 1, 'published', 1, 5)
ON DUPLICATE KEY UPDATE slug = VALUES(slug);
