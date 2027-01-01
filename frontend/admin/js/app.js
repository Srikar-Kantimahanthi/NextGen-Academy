(() => {
  'use strict';

  const UI = window.AdminUI;
  const { escapeHtml: esc, icon, statusBadge, avatar, field, modalFrame, emptyState } = UI;
  const root = document.getElementById('admin-app');
  const state = JSON.parse(JSON.stringify(window.NEXTGEN_ADMIN_INITIAL));
  const navigation = [
    { group: 'Workspace', items: [
      ['dashboard', 'Overview', 'overview'],
      ['courses', 'Courses', 'courses'],
      ['categories', 'Course categories', 'categories'],
      ['trainers', 'Trainers', 'trainers'],
      ['batches', 'Batches', 'batches']
    ] },
    { group: 'People & content', items: [
      ['students', 'Students', 'students'],
      ['enquiries', 'Enquiries', 'enquiries', true],
      ['activity', 'Activity history', 'overview'],
      ['admin_accounts', 'Admin accounts', 'settings'],
      ['permissions', 'Admin permissions', 'settings'],
      ['placements', 'Placements', 'placements'],
      ['testimonials', 'Testimonials', 'testimonials'],
      ['blogs', 'Blogs', 'blogs'],
      ['blog_categories', 'Blog categories', 'blogs'],
      ['announcements', 'Announcements', 'announcements']
    ] },
    { group: 'Learning', items: [
      ['lms', 'LMS management', 'courses']
    ] },
    { group: 'Website', items: [
      ['pages', 'Website pages', 'blogs'],
      ['sections', 'Website sections', 'announcements'],
      ['banners', 'Homepage banners', 'media'],
      ['media', 'Media library', 'media'],
      ['settings', 'Website settings', 'settings']
    ] }
  ];
  let activeRoute = 'dashboard';
  let collapsed = false;
  let mobileOpen = false;
  let activePopover = '';
  let globalQuery = '';
  let pageNumber = 1;
  let sortState = { key: '', direction: 'asc' };
  let modalCleanup;
  let toastTimer;
  let mediaView = 'grid';
  let mediaTypeFilter = '';
  let mediaSearch = '';
  let settingsTab = 'general';
  let settingsDraft = { ...state.settings };
  let categorySearch = '';
  let categoryFilter = '';
  let adminAuthenticated = false;
  let administratorRole = '';
  let newEnquiryCount = null;
  let enquiryCountUnavailable = false;
  let enquiryCountRequestId = 0;

  const statusOptions = {
    courses: ['Draft', 'Published', 'Archived'],
    categories: ['Active', 'Inactive'],
    trainers: ['Active', 'Inactive'],
    batches: ['Upcoming', 'Ongoing', 'Completed', 'Cancelled'],
    students: ['Active', 'Paused', 'Inactive'],
    enquiries: ['New', 'Contacted', 'Follow-up', 'Converted', 'Closed'],
    placements: ['Draft', 'Published'],
    testimonials: ['Draft', 'Published'],
    blogs: ['Draft', 'Published', 'Archived'],
    announcements: ['Draft', 'Published', 'Archived']
  };
  const courseOptions = () => state.courses.map(course => ({ value: course.id, label: course.title }));
  const trainerOptions = () => state.trainers.map(trainer => ({ value: trainer.name, label: trainer.name }));
  const batchOptions = () => state.batches.map(batch => ({ value: batch.id, label: batch.name }));

  const resources = {
    courses: {
      label: 'Courses', singular: 'Course', collection: 'courses', searchable: ['title', 'slug', 'category', 'shortDescription', 'trainer'],
      filters: [{ key: 'category', label: 'Category' }, { key: 'status', label: 'Status' }],
      columns: [
        { key: 'title', label: 'Course', primary: true, render: record => `<div class="table-course">${record.thumbnail ? `<img src="${esc(record.thumbnail)}" alt="" loading="lazy">` : '<span class="table-course-placeholder">N</span>'}<span><strong>${esc(record.title)}</strong><small>${esc(record.slug)}</small></span></div>` },
        { key: 'category', label: 'Category' }, { key: 'duration', label: 'Duration' },
        { key: 'trainer', label: 'Trainer' }, { key: 'status', label: 'Status', render: record => statusBadge(record.status) }
      ],
      fields: [
        { name: 'title', label: 'Course title', required: true, minLength: 3, maxLength: 100 },
        { name: 'slug', label: 'Course slug', required: true, pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', maxLength: 100, help: 'Use lowercase letters, numbers and hyphens.' },
        { name: 'category', label: 'Course category', type: 'select', required: true, options: ['Programming', 'Full Stack Development', 'Data Science', 'Cloud Computing', 'Software Testing', 'DevOps', 'Development', 'Data & AI', 'Quality Engineering', 'Cloud & Infrastructure'] },
        { name: 'shortDescription', label: 'Short description', type: 'textarea', rows: 2, required: true, minLength: 10, maxLength: 220, wide: true },
        { name: 'description', label: 'Full description', type: 'textarea', rows: 4, required: true, minLength: 20, maxLength: 2000, wide: true },
        { name: 'thumbnail', label: 'Course thumbnail URL', type: 'url', placeholder: 'https://… or /assets/images/course-java.svg' },
        { name: 'duration', label: 'Duration', required: true, placeholder: 'e.g. 4 months' },
        { name: 'level', label: 'Course level', type: 'select', required: true, options: ['Beginner friendly', 'Intermediate', 'Advanced'] },
        { name: 'mode', label: 'Training modes', type: 'multiselect', required: true, options: ['Online', 'Classroom', 'Corporate'] },
        { name: 'fee', label: 'Course fee', required: true, placeholder: 'e.g. ₹36,000' },
        { name: 'discountedFee', label: 'Discounted fee' },
        { name: 'trainer', label: 'Assigned trainer', type: 'select', options: trainerOptions },
        { name: 'prerequisites', label: 'Prerequisites', type: 'textarea', rows: 2, wide: true },
        { name: 'learningOutcomes', label: 'Learning outcomes', type: 'textarea', rows: 3, help: 'One item per line.', wide: true },
        { name: 'syllabus', label: 'Course syllabus', type: 'textarea', rows: 4, help: 'One module per line.', wide: true },
        { name: 'status', label: 'Course status', type: 'select', required: true, options: statusOptions.courses }
      ]
    },
    categories: {
      label: 'Course categories', singular: 'Category', collection: 'categories', searchable: ['name', 'description'],
      filters: [{ key: 'status', label: 'Status' }],
      columns: [
        { key: 'name', label: 'Category', primary: true, render: record => `<div class="table-title"><strong>${esc(record.name)}</strong><small>${esc(record.description)}</small></div>` },
        { key: 'courseCount', label: 'Courses', render: record => `<span class="count-pill">${categoryCourseCount(record.name)}</span>` },
        { key: 'status', label: 'Status', render: record => statusBadge(record.status) }
      ],
      fields: [
        { name: 'name', label: 'Category name', required: true, minLength: 2, maxLength: 70 },
        { name: 'description', label: 'Description', type: 'textarea', minLength: 8, maxLength: 240, required: true, wide: true },
        { name: 'status', label: 'Status', type: 'select', required: true, options: statusOptions.categories }
      ]
    },
    trainers: {
      label: 'Trainers', singular: 'Trainer', collection: 'trainers', searchable: ['name', 'designation', 'specialization', 'email'],
      filters: [{ key: 'status', label: 'Status' }],
      columns: [
        { key: 'name', label: 'Trainer', primary: true, render: record => `<div class="table-person">${avatar(record.name, record.image)}<span><strong>${esc(record.name)}</strong><small>${esc(record.designation)}</small></span></div>` },
        { key: 'email', label: 'Email' }, { key: 'experience', label: 'Experience' },
        { key: 'status', label: 'Status', render: record => statusBadge(record.status) }
      ],
      fields: [
        { name: 'name', label: 'Full name', required: true, minLength: 2, maxLength: 80 },
        { name: 'image', label: 'Profile image URL', type: 'url' },
        { name: 'designation', label: 'Designation', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'email' },
        { name: 'phone', label: 'Phone', type: 'tel', required: true, pattern: '\\+?[0-9 ()-]{8,18}' },
        { name: 'specialization', label: 'Specialization', required: true },
        { name: 'experience', label: 'Experience', required: true, placeholder: 'e.g. 8 years' },
        { name: 'biography', label: 'Short biography', type: 'textarea', rows: 3, required: true, minLength: 20, maxLength: 600, wide: true },
        { name: 'skills', label: 'Skills', type: 'textarea', rows: 2, help: 'One skill per line.', wide: true },
        { name: 'certifications', label: 'Certifications' },
        { name: 'assignedCourses', label: 'Assigned courses', type: 'multiselect', options: courseOptions, wide: true },
        { name: 'status', label: 'Status', type: 'select', required: true, options: statusOptions.trainers }
      ]
    },
    batches: {
      label: 'Batches', singular: 'Batch', collection: 'batches', searchable: ['name', 'course', 'trainer', 'mode'],
      filters: [{ key: 'status', label: 'Status' }, { key: 'mode', label: 'Training mode' }],
      columns: [
        { key: 'name', label: 'Batch', primary: true, render: record => `<div class="table-title"><strong>${esc(record.name)}</strong><small>${esc(courseName(record.course))}</small></div>` },
        { key: 'startDate', label: 'Starts', render: record => formatDate(record.startDate) },
        { key: 'mode', label: 'Mode' },
        { key: 'enrolled', label: 'Enrolment', render: record => `${Number(record.enrolled) || 0} / ${Number(record.capacity) || 0}` },
        { key: 'status', label: 'Status', render: record => statusBadge(record.status) }
      ],
      fields: [
        { name: 'name', label: 'Batch name', required: true, minLength: 3 },
        { name: 'course', label: 'Course', type: 'select', required: true, options: courseOptions },
        { name: 'trainer', label: 'Assigned trainer', type: 'select', required: true, options: trainerOptions },
        { name: 'startDate', label: 'Start date', type: 'date', required: true },
        { name: 'endDate', label: 'End date', type: 'date', required: true },
        { name: 'timings', label: 'Class timings', required: true, placeholder: 'e.g. Weekdays · 7:00 PM IST' },
        { name: 'mode', label: 'Training mode', type: 'select', required: true, options: ['Online', 'Classroom', 'Corporate'] },
        { name: 'capacity', label: 'Maximum capacity', type: 'number', required: true, min: 1, max: 500 },
        { name: 'enrolled', label: 'Enrolled students', type: 'number', required: true, min: 0 },
        { name: 'status', label: 'Batch status', type: 'select', required: true, options: statusOptions.batches }
      ]
    },
    students: {
      label: 'Students', singular: 'Student', collection: 'students', readOnly: true, searchable: ['name', 'email', 'phone', 'course', 'batch'],
      filters: [{ key: 'course', label: 'Enrolled course' }, { key: 'batch', label: 'Batch' }, { key: 'status', label: 'Status' }],
      columns: [
        { key: 'id', label: 'Student ID', render: record => `<strong>#${esc(record.id)}</strong>` },
        { key: 'name', label: 'Student', primary: true, render: record => `<div class="table-person">${avatar(record.name, record.avatar)}<span><strong>${esc(record.name)}</strong><small>${esc(record.email)}</small></span></div>` },
        { key: 'course', label: 'Enrolled course', render: record => courseName(record.course) },
        { key: 'batch', label: 'Batch', render: record => batchName(record.batch) },
        { key: 'progress', label: 'Progress', render: record => `<div class="table-progress"><span><i style="width:${clamp(record.progress)}%"></i></span><strong>${clamp(record.progress)}%</strong></div>` },
        { key: 'status', label: 'Status', render: record => statusBadge(record.status) }
      ]
    },
    enquiries: {
      label: 'Enquiries', singular: 'Enquiry', collection: 'enquiries', searchable: ['name', 'email', 'phone', 'course', 'message'],
      filters: [{ key: 'course', label: 'Interested course' }, { key: 'status', label: 'Enquiry status' }],
      columns: [
        { key: 'name', label: 'Enquiry', primary: true, render: record => `<div class="table-title"><strong>${esc(record.name)}</strong><small>${esc(record.email)} · ${esc(record.phone)}</small></div>` },
        { key: 'course', label: 'Interested course', render: record => courseName(record.course) },
        { key: 'submittedAt', label: 'Received', render: record => formatDate(record.submittedAt) },
        { key: 'status', label: 'Status', render: record => statusBadge(record.status) }
      ],
      fields: [
        { name: 'name', label: 'Name', required: true, minLength: 2, maxLength: 80 },
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'phone', label: 'Phone', type: 'tel', required: true, pattern: '\\+?[0-9 ()-]{8,18}' },
        { name: 'course', label: 'Interested course', type: 'select', required: true, options: courseOptions },
        { name: 'message', label: 'Message', type: 'textarea', required: true, minLength: 8, maxLength: 1000, wide: true },
        { name: 'status', label: 'Enquiry status', type: 'select', required: true, options: statusOptions.enquiries }
      ]
    },
    placements: {
      label: 'Placements', singular: 'Placement story', collection: 'placements', searchable: ['student', 'company', 'designation', 'course'],
      filters: [{ key: 'status', label: 'Publication status' }],
      columns: [
        { key: 'student', label: 'Learner', primary: true, render: record => `<div class="table-person">${avatar(record.student, record.studentImage)}<span><strong>${esc(record.student)}</strong><small>${esc(record.designation)}</small></span></div>` },
        { key: 'company', label: 'Company' }, { key: 'course', label: 'Course', render: record => courseName(record.course) },
        { key: 'package', label: 'Package / CTC' },
        { key: 'status', label: 'Status', render: record => statusBadge(record.status) }
      ],
      fields: [
        { name: 'student', label: 'Student name', required: true },
        { name: 'studentImage', label: 'Student image URL', type: 'url' },
        { name: 'company', label: 'Company name', required: true },
        { name: 'companyLogo', label: 'Company logo URL', type: 'url' },
        { name: 'designation', label: 'Job designation', required: true },
        { name: 'package', label: 'Package / CTC', required: true, help: 'Use clearly qualified sample information.' },
        { name: 'course', label: 'Course completed', type: 'select', required: true, options: courseOptions },
        { name: 'description', label: 'Placement description', type: 'textarea', required: true, minLength: 12, maxLength: 1000, wide: true },
        { name: 'placementDate', label: 'Placement date', type: 'date', required: true },
        { name: 'status', label: 'Publication status', type: 'select', required: true, options: statusOptions.placements }
      ]
    },
    testimonials: {
      label: 'Testimonials', singular: 'Testimonial', collection: 'testimonials', searchable: ['student', 'course', 'content'],
      filters: [{ key: 'status', label: 'Publication status' }],
      columns: [
        { key: 'student', label: 'Student', primary: true, render: record => `<div class="table-person">${avatar(record.student, record.studentImage)}<span><strong>${esc(record.student)}</strong><small>${'★'.repeat(clamp(record.rating, 1, 5))} · demo review</small></span></div>` },
        { key: 'course', label: 'Course', render: record => courseName(record.course) },
        { key: 'content', label: 'Testimonial', render: record => `<span class="table-clamp">${esc(record.content)}</span>` },
        { key: 'status', label: 'Status', render: record => statusBadge(record.status) }
      ],
      fields: [
        { name: 'student', label: 'Student name', required: true, maxLength: 80 },
        { name: 'studentImage', label: 'Student image URL', type: 'url' },
        { name: 'course', label: 'Course', type: 'select', required: true, options: courseOptions },
        { name: 'content', label: 'Testimonial content', type: 'textarea', required: true, minLength: 15, maxLength: 1200, wide: true },
        { name: 'rating', label: 'Rating', type: 'number', min: 1, max: 5, required: true },
        { name: 'status', label: 'Publication status', type: 'select', required: true, options: statusOptions.testimonials }
      ]
    },
    blogs: {
      label: 'Blogs', singular: 'Blog post', collection: 'blogs', searchable: ['title', 'slug', 'author', 'category', 'tags'],
      filters: [{ key: 'category', label: 'Category' }, { key: 'status', label: 'Publication status' }],
      columns: [
        { key: 'title', label: 'Article', primary: true, render: record => `<div class="table-course">${record.featuredImage ? `<img src="${esc(record.featuredImage)}" alt="" loading="lazy">` : '<span class="table-course-placeholder">B</span>'}<span><strong>${esc(record.title)}</strong><small>${esc(record.author)} · ${esc(record.slug)}</small></span></div>` },
        { key: 'category', label: 'Category' },
        { key: 'publicationDate', label: 'Publish date', render: record => formatDate(record.publicationDate) },
        { key: 'status', label: 'Status', render: record => statusBadge(record.status) }
      ],
      fields: [
        { name: 'title', label: 'Blog title', required: true, minLength: 5, maxLength: 140 },
        { name: 'slug', label: 'Slug', required: true, pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', maxLength: 140 },
        { name: 'featuredImage', label: 'Featured image URL', type: 'url' },
        { name: 'author', label: 'Author', required: true },
        { name: 'category', label: 'Category', type: 'select', required: true, options: ['Career Growth', 'Software Testing', 'Cloud & Infrastructure', 'Data & AI', 'Development', 'Learning'] },
        { name: 'shortDescription', label: 'Short description', type: 'textarea', required: true, minLength: 10, maxLength: 240, wide: true },
        { name: 'content', label: 'Full article content', type: 'textarea', rows: 7, required: true, minLength: 30, maxLength: 10000, help: 'Plain text demo editor. Separate paragraphs with a blank line.', wide: true },
        { name: 'publicationDate', label: 'Publication date', type: 'date', required: true },
        { name: 'tags', label: 'Tags', type: 'textarea', rows: 2, help: 'One tag per line.' },
        { name: 'seoTitle', label: 'SEO title', maxLength: 70 },
        { name: 'seoDescription', label: 'SEO description', type: 'textarea', rows: 2, maxLength: 180, wide: true },
        { name: 'status', label: 'Status', type: 'select', required: true, options: statusOptions.blogs }
      ]
    },
    announcements: {
      label: 'Announcements', singular: 'Announcement', collection: 'announcements', searchable: ['title', 'description', 'type', 'visibility'],
      filters: [{ key: 'type', label: 'Type' }, { key: 'status', label: 'Status' }],
      columns: [
        { key: 'title', label: 'Announcement', primary: true, render: record => `<div class="table-title"><strong>${esc(record.title)}</strong><small>${esc(record.visibility)}</small></div>` },
        { key: 'type', label: 'Type' }, { key: 'startDate', label: 'Starts', render: record => formatDate(record.startDate) },
        { key: 'expiryDate', label: 'Expires', render: record => formatDate(record.expiryDate) },
        { key: 'status', label: 'Status', render: record => statusBadge(record.status) }
      ],
      fields: [
        { name: 'title', label: 'Announcement title', required: true, maxLength: 120 },
        { name: 'description', label: 'Description', type: 'textarea', required: true, minLength: 10, maxLength: 1000, wide: true },
        { name: 'type', label: 'Type', type: 'select', required: true, options: ['Information', 'Update', 'Event', 'Alert'] },
        { name: 'visibility', label: 'Visibility', type: 'select', required: true, options: ['Website banner', 'Homepage', 'All public pages'] },
        { name: 'startDate', label: 'Start date', type: 'date', required: true },
        { name: 'expiryDate', label: 'Expiry date', type: 'date', required: true },
        { name: 'status', label: 'Status', type: 'select', required: true, options: statusOptions.announcements }
      ]
    }
  };

  function clamp(value, min = 0, max = 100) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : min;
  }

  function courseName(id) {
    return state.courses.find(item => item.id === id)?.title || String(id || '—');
  }

  function batchName(id) {
    return state.batches.find(item => item.id === id)?.name || String(id || '—');
  }

  function categoryCourseCount(name) {
    const key = String(name).toLowerCase();
    return state.courses.filter(course => {
      const source = `${course.category} ${course.title}`.toLowerCase();
      if (key === 'programming') return /java|python/.test(source);
      if (key === 'full stack development') return /full stack/.test(source);
      if (key === 'data science') return /data|analytics/.test(source);
      if (key === 'cloud computing') return /cloud|aws/.test(source);
      if (key === 'software testing') return /testing|quality/.test(source);
      if (key === 'devops') return /devops/.test(source);
      return source.includes(key);
    }).length;
  }

  function formatDate(date) {
    if (!date) return '—';
    const parsed = new Date(`${String(date).slice(0, 10)}T00:00:00`);
    return Number.isNaN(parsed.valueOf()) ? esc(date) : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(parsed);
  }

  function routeTitle(route) {
    const item = navigation.flatMap(group => group.items).find(entry => entry[0] === route);
    if (item) return item[1];
    if (route === 'profile') return 'Admin profile';
    return 'Overview';
  }

  function routeUrl(route) {
    return `#/${route}`;
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-shell ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'mobile-sidebar-open' : ''}">
        <button class="sidebar-scrim" type="button" aria-label="Close navigation" data-mobile-close></button>
        <aside class="admin-sidebar" id="admin-sidebar">
          <a class="admin-brand" href="#/dashboard" aria-label="NextGen Academy admin overview">
            <span class="admin-brand-mark">N</span><span class="admin-brand-text">NextGen Academy<small>ADMIN WORKSPACE</small></span>
          </a>
          <button type="button" class="sidebar-collapse" data-collapse aria-label="${collapsed ? 'Expand' : 'Collapse'} sidebar">${icon('collapse')}</button>
          <div class="sidebar-demo-label"><span></span> ADMIN WORKSPACE</div>
          <nav class="sidebar-nav" aria-label="Admin navigation">
            ${navigation.map(group => `<div class="sidebar-group"><span class="sidebar-group-label">${esc(group.group)}</span>${group.items.filter(([route]) => administratorRole === 'super_admin' || !['admin_accounts','permissions'].includes(route)).map(([route, label, iconName, badge]) => `<a class="sidebar-link ${activeRoute === route ? 'is-active' : ''}" href="${routeUrl(route)}" data-route="${route}" title="${esc(label)}" aria-current="${activeRoute === route ? 'page' : 'false'}">${icon(iconName)}<span class="sidebar-link-label">${esc(label)}</span>${badge ? `<span class="sidebar-count" data-enquiry-count aria-label="New enquiries" hidden>${newEnquiryCount == null ? '…' : newEnquiryCount}</span>` : ''}</a>`).join('')}</div>`).join('')}
            <div class="sidebar-group sidebar-bottom"><span class="sidebar-group-label">Account</span>
              <a class="sidebar-link ${activeRoute === 'profile' ? 'is-active' : ''}" href="#/profile" data-route="profile" title="Admin profile" aria-current="${activeRoute === 'profile' ? 'page' : 'false'}">${icon('profile')}<span class="sidebar-link-label">Admin profile</span></a>
              <button class="sidebar-link sidebar-logout" type="button" data-logout title="Sign out of admin account">${icon('logout')}<span class="sidebar-link-label">Sign out</span></button>
            </div>
          </nav>
          <div class="sidebar-account">${avatar(state.profile.name, state.profile.avatar)}<span><strong>${esc(state.profile.name)}</strong><small>Administrator</small></span><span class="online-dot"></span></div>
        </aside>
        <div class="admin-main">
          <header class="admin-topbar">
            <div class="topbar-title-area"><button class="icon-button mobile-menu-button" type="button" data-mobile-toggle aria-label="Open navigation">${icon('menu')}</button><div class="topbar-heading"><p class="breadcrumb">Academy workspace <span>/</span> <strong id="breadcrumb-current">${esc(routeTitle(activeRoute))}</strong></p><h1 id="page-title">${esc(routeTitle(activeRoute))}</h1></div></div>
            <div class="topbar-tools">
              <label class="global-search">${icon('search')}<input type="search" id="global-search" placeholder="Search this section…" aria-label="Search current section"><kbd>⌘ K</kbd></label>
              <div class="topbar-popover-wrap"><button class="icon-button notification-button" type="button" data-popover="notifications" aria-label="Notifications" aria-expanded="false">${icon('bell')}<i></i></button><span class="notification-dot"></span></div>
              <div class="topbar-popover-wrap profile-wrap"><button class="topbar-profile" type="button" data-popover="profile" aria-expanded="false">${avatar(state.profile.name, state.profile.avatar)}<span><strong>${esc(state.profile.name)}</strong><small>Administrator</small></span>${icon('chevron', 15)}</button></div>
            </div>
          </header>
          <main class="admin-content" id="admin-content" tabindex="-1"></main>
          <footer class="admin-footer"><span>NextGen Academy Admin · Authenticated workspace</span><span>Academy records are stored in MySQL</span></footer>
        </div>
        <div id="admin-modal-root"></div><div id="admin-toast-root" aria-live="polite"></div>
      </div>`;
    renderPopover();
    bindShell();
    renderRoute();
  }

  function bindShell() {
    root.querySelector('[data-collapse]').addEventListener('click', () => {
      collapsed = !collapsed;
      root.querySelector('.admin-shell').classList.toggle('is-collapsed', collapsed);
      const button = root.querySelector('[data-collapse]');
      button.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
    });
    root.querySelector('[data-mobile-toggle]').addEventListener('click', () => setMobileOpen(!mobileOpen));
    root.querySelector('[data-mobile-close]').addEventListener('click', () => setMobileOpen(false));
    root.querySelectorAll('[data-popover]').forEach(button => button.addEventListener('click', () => {
      activePopover = activePopover === button.dataset.popover ? '' : button.dataset.popover;
      renderPopover();
    }));
    root.querySelector('[data-logout]').addEventListener('click', () => {
      setMobileOpen(false);
      openModal(modalFrame({
        title: 'Sign out of the admin account?',
        subtitle: 'Your authenticated session will be ended.',
        body: '<div class="demo-inline-note">Dashboard changes are temporary demo data and will be lost on refresh.</div>',
        footer: '<button class="admin-button button-light" type="button" data-modal-close>Stay here</button><button class="admin-button button-accent" type="button" data-action="demo-admin-logout">Sign out</button>'
      }));
      root.querySelector('[data-action=demo-admin-logout]')?.addEventListener('click', signOutAdmin);
    });
    const search = root.querySelector('#global-search');
    search.value = globalQuery;
    search.addEventListener('input', () => {
      globalQuery = search.value;
      pageNumber = 1;
      renderRoute();
    });
    root.querySelector('.admin-brand').addEventListener('click', () => setMobileOpen(false));
    document.addEventListener('click', handleDocumentClick, { once: true });
    document.addEventListener('keydown', handleGlobalKey);
  }

  function handleDocumentClick(event) {
    if (activePopover && !event.target.closest('.topbar-popover-wrap')) {
      activePopover = '';
      renderPopover();
    }
    document.addEventListener('click', handleDocumentClick, { once: true });
  }

  function handleGlobalKey(event) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      root.querySelector('#global-search')?.focus();
    }
    if (event.key === 'Escape') {
      if (mobileOpen) setMobileOpen(false);
      closeModal();
      if (activePopover) {
        activePopover = '';
        renderPopover();
      }
    }
  }

  function setMobileOpen(open) {
    mobileOpen = open;
    root.querySelector('.admin-shell')?.classList.toggle('mobile-sidebar-open', open);
    root.querySelector('[data-mobile-toggle]')?.setAttribute('aria-expanded', String(open));
  }

  function renderPopover() {
    root.querySelectorAll('[data-popover]').forEach(button => {
      button.setAttribute('aria-expanded', String(activePopover === button.dataset.popover));
    });
    root.querySelectorAll('.topbar-popover').forEach(element => element.remove());
    if (!activePopover) return;
    const target = root.querySelector(`[data-popover="${activePopover}"]`)?.parentElement;
    if (!target) return;
    const html = activePopover === 'notifications' ? `
      <div class="topbar-popover notification-popover"><div class="popover-heading"><strong>Notifications</strong><span>Live count</span></div>
        <div class="notification-item"><span class="notification-symbol">${icon('enquiries', 16)}</span><span><strong>${newEnquiryCount == null ? (enquiryCountUnavailable ? 'Unavailable' : 'Loading') : newEnquiryCount} new enquiries</strong><small>Current records in the enquiry inbox</small></span></div>
        <div class="notification-item"><span class="notification-symbol">${icon('calendar', 16)}</span><span><strong>Upcoming cohorts</strong><small>Sample schedules need confirmation</small></span></div>
        <p class="popover-note">Notifications are illustrative and are not connected to a service.</p>
      </div>` : `
      <div class="topbar-popover account-popover"><div class="account-popover-heading">${avatar(state.profile.name, state.profile.avatar)}<span><strong>${esc(state.profile.name)}</strong><small>${esc(state.profile.email)}</small></span></div>
        <a href="#/profile" data-route="profile">${icon('profile', 16)} My profile</a><button type="button" data-logout>${icon('logout', 16)} Sign out</button>
        <p class="popover-note">Authenticated administrator</p>
      </div>`;
    target.insertAdjacentHTML('beforeend', html);
    target.querySelector('[data-logout]')?.addEventListener('click', () => {
      activePopover = '';
      renderPopover();
      signOutAdmin();
    });
  }

  function renderRoute() {
    refreshEnquiryCount();
    const content = root.querySelector('#admin-content');
    if (!content) return;
    root.querySelector('#page-title').textContent = routeTitle(activeRoute);
    root.querySelector('#breadcrumb-current').textContent = routeTitle(activeRoute);
    root.querySelectorAll('.sidebar-link[data-route]').forEach(link => {
      const selected = link.dataset.route === activeRoute;
      link.classList.toggle('is-active', selected);
      link.setAttribute('aria-current', selected ? 'page' : 'false');
    });
    if (administratorRole !== 'super_admin' && ['admin_accounts', 'permissions'].includes(activeRoute)) {
      root.querySelector('#page-title').textContent = 'Restricted section';
      root.querySelector('#breadcrumb-current').textContent = 'Restricted section';
      content.innerHTML = '<section class="panel" role="alert"><div class="demo-callout"><strong>Super administrator access required.</strong><p>This section is restricted to super administrators.</p></div></section>';
      return;
    }
    if (window.Stage10Ops?.handles(activeRoute)) window.Stage10Ops.render(activeRoute, content);
    else if (activeRoute === 'dashboard') content.innerHTML = renderDashboard();
    else if (activeRoute === 'settings') content.innerHTML = renderSettings();
    else if (activeRoute === 'profile') content.innerHTML = renderProfile();
    else if (activeRoute === 'media') content.innerHTML = renderMedia();
    else if (activeRoute === 'students') {
      content.innerHTML = '<div class="cms-loading">Loading students...</div>';
      loadStudentRows();
    }
    else if (window.AdminCMS?.handles(activeRoute)) content.innerHTML = window.AdminCMS.render(activeRoute);
    else if (resources[activeRoute]) content.innerHTML = renderResource(activeRoute);
    else if (activeRoute === 'lms') content.innerHTML = '<div class="cms-loading">Loading LMS management...</div>';
    else {
      activeRoute = 'dashboard';
      content.innerHTML = renderDashboard();
    }
    bindRoute();
  }

  async function refreshEnquiryCount() {
    const requestId = ++enquiryCountRequestId;
    const badge = root.querySelector('[data-enquiry-count]');
    enquiryCountUnavailable = false;
    try {
      const response = await fetch('/api/admin/enquiries/summary', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
      const result = await response.json().catch(() => ({}));
      if (requestId !== enquiryCountRequestId) return;
      const count = Number(result.new_count);
      if (!response.ok || !Number.isSafeInteger(count) || count < 0) throw new Error('Enquiry count unavailable.');
      newEnquiryCount = count;
      if (badge?.isConnected) { badge.textContent = String(count); badge.title = `${count} new enquiries`; badge.hidden = count === 0; }
    } catch {
      if (requestId !== enquiryCountRequestId) return;
      newEnquiryCount = null;
      enquiryCountUnavailable = true;
      if (badge?.isConnected) { badge.textContent = '--'; badge.title = 'Enquiry count unavailable'; badge.hidden = true; }
    }
    if (activePopover === 'notifications') renderPopover();
  }

  function renderDashboard() {
    const activeCourses = state.courses.filter(item => item.status === 'Published').length;
    const activeBatches = state.batches.filter(item => ['Upcoming', 'Ongoing'].includes(item.status)).length;
    const pendingEnquiries = state.enquiries.filter(item => ['New', 'Follow-up'].includes(item.status)).length;
    const publishedBlogs = state.blogs.filter(item => item.status === 'Published').length;
    return `<section class="demo-callout">${icon('overview', 17)}<span><strong>Illustrative dashboard data.</strong> Sample records only; no live student, business or analytics systems are connected.</span></section>
      <section class="welcome-row"><div><p class="eyebrow">MONDAY, NOVEMBER 23, 2026</p><h2>Good afternoon, ${esc(state.profile.name.split(' ')[0])} <span>✦</span></h2><p>Here’s a snapshot of your academy workspace.</p></div><div class="welcome-actions"><a class="admin-button button-light" href="#/courses">${icon('courses', 16)} Manage courses</a><a class="admin-button button-accent" href="#/enquiries">${icon('plus', 16)} Review enquiries</a></div></section>
      <section class="metric-grid">
        ${metricCard('Total students', state.students.length, 'Sample profiles in this view', 'students', 'students', 'blue')}
        ${metricCard('Active courses', activeCourses, 'Published sample courses', 'courses', 'courses', 'violet')}
        ${metricCard('Total trainers', state.trainers.length, 'Illustrative faculty profiles', 'trainers', 'trainers', 'orange')}
        ${metricCard('Active batches', activeBatches, 'Upcoming + ongoing samples', 'calendar', 'batches', 'green')}
        ${metricCard('Pending enquiries', pendingEnquiries, 'New or awaiting follow-up', 'enquiries', 'enquiries', 'rose')}
        ${metricCard('Published blogs', publishedBlogs, 'Sample editorial posts', 'blogs', 'blogs', 'cyan')}
      </section>
      <section class="dashboard-grid charts-grid">
        <article class="panel chart-panel"><div class="panel-heading"><div><h3>Student enrolment</h3><p>Illustrative activity over six months</p></div><span class="panel-select">Last 6 months ${icon('chevron', 13)}</span></div>${enrolmentChart()}</article>
        <article class="panel chart-panel"><div class="panel-heading"><div><h3>Enquiry overview</h3><p>Sample enquiry status mix</p></div><button class="icon-button small-icon-button" data-chart-menu aria-label="Chart options">${icon('more')}</button></div>${enquiryChart()}</article>
      </section>
      <section class="dashboard-grid lower-grid">
        <article class="panel"><div class="panel-heading"><div><h3>Course popularity</h3><p>Illustrative interest index</p></div><a class="panel-link" href="#/courses">View courses ${icon('arrow', 14)}</a></div>${popularityChart()}</article>
        <article class="panel activity-panel"><div class="panel-heading"><div><h3>Recent activity</h3><p>Sample workspace events</p></div><button class="icon-button small-icon-button" data-activity-refresh aria-label="Refresh sample activity">${icon('more')}</button></div>${activityFeed()}</article>
      </section>
      <section class="dashboard-grid tables-grid">
        <article class="panel"><div class="panel-heading"><div><h3>Recent enquiries</h3><p>Latest sample messages</p></div><a class="panel-link" href="#/enquiries">View inbox ${icon('arrow', 14)}</a></div>${compactEnquiries()}</article>
        <article class="panel"><div class="panel-heading"><div><h3>Upcoming batches</h3><p>Sample schedules · confirm dates</p></div><a class="panel-link" href="#/batches">All batches ${icon('arrow', 14)}</a></div>${upcomingBatchList()}</article>
      </section>
      <section class="panel quick-actions-panel"><div class="panel-heading"><div><h3>Quick actions</h3><p>Shortcuts for common admin tasks</p></div></div><div class="quick-actions">
        ${[['courses','Add a course','courses'],['batches','Create a batch','batches'],['blogs','Write a blog','blogs'],['announcements','New announcement','announcements']].map(([route,label,iconName])=>`<a href="#/${route}" class="quick-action">${icon(iconName,17)}<span>${esc(label)}</span>${icon('arrow',14)}</a>`).join('')}
      </div></section>
      <p class="demo-disclaimer">Dashboard totals are derived from sample records loaded in this browser session. They are not verified institutional statistics.</p>`;
  }

  function metricCard(label, value, note, iconName, route, color) {
    return `<a class="metric-card metric-${color}" href="#/${route}"><span class="metric-icon">${icon(iconName, 19)}</span><span class="metric-label">${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(note)}</small><span class="metric-arrow">${icon('arrow', 14)}</span></a>`;
  }

  function enrolmentChart() {
    const seriesA = [22, 38, 34, 51, 45, 70, 67, 83, 75, 96, 88, 110];
    const seriesB = [15, 23, 28, 30, 43, 48, 42, 59, 57, 68, 64, 78];
    const point = (value, index, length) => `${52 + index * 51},${196 - value * 1.28}`;
    const path = values => values.map((value, index) => `${index ? 'L' : 'M'}${point(value, index, values.length)}`).join(' ');
    const area = `${path(seriesA)} L${point(0, seriesA.length - 1)} L${point(0, 0)} Z`;
    const xLabels = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
    const xPos = [52, 154, 256, 358, 460, 562];
    return `<div class="chart-legend"><span><i class="legend-dot legend-blue"></i>New enrolments</span><span><i class="legend-dot legend-light"></i>Returning learners</span><span class="chart-total">128 <small>sample</small></span></div>
      <div class="svg-chart-wrap"><svg class="line-chart" viewBox="0 0 640 230" role="img" aria-label="Illustrative student enrolment trend chart">
        ${[40,80,120,160,200].map(y=>`<line x1="52" x2="616" y1="${y}" y2="${y}" class="chart-gridline"/>`).join('')}
        ${[0,25,50,75,100].map((v,index)=>`<text x="35" y="${204-index*40}" text-anchor="end" class="chart-axis-label">${v}</text>`).join('')}
        <path d="${area}" class="chart-area-fill"/><path d="${path(seriesB)}" class="chart-line chart-line-light"/><path d="${path(seriesA)}" class="chart-line chart-line-blue"/>
        ${seriesA.map((v,i)=>`<circle cx="${52+i*51}" cy="${196-v*1.28}" r="3" class="chart-point"/>`).join('')}
        ${xLabels.map((label,index)=>`<text x="${xPos[index]}" y="221" text-anchor="middle" class="chart-axis-label">${label}</text>`).join('')}
      </svg></div>`;
  }

  function enquiryChart() {
    const counts = [
      ['New', state.enquiries.filter(item => item.status === 'New').length, '#3478e5'],
      ['Contacted', state.enquiries.filter(item => item.status === 'Contacted').length, '#56aa91'],
      ['Follow-up', state.enquiries.filter(item => item.status === 'Follow-up').length, '#eab758'],
      ['Converted', state.enquiries.filter(item => item.status === 'Converted').length, '#8e7ae6'],
      ['Closed', state.enquiries.filter(item => item.status === 'Closed').length, '#bdc6d3']
    ];
    const total = Math.max(1, counts.reduce((sum, item) => sum + item[1], 0));
    let offset = 0;
    const circles = counts.map(([label, count, color]) => {
      const length = count / total * 251;
      const part = `<circle cx="78" cy="78" r="40" fill="none" stroke="${color}" stroke-width="14" stroke-dasharray="${length} ${251 - length}" stroke-dashoffset="${-offset}"/>`;
      offset += length;
      return part;
    }).join('');
    return `<div class="donut-layout"><svg class="donut-chart" viewBox="0 0 156 156" role="img" aria-label="Illustrative enquiry status distribution">${circles}<circle cx="78" cy="78" r="28" fill="#fff"/><text x="78" y="76" text-anchor="middle" class="donut-total">${total}</text><text x="78" y="91" text-anchor="middle" class="donut-caption">sample</text></svg><div class="donut-legend">${counts.map(([label,count,color])=>`<div><span><i style="--legend-color:${color}"></i>${esc(label)}</span><strong>${count}</strong></div>`).join('')}</div></div>`;
  }

  function popularityChart() {
    const items = state.courses.map((course,index) => ({ course, value: [91,77,68,61,53,46][index % 6] }));
    return `<div class="popularity-bars">${items.map(item=>`<div class="popularity-row"><span>${esc(item.course.title.replace(' Development',''))}</span><div class="bar-track"><i style="width:${item.value}%"></i></div><strong>${item.value}</strong></div>`).join('')}</div><p class="chart-caption">Illustrative interest index · not measured learner demand.</p>`;
  }

  function activityFeed() {
    const events = [
      ['enquiries', `${state.enquiries[0]?.name || 'A sample visitor'} sent a course enquiry`, 'A few minutes ago', 'activity-blue'],
      ['courses', `${state.courses[0]?.title || 'A sample course'} content updated`, 'Today, 10:42 AM', 'activity-violet'],
      ['blogs', `${state.blogs[0]?.title || 'A sample article'} is published`, 'Yesterday', 'activity-green'],
      ['batches', `${state.batches[0]?.name || 'A sample batch'} schedule reviewed`, 'Nov 20, 2026', 'activity-orange']
    ];
    return `<div class="activity-list">${events.map(([iconName,title,time,color])=>`<div class="activity-item"><span class="activity-icon ${color}">${icon(iconName, 15)}</span><span><strong>${esc(title)}</strong><small>${esc(time)} · sample activity</small></span></div>`).join('')}</div>`;
  }

  function compactEnquiries() {
    const records = [...state.enquiries].sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt)).slice(0,4);
    if (!records.length) return emptyState('Inbox is clear', 'New sample enquiries will appear here.', '<a class="admin-button button-light" href="#/enquiries">Open enquiries</a>');
    return `<div class="compact-table-wrap"><table class="compact-table"><thead><tr><th>NAME</th><th>COURSE</th><th>RECEIVED</th><th>STATUS</th></tr></thead><tbody>${records.map(item=>`<tr><td><strong>${esc(item.name)}</strong><small>${esc(item.email)}</small></td><td>${esc(courseName(item.course))}</td><td>${formatDate(item.submittedAt)}</td><td>${statusBadge(item.status)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function upcomingBatchList() {
    const records = [...state.batches].filter(item=>['Upcoming','Ongoing'].includes(item.status)).sort((a,b)=>a.startDate.localeCompare(b.startDate)).slice(0,4);
    if (!records.length) return emptyState('No upcoming cohorts', 'Create a sample batch to see it in this list.');
    return `<div class="upcoming-list">${records.map(item=>`<div class="upcoming-item"><span class="date-tile"><strong>${new Date(`${item.startDate}T00:00:00`).getDate()}</strong><small>${new Intl.DateTimeFormat('en',{month:'short'}).format(new Date(`${item.startDate}T00:00:00`))}</small></span><span><strong>${esc(item.name)}</strong><small>${esc(courseName(item.course))} · ${esc(item.mode)}</small></span>${statusBadge(item.status)}</div>`).join('')}</div>`;
  }

  function resourceDescription(route) {
    const descriptions = {
      courses: 'Organize course outlines, pricing and publication status. Changes are temporary frontend demos.',
      categories: 'Keep course topics organized and see how many sample courses map to each category.',
      trainers: 'Manage fictional trainer profiles and their sample course assignments.',
      batches: 'Plan sample cohorts, schedules and seat capacities for demonstration purposes.',
      students: 'Review illustrative student profiles, enrolments and progress. Account actions are not available.',
      enquiries: 'Review fictional enquiries and update their status in this browser session.',
      placements: 'Maintain clearly labelled sample career stories; no outcomes are verified.',
      testimonials: 'Manage fictional learner review examples for the demo website.',
      blogs: 'Edit sample articles and preview plain-text content before publishing.',
      announcements: 'Manage sample public notices and their visibility windows.'
    };
    return descriptions[route] || '';
  }

  async function loadStudentRows() {
    const content = root.querySelector('#admin-content');
    if (!content) return;
    try {
      const response = await fetch('/api/lms/admin/students', {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || 'Could not load students.');
      state.students = (result.items || []).map(student => ({
        id: student.id,
        name: student.name,
        email: student.email,
        phone: student.phone,
        course: '',
        batch: '',
        progress: 0,
        status: student.isActive ? 'Active' : 'Inactive',
        avatar: ''
      }));
      content.innerHTML = renderResource('students');
      pageNumber = 1;
      bindResource('students');
      renderResourceTable('students');
    } catch (error) {
      content.innerHTML = `<div class="cms-error">${esc(error.message)} Refresh the page to retry.</div>`;
    }
  }

  function renderResource(route) {
    const config = resources[route];
    const collection = state[config.collection];
    const actionCreate = config.readOnly ? '' : `<button class="admin-button button-accent" type="button" data-create>${icon('plus', 16)} Add ${esc(config.singular.toLowerCase())}</button>`;
    const actions = `<div class="page-actions">${actionCreate}${route === 'students' ? '<span class="sample-chip">Sample profiles</span>' : ''}</div>`;
    const filters = (config.filters || []).map(filter => {
      const values = [...new Set(collection.map(item => String(item[filter.key] ?? '')).filter(Boolean))].sort();
      const options = filter.key === 'status' ? (statusOptions[route] || values) : filter.key === 'category' && route === 'courses' ? [...new Set(collection.map(item=>item.category))].sort() : values;
      return `<label class="filter-select"><span class="sr-only">${esc(filter.label)}</span><select data-filter="${esc(filter.key)}"><option value="">All ${esc(filter.label.toLowerCase())}</option>${options.map(value=>`<option value="${esc(value)}">${esc(filter.key==='course'?courseName(value):filter.key==='batch'?batchName(value):value)}</option>`).join('')}</select>${icon('chevron', 13)}</label>`;
    }).join('');
    return `<section class="resource-intro"><div><p class="eyebrow">ACADEMY WORKSPACE</p><h2>${esc(config.label)} <span class="record-total">${collection.length}</span></h2><p>${esc(resourceDescription(route))}</p></div>${actions}</section>
      ${route === 'students' ? '<div class="demo-inline-note">Student IDs and account records are loaded from MySQL.</div>' : ''}
      ${route === 'placements' ? '<div class="demo-inline-note">All sample learner names, companies, roles and packages shown here are fictional placeholders. Do not treat them as real placement outcomes.</div>' : ''}
      ${route === 'testimonials' ? '<div class="demo-inline-note">Every learner review is illustrative demo content, not a verified student testimonial.</div>' : ''}
      <section class="panel data-panel"><div class="data-toolbar"><label class="table-search">${icon('search')}<input type="search" data-resource-search placeholder="Search ${esc(config.label.toLowerCase())}…" aria-label="Search ${esc(config.label.toLowerCase())}"></label><div class="table-filters">${filters}<label class="filter-select sort-select"><span class="sr-only">Sort records</span><select data-sort><option value="">Sort: default</option>${config.columns.map(column=>`<option value="${esc(column.key)}">${esc(column.label)}</option>`).join('')}</select>${icon('filter', 13)}</label></div></div><div class="table-wrap" id="resource-table"></div><div class="table-pagination" id="resource-pagination"></div></section>
      <p class="demo-disclaimer">${route === 'students' ? 'Student records are loaded read-only from MySQL.' : 'This admin interface uses temporary in-memory demo records. Changes disappear when the page is refreshed; nothing is sent to or saved on a server.'}</p>`;
  }

  function renderResourceTable(route) {
    const config = resources[route];
    if (!config) return;
    const tbody = root.querySelector('#resource-table');
    const pagination = root.querySelector('#resource-pagination');
    if (!tbody || !pagination) return;
    const collection = state[config.collection];
    const query = globalQuery.trim().toLowerCase() || (root.querySelector('[data-resource-search]')?.value || '').trim().toLowerCase();
    const filters = [...root.querySelectorAll('[data-filter]')].reduce((result, control) => ({ ...result, [control.dataset.filter]: control.value }), {});
    let visible = collection.filter(record => {
      const searchable = (config.searchable || []).map(key=>formatValue(record[key], key)).join(' ').toLowerCase();
      return (!query || searchable.includes(query)) && Object.entries(filters).every(([key,value])=>!value || String(record[key] ?? '') === value);
    });
    const sort = root.querySelector('[data-sort]')?.value;
    if (sort) {
      visible = [...visible].sort((a,b)=>String(a[sort] ?? '').localeCompare(String(b[sort] ?? ''), undefined, { numeric: true }) * (sortState.direction === 'desc' ? -1 : 1));
    }
    const pageSize = 6;
    const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
    pageNumber = Math.min(pageNumber, pageCount);
    const pageItems = visible.slice((pageNumber - 1) * pageSize, pageNumber * pageSize);
    if (!pageItems.length) {
      tbody.innerHTML = emptyState(query || Object.values(filters).some(Boolean) ? 'No matching records' : `No ${config.label.toLowerCase()} yet`, query || Object.values(filters).some(Boolean) ? 'Try adjusting your search or filters.' : 'Add a sample record to see it here.', !config.readOnly ? `<button class="admin-button button-light" type="button" data-create>${icon('plus',15)} Add ${esc(config.singular.toLowerCase())}</button>` : '');
      pagination.innerHTML = '';
      return;
    }
    tbody.innerHTML = `<table class="admin-table"><thead><tr>${config.columns.map(column=>`<th scope="col">${esc(column.label)}${column.key === sort ? `<span class="sort-indicator">${sortState.direction === 'asc' ? '↑' : '↓'}</span>` : ''}</th>`).join('')}<th scope="col" class="actions-heading">ACTIONS</th></tr></thead><tbody>${pageItems.map(record=>`<tr data-record-id="${esc(record.id)}">${config.columns.map(column=>`<td>${column.render ? column.render(record) : renderCell(record, column.key)}</td>`).join('')}<td><div class="row-actions"><button type="button" class="icon-button row-action" data-action="view" data-id="${esc(record.id)}" aria-label="View ${esc(config.singular.toLowerCase())}">${icon('eye',16)}</button>    ${config.readOnly ? '' : `<button type="button" class="icon-button row-action" data-action="edit" data-id="${esc(record.id)}" aria-label="Edit ${esc(config.singular.toLowerCase())}">${icon('edit',16)}</button>${(statusOptions[route]||[]).some(status=>['Published','Active'].includes(status))?`<button type="button" class="icon-button row-action" data-action="toggle" data-id="${esc(record.id)}" aria-label="${record.status === 'Published' || record.status === 'Active' ? 'Unpublish / deactivate' : 'Publish / activate'} ${esc(config.singular.toLowerCase())}">${icon(record.status === 'Published' || record.status === 'Active' ? 'check' : 'arrow',16)}</button>`:''}<button type="button" class="icon-button row-action danger-action" data-action="delete" data-id="${esc(record.id)}" aria-label="Delete ${esc(config.singular.toLowerCase())}">${icon('trash',16)}</button>`}</div></td></tr>`).join('')}</tbody></table>`;
    pagination.innerHTML = `<span>Showing <strong>${(pageNumber - 1) * pageSize + 1}–${Math.min(pageNumber * pageSize, visible.length)}</strong> of <strong>${visible.length}</strong> records</span><div class="pagination-controls"><button type="button" data-page="${pageNumber - 1}" ${pageNumber <= 1 ? 'disabled' : ''} aria-label="Previous page">${icon('collapse',14)}</button><span>Page ${pageNumber} of ${pageCount}</span><button type="button" data-page="${pageNumber + 1}" ${pageNumber >= pageCount ? 'disabled' : ''} aria-label="Next page">${icon('arrow',14)}</button></div>`;
  }

  function renderCell(record, key) {
    const value = record[key];
    if (key === 'status') return statusBadge(value);
    if (key.toLowerCase().includes('date') || key === 'submittedAt' || key === 'enrolledAt') return formatDate(value);
    return esc(formatValue(value, key));
  }

  function formatValue(value, key) {
    if (value == null || value === '') return '';
    if (Array.isArray(value)) return value.map(item=>key === 'mode' ? item : courseNameIfId(item)).join(', ');
    if (['course', 'assignedCourses'].includes(key)) return courseNameIfId(value);
    return String(value);
  }

  function courseNameIfId(value) {
    return state.courses.some(course=>course.id === value) ? courseName(value) : String(value);
  }

  function renderSettings() {
    const tabs = [
      ['general','General'], ['branding','Branding'], ['homepage','Homepage'],
      ['contact','Contact'], ['social','Social media'], ['footer','Footer']
    ];
    const fieldMap = {
      general: [
        { name: 'instituteName', label: 'Institute name', required: true },
        { name: 'logo', label: 'Logo initials', required: true, maxLength: 3 },
        { name: 'favicon', label: 'Favicon initials', maxLength: 3 },
        { name: 'websiteTitle', label: 'Website title', required: true, wide: true, maxLength: 100 },
        { name: 'websiteDescription', label: 'Website description', type: 'textarea', rows: 3, maxLength: 240, wide: true }
      ],
      branding: [
        { name: 'primaryColor', label: 'Primary colour', type: 'color', required: true },
        { name: 'secondaryColor', label: 'Secondary colour', type: 'color', required: true },
        { name: 'accentColor', label: 'Accent colour', type: 'color', required: true },
        { name: 'backgroundColor', label: 'Background colour', type: 'color', required: true },
        { name: 'font', label: 'Font selection', type: 'select', options: ['System sans-serif', 'Arial', 'Georgia', 'Verdana'] }
      ],
      homepage: [
        { name: 'heroHeading', label: 'Hero heading', required: true, maxLength: 100, wide: true },
        { name: 'heroDescription', label: 'Hero description', type: 'textarea', rows: 3, maxLength: 400, wide: true },
        { name: 'heroImage', label: 'Hero image URL', type: 'url', wide: true },
        { name: 'heroButtonText', label: 'Hero button text', required: true },
        { name: 'heroButtonLink', label: 'Hero button link', required: true },
        { name: 'statStudents', label: 'Students statistic' },
        { name: 'statCourses', label: 'Courses statistic' },
        { name: 'statTrainers', label: 'Trainers statistic' },
        { name: 'aboutContent', label: 'About section content', type: 'textarea', rows: 3, wide: true },
        { name: 'whyChooseUs', label: 'Why choose us content', type: 'textarea', rows: 3, wide: true }
      ],
      contact: [
        { name: 'phone', label: 'Phone number', type: 'tel', pattern: '\\+?[0-9 ()-]{8,22}' },
        { name: 'email', label: 'Email address', type: 'email' },
        { name: 'address', label: 'Address', type: 'textarea', rows: 2, wide: true },
        { name: 'mapUrl', label: 'Maps embed URL', type: 'url', wide: true }
      ],
      social: [
        { name: 'facebook', label: 'Facebook URL', type: 'url' },
        { name: 'instagram', label: 'Instagram URL', type: 'url' },
        { name: 'linkedin', label: 'LinkedIn URL', type: 'url' },
        { name: 'youtube', label: 'YouTube URL', type: 'url' }
      ],
      footer: [
        { name: 'footerDescription', label: 'Footer description', type: 'textarea', rows: 3, wide: true },
        { name: 'copyright', label: 'Copyright text', wide: true },
        { name: 'footerLinks', label: 'Footer links', type: 'textarea', rows: 2, help: 'Separate links with commas.', wide: true }
      ]
    };
    const activeFields = fieldMap[settingsTab] || fieldMap.general;
    const settingsPreview = `<aside class="settings-preview"><div class="preview-topline">LIVE PREVIEW · THIS SESSION</div><div class="website-preview-card" style="--preview-primary:${esc(settingsDraft.primaryColor)};--preview-secondary:${esc(settingsDraft.secondaryColor)};--preview-accent:${esc(settingsDraft.accentColor)};--preview-bg:${esc(settingsDraft.backgroundColor)}"><header><span class="preview-logo">${esc(settingsDraft.logo || 'N')}</span><strong>${esc(settingsDraft.instituteName)}</strong><button type="button">Enquire</button></header><div class="preview-hero"><p>WELCOME TO ${esc(settingsDraft.instituteName.toUpperCase())}</p><h3>${esc(settingsDraft.heroHeading)}</h3><span>${esc(settingsDraft.heroDescription)}</span><a>${esc(settingsDraft.heroButtonText)} ↗</a></div></div><p>Preview uses the current unsaved demo settings. It does not update the public website.</p></aside>`;
    return `<section class="resource-intro"><div><p class="eyebrow">CMS CONFIGURATION</p><h2>Website settings</h2><p>Preview demo content and brand options. These settings are separate from the public site.</p></div><span class="sample-chip">Not connected to public site</span></section>
      <div class="settings-layout"><section class="panel settings-panel"><div class="settings-tabs" role="tablist" aria-label="Website setting categories">${tabs.map(([id,label])=>`<button role="tab" type="button" id="settings-tab-${id}" aria-selected="${settingsTab===id}" aria-controls="settings-panel" data-settings-tab="${id}">${esc(label)}</button>`).join('')}</div>
        <div class="settings-panel-content" id="settings-panel" role="tabpanel" aria-labelledby="settings-tab-${settingsTab}"><div class="settings-panel-heading"><div><h3>${esc(tabs.find(tab=>tab[0]===settingsTab)?.[1] || 'General')} settings</h3><p>All values are a local, temporary interface preview.</p></div></div>
          <form id="settings-form" class="admin-form-grid">${activeFields.map(item=>field(item,settingsDraft[item.name])).join('')}<div class="settings-actions"><button class="admin-button button-light" type="reset">Reset section</button><button class="admin-button button-accent" type="submit">${icon('check',15)} Apply demo preview</button></div></form>
        </div></section>${settingsPreview}</div>
      <p class="demo-disclaimer">No settings are sent to a server, written to local storage, or reflected on the public-facing website. Refreshing resets this demo.</p>`;
  }

  function renderProfile() {
    return `<section class="demo-callout">${icon('profile',17)}<span><strong>Authenticated administrator account.</strong> Name and email come from the server; changes made here are only a temporary profile preview.</span></section>
      <section class="resource-intro"><div><p class="eyebrow">ACCOUNT PREFERENCES</p><h2>Admin profile</h2><p>View and update the fictional administrator details in this browser session.</p></div></section>
      <div class="profile-layout"><section class="panel profile-card"><div class="profile-cover"></div><div class="profile-card-body">${avatar(state.profile.name,state.profile.avatar,'profile-large')}<h3>${esc(state.profile.name)}</h3><p>${esc(state.profile.designation)}</p><span class="sample-chip">Fictional demo account</span><div class="profile-contact"><span>${icon('profile',16)} ${esc(state.profile.email)}</span><span>${icon('overview',16)} ${esc(state.profile.phone)}</span></div><button class="admin-button button-light" type="button" data-profile-edit>${icon('edit',15)} Edit profile</button></div></section>
        <div class="profile-side"><section class="panel settings-panel profile-form-panel"><div class="panel-heading"><div><h3>Profile information</h3><p>Updates exist only until this page is refreshed.</p></div><button type="button" class="text-button" data-profile-edit>Edit details</button></div>
          <form id="profile-form" class="admin-form-grid">${[
            {name:'name',label:'Full name',required:true,minLength:2,maxLength:80},
            {name:'designation',label:'Designation',required:true,maxLength:80},
            {name:'email',label:'Email address',type:'email',required:true},
            {name:'phone',label:'Phone number',type:'tel',required:true,pattern:'\\+?[0-9 ()-]{8,22}'}
          ].map(item=>field(item,state.profile[item.name])).join('')}<div class="settings-actions"><button class="admin-button button-accent" type="submit">Update demo profile</button></div></form>
        </section><section class="panel password-panel"><div class="panel-heading"><div><h3>Change password</h3><p>UI demonstration only. No password is changed or sent.</p></div></div><button type="button" class="admin-button button-light" data-password-open>${icon('settings',15)} Open password form</button></section>
        <div class="security-note">${icon('settings',16)} <span>For the real admin product, authentication, sessions and password security must be implemented server-side in a later stage.</span></div></div>
      </div>`;
  }

  function renderMedia() {
    const matching = state.media.filter(item => {
      const query = mediaSearch.toLowerCase();
      return (!query || `${item.name} ${item.type} ${item.alt}`.toLowerCase().includes(query)) && (!mediaTypeFilter || item.type === mediaTypeFilter);
    });
    const mediaCards = matching.map(item => `<article class="media-card"><button class="media-preview" type="button" data-media-preview="${esc(item.id)}" aria-label="Preview ${esc(item.name)}">${item.type === 'Image' ? `<img src="${esc(item.url)}" alt="${esc(item.alt)}" loading="lazy">` : `<span class="file-preview">${icon('blogs',26)} PDF</span>`}</button><div class="media-card-info"><span><strong>${esc(item.name)}</strong><small>${esc(item.type)} · ${esc(item.size)}</small></span><button type="button" class="icon-button row-action danger-action" data-media-delete="${esc(item.id)}" aria-label="Delete ${esc(item.name)}">${icon('trash',15)}</button></div></article>`).join('');
    const list = `<div class="media-list"><table class="admin-table"><thead><tr><th>FILE</th><th>TYPE</th><th>SIZE</th><th>ACTIONS</th></tr></thead><tbody>${matching.map(item=>`<tr><td><button class="media-list-file" type="button" data-media-preview="${esc(item.id)}">${item.type==='Image'?`<img src="${esc(item.url)}" alt="">`:icon('blogs',17)}<strong>${esc(item.name)}</strong></button></td><td>${esc(item.type)}</td><td>${esc(item.size)}</td><td><button type="button" class="icon-button row-action danger-action" data-media-delete="${esc(item.id)}" aria-label="Delete ${esc(item.name)}">${icon('trash',15)}</button></td></tr>`).join('')}</tbody></table></div>`;
    return `<section class="resource-intro"><div><p class="eyebrow">ASSET MANAGEMENT</p><h2>Media library <span class="record-total">${state.media.length}</span></h2><p>Browse local sample illustrations and temporary image uploads.</p></div><label class="admin-button button-accent upload-button">${icon('plus',16)} Add image<input type="file" id="media-upload" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden></label></section>
      <div class="demo-inline-note">Uploads are kept in browser memory only, limited to 5 MB per image, and disappear after a refresh. No files are sent to the server.</div>
      <section class="panel data-panel"><div class="data-toolbar"><label class="table-search">${icon('search')}<input type="search" id="media-search" value="${esc(mediaSearch)}" placeholder="Search files…" aria-label="Search media files"></label><div class="table-filters"><label class="filter-select"><span class="sr-only">File type</span><select id="media-type-filter"><option value="">All file types</option><option value="Image" ${mediaTypeFilter==='Image'?'selected':''}>Images</option></select>${icon('chevron',13)}</label><div class="view-toggle" aria-label="Media view"><button type="button" data-media-view="grid" class="${mediaView==='grid'?'active':''}" aria-label="Grid view">${icon('categories',16)}</button><button type="button" data-media-view="list" class="${mediaView==='list'?'active':''}" aria-label="List view">${icon('courses',16)}</button></div></div></div>
      ${matching.length ? `<div class="${mediaView==='grid'?'media-grid':'media-list-view'}">${mediaView==='grid'?mediaCards:list}</div>` : emptyState('No files found','Try changing your search or add a sample image.')}
      <div class="media-footer">${matching.length} file${matching.length===1?'':'s'} shown · Local SVG illustrations are supplied with this project.</div></section>`;
  }

  function bindRoute() {
    if (window.AdminCMS?.handles(activeRoute)) {
      window.AdminCMS.bind(activeRoute);
      return;
    }
    if (resources[activeRoute]) bindResource(activeRoute);
    if (activeRoute === 'dashboard') {
      root.querySelector('[data-activity-refresh]')?.addEventListener('click',()=>toast('Sample activity is up to date.'));
      root.querySelector('[data-chart-menu]')?.addEventListener('click',()=>toast('Charts show illustrative, static demo data.'));
      root.querySelector('.dashboard-grid .panel-link[href="#/enquiries"]')?.addEventListener('click',()=>{});
    }
    if (activeRoute === 'settings') bindSettings();
    if (activeRoute === 'profile') bindProfile();
    if (activeRoute === 'media') bindMedia();
  }

  function bindResource(route) {
    root.querySelector('[data-create]')?.addEventListener('click',()=>openRecordForm(route));
    root.querySelector('[data-resource-search]')?.addEventListener('input',event=>{
      globalQuery = '';
      root.querySelector('#global-search').value = '';
      pageNumber = 1;
      event.currentTarget.closest('.table-search').classList.toggle('has-value',Boolean(event.currentTarget.value));
      renderResourceTable(route);
    });
    root.querySelectorAll('[data-filter]').forEach(control=>control.addEventListener('change',()=>{pageNumber=1;renderResourceTable(route);}));
    root.querySelector('[data-sort]')?.addEventListener('change',event=>{
      sortState = { key: event.target.value, direction: 'asc' };
      renderResourceTable(route);
    });
    root.querySelector('#resource-pagination')?.addEventListener('click',event=>{
      const pageButton = event.target.closest('[data-page]');
      if (!pageButton || pageButton.disabled) return;
      pageNumber = Number(pageButton.dataset.page);
      renderResourceTable(route);
      root.querySelector('#resource-table')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    root.querySelector('#resource-table')?.addEventListener('click',event=>{
      const createButton = event.target.closest('[data-create]');
      if (createButton) return openRecordForm(route);
      const action = event.target.closest('[data-action]');
      if (!action) return;
      const record = state[resources[route].collection].find(item=>item.id===action.dataset.id);
      if (!record) return;
      if (action.dataset.action === 'view') openRecordView(route,record);
      if (action.dataset.action === 'edit') openRecordForm(route,record);
      if (action.dataset.action === 'toggle') togglePublication(route,record);
      if (action.dataset.action === 'delete') confirmDelete(route,record.id);
    });
    renderResourceTable(route);
  }

  function openRecordForm(route, record = null) {
    const config = resources[route];
    if (!config?.fields || config.readOnly) return;
    const isEdit = Boolean(record);
    const formHtml = `<form id="record-form" class="admin-form-grid" novalidate>${config.fields.map(item=>field(item,record?.[item.name] ?? defaultFieldValue(item,route))).join('')}<div class="form-validation" id="record-validation" role="alert"></div></form>`;
    const footer = `${route==='blogs'&&isEdit?'<button class="admin-button button-light" type="button" data-blog-preview>Preview article</button>':''}<span class="modal-footer-spacer"></span><button class="admin-button button-light" type="button" data-modal-close>Cancel</button><button class="admin-button button-accent" type="submit" form="record-form">${isEdit?'Save changes':`Add ${esc(config.singular.toLowerCase())}`}</button>`;
    openModal(modalFrame({
      title: `${isEdit ? 'Edit' : 'Add'} ${config.singular}`,
      subtitle: 'Demo form · changes remain in memory until refresh.',
      body: formHtml,
      footer,
      className: 'form-modal'
    }));
    const form = root.querySelector('#record-form');
    bindSlugAutofill(form);
    form.addEventListener('submit',event=>{
      event.preventDefault();
      const values = readForm(form,config.fields);
      const invalid = validateForm(form,config.fields);
      if (invalid) {
        root.querySelector('#record-validation').textContent = invalid;
        form.querySelector(':invalid')?.focus();
        return;
      }
      if (route === 'batches' && values.endDate < values.startDate) {
        root.querySelector('#record-validation').textContent = 'End date must be on or after the start date.';
        form.querySelector('[name="endDate"]').focus();
        return;
      }
      if (route === 'batches' && Number(values.enrolled) > Number(values.capacity)) {
        root.querySelector('#record-validation').textContent = 'Enrolled students cannot exceed the batch capacity.';
        form.querySelector('[name="enrolled"]').focus();
        return;
      }
      if (isEdit) Object.assign(record,values);
      else {
        const newRecord = { ...values, id: `${route.slice(0,-1)}-${Date.now()}` };
        if (route === 'blogs' && !newRecord.publicationDate) newRecord.publicationDate = today();
        if (route === 'enquiries' && !newRecord.submittedAt) newRecord.submittedAt = today();
        state[config.collection].unshift(newRecord);
      }
      closeModal();
      pageNumber = 1;
      renderRoute();
      toast(`${config.singular} ${isEdit ? 'updated' : 'added'} in this demo session.`);
    });
    root.querySelector('[data-blog-preview]')?.addEventListener('click',()=>previewBlogForm(form));
  }

  function today() {
    return new Date().toISOString().slice(0,10);
  }

  function defaultFieldValue(item, route) {
    if (item.type === 'date') return today();
    if (item.type === 'number') return item.name === 'rating' ? 5 : item.name === 'capacity' ? 24 : 0;
    if (item.name === 'status') return statusOptions[route]?.[0] || '';
    if (item.name === 'mode') return ['Online'];
    if (item.name === 'course' && route === 'enquiries') return state.courses[0]?.id || '';
    if (item.name === 'trainer') return state.trainers[0]?.name || '';
    return '';
  }

  function readForm(form, fields) {
    const data = {};
    for (const item of fields) {
      const control = form.elements.namedItem(item.name);
      if (!control) continue;
      if (item.type === 'multiselect') data[item.name] = [...control.selectedOptions].map(option=>option.value);
      else if (item.type === 'textarea' && ['learningOutcomes','syllabus','skills','tags'].includes(item.name)) {
        data[item.name] = control.value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
      } else if (item.type === 'number') data[item.name] = Number(control.value);
      else data[item.name] = control.value.trim();
    }
    if (routeFor(fields) === 'batches') {
      data.enrolled = Number(data.enrolled);
      data.capacity = Number(data.capacity);
    }
    return data;
  }

  function routeFor(fields) {
    return Object.keys(resources).find(route=>resources[route].fields===fields);
  }

  function validateForm(form, fields) {
    for (const item of fields) {
      const control = form.elements.namedItem(item.name);
      if (control && !control.checkValidity()) return control.validationMessage || `Please check ${item.label.toLowerCase()}.`;
      if (item.type === 'url' && control?.value) {
        try {
          const parsed = new URL(control.value, window.location.origin);
          if (!['http:', 'https:'].includes(parsed.protocol)) return `${item.label} must use a web URL.`;
        } catch { return `Enter a valid ${item.label.toLowerCase()}.`; }
      }
    }
    return '';
  }

  function bindSlugAutofill(form) {
    const title = form.elements.namedItem('title');
    const slug = form.elements.namedItem('slug');
    if (!title || !slug) return;
    let manuallyChanged = Boolean(slug.value);
    slug.addEventListener('input',()=>{manuallyChanged=true;});
    title.addEventListener('input',()=>{
      if (!manuallyChanged) slug.value=title.value.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    });
  }

  function openRecordView(route,record) {
    if (route === 'students') return openStudentProfile(record);
    const config = resources[route];
    const entries = config.fields.map(item=>{
      const value = record[item.name];
      let output;
      if (value == null || value === '') output = '—';
      else if (item.type === 'date') output = formatDate(value);
      else if (item.name === 'course') output = courseName(value);
      else if (item.name === 'assignedCourses') output = (Array.isArray(value)?value:[]).map(courseName).join(', ') || '—';
      else if (Array.isArray(value)) output = value.join(', ');
      else output = String(value);
      if (item.name.toLowerCase().includes('image') || item.name === 'thumbnail' || item.name === 'featuredImage') {
        return `<div class="detail-field detail-image-field"><span>${esc(item.label)}</span>${value?`<img src="${esc(value)}" alt="${esc(item.label)}">`:'<strong>—</strong>'}</div>`;
      }
      return `<div class="detail-field ${item.wide?'detail-wide':''}"><span>${esc(item.label)}</span><strong>${item.name==='status'?statusBadge(value):esc(output)}</strong></div>`;
    }).join('');
    openModal(modalFrame({
      title: `${config.singular} details`,
      subtitle: 'Sample record · temporary frontend data.',
      body: `<div class="record-detail-grid">${entries}</div>`,
      footer: `<button class="admin-button button-light" type="button" data-modal-close>Close</button><span class="modal-footer-spacer"></span>${config.readOnly?'':`<button class="admin-button button-accent" type="button" data-view-edit>${icon('edit',15)} Edit record</button>`}`
    }));
    root.querySelector('[data-view-edit]')?.addEventListener('click',()=>{closeModal();openRecordForm(route,record);});
  }

  function openStudentProfile(student) {
    const progress = clamp(student.progress);
    openModal(modalFrame({
      title: 'Student profile',
      subtitle: 'Illustrative profile · no account actions are available.',
      body: `<div class="student-profile-head">${avatar(student.name,student.avatar,'profile-large')}<div><h3>${esc(student.name)}</h3>${statusBadge(student.status)}<p>${esc(student.email)} · ${esc(student.phone)}</p></div></div>
        <div class="student-progress-card"><div><strong>Course progress</strong><span>${progress}%</span></div><span class="progress-track"><i style="width:${progress}%"></i></span></div>
        <div class="record-detail-grid"><div class="detail-field"><span>Enrolled course</span><strong>${esc(courseName(student.course))}</strong></div><div class="detail-field"><span>Assigned batch</span><strong>${esc(batchName(student.batch))}</strong></div><div class="detail-field"><span>Enrolment date</span><strong>${formatDate(student.enrolledAt)}</strong></div><div class="detail-field"><span>Account status</span><strong>${statusBadge(student.status)}</strong></div></div>`,
      footer: '<button class="admin-button button-light" type="button" data-modal-close>Close profile</button>'
    }));
  }

  function togglePublication(route,record) {
    if (!Object.hasOwn(record,'status')) return;
    const values = statusOptions[route] || [];
    if (values.includes('Published')) record.status = record.status === 'Published' ? 'Draft' : 'Published';
    else if (values.includes('Active')) record.status = record.status === 'Active' ? 'Inactive' : 'Active';
    else return toast('This record does not support a publication toggle.');
    renderRoute();
    toast(`${resources[route].singular} is now ${record.status.toLowerCase()} for this session.`);
  }

  function confirmDelete(route,id) {
    const config = resources[route];
    const record = state[config.collection].find(item=>item.id===id);
    if (!record) return;
    openModal(modalFrame({
      title: `Delete ${config.singular.toLowerCase()}?`,
      subtitle: 'This action only affects the current demo session.',
      body: `<div class="confirm-content"><span class="confirm-icon">${icon('trash',20)}</span><p><strong>${esc(record.title || record.name || record.student || record.id)}</strong> will be removed from this in-memory list. It cannot be undone before refresh.</p></div>`,
      footer: '<button type="button" class="admin-button button-light" data-modal-close>Cancel</button><span class="modal-footer-spacer"></span><button type="button" class="admin-button button-danger" data-delete-confirm>Delete record</button>'
    }));
    root.querySelector('[data-delete-confirm]').addEventListener('click',()=>{
      state[config.collection] = state[config.collection].filter(item=>item.id!==id);
      closeModal();
      pageNumber=1;
      renderRoute();
      toast(`${config.singular} removed from this demo session.`);
    });
  }

  function previewBlogForm(form) {
    const values = {
      title: form.elements.title.value || 'Untitled article',
      author: form.elements.author.value || state.profile.name,
      category: form.elements.category.value || 'Sample category',
      content: form.elements.content.value || 'Add some article content to see a preview.'
    };
    openModal(modalFrame({
      title: 'Article preview',
      subtitle: 'Plain-text preview · not published on the public website.',
      body: `<article class="blog-preview"><span class="sample-chip">${esc(values.category)}</span><h2>${esc(values.title)}</h2><p class="blog-preview-byline">By ${esc(values.author)} · sample draft</p>${values.content.split(/\n\s*\n/).filter(Boolean).map(paragraph=>`<p>${esc(paragraph)}</p>`).join('')}</article>`,
      footer: '<button class="admin-button button-light" type="button" data-modal-close>Return to editor</button>'
    }),true);
  }

  function openModal(html, nested = false) {
    if (!nested) closeModal();
    const target = root.querySelector('#admin-modal-root');
    if (nested) target.insertAdjacentHTML('beforeend',html);
    else target.innerHTML=html;
    const backdrops = [...target.querySelectorAll('.modal-backdrop')];
    const backdrop = backdrops.at(-1);
    const dialog = backdrop.querySelector('[role="dialog"]');
    dialog.focus();
    const closeButtons = backdrop.querySelectorAll('[data-modal-close]');
    closeButtons.forEach(button=>button.addEventListener('click',event=>{
      if (event.target.closest('[data-modal-close]')) {
        if (nested) backdrop.remove();
        else closeModal();
      }
    }));
    backdrop.addEventListener('click',event=>{
      if (event.target===backdrop) {
        if (nested) backdrop.remove();
        else closeModal();
      }
    });
    modalCleanup=()=>{ target.innerHTML=''; modalCleanup=null; };
    return backdrop;
  }

  function closeModal() {
    if (modalCleanup) modalCleanup();
    else root.querySelector('#admin-modal-root')?.replaceChildren();
  }

  function toast(message,type='success') {
    const target=root.querySelector('#admin-toast-root');
    if (!target) return;
    target.innerHTML=`<div class="admin-toast toast-${esc(type)}" role="status"><span>${icon(type==='error'?'close':'check',17)}</span><p>${esc(message)}</p><button type="button" aria-label="Dismiss notification">${icon('close',14)}</button></div>`;
    target.querySelector('button').addEventListener('click',()=>target.replaceChildren());
    window.clearTimeout(toastTimer);
    toastTimer=window.setTimeout(()=>target.replaceChildren(),3400);
  }

  async function signOutAdmin() {
    try {
      const csrfResponse = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
      const csrf = await csrfResponse.json();
      if (!csrfResponse.ok) throw new Error(csrf.message || 'Could not verify the sign-out request.');
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-CSRF-Token': csrf.csrfToken }
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.message || 'Sign out failed. Please try again.');
      }
      location.replace('/auth/admin-login.html');
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  function bindSettings() {
    root.querySelectorAll('[data-settings-tab]').forEach(button=>button.addEventListener('click',()=>{
      settingsTab=button.dataset.settingsTab;
      renderRoute();
      root.querySelector(`[data-settings-tab="${settingsTab}"]`)?.focus();
    }));
    const form=root.querySelector('#settings-form');
    form.addEventListener('input',()=>{settingsDraft={...settingsDraft,...readSimpleForm(form)};updateSettingsPreview();});
    form.addEventListener('change',()=>{settingsDraft={...settingsDraft,...readSimpleForm(form)};updateSettingsPreview();});
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if(!form.reportValidity())return;
      settingsDraft={...settingsDraft,...readSimpleForm(form)};
      Object.assign(state.settings,settingsDraft);
      updateSettingsPreview();
      toast('Settings preview applied for this session only.');
    });
    form.addEventListener('reset',()=>window.setTimeout(()=>{
      settingsDraft={...settingsDraft,...Object.fromEntries([...form.elements].filter(el=>el.name).map(el=>[el.name,state.settings[el.name] ?? '']))};
      renderRoute();
    },0));
  }

  function readSimpleForm(form) {
    return Object.fromEntries([...form.elements].filter(element=>element.name).map(element=>[element.name,element.value.trim()]));
  }

  function updateSettingsPreview() {
    const preview=root.querySelector('.website-preview-card');
    if(!preview)return;
    preview.style.setProperty('--preview-primary',settingsDraft.primaryColor || '#101b33');
    preview.style.setProperty('--preview-secondary',settingsDraft.secondaryColor || '#3478e5');
    preview.style.setProperty('--preview-accent',settingsDraft.accentColor || '#2b8069');
    preview.style.setProperty('--preview-bg',settingsDraft.backgroundColor || '#f5f7fb');
    preview.querySelector('.preview-logo').textContent=settingsDraft.logo || 'N';
    preview.querySelector('header strong').textContent=settingsDraft.instituteName || 'NextGen Academy';
    preview.querySelector('.preview-hero h3').textContent=settingsDraft.heroHeading || 'Build skills for what’s next.';
    preview.querySelector('.preview-hero span').textContent=settingsDraft.heroDescription || '';
    preview.querySelector('.preview-hero a').textContent=`${settingsDraft.heroButtonText || 'Explore courses'} ↗`;
  }

  function bindProfile() {
    root.querySelectorAll('[data-profile-edit]').forEach(button=>button.addEventListener('click',()=>root.querySelector('#profile-form [name="name"]').focus()));
    root.querySelector('#profile-form').addEventListener('submit',event=>{
      event.preventDefault();
      const form=event.currentTarget;
      if(!form.reportValidity())return;
      Object.assign(state.profile,readSimpleForm(form));
      renderShell();
      toast('Demo profile updated for this browser session only.');
    });
    root.querySelector('[data-password-open]').addEventListener('click',openPasswordForm);
  }

  function openPasswordForm() {
    openModal(modalFrame({
      title:'Change password',
      subtitle:'Frontend demonstration only; this does not change account credentials.',
      body:`<form id="password-form" class="admin-form-grid" novalidate>
        ${field({name:'current',label:'Current password',type:'password',required:true,minLength:8})}
        ${field({name:'next',label:'New password',type:'password',required:true,minLength:10})}
        ${field({name:'confirm',label:'Confirm new password',type:'password',required:true,minLength:10,wide:true})}
        <div class="form-validation" role="alert"></div>
      </form>`,
      footer:'<button type="button" class="admin-button button-light" data-modal-close>Cancel</button><span class="modal-footer-spacer"></span><button type="submit" class="admin-button button-accent" form="password-form">Preview form</button>'
    }));
    const form=root.querySelector('#password-form');
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if(!form.reportValidity())return;
      if(form.elements.next.value!==form.elements.confirm.value) {
        form.querySelector('.form-validation').textContent='New password and confirmation must match.';
        return;
      }
      closeModal();
      toast('Demo only — no password was changed.');
    });
  }

  function bindMedia() {
    root.querySelector('#media-search').addEventListener('input',event=>{mediaSearch=event.target.value;renderRoute();const input=root.querySelector('#media-search');input.focus();input.setSelectionRange(input.value.length,input.value.length);});
    root.querySelector('#media-type-filter').addEventListener('change',event=>{mediaTypeFilter=event.target.value;renderRoute();});
    root.querySelectorAll('[data-media-view]').forEach(button=>button.addEventListener('click',()=>{mediaView=button.dataset.mediaView;renderRoute();}));
    root.querySelector('#media-upload').addEventListener('change',handleUpload);
    root.querySelector('#admin-content').addEventListener('click',event=>{
      const preview=event.target.closest('[data-media-preview]');
      if(preview) {
        const media=state.media.find(item=>item.id===preview.dataset.mediaPreview);
        if(media) openMediaPreview(media);
      }
      const remove=event.target.closest('[data-media-delete]');
      if(remove) confirmMediaDelete(remove.dataset.mediaDelete);
    });
  }

  function handleUpload(event) {
    const files=[...event.target.files];
    event.target.value='';
    if(!files.length)return;
    const accepted=new Set(['image/png','image/jpeg','image/webp','image/gif']);
    const invalid=files.find(file=>!accepted.has(file.type));
    if(invalid)return toast(`${invalid.name}: choose a PNG, JPEG, WebP or GIF image.`, 'error');
    const tooLarge=files.find(file=>file.size>5*1024*1024);
    if(tooLarge)return toast(`${tooLarge.name}: image must be 5 MB or smaller.`, 'error');
    let remaining=files.length;
    for(const file of files) {
      const reader=new FileReader();
      reader.addEventListener('load',()=>{
        state.media.unshift({
          id:`upload-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,
          name:file.name,type:'Image',size:formatFileSize(file.size),
          url:String(reader.result),alt:file.name.replace(/\.[^.]+$/,'')
        });
        remaining-=1;
        if(!remaining) {
          renderRoute();
          toast(`${files.length} image${files.length===1?'':'s'} added to this temporary preview.`);
        }
      });
      reader.addEventListener('error',()=>toast(`Could not read ${file.name}. Try another image.`, 'error'));
      reader.readAsDataURL(file);
    }
  }

  function formatFileSize(bytes) {
    return bytes < 1024*1024 ? `${Math.max(1,Math.round(bytes/1024))} KB` : `${(bytes/(1024*1024)).toFixed(1)} MB`;
  }

  function openMediaPreview(media) {
    openModal(modalFrame({
      title:media.name,
      subtitle:`${media.type} · ${media.size} · temporary demo media`,
      body:`<div class="media-large-preview">${media.type==='Image'?`<img src="${esc(media.url)}" alt="${esc(media.alt)}">`:`<div class="file-preview">${icon('blogs',38)} PDF</div>`}</div><p class="media-alt-text">${esc(media.alt)}</p>`,
      footer:'<button type="button" class="admin-button button-light" data-modal-close>Close preview</button>'
    }));
  }

  function confirmMediaDelete(id) {
    const media=state.media.find(item=>item.id===id);
    if(!media)return;
    openModal(modalFrame({
      title:'Remove this media item?',
      subtitle:'Only the in-memory demo library will be changed.',
      body:`<div class="confirm-content">${avatar(media.name,media.url)}<p><strong>${esc(media.name)}</strong> will be removed from the current preview session.</p></div>`,
      footer:'<button type="button" class="admin-button button-light" data-modal-close>Cancel</button><span class="modal-footer-spacer"></span><button type="button" class="admin-button button-danger" data-media-delete-confirm>Delete file</button>'
    }));
    root.querySelector('[data-media-delete-confirm]').addEventListener('click',()=>{
      state.media=state.media.filter(item=>item.id!==id);
      closeModal();renderRoute();toast('Media item removed from this demo session.');
    });
  }

  window.addEventListener('hashchange',()=>{
    if (!adminAuthenticated) return;
    const route=location.hash.replace(/^#\/?/,'') || 'dashboard';
    activeRoute=route;
    mobileOpen=false;
    pageNumber=1;
    globalQuery='';
    renderShell();
    root.querySelector('#global-search').value='';
  });

  document.addEventListener('DOMContentLoaded',()=>{});
  window.addEventListener('beforeunload',()=>document.removeEventListener('keydown',handleGlobalKey));
  window.AdminDemo = {
    getState:()=>state,
    reset:()=>{window.location.reload();}
  };
  window.AdminWorkspace = { refreshEnquiryCount, toast };

  function renderSettingsWithState() {
    settingsDraft={...state.settings};
    renderRoute();
  }

  async function routeNavigation() {
    try {
      const response = await fetch('/api/auth/admin/profile', { credentials: 'same-origin', cache: 'no-store' });
      if (response.status === 401 || response.status === 403) {
        location.replace('/auth/admin-login.html');
        return;
      }
      if (!response.ok) throw new Error('Could not verify the administrator account.');
      const result = await response.json();
      state.profile.name = result.user.name;
      state.profile.email = result.user.email;
      administratorRole = result.user.role || 'admin';
      adminAuthenticated = true;
    } catch (error) {
      root.textContent = `${error.message} Refresh the page after checking the server connection.`;
      return;
    }
    if (!location.hash) location.hash='#/dashboard';
    activeRoute=location.hash.replace(/^#\/?/,'')||'dashboard';
    renderShell();
  }

  routeNavigation();
})();
