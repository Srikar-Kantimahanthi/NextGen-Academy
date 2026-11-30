(() => {
  'use strict';
  const UI = window.LMSUI;
  const root = document.querySelector('#lms-app');
  const coreCourses = window.NEXTGEN_COURSES || [];
  const trainers = window.NEXTGEN_TRAINERS || [];
  const routeLabels = {
    dashboard: 'Overview', courses: 'My Courses', learn: 'Course learning', calendar: 'Learning Calendar',
    assignments: 'Assignments', materials: 'Study Materials', 'live-classes': 'Live Classes',
    announcements: 'Announcements', certificates: 'Certificates', profile: 'My Profile', help: 'Help & Support'
  };
  const navGroups = [
    { label: 'Learning', links: [['dashboard', 'Overview', 'home'], ['courses', 'My Courses', 'courses'], ['calendar', 'Learning Calendar', 'calendar'], ['assignments', 'Assignments', 'assignments'], ['materials', 'Study Materials', 'materials'], ['live-classes', 'Live Classes', 'live']] },
    { label: 'Academy', links: [['announcements', 'Announcements', 'announcements'], ['certificates', 'Certificates', 'certificates']] },
    { label: 'Account', links: [['profile', 'My Profile', 'profile'], ['help', 'Help & Support', 'help']] }
  ];
  const state = {
    student: { ...window.LMS_STUDENT },
    enrollments: window.LMS_ENROLLMENTS.map(item => ({ ...item })),
    assignments: window.LMS_ASSIGNMENTS.map(item => ({ ...item })),
    materials: window.LMS_MATERIALS.map(item => ({ ...item })),
    liveClasses: window.LMS_LIVE_CLASSES.map(item => ({ ...item })),
    announcements: window.LMS_ANNOUNCEMENTS.map(item => ({ ...item })),
    certificates: window.LMS_CERTIFICATES.map(item => ({ ...item })),
    notifications: window.LMS_NOTIFICATIONS.map(item => ({ ...item })),
    completed: new Set(),
    expandedModules: new Set(window.LMS_MODULES.map(module => module.id)),
    activeLesson: {},
    activeTab: 'overview',
    notes: {},
    discussions: {},
    videoPlaying: false,
    videoProgress: 0,
    videoSpeed: '1',
    pendingSubmission: null,
    pendingAvatar: '',
    calendarDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    courseQuery: '',
    courseStatus: '',
    courseCategory: '',
    courseSort: 'recent',
    courseView: 'grid',
    assignmentQuery: '',
    assignmentStatus: '',
    materialQuery: '',
    materialCourse: '',
    materialType: '',
    mobileOpen: false,
    collapsed: false,
    popover: '',
    searchQuery: ''
  };
  const modules = window.LMS_MODULES || [];
  const lessons = window.LMS_LESSONS || [];
  const events = window.LMS_CALENDAR_EVENTS || [];
  const toastTimers = new Set();
  let modalReturnFocus = null;
  let playerTimer = null;
  let currentRoute = 'dashboard';
  let shellBound = false;
  let studentAuthenticated = false;

  for (const enrollment of state.enrollments) {
    const courseLessons = lessonsForCourse(enrollment.courseId);
    for (const lesson of courseLessons.slice(0, enrollment.completedLessons)) state.completed.add(lesson.id);
  }

  function esc(value) { return UI.escape(value); }
  function course(id) { return coreCourses.find(item => item.id === id); }
  function trainer(id) { return trainers.find(item => item.id === id); }
  function courseName(id) { return course(id)?.title || 'Course'; }
  function enrollment(id) { return state.enrollments.find(item => item.courseId === id); }
  function lessonsForCourse(courseId) {
    const moduleIds = modules.filter(module => module.courseId === courseId).map(module => module.id);
    return lessons.filter(lesson => moduleIds.includes(lesson.moduleId));
  }
  function courseProgress(courseId) {
    const all = lessonsForCourse(courseId);
    const completeCount = all.filter(lesson => state.completed.has(lesson.id)).length;
    const record = enrollment(courseId);
    const value = all.length ? Math.round((completeCount / all.length) * 100) : 0;
    if (record) {
      record.completedLessons = completeCount;
      record.totalLessons = all.length;
      record.progress = value;
      record.status = value === 100 ? 'Completed' : value === 0 ? 'Not Started' : 'In Progress';
    }
    return value;
  }
  function dateLabel(date, options = {}) {
    if (!date) return '—';
    return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', ...options }).format(new Date(`${date}T12:00:00`));
  }
  function relativeDate(date) {
    const delta = Math.round((new Date(`${date}T12:00:00`) - new Date(`${window.LMSDate.today()}T12:00:00`)) / 86400000);
    if (delta === 0) return 'Today';
    if (delta === -1) return 'Yesterday';
    if (delta > 0) return `In ${delta} day${delta === 1 ? '' : 's'}`;
    return `${Math.abs(delta)} days ago`;
  }
  function currentLocation() {
    const hash = location.hash.replace(/^#\/?/, '');
    const [path = 'dashboard', query = ''] = hash.split('?');
    return { route: path || 'dashboard', params: new URLSearchParams(query) };
  }
  function activeSection(route) { return route === 'learn' ? 'courses' : route; }
  function navMarkup(route) {
    const active = activeSection(route);
    return navGroups.map(group => `<div class="sidebar-section">${esc(group.label)}</div><nav class="lms-nav" aria-label="${esc(group.label)}">${group.links.map(([key, label, icon]) => {
      const unread = key === 'announcements' ? state.announcements.filter(item => !item.read).length : 0;
      return `<a class="lms-nav-link ${active === key ? 'is-active' : ''}" href="#/${key}" data-route="${key}" title="${esc(label)}" ${active === key ? 'aria-current="page"' : ''}>${UI.icon(icon, 17)}<span class="nav-label">${esc(label)}</span>${unread ? `<span class="nav-count" aria-label="${unread} unread">${unread}</span>` : ''}</a>`;
    }).join('')}</nav>`).join('') + `<div class="sidebar-section">Session</div><nav class="lms-nav" aria-label="Session actions"><button class="lms-nav-link logout-nav" type="button" data-action="logout" title="Logout">${UI.icon('logout', 17)}<span class="nav-label">Logout</span></button></nav>`;
  }
  function shellMarkup(route) {
    const student = state.student;
    const unread = state.notifications.filter(item => !item.read).length;
    const title = routeLabels[route] || routeLabels.dashboard;
    return `<div class="lms-shell ${state.collapsed ? 'is-collapsed' : ''} ${state.mobileOpen ? 'mobile-open' : ''}">
      <button class="sidebar-scrim" type="button" data-action="close-mobile" aria-label="Close navigation overlay"></button>
      <aside class="lms-sidebar" aria-label="Student navigation">
        <a class="lms-brand" href="#/dashboard" aria-label="NextGen Academy student overview"><span class="brand-mark">N</span><span class="brand-name"><strong>NextGen Academy</strong><small>STUDENT LEARNING</small></span></a>
        <button class="sidebar-collapse" type="button" data-action="toggle-collapse" aria-label="${state.collapsed ? 'Expand' : 'Collapse'} sidebar">${UI.icon('chevron', 14)}</button>
        ${navMarkup(route)}
        <div class="sidebar-spacer"></div>
        <div class="sidebar-demo"><strong>Course content preview</strong>Course progress, assignments and sample records are not saved to the academy database.</div>
        <div class="sidebar-student">${UI.avatar(student.name, student.avatar)}<span class="sidebar-student-copy"><strong>${esc(student.name)}</strong><small>Signed-in student</small></span></div>
      </aside>
      <div class="lms-main">
        <header class="lms-topbar">
          <div class="topbar-start">
            <button type="button" class="mobile-menu" data-action="toggle-mobile" aria-label="Open student navigation" aria-expanded="${state.mobileOpen}">${UI.icon('menu', 18)}</button>
            <div class="topbar-heading"><p class="breadcrumb">Student workspace / <strong>${esc(title)}</strong></p><h1>${esc(title)}</h1></div>
          </div>
          <div class="topbar-tools">
            <div class="global-search-wrap"><label class="global-search">${UI.icon('search', 16)}<input id="global-search" type="search" value="${esc(state.searchQuery)}" placeholder="Search courses, lessons…" aria-label="Search courses, lessons, assignments and materials"></label><div class="search-suggestions" hidden></div></div>
            <div class="notification-wrap"><button type="button" class="icon-button notification-trigger" data-action="toggle-notifications" aria-label="Notifications${unread ? `, ${unread} unread` : ''}" aria-expanded="${state.popover === 'notifications'}">${UI.icon('bell', 17)}${unread ? '<span class="notification-dot"></span>' : ''}</button>${state.popover === 'notifications' ? notificationPopover() : ''}</div>
            <div class="profile-wrap"><button type="button" class="topbar-profile" data-action="toggle-profile" aria-label="Open student profile menu" aria-expanded="${state.popover === 'profile'}">${UI.avatar(student.name, student.avatar)}<span class="topbar-profile-copy"><strong>${esc(student.name)}</strong><small>Authenticated student</small></span><span class="profile-chevron">${UI.icon('chevron', 13)}</span></button>${state.popover === 'profile' ? profilePopover() : ''}</div>
          </div>
        </header>
        <main class="lms-content" id="lms-content" tabindex="-1"></main>
        <footer class="lms-footer"><span>NextGen Academy · Authenticated student workspace</span><span>Course activity is demonstration data and is not saved</span></footer>
      </div>
      <div id="lms-modal-root"></div><div class="toast-region" aria-live="polite" aria-atomic="true"></div>
    </div>`;
  }
  function notificationPopover() {
    const list = state.notifications.filter(item => !item.read || state.notifications.filter(record => !record.read).length === 0);
    return `<section class="topbar-popover notification-popover" aria-label="Notifications"><div class="popover-heading"><strong>Notifications <span class="nav-count">${state.notifications.filter(item => !item.read).length}</span></strong><button type="button" class="text-button" data-action="mark-all-notifications">Mark all read</button></div><div class="notification-list">${state.notifications.map(item => `<div class="notification-item ${item.read ? '' : 'is-unread'}"><span></span><button type="button" data-action="open-notification" data-id="${esc(item.id)}"><strong>${esc(item.title)}</strong><small>${esc(item.detail)} · ${relativeDate(item.createdAt)}</small></button></div>`).join('') || '<p class="notification-empty">You’re all caught up.</p>'}</div></section>`;
  }
  function profilePopover() {
    return `<section class="topbar-popover profile-menu" aria-label="Student account menu"><a href="#/profile" data-route="profile">${UI.icon('profile', 15)} My profile</a><a href="#/help" data-route="help">${UI.icon('help', 15)} Help & support</a><button type="button" class="logout-action" data-action="logout">${UI.icon('logout', 15)} Sign out</button></section>`;
  }
  function renderShell() {
    const locationInfo = currentLocation();
    currentRoute = routeLabels[locationInfo.route] ? locationInfo.route : 'dashboard';
    root.innerHTML = shellMarkup(currentRoute);
    bindShell();
    renderPage(locationInfo.params);
  }
  function bindShell() {
    if (shellBound) {
      updateTitle();
      return;
    }
    root.addEventListener('click', handleClick);
    root.addEventListener('input', handleInput);
    root.addEventListener('change', handleChange);
    root.addEventListener('submit', handleSubmit);
    root.addEventListener('keydown', handleKeydown);
    shellBound = true;
    updateTitle();
  }
  function updateTitle() {
    const title = routeLabels[currentRoute] || routeLabels.dashboard;
    document.title = `${title} | NextGen Academy Student`;
  }
  function renderPage(params = new URLSearchParams()) {
    const content = root.querySelector('#lms-content');
    if (!content) return;
    const renderers = {
      dashboard: renderDashboard, courses: renderCourses, learn: () => renderLearning(params),
      calendar: renderCalendar, assignments: renderAssignments, materials: renderMaterials,
      'live-classes': renderLiveClasses, announcements: renderAnnouncements,
      certificates: renderCertificates, profile: renderProfile, help: renderHelp
    };
    content.innerHTML = `<div class="demo-banner">${UI.icon('help', 16)}<span><strong>Authenticated student workspace.</strong> Sample course activities and edits stay in this browser session; course records are not yet connected to the database.</span></div>${(renderers[currentRoute] || renderDashboard)()}`;
    if (currentRoute === 'courses') refreshCourseResults();
    if (currentRoute === 'assignments') refreshAssignments();
    if (currentRoute === 'materials') refreshMaterials();
    if (currentRoute === 'learn') syncVideoControls();
  }
  function refreshPage() {
    const { params } = currentLocation();
    renderPage(params);
    updateTitle();
  }
  function courseArt(item, label = '') {
    return `<span class="course-art"><img src="${esc(item?.image || '')}" alt="${esc(label || item?.title || 'Course illustration')}" loading="lazy"></span>`;
  }
  function courseCard(record, list = false) {
    const item = course(record.courseId);
    const coach = trainer(record.trainerId);
    const pct = courseProgress(record.courseId);
    const status = pct === 100 ? 'Completed' : pct ? 'In Progress' : 'Not Started';
    return `<article class="course-card" data-course-card="${esc(record.courseId)}">${courseArt(item)}<div class="course-card-body"><h3 class="course-card-title">${esc(item?.title || 'Course')}</h3><div class="course-card-meta"><span>${UI.icon('profile', 12)} ${esc(coach?.name || 'Academy trainer')}</span><span>${esc(record.duration)}</span><span>${lessonsForCourse(record.courseId).length} demo modules</span></div><div class="course-card-meta">${UI.badge(status)} <span>${record.completedLessons}/${record.totalLessons} lessons complete</span></div><div class="progress-row">${UI.progress(pct, `${item?.title || 'Course'} progress`)}<strong>${pct}%</strong></div><div class="course-card-actions">${UI.button('Continue learning', 'open-course', 'primary', 'play').replace('data-action="open-course"', `data-action="open-course" data-course-id="${esc(record.courseId)}"`)}${UI.button('View course', 'open-course', 'secondary').replace('data-action="open-course"', `data-action="open-course" data-course-id="${esc(record.courseId)}"`)}</div></div></article>`;
  }
  function renderDashboard() {
    const total = state.enrollments.length;
    const completed = state.enrollments.filter(item => courseProgress(item.courseId) === 100).length;
    const pending = state.assignments.filter(item => ['Pending', 'Overdue'].includes(item.status)).length;
    const overall = Math.round(state.enrollments.reduce((sum, item) => sum + courseProgress(item.courseId), 0) / Math.max(1, total));
    const continueCourses = [...state.enrollments].filter(item => item.status !== 'Completed').sort((a, b) => b.lastAccessed.localeCompare(a.lastAccessed)).slice(0, 3);
    const recentLessons = [
      { title: 'Control flow', courseId: 'java-full-stack', lessonId: 'java-lesson-control-flow', when: 'Picked up yesterday' },
      { title: 'Lists and dictionaries', courseId: 'python-full-stack', lessonId: 'python-lesson-collections', when: 'Picked up 3 days ago' },
      { title: 'Data quality checks', courseId: 'data-science', lessonId: 'data-lesson-quality', when: 'Picked up 5 days ago' }
    ];
    const upcoming = state.liveClasses.filter(item => item.status !== 'Completed').slice(0, 2);
    const deadlines = state.assignments.filter(item => ['Pending', 'Overdue'].includes(item.status)).slice(0, 2);
    return `<section class="welcome-panel"><div class="welcome-copy"><p class="welcome-kicker">YOUR LEARNING SPACE · DEMO</p><h2>Welcome back, ${esc(state.student.name.split(' ')[0])}.</h2><p>Small steps add up. Pick up where you left off or take a look at what’s coming up.</p><div class="welcome-status"><span class="online-dot"></span>${total} courses in your learning plan · ${overall}% average progress</div></div><div class="welcome-actions"><a class="lms-button button-white" href="#/courses">${UI.icon('courses', 15)} Browse my courses</a><a class="lms-button button-primary" href="#/calendar">${UI.icon('calendar', 15)} View calendar</a></div></section>
      <section class="metrics-grid" aria-label="Learning summary">
        ${metricCard('Enrolled Courses', total, 'Active learning paths', 'courses', '')}
        ${metricCard('Completed Courses', completed, 'Demo completions', 'certificates', 'green')}
        ${metricCard('Pending Assignments', pending, 'Includes overdue items', 'assignments', 'amber')}
        ${metricCard('Learning Progress', `${overall}%`, 'Across enrolled courses', 'star', 'violet')}
      </section>
      <div class="dashboard-grid two-col">
        <section class="panel panel-pad"><div class="panel-heading"><div><h2>Continue learning</h2><p>Pick up from your recent progress.</p></div><a class="text-button" href="#/courses">All courses</a></div><div class="course-stack">${continueCourses.map(record => continueCard(record)).join('')}</div></section>
        <section class="panel panel-pad"><div class="panel-heading"><div><h2>Learning activity</h2><p>Illustrative activity over the past six weeks.</p></div><span class="sample-chip">Demo data</span></div><div class="chart-wrap">${activityChart()}</div></section>
      </div>
      <div class="dashboard-grid three-col">
        <section class="panel panel-pad"><div class="panel-heading"><div><h2>Recently watched</h2><p>Sample lesson history.</p></div><a class="text-button" href="#/courses">View courses</a></div><div class="activity-list">${recentLessons.map(item => `<div class="activity-item"><span class="activity-icon">${UI.icon('play', 14)}</span><span><strong>${esc(item.title)}</strong><small>${esc(courseName(item.courseId))} · ${esc(item.when)}</small><button class="text-button" type="button" data-action="open-lesson" data-course-id="${esc(item.courseId)}" data-lesson-id="${esc(item.lessonId)}">Continue lesson</button></span></div>`).join('')}</div></section>
        <section class="panel panel-pad"><div class="panel-heading"><div><h2>Coming up</h2><p>Classes and due dates.</p></div><a class="text-button" href="#/calendar">Calendar</a></div><div class="mini-event-list">${upcoming.map(item => `<div class="mini-event"><span class="date-chip"><strong>${new Date(`${item.date}T12:00:00`).getDate()}</strong><small>${dateLabel(item.date, { month: 'short' })}</small></span><span class="mini-event-copy"><strong>${esc(item.title)}</strong><small>${esc(item.time)} · ${esc(courseName(item.courseId))}</small></span>${UI.badge(item.status)}</div>`).join('')}${deadlines.map(item => `<div class="mini-event"><span class="date-chip"><strong>${new Date(`${item.dueAt}T12:00:00`).getDate()}</strong><small>${dateLabel(item.dueAt, { month: 'short' })}</small></span><span class="mini-event-copy"><strong>${esc(item.title)}</strong><small>Assignment due · ${esc(courseName(item.courseId))}</small></span>${UI.badge(item.status)}</div>`).join('') || '<p class="notification-empty">No upcoming items.</p>'}</div></section>
        <section class="panel panel-pad"><div class="panel-heading"><div><h2>Announcements</h2><p>Recent academy notes.</p></div><a class="text-button" href="#/announcements">See all</a></div><div class="activity-list">${state.announcements.slice(0, 2).map(item => `<div class="activity-item"><span class="activity-icon green">${UI.icon('announcements', 14)}</span><span><strong>${esc(item.title)}</strong><small>${dateLabel(item.publishedAt)} · ${esc(item.category)}</small><button class="text-button" type="button" data-action="announcement-details" data-id="${esc(item.id)}">Read demo notice</button></span></div>`).join('')}</div></section>
      </div>
      <div class="dashboard-grid two-col">
        <section class="panel panel-pad"><div class="panel-heading"><div><h2>Recommended resources</h2><p>Available sample files and demo placeholders.</p></div><a class="text-button" href="#/materials">Study materials</a></div><div class="resource-list">${state.materials.slice(0, 3).map(materialRow).join('')}</div></section>
        <section class="panel panel-pad"><div class="panel-heading"><div><h2>Recent certificate</h2><p>Demonstration certificate, not an official credential.</p></div><a class="text-button" href="#/certificates">All certificates</a></div>${state.certificates.length ? certificateCard(state.certificates[0], true) : '<div class="empty-state"><p>No certificates yet.</p></div>'}</section>
      </div>`;
  }
  function metricCard(label, value, note, icon, tone) {
    return `<article class="metric-card"><span class="metric-icon ${tone}">${UI.icon(icon, 17)}</span><small>${esc(label)}</small><strong>${esc(value)}</strong><span>${esc(note)}</span></article>`;
  }
  function continueCard(record) {
    const item = course(record.courseId);
    const coach = trainer(record.trainerId);
    const pct = courseProgress(record.courseId);
    return `<article class="continue-card">${courseArt(item)}<div class="course-copy"><h3>${esc(item?.title || 'Course')}</h3><div class="course-meta"><span>${esc(coach?.name || 'Academy trainer')}</span><span>${record.completedLessons}/${record.totalLessons} lessons</span></div><div class="progress-row">${UI.progress(pct, `${item?.title || 'Course'} progress`)}<strong>${pct}%</strong></div><div class="course-copy-actions"><button class="lms-button button-primary button-small" type="button" data-action="open-course" data-course-id="${esc(record.courseId)}">${UI.icon('play', 13)} Continue</button><span class="status-badge">${esc(record.duration)}</span></div></div></article>`;
  }
  function activityChart() {
    return `<svg class="activity-chart" viewBox="0 0 480 185" role="img" aria-label="Illustrative learning minutes trend showing a gradual increase"><defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#4d8cea" stop-opacity=".22"/><stop offset="1" stop-color="#4d8cea" stop-opacity="0"/></linearGradient></defs><path class="chart-gridline" d="M37 24h425M37 61h425M37 98h425M37 135h425"/><text class="chart-axis" x="4" y="27">180m</text><text class="chart-axis" x="8" y="64">120m</text><text class="chart-axis" x="14" y="101">60m</text><text class="chart-axis" x="22" y="138">0</text><path class="chart-area" d="M40 118 105 93 170 101 235 62 300 82 365 47 430 35 430 137 40 137z"/><path class="chart-line" d="M40 118 105 93 170 101 235 62 300 82 365 47 430 35"/><g class="chart-axis"><text x="31" y="158">W1</text><text x="96" y="158">W2</text><text x="161" y="158">W3</text><text x="226" y="158">W4</text><text x="291" y="158">W5</text><text x="356" y="158">W6</text><text x="421" y="158">Now</text></g></svg>`;
  }
  function renderCourses() {
    const categories = [...new Set(state.enrollments.map(item => course(item.courseId)?.category).filter(Boolean))].sort();
    return `<section class="resource-intro"><div><p class="welcome-kicker">YOUR LEARNING PLAN</p><h2>My Courses</h2><p class="page-lead">Continue a course, revisit a lesson or check your learning progress. Course records are sample content.</p></div><span class="sample-chip">${state.enrollments.length} enrolled</span></section>
      <div class="toolbar"><label class="toolbar-search">${UI.icon('search', 15)}<input type="search" id="course-search" value="${esc(state.courseQuery)}" placeholder="Search my courses…" aria-label="Search my courses"></label><div class="toolbar-filters"><select class="toolbar-select" id="course-status-filter" aria-label="Filter course status"><option value="">All statuses</option>${['In Progress', 'Completed', 'Not Started'].map(item => `<option ${state.courseStatus === item ? 'selected' : ''}>${item}</option>`).join('')}</select><select class="toolbar-select" id="course-category-filter" aria-label="Filter course category"><option value="">All categories</option>${categories.map(item => `<option ${state.courseCategory === item ? 'selected' : ''}>${esc(item)}</option>`).join('')}</select><select class="toolbar-select" id="course-sort" aria-label="Sort courses"><option value="recent" ${state.courseSort === 'recent' ? 'selected' : ''}>Recently accessed</option><option value="az" ${state.courseSort === 'az' ? 'selected' : ''}>Course name A–Z</option><option value="progress" ${state.courseSort === 'progress' ? 'selected' : ''}>Progress</option></select><div class="view-switch" aria-label="Course layout"><button type="button" data-action="course-view" data-view="grid" aria-label="Grid view" class="${state.courseView === 'grid' ? 'is-active' : ''}">${UI.icon('grid', 15)}</button><button type="button" data-action="course-view" data-view="list" aria-label="List view" class="${state.courseView === 'list' ? 'is-active' : ''}">${UI.icon('list', 15)}</button></div></div></div>
      <p class="result-count" id="course-result-count"></p><div id="course-results"></div>`;
  }
  function filteredCourses() {
    const query = state.courseQuery.trim().toLowerCase();
    const visible = state.enrollments.filter(record => {
      const item = course(record.courseId);
      const coach = trainer(record.trainerId);
      const status = courseProgress(record.courseId) === 100 ? 'Completed' : record.progress ? 'In Progress' : 'Not Started';
      return (!query || `${item?.title} ${item?.category} ${coach?.name}`.toLowerCase().includes(query)) &&
        (!state.courseStatus || status === state.courseStatus) &&
        (!state.courseCategory || item?.category === state.courseCategory);
    });
    if (state.courseSort === 'az') visible.sort((a, b) => courseName(a.courseId).localeCompare(courseName(b.courseId)));
    else if (state.courseSort === 'progress') visible.sort((a, b) => b.progress - a.progress);
    else visible.sort((a, b) => b.lastAccessed.localeCompare(a.lastAccessed));
    return visible;
  }
  function refreshCourseResults() {
    const results = root.querySelector('#course-results');
    if (!results) return;
    const visible = filteredCourses();
    const count = root.querySelector('#course-result-count');
    if (count) count.textContent = `${visible.length} course${visible.length === 1 ? '' : 's'} found`;
    results.innerHTML = `<div class="course-grid ${state.courseView === 'list' ? 'list-view' : ''}">${visible.length ? visible.map(record => courseCard(record)).join('') : '<div class="empty-state"><h3>No matching courses</h3><p>Try changing the search or filters.</p></div>'}</div>`;
  }
  function renderLearning(params) {
    const courseId = params.get('course') || state.enrollments[0]?.courseId;
    const record = enrollment(courseId);
    const item = course(courseId);
    if (!record || !item) return `<div class="empty-state"><h3>Course unavailable</h3><p>This course identifier is not part of the demo student’s learning plan.</p><a class="lms-button button-secondary" href="#/courses">Return to My Courses</a></div>`;
    const courseModules = modules.filter(module => module.courseId === courseId);
    const courseLessons = lessonsForCourse(courseId);
    let active = params.get('lesson') || state.activeLesson[courseId];
    if (!courseLessons.some(lesson => lesson.id === active)) active = courseLessons[0]?.id;
    state.activeLesson[courseId] = active;
    const selectedLesson = lessons.find(lesson => lesson.id === active) || courseLessons[0];
    const coach = trainer(record.trainerId);
    const pct = courseProgress(courseId);
    return `<section class="resource-intro"><div><p class="welcome-kicker">COURSE PLAYER · DEMO</p><h2>${esc(item.title)}</h2><p class="page-lead">Instructor: ${esc(coach?.name || 'NextGen Academy')} · ${esc(record.duration)} · Sample course workspace</p></div><a class="lms-button button-secondary" href="#/courses">${UI.icon('arrow', 15)} All courses</a></section>
      <div class="course-learning-layout"><aside class="lesson-sidebar"><div class="lesson-sidebar-head"><a href="#/courses" class="back-link">${UI.icon('arrow', 13)} My courses</a><h2>${esc(item.title)}</h2><p>${record.completedLessons} of ${record.totalLessons} demo lessons complete · ${pct}%</p>${UI.progress(pct, `${item.title} progress`)}</div>${courseModules.map(module => moduleMarkup(module, selectedLesson?.id)).join('')}</aside>
        <section class="lesson-content"><div class="video-stage" id="video-stage"><div class="video-placeholder"><button type="button" class="video-play-large" data-action="video-toggle" aria-label="${state.videoPlaying ? 'Pause demo player' : 'Play demo player'}">${UI.icon(state.videoPlaying ? 'pause' : 'play', 23)}</button><h2>${esc(selectedLesson?.title || 'Course lesson')}</h2><p>${esc(selectedLesson?.description || 'Lesson video will be connected later.')}</p><span class="video-demo-label">${state.videoPlaying ? 'Demo preview playing · no course video is streamed' : 'Video preview only · course video URL not connected'}</span></div><div class="video-controls"><button type="button" class="icon-button" data-action="video-toggle" aria-label="${state.videoPlaying ? 'Pause demo player' : 'Play demo player'}">${UI.icon(state.videoPlaying ? 'pause' : 'play', 15)}</button><input id="video-seek" class="video-seek" type="range" min="0" max="100" value="${state.videoProgress}" aria-label="Demo playback position"><small>${state.videoPlaying ? 'Preview' : '—:—'}</small>${UI.icon('volume', 15)}<input type="range" min="0" max="100" value="70" aria-label="Player volume"><select data-action="video-speed" aria-label="Playback speed"><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select><button type="button" class="icon-button" data-action="video-fullscreen" aria-label="Toggle player fullscreen">${UI.icon('expand', 15)}</button></div></div>
          <div class="lesson-heading"><div><h2>${esc(selectedLesson?.title || 'Select a lesson')}</h2><p>${esc(selectedLesson?.duration || '')} · ${esc(courseName(courseId))}</p></div><div class="lesson-nav-buttons"><button class="lms-button button-secondary button-small" type="button" data-action="lesson-step" data-step="-1" ${courseLessons.findIndex(lesson => lesson.id === selectedLesson?.id) <= 0 ? 'disabled' : ''}>Previous</button><button class="lms-button button-primary button-small" type="button" data-action="lesson-step" data-step="1" ${courseLessons.findIndex(lesson => lesson.id === selectedLesson?.id) >= courseLessons.length - 1 ? 'disabled' : ''}>Next lesson ${UI.icon('arrow', 13)}</button></div></div>
          <div class="panel"><div class="lesson-tabs" role="tablist" aria-label="Lesson information">${[['overview', 'Overview'], ['notes', 'My Notes'], ['resources', 'Resources'], ['discussion', 'Discussion']].map(([key, label]) => `<button type="button" role="tab" data-action="lesson-tab" data-tab="${key}" aria-selected="${state.activeTab === key}">${label}</button>`).join('')}</div><div class="lesson-tab-body" id="lesson-tab-body">${renderLessonTab(state.activeTab, item, selectedLesson, courseId)}</div></div>
          <div class="panel panel-pad"><div class="panel-heading"><div><h3>Lesson progress</h3><p>Progress is a temporary browser demo.</p></div>${UI.badge(state.completed.has(selectedLesson?.id) ? 'Completed' : 'In Progress')}</div><div class="progress-row">${UI.progress(pct, `${item.title} progress`)}<strong>${pct}%</strong></div><div style="margin-top:11px">${UI.button(state.completed.has(selectedLesson?.id) ? 'Completed' : 'Mark as complete', 'mark-lesson-complete', state.completed.has(selectedLesson?.id) ? 'quiet' : 'primary', state.completed.has(selectedLesson?.id) ? 'check' : '')}</div></div>
        </section></div>`;
  }
  function moduleMarkup(module, selectedLesson) {
    const isOpen = state.expandedModules.has(module.id);
    const all = lessons.filter(lesson => module.lessons.includes(lesson.id));
    const done = all.filter(lesson => state.completed.has(lesson.id)).length;
    return `<section class="lesson-module"><button type="button" class="module-toggle" data-action="toggle-module" data-id="${esc(module.id)}" aria-expanded="${isOpen}"><span>${esc(module.title)}<small>${done}/${all.length} lessons complete</small></span>${UI.icon('chevron', 14)}</button><div class="lesson-list">${all.map(lesson => `<button type="button" class="lesson-link ${lesson.id === selectedLesson ? 'is-active' : ''} ${state.completed.has(lesson.id) ? 'is-complete' : ''}" data-action="select-lesson" data-lesson-id="${esc(lesson.id)}"><span class="lesson-check">${UI.icon('check', 11)}</span><span>${esc(lesson.title)}</span><time>${esc(lesson.duration)}</time></button>`).join('')}</div></section>`;
  }
  function renderLessonTab(tab, item, lesson, courseId) {
    if (tab === 'notes') return `<h3>My lesson notes</h3><p>Notes are stored only in this browser session.</p><textarea id="lesson-notes" aria-label="Notes for this lesson" placeholder="Write a takeaway or question…">${esc(state.notes[lesson?.id] || '')}</textarea><small>Notes update temporarily as you type; refresh clears this demo.</small>`;
    if (tab === 'resources') {
      const matched = state.materials.filter(material => material.courseId === courseId).slice(0, 3);
      return `<h3>Course resources</h3><p>Open local sample files or see which suggested resource is only a placeholder.</p>${matched.map(material => `<div class="lesson-resource">${UI.icon('file', 15)}<span>${esc(material.title)} · ${material.file ? 'Local demo file' : 'File not provided'}</span><button class="text-button" type="button" data-action="material-open" data-id="${esc(material.id)}">${material.file ? 'Open' : 'Details'}</button></div>`).join('')}<a class="text-button" href="#/materials">Browse all study materials</a>`;
    }
    if (tab === 'discussion') return `<div class="lesson-discussion"><h3>Lesson discussion preview</h3><div class="discussion-note">Discussion is a static interface preview. Messages are not sent to trainers or other learners.</div>${(state.discussions[lesson?.id] || []).map(text => `<p><strong>${esc(state.student.name)} · demo note:</strong> ${esc(text)}</p>`).join('')}<form id="discussion-form"><label class="field"><span>Add a private demo question</span><textarea name="question" required minlength="4" maxlength="500" placeholder="What would you like to ask?"></textarea></label><button class="lms-button button-secondary button-small" type="submit">${UI.icon('send', 13)} Add to preview</button></form></div>`;
    return `<h3>About this lesson</h3><p>${esc(lesson?.description || item.overview)}</p><ul><li>Trainer: ${esc(item.trainer)}</li><li>Follow along with the lesson notes and practise one small example.</li><li>Use the Resources tab to review related learning material.</li></ul><p>This demo player does not stream course video.</p>`;
  }
  function syncVideoControls() {
    const seek = root.querySelector('#video-seek');
    if (seek) seek.value = String(state.videoProgress);
  }
  function renderCalendar() {
    const month = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth(), 1);
    const first = (month.getDay() + 6) % 7;
    const start = new Date(month.getFullYear(), month.getMonth(), 1 - first);
    const today = window.LMSDate.today();
    const cells = Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const dayEvents = events.filter(event => event.date === key);
      return `<div class="calendar-day ${date.getMonth() !== month.getMonth() ? 'is-outside' : ''} ${key === today ? 'is-today' : ''}"><span class="day-number">${date.getDate()}</span>${dayEvents.slice(0, 2).map(event => `<button type="button" class="calendar-event-button" data-action="event-details" data-id="${esc(event.id)}"><span class="calendar-event-dot ${event.type === 'Assignment due' ? 'event-assignment' : event.type === 'Study session' ? 'event-study' : ''}" title="${esc(event.title)}">${esc(event.title)}</span></button>`).join('')}${dayEvents.length > 2 ? `<span class="calendar-event-dot">+${dayEvents.length - 2} more</span>` : ''}</div>`;
    }).join('');
    const monthEvents = events.filter(event => {
      const d = new Date(`${event.date}T12:00:00`);
      return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
    }).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
    return `<section class="resource-intro"><div><p class="welcome-kicker">PLAN YOUR WEEK</p><h2>Learning Calendar</h2><p class="page-lead">Sample classes, deadlines and personal study blocks.</p></div><span class="sample-chip">Demo schedule</span></section><div class="calendar-layout"><section class="panel calendar-panel"><div class="calendar-toolbar"><h2 id="calendar-month-label">${window.LMSDate.month(month.getFullYear(), month.getMonth())}</h2><div class="calendar-nav"><button type="button" data-action="calendar-month" data-delta="-1" aria-label="Previous month">${UI.icon('arrow', 14)}</button><button type="button" data-action="calendar-month" data-delta="1" aria-label="Next month">${UI.icon('arrow', 14)}</button></div></div><div class="calendar-grid" role="grid" aria-label="Learning events for ${window.LMSDate.month(month.getFullYear(), month.getMonth())}">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => `<div class="calendar-weekday" role="columnheader">${day}</div>`).join('')}${cells}</div><div class="calendar-legend"><span><i class="legend-dot"></i>Live class</span><span><i class="legend-dot assignment"></i>Assignment due</span><span><i class="legend-dot study"></i>Study session</span></div></section><section class="panel panel-pad"><div class="panel-heading"><div><h2>Events this month</h2><p>${monthEvents.length} sample events</p></div></div><div class="mini-event-list">${monthEvents.length ? monthEvents.map(event => `<button type="button" class="mini-event" data-action="event-details" data-id="${esc(event.id)}"><span class="date-chip"><strong>${new Date(`${event.date}T12:00:00`).getDate()}</strong><small>${dateLabel(event.date, { month: 'short' })}</small></span><span class="mini-event-copy"><strong>${esc(event.title)}</strong><small>${esc(event.time)} · ${esc(event.type)}</small></span>${UI.icon('arrow', 13)}</button>`).join('') : '<div class="empty-state"><p>No sample events in this month.</p></div>'}</div></section></div>`;
  }
  function renderAssignments() {
    return `<section class="resource-intro"><div><p class="welcome-kicker">PRACTICE & REFLECT</p><h2>Assignments</h2><p class="page-lead">Review due dates, submit a local demo response and read sample trainer feedback.</p></div><span class="sample-chip">Submissions are not uploaded</span></section><div class="assignment-filterbar"><label class="toolbar-search">${UI.icon('search', 15)}<input id="assignment-search" type="search" value="${esc(state.assignmentQuery)}" placeholder="Search assignments…" aria-label="Search assignments"></label><select class="toolbar-select" id="assignment-status" aria-label="Filter assignment status"><option value="">All statuses</option>${['Pending', 'Submitted', 'Reviewed', 'Overdue'].map(item => `<option ${state.assignmentStatus === item ? 'selected' : ''}>${item}</option>`).join('')}</select></div><p class="result-count" id="assignment-result-count"></p><div class="assignments-list" id="assignment-results"></div>`;
  }
  function filteredAssignments() {
    const query = state.assignmentQuery.toLowerCase().trim();
    return state.assignments.filter(item => (!query || `${item.title} ${courseName(item.courseId)} ${item.description}`.toLowerCase().includes(query)) && (!state.assignmentStatus || item.status === state.assignmentStatus)).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  }
  function refreshAssignments() {
    const target = root.querySelector('#assignment-results');
    if (!target) return;
    const records = filteredAssignments();
    root.querySelector('#assignment-result-count').textContent = `${records.length} assignment${records.length === 1 ? '' : 's'} found`;
    target.innerHTML = records.length ? records.map(item => `<article class="assignment-card"><div><div class="announcement-head"><h3>${esc(item.title)}</h3>${UI.badge(item.status)}</div><p>${esc(item.description)}</p><div class="assignment-meta"><span>${esc(courseName(item.courseId))}</span><span>Assigned ${dateLabel(item.assignedAt)}</span><span>Due ${dateLabel(item.dueAt)} · ${relativeDate(item.dueAt)}</span>${item.marks ? `<span>Marks: ${esc(item.marks)}</span>` : ''}</div></div><div class="assignment-actions"><button type="button" class="lms-button button-secondary button-small" data-action="assignment-details" data-id="${esc(item.id)}">Details</button>${item.status === 'Reviewed' ? `<button type="button" class="lms-button button-primary button-small" data-action="assignment-feedback" data-id="${esc(item.id)}">View feedback</button>` : item.status === 'Submitted' ? '<span class="status-badge status-submitted">Submitted</span>' : `<button type="button" class="lms-button button-primary button-small" data-action="assignment-submit" data-id="${esc(item.id)}">Submit work</button>`}</div></article>`).join('') : '<div class="empty-state"><h3>No assignments found</h3><p>Try changing your search or status filter.</p></div>';
  }
  function openAssignmentDetails(item) {
    openModal(UI.modal({ title: item.title, subtitle: `${courseName(item.courseId)} · Due ${dateLabel(item.dueAt)}`, content: `<p>${esc(item.description)}</p><div class="assignment-meta"><span>Assigned: ${dateLabel(item.assignedAt)}</span><span>Status: ${esc(item.status)}</span>${item.marks ? `<span>Marks: ${esc(item.marks)}</span>` : ''}</div>${item.status === 'Reviewed' ? `<div class="submission-review"><strong>Demo feedback</strong><br>${esc(item.feedback)}</div>` : ''}`, footer: `${UI.button('Close', 'close-modal', 'secondary')}${item.status !== 'Reviewed' && item.status !== 'Submitted' ? `<button class="lms-button button-primary" type="button" data-action="assignment-submit" data-id="${esc(item.id)}">Open submission</button>` : ''}` }));
  }
  function openAssignmentSubmit(item) {
    state.pendingSubmission = { itemId: item.id, response: '', fileName: '' };
    openModal(UI.modal({ title: 'Submit assignment', subtitle: `${item.title} · Frontend-only submission preview`, content: `<div class="demo-banner">${UI.icon('help', 15)}<span>Text and file selection remain in temporary browser state. Nothing is uploaded or sent to a trainer.</span></div><form id="submission-form" class="submission-form" novalidate><label class="field"><span>Text response</span><textarea name="response" maxlength="3000" placeholder="Write your response or describe your work…"></textarea></label><label class="file-drop"><strong>Attach a file (optional)</strong><input id="assignment-file" type="file" accept=".pdf,.doc,.docx,.txt,.zip,.js,.py,.png,.jpg,.jpeg"><small>PDF, DOC/DOCX, TXT, ZIP, JS, PY, PNG or JPG · maximum 10 MB. File contents are not uploaded.</small><span id="file-selection-label">No file selected</span></label><p class="form-error" id="submission-error" role="alert"></p></form>`, footer: `<button type="button" class="lms-button button-secondary" data-action="close-modal">Cancel</button><button type="submit" class="lms-button button-primary" form="submission-form">Review submission</button>` }));
  }
  function renderMaterials() {
    const courseOptions = [...new Set(state.materials.map(item => item.courseId))];
    return `<section class="resource-intro"><div><p class="welcome-kicker">YOUR STUDY LIBRARY</p><h2>Study Materials</h2><p class="page-lead">Open locally available sample files. Other records are clearly identified as file placeholders.</p></div><span class="sample-chip">No private files</span></section><div class="toolbar"><label class="toolbar-search">${UI.icon('search', 15)}<input id="material-search" type="search" value="${esc(state.materialQuery)}" placeholder="Search materials…" aria-label="Search study materials"></label><div class="toolbar-filters"><select class="toolbar-select" id="material-course" aria-label="Filter by course"><option value="">All courses</option>${courseOptions.map(id => `<option value="${esc(id)}" ${state.materialCourse === id ? 'selected' : ''}>${esc(courseName(id))}</option>`).join('')}</select><select class="toolbar-select" id="material-type" aria-label="Filter by material type"><option value="">All material types</option>${[...new Set(state.materials.map(item => item.type))].map(type => `<option ${state.materialType === type ? 'selected' : ''}>${esc(type)}</option>`).join('')}</select></div></div><p id="material-result-count" class="result-count"></p><div id="materials-results"></div>`;
  }
  function filteredMaterials() {
    const query = state.materialQuery.toLowerCase().trim();
    return state.materials.filter(item => (!query || `${item.title} ${courseName(item.courseId)} ${item.type}`.toLowerCase().includes(query)) && (!state.materialCourse || item.courseId === state.materialCourse) && (!state.materialType || item.type === state.materialType));
  }
  function refreshMaterials() {
    const target = root.querySelector('#materials-results');
    if (!target) return;
    const records = filteredMaterials();
    root.querySelector('#material-result-count').textContent = `${records.length} resource${records.length === 1 ? '' : 's'} found`;
    target.innerHTML = records.length ? `<div class="materials-grid">${records.map(item => `<article class="material-card"><span class="resource-icon">${UI.icon('file', 18)}</span><div class="material-copy"><h3>${esc(item.title)}</h3><p>${esc(courseName(item.courseId))} · ${esc(item.type)}</p><small>${esc(item.size)} · Added ${dateLabel(item.publishedAt)}</small><div class="material-actions"><button class="lms-button button-secondary button-small" type="button" data-action="material-open" data-id="${esc(item.id)}">${item.file ? 'Preview' : 'Details'}</button>${item.file ? `<a class="lms-button button-primary button-small" href="${esc(item.file)}" download>${UI.icon('download', 12)} Download</a>` : '<span class="status-badge">File unavailable</span>'}</div></div></article>`).join('')}</div>` : '<div class="empty-state"><h3>No study materials found</h3><p>Try a different search or course filter.</p></div>';
  }
  function materialRow(item) {
    return `<div class="resource-item"><span class="resource-icon">${UI.icon('file', 15)}</span><span class="resource-item-copy"><strong>${esc(item.title)}</strong><small>${esc(courseName(item.courseId))} · ${item.file ? 'Local sample file' : 'Placeholder only'}</small></span><button class="text-button" type="button" data-action="material-open" data-id="${esc(item.id)}">${item.file ? 'Open' : 'Details'}</button></div>`;
  }
  function openMaterial(item) {
    openModal(UI.modal({ title: item.title, subtitle: `${courseName(item.courseId)} · ${item.type}`, content: item.file ? `<div class="submission-review">A local sample text resource is available. Use the download control to save it from this project.</div><p>${esc(item.size)} · Published ${dateLabel(item.publishedAt)}</p>` : `<div class="empty-state"><span class="resource-icon">${UI.icon('file', 20)}</span><h3>Sample file not provided</h3><p>This listing is demonstration content; a downloadable file has not been supplied.</p></div>`, footer: `${UI.button('Close', 'close-modal', 'secondary')}${item.file ? `<a class="lms-button button-primary" href="${esc(item.file)}" download>${UI.icon('download', 14)} Download sample</a>` : ''}` }));
  }
  function renderLiveClasses() {
    const classes = state.liveClasses;
    return `<section class="resource-intro"><div><p class="welcome-kicker">SCHEDULED LEARNING</p><h2>Live Classes</h2><p class="page-lead">Sample schedules only. A Join button works only when a real meeting URL is provided.</p></div><span class="sample-chip">No meeting links configured</span></section><div class="live-class-list">${classes.map(item => `<article class="live-class-card">${UI.badge(item.status)}<h3>${esc(item.title)}</h3><p>${esc(courseName(item.courseId))} · ${esc(trainer(item.trainerId)?.name || 'Academy trainer')}</p><div class="live-class-meta"><span>${UI.icon('calendar', 13)} ${dateLabel(item.date)}</span><span>${UI.icon('clock', 13)} ${esc(item.time)}</span><span>${UI.icon('clock', 13)} ${esc(item.duration)}</span><span>${esc(item.platform)}</span></div><button type="button" class="lms-button ${item.meetingUrl ? 'button-primary' : 'button-secondary'}" data-action="join-class" data-id="${esc(item.id)}">${item.meetingUrl ? 'Join class' : 'Meeting link not configured'}</button></article>`).join('')}</div>`;
  }
  function renderAnnouncements() {
    const unread = state.announcements.filter(item => !item.read).length;
    return `<section class="resource-intro"><div><p class="welcome-kicker">ACADEMY UPDATES</p><h2>Announcements</h2><p class="page-lead">Illustrative notes from the NextGen Academy sample workspace.</p></div><span class="sample-chip">${unread} unread</span></section><div class="announcement-list">${state.announcements.map(item => `<article class="announcement-card ${item.read ? '' : 'is-unread'}"><div class="announcement-head"><h3>${esc(item.title)}</h3><span>${UI.badge(item.priority)}</span></div><p>${esc(item.body)}</p><div class="announcement-foot"><span>${esc(item.category)} · ${dateLabel(item.publishedAt)}</span><div><button class="text-button" type="button" data-action="announcement-details" data-id="${esc(item.id)}">Read details</button>${item.read ? '' : ` · <button class="text-button" type="button" data-action="mark-announcement-read" data-id="${esc(item.id)}">Mark read</button>`}</div></div></article>`).join('')}</div>`;
  }
  function renderCertificates() {
    return `<section class="resource-intro"><div><p class="welcome-kicker">LEARNING MILESTONES</p><h2>Certificates</h2><p class="page-lead">Preview and download sample certificate records. These are not officially issued or verifiable.</p></div><span class="sample-chip">Demo certificates</span></section>${state.certificates.length ? `<div class="certificates-grid">${state.certificates.map(item => certificateCard(item)).join('')}</div>` : '<div class="empty-state"><h3>No demo certificates available</h3><p>Complete a course demonstration to see a sample certificate here.</p></div>'}`;
  }
  function certificateCard(item, compact = false) {
    const sample = course(item.courseId);
    return `<article class="certificate-card"><div class="certificate-art"><span class="certificate-seal">${UI.icon('certificates', 21)}</span><p>NEXTGEN ACADEMY · DEMONSTRATION</p><h3>Certificate of Completion</h3><p>This sample is presented to</p><strong>${esc(state.student.name)}</strong><p>for completing ${esc(sample?.title || 'Course')}</p></div><div class="certificate-caption"><span><strong>${esc(sample?.title || 'Course')}</strong><small>Completed ${dateLabel(item.completedAt)} · ID ${esc(item.certificateId)} (demo)</small></span><div>${UI.button('Preview', 'certificate-preview', 'secondary').replace('data-action="certificate-preview"', `data-action="certificate-preview" data-id="${esc(item.id)}"`)}${compact ? '' : UI.button('Download', 'certificate-download', 'primary').replace('data-action="certificate-download"', `data-action="certificate-download" data-id="${esc(item.id)}"`)}</div></div></article>`;
  }
  function certificateArt(item) {
    const sample = course(item.courseId);
    return `<div class="certificate-art"><span class="certificate-seal">${UI.icon('certificates', 23)}</span><p>NEXTGEN ACADEMY · DEMONSTRATION</p><h3>Certificate of Completion</h3><p>This sample is presented to</p><strong>${esc(state.student.name)}</strong><p>for completing ${esc(sample?.title || 'Course')} · ${dateLabel(item.completedAt)}</p></div>`;
  }
  function openCertificate(item) {
    openModal(UI.modal({ title: 'Certificate preview · demo', subtitle: 'Illustrative only · Not officially issued or verifiable', className: 'modal-wide', content: `<div class="certificate-modal"><p class="certificate-demo-label">Demonstration certificate · not an official credential</p>${certificateArt(item)}<p>Certificate ID ${esc(item.certificateId)} is a sample reference only.</p></div>`, footer: `<button class="lms-button button-secondary" type="button" data-action="close-modal">Close</button><button class="lms-button button-primary" type="button" data-action="certificate-print">${UI.icon('file', 14)} Print preview</button>` }));
  }
  function renderProfile() {
    const done = state.enrollments.filter(item => courseProgress(item.courseId) === 100).length;
    return `<section class="resource-intro"><div><p class="welcome-kicker">STUDENT ACCOUNT</p><h2>My Profile</h2><p class="page-lead">Your signed-in identity is verified by the academy server.</p></div><span class="sample-chip">Course details are sample data</span></section><div class="profile-layout"><section class="panel"><div class="profile-cover"></div><div class="profile-summary">${UI.avatar(state.student.name, state.student.avatar, 'profile-avatar')}<h2>${esc(state.student.name)}</h2><p>Authenticated student account</p><div class="profile-stats"><div class="profile-stat"><span>Sample student ID</span><strong>${esc(state.student.studentId)}</strong></div><div class="profile-stat"><span>Enrolled courses</span><strong>${state.enrollments.length}</strong></div><div class="profile-stat"><span>Completed courses</span><strong>${done}</strong></div><div class="profile-stat"><span>Sample batch</span><strong>${esc(state.student.batch)}</strong></div></div></div></section><section class="panel profile-form"><div class="panel-heading"><div><h2>Account profile preview</h2><p>Name, email and phone are loaded from your account. Edits remain temporary and are not saved to the server.</p></div></div><form id="profile-form" novalidate><div class="profile-form-grid"><label class="field"><span>Full name *</span><input name="name" required minlength="2" maxlength="80" value="${esc(state.student.name)}" autocomplete="name"></label><label class="field"><span>Email address *</span><input name="email" type="email" required value="${esc(state.student.email)}" autocomplete="email"></label><label class="field"><span>Phone number</span><input name="phone" type="tel" pattern="[0-9+\\(\\) \\x2D]{8,22}" value="${esc(state.student.phone)}" autocomplete="tel"></label><label class="field"><span>Sample student ID</span><input value="${esc(state.student.studentId)}" disabled></label><label class="field field-wide"><span>Profile image preview</span><input id="profile-image" type="file" accept="image/png,image/jpeg,image/webp"><small class="field-help">PNG, JPEG or WebP up to 2 MB. Preview stays in this browser only.</small></label><p id="profile-error" class="form-error field-wide" role="alert"></p></div><div class="course-copy-actions"><button class="lms-button button-primary" type="submit">Update temporary preview</button><button class="lms-button button-secondary" type="button" data-action="profile-cancel">Cancel changes</button></div></form></section></div>`;
  }
  function renderHelp() {
    const faqs = [
      ['I cannot open a course lesson. What can I try?', 'Return to My Courses and open the course from its card. The lesson player here is a local interface preview; real video access is not connected.'],
      ['The video player is not showing a lesson stream.', 'Video playback is not connected in this stage. The player controls demonstrate the interface only; no course video URL or streaming service is configured.'],
      ['How do I submit an assignment?', 'Open Assignments, choose Submit work, then add a response or an allowed sample file. This only updates temporary browser state; nothing is uploaded.'],
      ['Where do I find course handouts?', 'Open Study Materials to search and filter the sample library. Only two local text examples have actual files; other entries are placeholders.']
    ];
    return `<section class="resource-intro"><div><p class="welcome-kicker">WE’RE HERE TO HELP</p><h2>Help & Support</h2><p class="page-lead">Frequently asked questions and a support request form preview.</p></div><span class="sample-chip">No request is sent</span></section><div class="help-layout"><section><div class="panel-heading"><div><h2>Frequently asked questions</h2><p>Course access, video, assignments and materials</p></div></div><div class="faq-list">${faqs.map(([question, answer], index) => `<section class="faq-item ${index === 0 ? 'is-open' : ''}"><button type="button" class="faq-question" data-action="toggle-faq" aria-expanded="${index === 0}"><span>${esc(question)}</span>${UI.icon('chevron', 14)}</button><div class="faq-answer">${esc(answer)}</div></section>`).join('')}</div><div class="support-contact" style="margin-top:12px"><strong>Need to contact the academy?</strong><p>Demo contact: support@nextgenacademy.example · +91 80000 00000</p><p>These are placeholders; this LMS does not deliver messages to a support team.</p></div></section><section class="panel profile-form"><div class="panel-heading"><div><h2>Support enquiry</h2><p>Form validation demonstration only.</p></div></div><form id="support-form" novalidate><div class="profile-form-grid"><label class="field field-wide"><span>Your name *</span><input name="name" required minlength="2" maxlength="80" value="${esc(state.student.name)}"></label><label class="field field-wide"><span>Email address *</span><input name="email" type="email" required value="${esc(state.student.email)}"></label><label class="field field-wide"><span>Topic *</span><select name="topic" required><option value="">Choose a topic</option><option>Course access</option><option>Video playback</option><option>Assignment submission</option><option>Study materials</option><option>Other</option></select></label><label class="field field-wide"><span>How can we help? *</span><textarea name="message" required minlength="10" maxlength="1200"></textarea></label><p class="form-error field-wide" id="support-error" role="alert"></p></div><button class="lms-button button-primary" type="submit">${UI.icon('send', 14)} Preview request</button></form></section></div>`;
  }
  function openEvent(event) {
    const related = event.type === 'Live class' ? state.liveClasses.find(item => item.id === event.relatedId) : state.assignments.find(item => item.id === event.relatedId);
    openModal(UI.modal({ title: event.title, subtitle: `${event.type} · ${dateLabel(event.date)}`, content: `<div class="calendar-event-details"><span><strong>Time:</strong> ${esc(event.time)}</span><span><strong>Course:</strong> ${esc(courseName(event.courseId))}</span><span><strong>Event:</strong> ${esc(event.type)}</span>${related?.status ? `<span><strong>Status:</strong> ${esc(related.status)}</span>` : ''}</div>`, footer: UI.button('Close', 'close-modal', 'secondary') }));
  }
  function openAnnouncement(item) {
    if (!item.read) item.read = true;
    state.popover = '';
    renderShell();
    openModal(UI.modal({ title: item.title, subtitle: `${item.category} · Published ${dateLabel(item.publishedAt)}`, content: `<p>${esc(item.body)}</p><div class="demo-banner">${UI.icon('help', 15)}<span>Sample announcement only. It is not sent by an academy notification service.</span></div>`, footer: UI.button('Close', 'close-modal', 'secondary') }));
  }
  function openModal(markup) {
    const target = root.querySelector('#lms-modal-root');
    if (!target) return;
    modalReturnFocus = document.activeElement;
    target.innerHTML = markup;
    const dialog = target.querySelector('[role=dialog]');
    dialog?.focus();
    dialog?.addEventListener('keydown', trapModalFocus);
  }
  function closeModal() {
    const target = root.querySelector('#lms-modal-root');
    if (!target) return;
    target.innerHTML = '';
    if (modalReturnFocus?.isConnected) modalReturnFocus.focus();
    modalReturnFocus = null;
  }
  function trapModalFocus(event) {
    if (event.key !== 'Tab') return;
    const dialog = event.currentTarget.querySelector('[role=dialog]');
    const focusable = [...dialog.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex="0"]')];
    if (!focusable.length) return;
    if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1).focus(); }
    else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0].focus(); }
  }
  function toast(message, error = false) {
    const target = root.querySelector('.toast-region');
    if (!target) return;
    const item = document.createElement('div');
    item.className = `lms-toast ${error ? 'is-error' : ''}`;
    item.setAttribute('role', error ? 'alert' : 'status');
    item.textContent = message;
    target.append(item);
    const timer = window.setTimeout(() => { item.remove(); toastTimers.delete(timer); }, 3800);
    toastTimers.add(timer);
  }
  function setMobileOpen(open) {
    state.mobileOpen = open;
    root.querySelector('.lms-shell')?.classList.toggle('mobile-open', open);
    const button = root.querySelector('.mobile-menu');
    button?.setAttribute('aria-expanded', String(open));
    button?.setAttribute('aria-label', open ? 'Close student navigation' : 'Open student navigation');
  }
  function handleClick(event) {
    if (event.target.matches('[data-modal-backdrop]')) { closeModal(); return; }
    if (event.target.closest('[data-modal-close]')) { closeModal(); return; }
    if (state.popover && !event.target.closest('.notification-wrap,.profile-wrap,.global-search-wrap,.topbar-popover')) {
      state.popover = '';
      root.querySelector('.notification-popover,.profile-menu')?.remove();
    }
    const link = event.target.closest('a[data-route]');
    if (link) {
      setMobileOpen(false);
      state.popover = '';
    }
    const action = event.target.closest('[data-action]');
    if (!action) {
      if (!event.target.closest('.notification-wrap,.profile-wrap,.global-search-wrap')) {
        state.popover = '';
        root.querySelector('.notification-popover,.profile-menu')?.remove();
      }
      return;
    }
    const { action: name, id, courseId, lessonId } = action.dataset;
    if (name === 'toggle-collapse') { state.collapsed = !state.collapsed; root.querySelector('.lms-shell').classList.toggle('is-collapsed', state.collapsed); action.setAttribute('aria-label', `${state.collapsed ? 'Expand' : 'Collapse'} sidebar`); }
    else if (name === 'toggle-mobile') setMobileOpen(!state.mobileOpen);
    else if (name === 'close-mobile') setMobileOpen(false);
    else if (name === 'toggle-notifications') { state.popover = state.popover === 'notifications' ? '' : 'notifications'; renderShell(); root.querySelector('.notification-trigger')?.focus(); }
    else if (name === 'toggle-profile') { state.popover = state.popover === 'profile' ? '' : 'profile'; renderShell(); root.querySelector('.topbar-profile')?.focus(); }
    else if (name === 'mark-all-notifications') { state.notifications.forEach(item => { item.read = true; }); state.popover = 'notifications'; renderShell(); }
    else if (name === 'open-notification') openNotification(id);
    else if (name === 'logout') openLogout();
    else if (name === 'open-course') navigateToCourse(courseId);
    else if (name === 'open-lesson') navigateToCourse(courseId, lessonId);
    else if (name === 'course-view') { state.courseView = action.dataset.view; root.querySelectorAll('[data-action=course-view]').forEach(button => button.classList.toggle('is-active', button.dataset.view === state.courseView)); refreshCourseResults(); }
    else if (name === 'toggle-module') { state.expandedModules.has(id) ? state.expandedModules.delete(id) : state.expandedModules.add(id); refreshPage(); }
    else if (name === 'select-lesson') selectLesson(action.dataset.lessonId);
    else if (name === 'lesson-step') stepLesson(Number(action.dataset.step));
    else if (name === 'mark-lesson-complete') completeLesson();
    else if (name === 'lesson-tab') { state.activeTab = action.dataset.tab; refreshPage(); root.querySelector(`[data-action="lesson-tab"][data-tab="${state.activeTab}"]`)?.focus(); }
    else if (name === 'video-toggle') toggleDemoPlayer();
    else if (name === 'video-fullscreen') toggleFullscreen();
    else if (name === 'calendar-month') { state.calendarDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() + Number(action.dataset.delta), 1); refreshPage(); }
    else if (name === 'event-details') { const found = events.find(item => item.id === id); if (found) openEvent(found); }
    else if (name === 'assignment-details' || name === 'assignment-feedback') { const found = state.assignments.find(item => item.id === id); if (found) openAssignmentDetails(found); }
    else if (name === 'assignment-submit') { const found = state.assignments.find(item => item.id === id); if (found) openAssignmentSubmit(found); }
    else if (name === 'confirm-assignment-submit') confirmSubmission();
    else if (name === 'material-open') { const found = state.materials.find(item => item.id === id); if (found) openMaterial(found); }
    else if (name === 'join-class') joinClass(id);
    else if (name === 'announcement-details') { const found = state.announcements.find(item => item.id === id); if (found) openAnnouncement(found); }
    else if (name === 'mark-announcement-read') { const found = state.announcements.find(item => item.id === id); if (found) found.read = true; refreshPage(); }
    else if (name === 'certificate-preview') { const found = state.certificates.find(item => item.id === id); if (found) openCertificate(found); }
    else if (name === 'certificate-download') { const found = state.certificates.find(item => item.id === id); if (found) downloadCertificate(found); }
    else if (name === 'certificate-print') window.print();
    else if (name === 'profile-cancel') { state.pendingAvatar = ''; refreshPage(); toast('Unsaved profile changes were discarded.'); }
    else if (name === 'toggle-faq') { const item = action.closest('.faq-item'); item.classList.toggle('is-open'); action.setAttribute('aria-expanded', String(item.classList.contains('is-open'))); }
    else if (name === 'close-modal') closeModal();
    else if (name === 'support-success') toast('This is a demo only; no support request was sent.');
    else if (name === 'search-route') useSearchSuggestion(action);
  }
  function handleKeydown(event) {
    if (event.key === 'Escape') {
      if (root.querySelector('[role=dialog]')) closeModal();
      else if (state.mobileOpen) setMobileOpen(false);
      else if (state.popover) { state.popover = ''; root.querySelector('.notification-popover,.profile-menu')?.remove(); }
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); root.querySelector('#global-search')?.focus(); }
  }
  function handleInput(event) {
    const { id } = event.target;
    if (id === 'global-search') { state.searchQuery = event.target.value; renderSearchSuggestions(event.target.value); }
    else if (id === 'video-seek') { state.videoProgress = Number(event.target.value); }
    else if (id === 'course-search') { state.courseQuery = event.target.value; refreshCourseResults(); root.querySelector('#course-search')?.focus(); }
    else if (id === 'assignment-search') { state.assignmentQuery = event.target.value; refreshAssignments(); root.querySelector('#assignment-search')?.focus(); }
    else if (id === 'material-search') { state.materialQuery = event.target.value; refreshMaterials(); root.querySelector('#material-search')?.focus(); }
    else if (id === 'lesson-notes') { const lessonId = state.activeLesson[currentLocation().params.get('course')]; if (lessonId) state.notes[lessonId] = event.target.value; }
  }
  function handleChange(event) {
    const control = event.target;
    if (control.id === 'course-status-filter') { state.courseStatus = control.value; refreshCourseResults(); }
    else if (control.id === 'course-category-filter') { state.courseCategory = control.value; refreshCourseResults(); }
    else if (control.id === 'course-sort') { state.courseSort = control.value; refreshCourseResults(); }
    else if (control.id === 'assignment-status') { state.assignmentStatus = control.value; refreshAssignments(); }
    else if (control.id === 'material-course') { state.materialCourse = control.value; refreshMaterials(); }
    else if (control.id === 'material-type') { state.materialType = control.value; refreshMaterials(); }
    else if (control.id === 'assignment-file') validateAssignmentFile(control);
    else if (control.id === 'profile-image') previewProfileImage(control);
    else if (control.dataset.action === 'video-speed') state.videoSpeed = control.value;
    else if (control.type === 'range' && control.closest('.video-controls')) toast(`Demo player volume set to ${control.value}%.`);
  }
  function handleSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id === 'submission-form') {
      event.preventDefault();
      const response = form.elements.response.value.trim();
      const file = form.querySelector('#assignment-file').files[0];
      if (!response && !file) { form.querySelector('#submission-error').textContent = 'Add a text response or choose an allowed file before continuing.'; return; }
      if (!form.reportValidity()) return;
      state.pendingSubmission = { ...state.pendingSubmission, response, fileName: file?.name || '' };
      openModal(UI.modal({ title: 'Confirm demo submission', subtitle: 'Nothing is uploaded or sent.', content: `<div class="demo-banner">${UI.icon('help', 15)}<span>Submit this response to the temporary demo state? The selected file contents will not be stored or transferred.</span></div><p><strong>Text:</strong> ${esc(response || 'No text response')}</p><p><strong>Selected file:</strong> ${esc(file?.name || 'None')}</p>`, footer: `<button type="button" class="lms-button button-secondary" data-action="close-modal">Go back</button><button type="button" class="lms-button button-primary" data-action="confirm-assignment-submit">Confirm demo submission</button>` }));
    } else if (form.id === 'profile-form') {
      event.preventDefault();
      if (!form.reportValidity()) return;
      if (!form.elements.email.validity.valid) { form.querySelector('#profile-error').textContent = 'Enter a valid email address.'; return; }
      state.student.name = form.elements.name.value.trim();
      state.student.email = form.elements.email.value.trim();
      state.student.phone = form.elements.phone.value.trim();
      if (state.pendingAvatar) state.student.avatar = state.pendingAvatar;
      state.pendingAvatar = '';
      state.popover = '';
      renderShell();
      toast('Demo profile updated for this browser session only.');
    } else if (form.id === 'support-form') {
      event.preventDefault();
      if (!form.reportValidity()) { form.querySelector('#support-error').textContent = 'Complete the required fields with a valid email address.'; return; }
      form.reset();
      form.querySelector('#support-error').textContent = '';
      toast('Demo confirmation: this request was not sent to a support team.');
    } else if (form.id === 'discussion-form') {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const courseId = currentLocation().params.get('course');
      const lessonId = state.activeLesson[courseId];
      state.discussions[lessonId] ||= [];
      state.discussions[lessonId].push(form.elements.question.value.trim());
      state.activeTab = 'discussion';
      refreshPage();
      toast('Added to this temporary discussion preview.');
    }
  }
  function renderSearchSuggestions(query) {
    const target = root.querySelector('.search-suggestions');
    if (!target) return;
    const value = query.trim().toLowerCase();
    if (!value) { target.hidden = true; return; }
    const matches = [];
    if (state.enrollments.some(item => `${courseName(item.courseId)} ${item.courseId}`.toLowerCase().includes(value))) matches.push(['courses', 'My Courses', query]);
    if (state.assignments.some(item => `${item.title} ${courseName(item.courseId)}`.toLowerCase().includes(value))) matches.push(['assignments', 'Assignments', query]);
    if (state.materials.some(item => `${item.title} ${courseName(item.courseId)}`.toLowerCase().includes(value))) matches.push(['materials', 'Study Materials', query]);
    target.hidden = false;
    target.innerHTML = matches.length ? matches.map(([route, label, term]) => `<button type="button" data-action="search-route" data-route="${route}" data-query="${esc(term)}">${UI.icon('search', 14)} Search “${esc(term)}” in ${esc(label)}</button>`).join('') : '<p class="notification-empty">No matching learning content.</p>';
  }
  function useSearchSuggestion(action) {
    const route = action.dataset.route;
    const query = action.dataset.query || state.searchQuery;
    if (route === 'courses') state.courseQuery = query;
    if (route === 'assignments') state.assignmentQuery = query;
    if (route === 'materials') state.materialQuery = query;
    state.searchQuery = '';
    state.popover = '';
    location.hash = `#/${route}`;
  }
  function navigateToCourse(courseId, lessonId) {
    if (!enrollment(courseId)) { toast('That course is not part of this demo learning plan.', true); return; }
    state.videoPlaying = false;
    if (playerTimer) { clearInterval(playerTimer); playerTimer = null; }
    state.videoProgress = 0;
    const query = new URLSearchParams({ course: courseId });
    if (lessonId) query.set('lesson', lessonId);
    location.hash = `#/learn?${query.toString()}`;
  }
  function selectLesson(lessonId) {
    const courseId = currentLocation().params.get('course') || state.enrollments[0]?.courseId;
    if (!lessonsForCourse(courseId).some(item => item.id === lessonId)) return;
    state.activeLesson[courseId] = lessonId;
    state.activeTab = 'overview';
    state.videoPlaying = false;
    state.videoProgress = 0;
    if (playerTimer) { clearInterval(playerTimer); playerTimer = null; }
    location.hash = `#/learn?course=${encodeURIComponent(courseId)}&lesson=${encodeURIComponent(lessonId)}`;
  }
  function stepLesson(amount) {
    const courseId = currentLocation().params.get('course');
    const list = lessonsForCourse(courseId);
    const index = list.findIndex(item => item.id === state.activeLesson[courseId]);
    const next = list[index + amount];
    if (next) selectLesson(next.id);
  }
  function completeLesson() {
    const courseId = currentLocation().params.get('course');
    const lessonId = state.activeLesson[courseId];
    if (!lessonId) return;
    state.completed.add(lessonId);
    courseProgress(courseId);
    refreshPage();
    toast('Lesson marked complete in this demo session.');
  }
  function toggleDemoPlayer() {
    state.videoPlaying = !state.videoPlaying;
    if (playerTimer) { clearInterval(playerTimer); playerTimer = null; }
    if (state.videoPlaying) {
      playerTimer = window.setInterval(() => {
        state.videoProgress = Math.min(100, state.videoProgress + 4 * Number(state.videoSpeed));
        syncVideoControls();
        if (state.videoProgress >= 100) { state.videoPlaying = false; clearInterval(playerTimer); playerTimer = null; const page = root.querySelector('.video-placeholder'); if (page) page.querySelector('.video-demo-label').textContent = 'Demo preview ended · no course video was streamed'; root.querySelectorAll('[data-action=video-toggle]').forEach(button => { button.innerHTML = UI.icon('play', 15); button.setAttribute('aria-label', 'Play demo player'); }); }
      }, 1000);
    }
    root.querySelectorAll('[data-action=video-toggle]').forEach(button => { button.innerHTML = UI.icon(state.videoPlaying ? 'pause' : 'play', button.classList.contains('video-play-large') ? 23 : 15); button.setAttribute('aria-label', `${state.videoPlaying ? 'Pause' : 'Play'} demo player`); });
    const label = root.querySelector('.video-demo-label');
    if (label) label.textContent = state.videoPlaying ? 'Demo preview playing · no course video is streamed' : 'Video preview paused · no course video is streamed';
  }
  async function toggleFullscreen() {
    const target = root.querySelector('#video-stage');
    if (!target) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (target.requestFullscreen) await target.requestFullscreen();
      else toast('Fullscreen is not supported by this browser.', true);
    } catch (error) {
      toast(`Could not open fullscreen: ${error.message}`, true);
    }
  }
  function validateAssignmentFile(input) {
    const file = input.files[0];
    const label = root.querySelector('#file-selection-label');
    const error = root.querySelector('#submission-error');
    if (!file) return;
    const allowed = /\.(pdf|doc|docx|txt|zip|js|py|png|jpe?g)$/i.test(file.name);
    if (!allowed) {
      input.value = '';
      state.pendingSubmission.fileName = '';
      error.textContent = 'That file type is not allowed. Choose one of the listed formats.';
      label.textContent = 'No file selected';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      input.value = '';
      state.pendingSubmission.fileName = '';
      error.textContent = 'That file is over the 10 MB limit.';
      label.textContent = 'No file selected';
      return;
    }
    state.pendingSubmission.fileName = file.name;
    error.textContent = '';
    label.textContent = `${file.name} · ${Math.max(1, Math.round(file.size / 1024))} KB · local preview only`;
  }
  function confirmSubmission() {
    const pending = state.pendingSubmission;
    if (!pending) return closeModal();
    const item = state.assignments.find(record => record.id === pending.itemId);
    if (item) {
      item.status = 'Submitted';
      item.demoResponse = pending.response;
      item.demoFileName = pending.fileName;
      item.submittedAt = window.LMSDate.today();
    }
    state.pendingSubmission = null;
    closeModal();
    refreshPage();
    toast('Assignment submission added to temporary demo state only.');
  }
  function joinClass(id) {
    const item = state.liveClasses.find(record => record.id === id);
    if (!item) return;
    if (!item.meetingUrl) { toast('Demo schedule only: no meeting link is configured for this class.'); return; }
    try {
      const link = new URL(item.meetingUrl);
      if (!['https:', 'http:'].includes(link.protocol)) throw new Error('Unsupported meeting link.');
      window.open(link.href, '_blank', 'noopener,noreferrer');
    } catch (error) {
      toast(`The supplied meeting link is invalid: ${error.message}`, true);
    }
  }
  function openNotification(id) {
    const item = state.notifications.find(record => record.id === id);
    if (!item) return;
    item.read = true;
    state.popover = '';
    if (currentLocation().route === item.route) renderShell();
    else location.hash = `#/${item.route}`;
  }
  function openLogout() {
    openModal(UI.modal({ title: 'Sign out of your student account?', subtitle: 'Your authenticated session will be ended.', content: '<div class="demo-banner">Sample course activity is temporary and will not be saved.</div>', footer: `<button class="lms-button button-secondary" type="button" data-action="close-modal">Stay here</button><button class="lms-button button-primary" type="button" data-action="confirm-logout">${UI.icon('logout', 14)} Sign out</button>` }));
    root.querySelector('#lms-modal-root [data-action=confirm-logout]')?.addEventListener('click', signOutStudent);
  }
  async function signOutStudent() {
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
      location.replace('/auth/student-login.html');
    } catch (error) {
      toast(error.message, 'error');
    }
  }
  function downloadCertificate(item) {
    const content = `NEXTGEN ACADEMY - DEMONSTRATION CERTIFICATE\\n\\nNot an official certificate or verifiable credential.\\nStudent: ${state.student.name}\\nCourse: ${courseName(item.courseId)}\\nCompleted: ${dateLabel(item.completedAt)}\\nSample ID: ${item.certificateId}\\n`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `demo-certificate-${item.courseId}.txt`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Downloaded a text demonstration certificate; it is not an official credential.');
  }
  function previewProfileImage(input) {
    const file = input.files[0];
    const error = root.querySelector('#profile-error');
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { input.value = ''; error.textContent = 'Choose a PNG, JPEG or WebP image.'; return; }
    if (file.size > 2 * 1024 * 1024) { input.value = ''; error.textContent = 'Choose an image no larger than 2 MB.'; return; }
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      state.pendingAvatar = String(reader.result);
      const avatarTarget = root.querySelector('.profile-avatar');
      if (avatarTarget) avatarTarget.innerHTML = `<img src="${esc(state.pendingAvatar)}" alt="Profile image preview">`;
      error.textContent = '';
    });
    reader.addEventListener('error', () => { error.textContent = `Could not read ${file.name}. Choose another image.`; });
    reader.readAsDataURL(file);
  }
  window.addEventListener('hashchange', () => {
    if (!studentAuthenticated) return;
    state.mobileOpen = false;
    state.popover = '';
    state.videoPlaying = false;
    if (playerTimer) { clearInterval(playerTimer); playerTimer = null; }
    renderShell();
  });
  window.addEventListener('beforeunload', () => {
    if (playerTimer) clearInterval(playerTimer);
    for (const timer of toastTimers) clearTimeout(timer);
  });
  if (!location.hash) history.replaceState(null, '', `${location.pathname}#/dashboard`);
  if (window.LMSReal) {
    window.LMSReal.start();
  } else fetch('/api/auth/student/profile', { credentials: 'same-origin', cache: 'no-store' })
    .then(async response => {
      if (response.status === 401 || response.status === 403) {
        location.replace('/auth/student-login.html');
        return null;
      }
      if (!response.ok) throw new Error('Could not verify the student account.');
      return response.json();
    })
    .then(result => {
      if (!result) return;
      Object.assign(state.student, result.user);
      studentAuthenticated = true;
      renderShell();
    })
    .catch(error => {
      root.textContent = `${error.message} Refresh the page after checking the server connection.`;
    });
})();
