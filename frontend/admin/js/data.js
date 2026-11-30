(() => {
  'use strict';

  const courses = window.NEXTGEN_COURSES || [];
  const trainers = window.NEXTGEN_TRAINERS || [];
  const batches = window.NEXTGEN_BATCHES || [];
  const testimonials = window.NEXTGEN_TESTIMONIALS || [];
  const blogs = window.NEXTGEN_BLOGS || [];
  const placements = window.NEXTGEN_PLACEMENTS || [];
  const courseCategories = [
    { id: 'programming', name: 'Programming', description: 'Programming fundamentals and core languages.', status: 'Active' },
    { id: 'full-stack', name: 'Full Stack Development', description: 'End-to-end web application development.', status: 'Active' },
    { id: 'data-science', name: 'Data Science', description: 'Analytics, data preparation and machine learning.', status: 'Active' },
    { id: 'cloud', name: 'Cloud Computing', description: 'Cloud services and architecture foundations.', status: 'Active' },
    { id: 'testing', name: 'Software Testing', description: 'Quality engineering and test automation.', status: 'Active' },
    { id: 'devops', name: 'DevOps', description: 'Platform engineering and delivery workflows.', status: 'Active' }
  ];
  const trainerImages = trainers.map(item => item.image);
  const courseItems = courses.map((item, index) => ({
    id: item.id,
    title: item.title,
    slug: item.id,
    category: item.category,
    shortDescription: item.short,
    description: item.overview,
    thumbnail: item.image,
    duration: item.duration,
    level: item.level,
    mode: item.mode,
    fee: item.fee,
    discountedFee: '',
    trainer: item.trainer,
    prerequisites: item.prerequisites,
    learningOutcomes: item.outcomes,
    syllabus: item.modules.map(module => `${module.title}: ${module.lessons}`),
    status: index < 4 ? 'Published' : 'Draft',
    createdAt: `2026-0${(index % 6) + 1}-0${(index % 8) + 1}`
  }));
  const trainerItems = trainers.map((item, index) => ({
    id: item.id,
    name: item.name,
    image: item.image,
    designation: item.specialty,
    email: `${item.id}@nextgenacademy.example`,
    phone: `+91 80 0000 00${String(index + 11).padStart(2, '0')}`,
    specialization: item.specialty,
    experience: item.experience,
    biography: item.bio,
    skills: item.skills,
    certifications: item.certifications,
    assignedCourses: courses.filter(course => course.trainer === item.name).map(course => course.id),
    status: 'Active'
  }));
  const batchItems = batches.map((item, index) => ({
    id: item.id,
    name: `${item.courseId.replaceAll('-', ' ')} · ${item.mode.includes('Online') ? 'Online' : 'Classroom'} ${index + 1}`,
    course: item.courseId,
    trainer: courses.find(course => course.id === item.courseId)?.trainer || trainerItems[0].name,
    startDate: item.start,
    endDate: `${Number(item.start.slice(0, 4)) + (Number(item.start.slice(5, 7)) + Number.parseInt(item.duration, 10) - 1 > 12 ? 1 : 0)}-${String(((Number(item.start.slice(5, 7)) + Number.parseInt(item.duration, 10) - 2) % 12) + 1).padStart(2, '0')}-15`,
    timings: item.time,
    mode: item.mode,
    capacity: 24,
    enrolled: [18, 14, 21, 12, 16, 11][index],
    status: index < 2 ? 'Upcoming' : 'Ongoing'
  }));
  const studentItems = [
    ['student-101', 'Ishita Menon', 'ishita.menon@example.test', '+91 98765 12001', 'java-full-stack', 42, 'Active'],
    ['student-102', 'Kabir Shah', 'kabir.shah@example.test', '+91 98765 12002', 'python-full-stack', 68, 'Active'],
    ['student-103', 'Diya Nair', 'diya.nair@example.test', '+91 98765 12003', 'data-science', 23, 'Active'],
    ['student-104', 'Aditya Rao', 'aditya.rao@example.test', '+91 98765 12004', 'software-testing', 91, 'Active'],
    ['student-105', 'Myra Joshi', 'myra.joshi@example.test', '+91 98765 12005', 'aws-cloud', 56, 'Paused'],
    ['student-106', 'Rehan Das', 'rehan.das@example.test', '+91 98765 12006', 'devops-engineering', 12, 'Active'],
    ['student-107', 'Anika Iyer', 'anika.iyer@example.test', '+91 98765 12007', 'java-full-stack', 77, 'Active'],
    ['student-108', 'Neel Kapoor', 'neel.kapoor@example.test', '+91 98765 12008', 'data-science', 35, 'Inactive']
  ].map(([id, name, email, phone, course, progress, status], index) => ({
    id, name, email, phone, course, batch: batchItems[index % batchItems.length].id,
    enrolledAt: `2026-0${(index % 8) + 1}-1${index % 9}`, progress, status,
    avatar: trainerImages[index % trainerImages.length]
  }));
  const enquiryItems = [
    ['enq-201', 'Riya Sharma', 'riya.sharma@example.test', '+91 98765 43001', 'java-full-stack', 'Interested in the weekday evening schedule and the beginner prerequisites.', '2026-11-22', 'New'],
    ['enq-202', 'Arnav Patel', 'arnav.patel@example.test', '+91 98765 43002', 'data-science', 'Would like to compare online and classroom learning formats.', '2026-11-21', 'Contacted'],
    ['enq-203', 'Sana Khan', 'sana.khan@example.test', '+91 98765 43003', 'python-full-stack', 'Please share more details about the final project and course outline.', '2026-11-20', 'Follow-up'],
    ['enq-204', 'Dev Malhotra', 'dev.malhotra@example.test', '+91 98765 43004', 'software-testing', 'Exploring a career move into quality engineering.', '2026-11-19', 'New'],
    ['enq-205', 'Mira Thomas', 'mira.thomas@example.test', '+91 98765 43005', 'aws-cloud', 'Interested in the sample cloud foundations pathway.', '2026-11-18', 'Converted'],
    ['enq-206', 'Aarav Reddy', 'aarav.reddy@example.test', '+91 98765 43006', 'devops-engineering', 'Please contact me about team training options.', '2026-11-17', 'Closed'],
    ['enq-207', 'Tara Bose', 'tara.bose@example.test', '+91 98765 43007', 'java-full-stack', 'Can you share the next online cohort timing?', '2026-11-16', 'New'],
    ['enq-208', 'Ishan Gill', 'ishan.gill@example.test', '+91 98765 43008', 'data-science', 'I have a basic Python background and want to review prerequisites.', '2026-11-15', 'Follow-up']
  ].map(([id, name, email, phone, course, message, submittedAt, status]) => ({ id, name, email, phone, course, message, submittedAt, status }));
  const placementItems = placements.map((item, index) => ({
    id: item.id, student: item.name, studentImage: item.image,
    company: ['Example Works (fictional)', 'Sample Labs (fictional)', 'Demo Systems (fictional)'][index % 3],
    companyLogo: '', designation: item.role.split('·')[0].trim(), package: 'Illustrative only',
    course: item.courseId, description: item.quote, placementDate: `2026-0${index + 3}-15`,
    status: index === 0 ? 'Published' : 'Draft'
  }));
  const testimonialItems = testimonials.map(item => ({
    id: item.id, student: item.name, studentImage: item.image, course: item.courseId,
    content: item.quote, rating: item.rating, status: 'Published'
  }));
  const blogItems = blogs.map(item => ({
    id: item.id, title: item.title, slug: item.id, featuredImage: item.image,
    author: item.author, category: item.category, shortDescription: item.excerpt,
    content: item.paragraphs.join('\n\n'), publicationDate: item.date,
    tags: [item.category, 'Learning'], seoTitle: item.title, seoDescription: item.excerpt,
    status: 'Published'
  }));
  const announcementItems = [
    { id: 'announcement-1', title: 'Welcome to the learning preview', description: 'This announcement is fictional sample content for the admin dashboard demonstration.', type: 'Information', visibility: 'Website banner', startDate: '2026-11-01', expiryDate: '2026-12-31', status: 'Published' },
    { id: 'announcement-2', title: 'Sample cohort information', description: 'Ask the academy to confirm current schedules and availability before making plans.', type: 'Update', visibility: 'Website banner', startDate: '2026-11-15', expiryDate: '2027-01-31', status: 'Draft' }
  ];

  window.NEXTGEN_ADMIN_INITIAL = {
    courses: courseItems,
    categories: courseCategories,
    trainers: trainerItems,
    batches: batchItems,
    students: studentItems,
    enquiries: enquiryItems,
    placements: placementItems,
    testimonials: testimonialItems,
    blogs: blogItems,
    announcements: announcementItems,
    media: [
      { id: 'media-hero', name: 'hero-classroom.svg', type: 'Image', size: '28 KB', url: '/assets/images/hero-classroom.svg', alt: 'Sample classroom illustration' },
      ...courses.map(course => ({ id: `media-${course.id}`, name: course.image.split('/').pop(), type: 'Image', size: '12 KB', url: course.image, alt: `${course.title} sample artwork` })),
      ...trainers.slice(0, 3).map(trainer => ({ id: `media-${trainer.id}`, name: trainer.image.split('/').pop(), type: 'Image', size: '8 KB', url: trainer.image, alt: `${trainer.name} sample illustration` })),
      { id: 'media-blog', name: 'blog-portfolio.svg', type: 'Image', size: '9 KB', url: '/assets/images/blog-portfolio.svg', alt: 'Sample article cover illustration' }
    ],
    settings: {
      instituteName: 'NextGen Academy', logo: 'N', favicon: 'N', websiteTitle: 'NextGen Academy | Build skills for what’s next',
      websiteDescription: 'Practical technology learning and instructor-led sample programmes.',
      primaryColor: '#101b33', secondaryColor: '#3478e5', accentColor: '#2b8069', backgroundColor: '#f5f7fb',
      font: 'System sans-serif', heroHeading: 'Build skills for what’s next.',
      heroDescription: 'Learn in-demand technology with a clear, hands-on approach.',
      heroImage: '/assets/images/hero-classroom.svg', heroButtonText: 'Explore courses',
      heroButtonLink: '/courses.html', statStudents: '1200+', statCourses: '6',
      statTrainers: '12+', aboutContent: 'Practical technology learning with a supportive community.',
      whyChooseUs: 'Practice with purpose, build real projects and learn with experienced trainers.',
      phone: '+91 80000 00000 (sample)', email: 'hello@nextgenacademy.example',
      address: 'Bengaluru, Karnataka, India (sample)', mapUrl: '',
      facebook: '', instagram: '', linkedin: '', youtube: '',
      footerDescription: 'Practical technology learning led by people who build, teach and care about how you grow.',
      copyright: '© 2026 NextGen Academy. Public website demo.',
      footerLinks: 'About the academy, Courses, Contact'
    },
    profile: {
      name: 'Aarav Menon', email: 'admin@nextgenacademy.example',
      phone: '+91 80000 00001', designation: 'Academy Administrator',
      avatar: '/assets/images/trainer-rohan.svg'
    }
  };
})();
