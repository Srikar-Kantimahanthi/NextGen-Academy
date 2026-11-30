require('dotenv').config({ path: require('node:path').resolve(__dirname, '..', '.env') });

const { getConnectionPool, closeDatabasePool } = require('../backend/config/database');
const { validateCmsPayload } = require('../backend/services/cms.validation');

const categories = [
  { slug: 'web-development', name: 'Web Development', description: 'Practical web development and modern full-stack courses.', sortOrder: 10 },
  { slug: 'programming', name: 'Programming', description: 'Programming foundations and applied software development courses.', sortOrder: 11 },
  { slug: 'design', name: 'Design', description: 'User interface, user experience and digital product design courses.', sortOrder: 12 },
  { slug: 'data-analytics', name: 'Data Analytics', description: 'Data analysis, visualization and analytics project courses.', sortOrder: 13 }
];

const courses = [
  {
    slug: 'complete-web-development-bootcamp',
    title: 'Complete Web Development Bootcamp',
    categorySlug: 'web-development',
    level: 'Beginner',
    duration: '8 weeks',
    fee: '₹2,999',
    shortDescription: 'Build modern websites with HTML, CSS and JavaScript from the ground up.',
    description: 'Learn HTML, CSS, JavaScript and modern website development from scratch.',
    outcomes: ['Build semantic and responsive web pages', 'Use JavaScript for interactive user experiences', 'Create and deploy a complete website'],
    modules: [
      { title: 'Web Foundations', description: 'Learn the core technologies used to structure and style websites.', lessons: [
        ['HTML Document Structure', 'Create semantic HTML pages with headings, sections, links, images and forms.'],
        ['CSS Layout and Styling', 'Style web pages with selectors, typography, spacing, colors and the box model.'],
        ['Responsive Web Design', 'Build layouts that adapt to phones, tablets and desktop screens.']
      ]},
      { title: 'JavaScript and Projects', description: 'Add behavior to websites and build a complete practical project.', lessons: [
        ['JavaScript Fundamentals', 'Use variables, data types, conditions, loops and functions in JavaScript.'],
        ['DOM and Browser Events', 'Read and update page content and respond to clicks and form events.'],
        ['Website Project', 'Plan, build and test a complete responsive website project.']
      ]}
    ]
  },
  {
    slug: 'python-programming-masterclass',
    title: 'Python Programming Masterclass',
    categorySlug: 'programming',
    level: 'Beginner',
    duration: '6 weeks',
    fee: '₹2,499',
    shortDescription: 'Master Python fundamentals through coding exercises and practical projects.',
    description: 'Learn Python fundamentals, programming concepts, functions, OOP and practical projects.',
    outcomes: ['Write clear Python programs', 'Use functions and object-oriented patterns', 'Complete a practical Python project'],
    modules: [
      { title: 'Python Essentials', description: 'Build a strong foundation in Python syntax and core data structures.', lessons: [
        ['Python Syntax and Variables', 'Set up Python and use variables, values and basic operators.'],
        ['Control Flow', 'Make decisions and repeat work with conditions and loops.'],
        ['Collections and Functions', 'Work with lists, dictionaries, tuples and reusable functions.']
      ]},
      { title: 'Object-Oriented Python', description: 'Organize Python applications with classes and practical projects.', lessons: [
        ['Classes and Objects', 'Model applications with classes, attributes and methods.'],
        ['Inheritance and Modules', 'Reuse behavior through inheritance and organize code into modules.'],
        ['Python Project', 'Build, test and document a practical Python application.']
      ]}
    ]
  },
  {
    slug: 'full-stack-development-nodejs',
    title: 'Full Stack Development with Node.js',
    categorySlug: 'web-development',
    level: 'Intermediate',
    duration: '10 weeks',
    fee: '₹3,999',
    shortDescription: 'Build data-backed full-stack applications with Node.js and MySQL.',
    description: 'Learn backend development, Node.js, Express, REST APIs, MySQL and full-stack application development.',
    outcomes: ['Build REST APIs with Express', 'Design and query MySQL data', 'Integrate a frontend with an authenticated backend'],
    modules: [
      { title: 'Backend Foundations', description: 'Learn server-side JavaScript and REST API fundamentals.', lessons: [
        ['Node.js Runtime', 'Use the Node.js runtime, modules and asynchronous functions.'],
        ['Express Application Structure', 'Create routes, middleware and structured Express applications.'],
        ['REST API Design', 'Design resources, HTTP methods, status codes and JSON responses.']
      ]},
      { title: 'Data and Full-Stack Integration', description: 'Connect APIs to MySQL and deliver a complete application.', lessons: [
        ['MySQL Data Modeling', 'Create tables, relationships and parameterized SQL queries.'],
        ['Authentication and Validation', 'Protect endpoints and validate application input.'],
        ['Full-Stack Project', 'Integrate frontend and backend features into a complete application.']
      ]}
    ]
  },
  {
    slug: 'ui-ux-design-fundamentals',
    title: 'UI/UX Design Fundamentals',
    categorySlug: 'design',
    level: 'Beginner',
    duration: '5 weeks',
    fee: '₹1,999',
    shortDescription: 'Learn user-centered interface and experience design from research to prototype.',
    description: 'Learn user interface design, user experience principles, wireframing, prototyping and design fundamentals.',
    outcomes: ['Apply core usability principles', 'Create wireframes and interactive prototypes', 'Run a basic usability review'],
    modules: [
      { title: 'UX Research and Information Design', description: 'Understand users and organize information for useful experiences.', lessons: [
        ['User and Problem Research', 'Gather user needs and frame the design problem.'],
        ['User Flows and Content', 'Map journeys and organize content around user goals.'],
        ['Wireframing', 'Create low-fidelity layouts for key interface states.']
      ]},
      { title: 'Interface Design and Testing', description: 'Turn wireframes into clear interfaces and testable prototypes.', lessons: [
        ['Visual Hierarchy and Layout', 'Use spacing, typography, color and hierarchy effectively.'],
        ['Interactive Prototyping', 'Connect interface screens and define realistic interactions.'],
        ['Usability Review', 'Plan and conduct a basic usability review with actionable findings.']
      ]}
    ]
  },
  {
    slug: 'data-analytics-with-python',
    title: 'Data Analytics with Python',
    categorySlug: 'data-analytics',
    level: 'Intermediate',
    duration: '8 weeks',
    fee: '₹3,499',
    shortDescription: 'Analyze real-world datasets using Python, SQL concepts and visualizations.',
    description: 'Learn data analysis, Python libraries, data visualization and practical analytics projects.',
    outcomes: ['Clean and explore datasets', 'Use Python libraries for analysis', 'Create clear charts and analytics reports'],
    modules: [
      { title: 'Data Preparation', description: 'Load, clean and explore data for reliable analysis.', lessons: [
        ['Data Analysis Environment', 'Set up notebooks and import analysis datasets.'],
        ['Data Cleaning with Pandas', 'Handle missing values, types, duplicates and inconsistent records.'],
        ['Exploratory Data Analysis', 'Summarize distributions, relationships and anomalies.']
      ]},
      { title: 'Visualization and Projects', description: 'Communicate findings and complete an end-to-end analytics project.', lessons: [
        ['Data Visualization', 'Choose and create appropriate charts for analytical questions.'],
        ['SQL for Analytics', 'Filter, join and aggregate structured data for analysis.'],
        ['Analytics Project', 'Frame a question, analyze data and communicate a concise report.']
      ]}
    ]
  }
];

