(() => {
  'use strict';

  const root = document.querySelector('#lms-app');
  let student = null;
  let dashboard = null;
  let catalog = [];
  let courseData = null;
  let csrf = '';
  let busy = false;

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));

  async function jsonRequest(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.headers || {})
      }
    });
    if (response.status === 401 || response.status === 403) {
      location.replace('/auth/student-login.html');
      throw new Error('Authentication required.');
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || 'Request failed.');
    return result;
  }

  async function loadCsrf() {
    const result = await jsonRequest('/api/auth/csrf');
    csrf = result.csrfToken;
  }

  async function mutatingRequest(url, options = {}) {
    if (!csrf) await loadCsrf();
    return jsonRequest(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf,
        ...(options.headers || {})
      }
    });
  }

  function shell(content) {
    root.innerHTML = `<div class="lms-real-shell">
      <aside class="lms-real-sidebar">
        <a class="lms-real-brand" href="#/dashboard"><span>N</span><strong>NextGen Academy</strong></a>
        <nav aria-label="Student learning">
          <a href="#/dashboard" class="${location.hash.startsWith('#/courses') ? '' : 'active'}">Overview</a>
          <a href="#/courses" class="${location.hash.startsWith('#/courses') ? 'active' : ''}">My Courses</a>
          <a href="#/materials">Study materials</a>
          <a href="#/assignments">Assignments</a><a href="#/notes">My Notes</a>
          <a href="#/calendar">Calendar</a><a href="#/notifications">Notifications</a>
          <a href="#/certificates">Certificates</a><a href="#/support">Support</a>
          <a href="#/profile">Profile</a>
        </nav>
        <button type="button" id="lms-real-logout">Sign out</button>
      </aside>
      <main class="lms-real-main">
        <header class="lms-real-header">${student?.avatarUrl?`<img class="lms-real-avatar" src="${escapeHtml(student.avatarUrl)}" alt="">`:''}<div><small>Student workspace</small><strong>${escapeHtml(student?.name || 'Student')}</strong></div></header>
        <section class="lms-real-content">${content}</section>
      </main>
    </div>`;
    root.querySelector('#lms-real-logout')?.addEventListener('click', logout);
  }

  function loading() {
    shell('<div class="lms-real-state"><span class="loading-spinner"></span><p>Loading your learning space...</p></div>');
  }

  function errorState(message) {
    shell(`<div class="lms-real-state error"><h2>Unable to load</h2><p>${escapeHtml(message)}</p><button type="button" id="lms-real-retry">Try again</button></div>`);
    root.querySelector('#lms-real-retry')?.addEventListener('click', start);
  }

  function dashboardView() {
    const summary = dashboard.summary;
    const cards = dashboard.courses.map(course => `
      <article class="lms-real-course-card">
        ${course.imageUrl ? `<img src="${escapeHtml(course.imageUrl)}" alt="">` : ''}
        <div><h3>${escapeHtml(course.title)}</h3>
          <p>${course.completedLessons}/${course.totalLessons} lessons complete</p>
          <div class="lms-real-progress"><span style="width:${course.progress}%"></span></div>
          <strong>${course.progress}%</strong>
          <a href="#/learn?course=${course.id}">${course.progress === 100 ? 'View course' : 'Continue learning'}</a>
        </div>
      </article>`).join('');
    shell(`
      <div class="lms-real-welcome"><p>YOUR LEARNING SPACE</p><h1>Welcome back, ${escapeHtml(student.name.split(' ')[0])}</h1></div>
      <div class="lms-real-metrics">
        <article><span>Enrolled courses</span><strong>${summary.totalEnrolled}</strong></article>
        <article><span>In progress</span><strong>${summary.inProgress}</strong></article>
        <article><span>Completed courses</span><strong>${summary.completedCourses}</strong></article>
        <article><span>Not started</span><strong>${summary.notStarted}</strong></article>
      </div>
      <section><div class="lms-real-section-title"><h2>My courses</h2><a href="#/courses">Browse courses</a></div>
        ${cards || '<div class="lms-real-empty">You are not enrolled in a course yet.</div>'}
      </section>`);
  }

  function coursesView() {
    const cards = catalog.map(course => `
      <article class="lms-real-course-card">
        ${course.imageUrl ? `<img src="${escapeHtml(course.imageUrl)}" alt="">` : ''}
        <div><h3>${escapeHtml(course.title)}</h3><p>${escapeHtml(course.category)} · ${escapeHtml(course.level)}</p>
          ${course.enrolled
            ? `<div class="lms-real-progress"><span style="width:${course.progress}%"></span></div><strong>${course.progress}%</strong><a href="#/learn?course=${course.id}">${course.progress === 100 ? 'View course' : 'Continue learning'}</a>`
            : `<p>${escapeHtml(course.shortDescription)}</p><button type="button" data-enroll="${course.id}" ${busy ? 'disabled' : ''}>Enroll</button>`}
        </div>
      </article>`).join('');
    shell(`<section><div class="lms-real-section-title"><h1>Courses</h1></div>${cards}</section>`);
    root.querySelectorAll('[data-enroll]').forEach(button => button.addEventListener('click', async () => {
      busy = true;
      button.disabled = true;
      button.textContent = 'Enrolling...';
      try {
        await mutatingRequest('/api/lms/enrollments', { method: 'POST', body: JSON.stringify({ courseId: Number(button.dataset.enroll) }) });
        await refresh();
        coursesView();
      } catch (error) {
        alert(error.message);
        busy = false;
        button.disabled = false;
        button.textContent = 'Enroll';
      }
    }));
  }

  function videoMarkup(url) {
    if (!url) return '<div class="lms-real-empty">No video is configured for this lesson.</div>';
    try {
      const parsed = new URL(url);
      const youtubeId = parsed.hostname.includes('youtu.be')
        ? parsed.pathname.slice(1)
        : parsed.searchParams.get('v');
      if (youtubeId) return `<iframe title="Lesson video" src="https://www.youtube.com/embed/${encodeURIComponent(youtubeId)}" allowfullscreen></iframe>`;
    } catch {}
    return `<video controls preload="metadata" src="${escapeHtml(url)}">Your browser does not support video playback.</video>`;
  }

  function learningView(courseId) {
    if (!courseData) return;
    const lessons = courseData.modules.flatMap(module => module.lessons.map(lesson => ({ ...lesson, moduleTitle: module.title })));
    const lessonId = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('lesson')) || courseData.continueLessonId;
    const index = Math.max(0, lessons.findIndex(lesson => lesson.id === lessonId));
    const lesson = lessons[index];
    if (!lesson) {
      shell(`<section><h1>${escapeHtml(courseData.course.title)}</h1><div class="lms-real-empty">This course has no published lessons.</div></section>`);
      return;
    }
    const modules = courseData.modules.map(module => `
      <section class="lms-real-module"><h3>${escapeHtml(module.title)}</h3>
        ${module.lessons.map(item => `<a href="#/learn?course=${courseId}&lesson=${item.id}" class="${item.id === lesson.id ? 'active' : ''}">
          <span>${item.completed ? '✓' : '○'}</span>${escapeHtml(item.title)}
        </a>`).join('')}
      </section>`).join('');
    const resources = lesson.additionalResources || [];
    shell(`
      <div class="lms-real-player-layout">
        <aside class="lms-real-player-nav"><a href="#/courses">← My courses</a><div class="lms-real-progress"><span style="width:${courseData.progress}%"></span></div><strong>${courseData.progress}% complete</strong>${modules}</aside>
        <article class="lms-real-player">
          <p>${escapeHtml(lesson.moduleTitle)}</p><h1>${escapeHtml(lesson.title)}</h1>
          ${videoMarkup(lesson.videoUrl)}
          ${lesson.description ? `<p>${escapeHtml(lesson.description)}</p>` : ''}
          ${lesson.resourceUrl ? `<p><a href="${escapeHtml(lesson.resourceUrl)}" target="_blank" rel="noopener">${escapeHtml(lesson.resourceName || 'Download learning material')}</a></p>` : ''}
          ${resources.length ? `<div><strong>Additional resources</strong>${resources.map(resource => `<a href="${escapeHtml(resource.url)}" target="_blank" rel="noopener">${escapeHtml(resource.name)}</a>`).join('')}</div>` : ''}
          <div class="lms-real-player-actions">
            ${index > 0 ? `<a href="#/learn?course=${courseId}&lesson=${lessons[index - 1].id}">Previous lesson</a>` : '<span></span>'}
            <button type="button" id="lms-real-complete" ${lesson.completed ? 'disabled' : ''}>${lesson.completed ? 'Completed' : 'Mark as completed'}</button>
            ${index < lessons.length - 1 ? `<a href="#/learn?course=${courseId}&lesson=${lessons[index + 1].id}">Next lesson</a>` : '<span></span>'}
          </div>
        </article>
      </div>`);
    root.querySelector('#lms-real-complete')?.addEventListener('click', async event => {
      event.currentTarget.disabled = true;
      try {
        await mutatingRequest(`/api/lms/courses/${courseId}/lessons/${lesson.id}/complete`, { method: 'POST', body: '{}' });
        courseData = await jsonRequest(`/api/lms/courses/${courseId}`);
        await refresh();
        learningView(courseId);
      } catch (error) {
        event.currentTarget.disabled = false;
        alert(error.message);
      }
    });
  }

  function featureView(routeName, data) {
    const title = ({ materials:'Study materials', assignments:'Assignments', notes:'My Notes', calendar:'Learning calendar', notifications:'Notifications', certificates:'Certificates', support:'Help & support', profile:'My profile' })[routeName] || routeName;
    let body = '';
    if (routeName === 'materials') body = `<div class="lms-real-feature-list">${(data.items||[]).map(item=>`<article class="lms-real-course-card"><div><small>${escapeHtml(item.course_title)} · ${escapeHtml(item.lesson_title)}</small><h2>${escapeHtml(item.title)}</h2><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener">Open material</a></div></article>`).join('')||'<p class="lms-real-empty">No learning materials are available for your enrolled courses yet.</p>'}</div>`;
    if (routeName === 'assignments') body = `<div class="lms-real-feature-list">${(data.items||[]).map(a=>`<article class="lms-real-course-card"><div><small>${escapeHtml(a.course_title)} · Due ${escapeHtml(a.due_at||'No due date')} · Maximum ${escapeHtml(a.max_marks)}</small><h2>${escapeHtml(a.title)}</h2><p>${escapeHtml(a.description)}</p><p>${escapeHtml(a.instructions)}</p><p>Status: ${escapeHtml(a.submission_status||'Not submitted')} ${a.marks==null?'':`· Marks ${escapeHtml(a.marks)}`}</p>${a.feedback?`<p>Feedback: ${escapeHtml(a.feedback)}</p>`:''}${a.attachment_name&&a.submission_id?`<p><a href="/api/lms/submissions/${a.submission_id}/attachment">Download your attachment: ${escapeHtml(a.attachment_name)}</a></p>`:''}<form data-submit-assignment="${a.id}"><textarea name="answer" maxlength="20000" placeholder="Your answer">${escapeHtml(a.answer||'')}</textarea><label>Attachment (PDF, TXT, PNG or JPEG; up to 5 MB)<input name="attachment" type="file" accept=".pdf,.txt,.png,.jpg,.jpeg,application/pdf,text/plain,image/png,image/jpeg"></label><button ${a.submission_id&&!a.allow_resubmission?'disabled':''}>${a.submission_id?'Resubmit':'Submit answer'}</button></form></div></article>`).join('')||'<p class="lms-real-empty">No assignments for your enrolled courses.</p>'}</div>`;
    if (routeName === 'notes') body = `<form id="note-form"><label>Title<input name="title" maxlength="180"></label><label>Note<textarea name="body" required maxlength="20000"></textarea></label><button>Save note</button></form><div>${(data.items||[]).map(n=>`<article class="lms-real-course-card"><div><h2>${escapeHtml(n.title||'Note')}</h2><p>${escapeHtml(n.body)}</p><small>${escapeHtml(n.course_title||'General note')} · Updated ${escapeHtml(n.updated_at)}</small><button data-edit-note="${n.id}" data-title="${escapeHtml(n.title||'')}" data-body="${escapeHtml(n.body)}">Edit</button><button data-delete-note="${n.id}">Delete</button></div></article>`).join('')||'<p class="lms-real-empty">No saved notes yet.</p>'}</div>`;
    if (routeName === 'calendar') body = `<div>${(data.items||[]).map(e=>`<article class="lms-real-course-card"><div><small>${escapeHtml(e.event_type)} · ${escapeHtml(e.starts_at)}</small><h2>${escapeHtml(e.title)}</h2><p>${escapeHtml(e.description||'')}</p></div></article>`).join('')||'<p class="lms-real-empty">No upcoming course events.</p>'}</div>`;
    if (routeName === 'notifications') body = `<p>${data.unread||0} unread</p><button id="read-all">Mark all as read</button>${(data.items||[]).map(n=>`<article class="lms-real-course-card"><div><small>${escapeHtml(n.created_at)} · ${n.read_at?'Read':'Unread'}</small><h2>${escapeHtml(n.title)}</h2><p>${escapeHtml(n.body)}</p>${!n.read_at?`<button data-read="${n.id}">Mark read</button>`:''}</div></article>`).join('')||'<p class="lms-real-empty">No notifications.</p>'}`;
    if (routeName === 'certificates') body = `<div>${(data.items||[]).map(c=>`<article class="lms-real-course-card"><div><h2>${escapeHtml(c.course_title)}</h2><p>Certificate ${escapeHtml(c.certificate_code)} · Issued ${escapeHtml(c.issued_at)}</p><a href="/api/lms/certificates/${c.id}/download">Download PDF</a></div></article>`).join('')||'<p class="lms-real-empty">Certificates appear here after all published course lessons are completed.</p>'}</div>`;
    if (routeName === 'support') body = `<form id="ticket-form"><label>Category<select name="category"><option>course</option><option>account</option><option>technical</option><option>billing</option><option>other</option></select></label><label>Subject<input name="subject" required maxlength="180"></label><label>Message<textarea name="body" required maxlength="10000"></textarea></label><button>Create ticket</button></form>${(data.items||[]).map(t=>`<article class="lms-real-course-card"><div><h2>${escapeHtml(t.subject)} · ${escapeHtml(t.status)}</h2><small>${escapeHtml(t.category)}</small>${(t.messages||[]).map(m=>`<p><b>${escapeHtml(m.authorType)}</b>: ${escapeHtml(m.body)}</p>`).join('')}<form data-ticket-reply="${t.id}"><textarea name="body" required maxlength="10000" placeholder="Reply"></textarea><button>Reply</button></form></div></article>`).join('')||'<p class="lms-real-empty">No support tickets yet.</p>'}`;
    if (routeName === 'profile') body = `<form id="profile-form"><label>Name<input name="name" required maxlength="100" value="${escapeHtml(student.name)}"></label><label>Email<input disabled value="${escapeHtml(student.email)}"></label><label>Phone<input name="phone" maxlength="24" value="${escapeHtml(student.phone||'')}"></label><button>Save profile</button></form><form id="avatar-form"><h2>Profile picture</h2>${student.avatarUrl?`<img class="lms-real-profile-image" src="${escapeHtml(student.avatarUrl)}" alt="Current profile picture">`:''}<label>Choose PNG, JPEG or WebP (up to 2 MB)<input type="file" name="avatar" accept="image/png,image/jpeg,image/webp" required></label><button>Upload picture</button></form><form id="password-form"><h2>Change password</h2><label>Current password<input type="password" name="currentPassword" required></label><label>New password<input type="password" name="newPassword" required minlength="12"></label><button>Update password</button></form>`;
    shell(`<section><div class="lms-real-section-title"><h1>${title}</h1></div>${body}<p id="feature-status" role="status"></p></section>`);
    const formRequest = async (form, url, method='POST') => { const fd=new FormData(form); const payload=Object.fromEntries(fd.entries()); const submit=form.querySelector('[type="submit"]');if(submit)submit.disabled=true;try{const result=await mutatingRequest(url,{method,body:JSON.stringify(payload)});root.querySelector('#feature-status').textContent=result.message||'Saved successfully.';setTimeout(route,500);}catch(error){root.querySelector('#feature-status').textContent=error.message;if(submit)submit.disabled=false;} };
    const multipartRequest = async (url, body, method='POST') => { if(!csrf)await loadCsrf();return jsonRequest(url,{method,body,headers:{'X-CSRF-Token':csrf}}); };
    root.querySelectorAll('[data-submit-assignment]').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();const file=form.elements.attachment.files[0],answer=form.elements.answer.value.trim(),status=root.querySelector('#feature-status'),button=form.querySelector('button');if(!file&&!answer){status.textContent='Enter an answer or attach a file.';return;}button.disabled=true;try{if(file){const body=new FormData();body.append('answer',answer);body.append('attachment',file,file.name);await multipartRequest(`/api/lms/assignments/${form.dataset.submitAssignment}/submissions`,body);}else await mutatingRequest(`/api/lms/assignments/${form.dataset.submitAssignment}/submissions`,{method:'POST',body:JSON.stringify({answer})});status.textContent='Submission saved.';setTimeout(route,500);}catch(error){status.textContent=error.message;button.disabled=false;}}));
    root.querySelector('#note-form')?.addEventListener('submit',e=>{e.preventDefault();const id=e.currentTarget.dataset.noteId;formRequest(e.currentTarget,id?`/api/lms/notes/${id}`:'/api/lms/notes',id?'PUT':'POST')});
    root.querySelectorAll('[data-edit-note]').forEach(b=>b.addEventListener('click',()=>{const f=root.querySelector('#note-form');f.dataset.noteId=b.dataset.editNote;f.elements.title.value=b.dataset.title;f.elements.body.value=b.dataset.body;f.scrollIntoView({behavior:'smooth'});}));
    root.querySelectorAll('[data-delete-note]').forEach(b=>b.addEventListener('click',async()=>{await mutatingRequest(`/api/lms/notes/${b.dataset.deleteNote}`,{method:'DELETE'});route()}));
    root.querySelectorAll('[data-read]').forEach(b=>b.addEventListener('click',async()=>{await mutatingRequest(`/api/lms/notifications/${b.dataset.read}/read`,{method:'PUT',body:'{}'});route()}));
    root.querySelector('#read-all')?.addEventListener('click',async()=>{await mutatingRequest('/api/lms/notifications/read-all',{method:'PUT',body:'{}'});route()});
    root.querySelector('#ticket-form')?.addEventListener('submit',e=>{e.preventDefault();formRequest(e.currentTarget,'/api/lms/support')});
    root.querySelectorAll('[data-ticket-reply]').forEach(form=>form.addEventListener('submit',e=>{e.preventDefault();formRequest(form,`/api/lms/support/${form.dataset.ticketReply}/messages`)}));
    root.querySelector('#profile-form')?.addEventListener('submit',async e=>{e.preventDefault();try{const fd=new FormData(e.currentTarget);const out=await mutatingRequest('/api/lms/profile',{method:'PUT',body:JSON.stringify(Object.fromEntries(fd.entries()))});student=out.user;root.querySelector('#feature-status').textContent='Profile saved.'}catch(err){root.querySelector('#feature-status').textContent=err.message}});
    root.querySelector('#avatar-form')?.addEventListener('submit',async e=>{e.preventDefault();const file=e.currentTarget.elements.avatar.files[0];if(!file)return;try{const body=new FormData();body.append('avatar',file,file.name);const out=await multipartRequest('/api/lms/profile/picture',body,'PUT');student.avatarUrl=`${out.avatarUrl}?v=${Date.now()}`;root.querySelector('#feature-status').textContent='Profile picture updated.';setTimeout(route,250);}catch(err){root.querySelector('#feature-status').textContent=err.message;}});
    root.querySelector('#password-form')?.addEventListener('submit',async e=>{e.preventDefault();try{const fd=new FormData(e.currentTarget);const out=await mutatingRequest('/api/lms/profile/password',{method:'PUT',body:JSON.stringify(Object.fromEntries(fd.entries()))});root.querySelector('#feature-status').textContent=out.message;setTimeout(logout,1200)}catch(err){root.querySelector('#feature-status').textContent=err.message}});
  }

  async function refresh() {
    dashboard = await jsonRequest('/api/lms/dashboard');
  }

  async function logout() {
    try {
      await mutatingRequest('/api/auth/logout', { method: 'POST', body: '{}' });
      location.replace('/auth/student-login.html');
    } catch (error) {
      alert(error.message);
    }
  }

  async function route() {
    loading();
    try {
      const hash = location.hash.replace(/^#\/?/, '');
      const [routeName = 'dashboard', query = ''] = hash.split('?');
      if (routeName === 'learn') {
        const courseId = Number(new URLSearchParams(query).get('course'));
        if (!Number.isSafeInteger(courseId) || courseId < 1) throw new Error('A valid course is required.');
        courseData = await jsonRequest(`/api/lms/courses/${courseId}`);
        learningView(courseId);
        return;
      }
      if (routeName === 'courses') {
        const result = await jsonRequest('/api/lms/courses');
        catalog = result.items;
        coursesView();
        return;
      }
      if (['materials','assignments','notes','calendar','notifications','certificates','support','profile'].includes(routeName)) {
        const endpoint = { materials:'/api/lms/materials', assignments:'/api/lms/assignments', notes:'/api/lms/notes', calendar:'/api/lms/calendar', notifications:'/api/lms/notifications', certificates:'/api/lms/certificates', support:'/api/lms/support', profile:'/api/auth/student/profile' }[routeName];
        const result = await jsonRequest(endpoint);
        if (routeName === 'profile') student = result.user;
        featureView(routeName, result);
        return;
      }
      await refresh();
      dashboardView();
    } catch (error) {
      errorState(error.message);
    }
  }

  async function start() {
    loading();
    try {
      const result = await jsonRequest('/api/auth/student/profile');
      student = result.user;
      if (!location.hash) history.replaceState(null, '', `${location.pathname}#/dashboard`);
      await route();
    } catch (error) {
      if (!location.pathname.startsWith('/auth')) errorState(error.message);
    }
  }

  window.LMSReal = { start };
  window.addEventListener('hashchange', () => {
    if (student) route();
  });
})();