async function ensureCategory(connection, category) {
  const [existing] = await connection.execute(
    'SELECT id FROM course_categories WHERE slug = ? OR name = ? LIMIT 1',
    [category.slug, category.name]
  );
  if (existing[0]) {
    await connection.execute(
      `UPDATE course_categories SET name = ?, description = ?, status = 'published', is_visible = 1,
        sort_order = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?`,
      [category.name, category.description, category.sortOrder, existing[0].id]
    );
    return existing[0].id;
  }
  const values = validateCmsPayload('categories', {
    name: category.name,
    slug: category.slug,
    description: category.description,
    status: 'published',
    is_visible: true,
    sort_order: category.sortOrder
  });
  const [result] = await connection.execute(
    `INSERT INTO course_categories (slug, name, description, status, is_visible, sort_order)
      VALUES (?, ?, ?, 'published', 1, ?)`,
    [values.slug, values.name, values.description, values.sort_order]
  );
  return result.insertId;
}

async function ensureCourse(connection, course, categoryId, sortOrder) {
  const payload = {
    category_id: categoryId,
    slug: course.slug,
    title: course.title,
    level: course.level,
    duration: course.duration,
    mode: ['Online'],
    fee: course.fee,
    discounted_fee: '',
    short_description: course.shortDescription,
    description: course.description,
    image_url: '',
    trainer_name: '',
    prerequisites: 'No prior experience is required for the beginner courses; intermediate learners should know programming fundamentals.',
    learning_outcomes: course.outcomes,
    syllabus: course.modules.map(module => ({ title: module.title, lessons: module.lessons.map(lesson => lesson[0]).join(', ') })),
    faqs: [],
    is_featured: 0,
    status: 'published',
    is_visible: true,
    sort_order: sortOrder
  };
  const values = validateCmsPayload('courses', payload);

  const [existing] = await connection.execute(
    'SELECT id FROM courses WHERE slug = ? OR title = ? LIMIT 1',
    [course.slug, course.title]
  );
  let courseId;
  if (existing[0]) {
    courseId = existing[0].id;
    await connection.execute(
      `UPDATE courses SET category_id = ?, slug = ?, title = ?, level = ?, duration = ?, mode = ?,
        fee = ?, discounted_fee = ?, short_description = ?, description = ?, image_url = ?,
        trainer_name = ?, prerequisites = ?, learning_outcomes = ?, syllabus = ?, faqs = ?,
        is_featured = 0, status = 'published', is_visible = 1, sort_order = ?, updated_at = UTC_TIMESTAMP()
        WHERE id = ?`,
      [values.category_id, values.slug, values.title, values.level, values.duration, JSON.stringify(values.mode),
        values.fee, values.discounted_fee, values.short_description, values.description, values.image_url,
        values.trainer_name, values.prerequisites, JSON.stringify(values.learning_outcomes),
        JSON.stringify(values.syllabus), JSON.stringify(values.faqs), values.sort_order, courseId]
    );
  } else {
    const [result] = await connection.execute(
      `INSERT INTO courses
        (category_id, slug, title, level, duration, mode, fee, discounted_fee, short_description, description,
         image_url, trainer_name, prerequisites, learning_outcomes, syllabus, faqs, is_featured,
         status, is_visible, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'published', 1, ?)`,
      [values.category_id, values.slug, values.title, values.level, values.duration, JSON.stringify(values.mode),
        values.fee, values.discounted_fee, values.short_description, values.description, values.image_url,
        values.trainer_name, values.prerequisites, JSON.stringify(values.learning_outcomes),
        JSON.stringify(values.syllabus), JSON.stringify(values.faqs), values.sort_order]
    );
    courseId = result.insertId;
  }

  let moduleCount = 0;
  let lessonCount = 0;
  for (let moduleIndex = 0; moduleIndex < course.modules.length; moduleIndex += 1) {
    const moduleData = course.modules[moduleIndex];
    const [moduleRows] = await connection.execute(
      'SELECT id FROM course_modules WHERE course_id = ? AND title = ? LIMIT 1',
      [courseId, moduleData.title]
    );
    let moduleId;
    if (moduleRows[0]) {
      moduleId = moduleRows[0].id;
      await connection.execute(
        `UPDATE course_modules SET description = ?, sort_order = ?, is_published = 1, updated_at = UTC_TIMESTAMP()
          WHERE id = ?`,
        [moduleData.description, moduleIndex, moduleId]
      );
    } else {
      const [moduleResult] = await connection.execute(
        `INSERT INTO course_modules (course_id, title, description, sort_order, is_published)
          VALUES (?, ?, ?, ?, 1)`,
        [courseId, moduleData.title, moduleData.description, moduleIndex]
      );
      moduleId = moduleResult.insertId;
    }
    moduleCount += 1;

    for (let lessonIndex = 0; lessonIndex < moduleData.lessons.length; lessonIndex += 1) {
      const [lessonTitle, lessonDescription] = moduleData.lessons[lessonIndex];
      const [lessonRows] = await connection.execute(
        'SELECT id FROM course_lessons WHERE module_id = ? AND title = ? LIMIT 1',
        [moduleId, lessonTitle]
      );
      if (lessonRows[0]) {
        await connection.execute(
          `UPDATE course_lessons SET description = ?, video_url = '', resource_url = '', resource_name = '',
            additional_resources = JSON_ARRAY(), sort_order = ?, is_published = 1, updated_at = UTC_TIMESTAMP()
            WHERE id = ?`,
          [lessonDescription, lessonIndex, lessonRows[0].id]
        );
      } else {
        await connection.execute(
          `INSERT INTO course_lessons
            (module_id, title, description, video_url, resource_url, resource_name, additional_resources, sort_order, is_published)
            VALUES (?, ?, ?, '', '', '', JSON_ARRAY(), ?, 1)`,
          [moduleId, lessonTitle, lessonDescription, lessonIndex]
        );
      }
      lessonCount += 1;
    }
  }
  return { courseId, moduleCount, lessonCount };
}

async function run() {
  const pool = getConnectionPool();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const categoryIds = {};
    for (const category of categories) {
      categoryIds[category.slug] = await ensureCategory(connection, category);
    }
    const records = [];
    for (let index = 0; index < courses.length; index += 1) {
      const course = courses[index];
      const result = await ensureCourse(connection, course, categoryIds[course.categorySlug], index);
      records.push({ title: course.title, slug: course.slug, ...result });
    }
    await connection.commit();
    console.log(JSON.stringify(records, null, 2));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await closeDatabasePool();
  }
}

run().catch(error => {
  console.error(error.message || 'Stage 8 test course seeding failed.');
  process.exitCode = 1;
});
