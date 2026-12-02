(() => {
  'use strict';
  let csrf = '';
  let courses = [];
  let selectedCourse = null;
  let content = { modules: [] };
  let enrollments = [];
  let assignments = [];
  let submissions = [];
  let tickets = [];
  let events = [];

  const root = document.getElementById('admin-app');
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const datetimeLocal = value => {
    if (!value) return '';
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime())
      ? new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
      : '';
  };

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers: { Accept: 'application/json', ...(options.headers || {}) }
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || 'Request failed.');
    return result;
  }

  async function csrfRequest(url, options = {}) {
    if (!csrf) {
      csrf = (await request('/api/auth/csrf')).csrfToken;
    }
    return request(url, {
      ...options,
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, ...(options.headers || {}) }
    });
  }

  async function uploadMaterial(file) {
    if (!csrf) csrf = (await request('/api/auth/csrf')).csrfToken;
    const body = new FormData();
    body.append('file', file, file.name);
    return request('/api/lms/admin/materials', {
      method: 'POST',
      body,
      headers: { 'X-CSRF-Token': csrf }
    });
  }

  function shell(body) {
    const existing = root.querySelector('.admin-lms-content');
    if (existing) existing.remove();
    const shellNode = document.createElement('section');
    shellNode.className = 'admin-lms-shell admin-lms-content';
    shellNode.innerHTML = body;
    const contentRoot = root.querySelector('.admin-content, main, #admin-content');
    if (contentRoot) contentRoot.appendChild(shellNode);
    else root.appendChild(shellNode);
  }

  function notify(message,type='success') { window.AdminWorkspace?.toast?.(message,type); }

  async function refreshCourseContent() {
    if(!selectedCourse)return;
    const [updatedContent,updatedEnrollments]=await Promise.all([
      request(`/api/lms/admin/courses/${selectedCourse}/content`),
      request('/api/lms/admin/enrollments')
    ]);
    content=updatedContent;
    enrollments=updatedEnrollments.items||[];
    render();
  }

  async function load() {
    const [courseResult, enrollmentResult, assignmentResult, submissionResult, ticketResult, eventResult] = await Promise.all([
      request('/api/cms/admin/courses'),
      request('/api/lms/admin/enrollments'),
      request('/api/lms/admin/assignments'),
      request('/api/lms/admin/submissions'),
      request('/api/lms/admin/support'),
      request('/api/lms/admin/events')
    ]);
    courses = courseResult.items || [];
    enrollments = enrollmentResult.items || [];
    assignments = assignmentResult.items || [];
    submissions = submissionResult.items || [];
    tickets = ticketResult.items || [];
    events = eventResult.items || [];
    selectedCourse = selectedCourse || courses[0]?.id || null;
    if (selectedCourse) content = await request(`/api/lms/admin/courses/${selectedCourse}/content`);
    render();
  }

  function render() {
    shell(`
      <div class="admin-lms-heading"><div><p>LEARNING MANAGEMENT</p><h1>Courses, lessons and progress</h1></div></div>
      <div class="admin-lms-grid">
        <aside class="admin-lms-panel">
          <h2>Course</h2>
          <label><span>Course</span><select id="admin-lms-course">${courses.map(course => `<option value="${course.id}" ${Number(course.id) === Number(selectedCourse) ? 'selected' : ''}>${escapeHtml(course.title)} - ${escapeHtml(course.status)}${course.is_visible?'':' (hidden)'}</option>`).join('')}</select></label>
          <section class="admin-lms-test-enrollment">
            <h3>Development test enrollment</h3>
            <p>Creates no payment transaction and is unavailable in production.</p>
            <label><span>Verified student ID</span><input id="admin-lms-test-student" type="number" min="1" step="1" placeholder="Student ID"></label>
            <button type="button" id="admin-lms-test-enroll">Create test enrollment</button>
          </section>
          <h3>Modules</h3>
          <form id="admin-lms-module">
            <input name="title" required maxlength="160" placeholder="Module title">
            <textarea name="description" maxlength="5000" placeholder="Description"></textarea>
            <input name="sortOrder" type="number" min="0" value="0" aria-label="Module order">
            <label><input name="isPublished" type="checkbox" checked> Published</label>
            <button type="submit">Add module</button>
          </form>
        </aside>
        <main class="admin-lms-panel">
          <h2>Lessons</h2>
          ${content.modules.map(module => `
            <section class="admin-lms-module">
              <div class="admin-lms-module-heading"><span><strong>${escapeHtml(module.title)}</strong><small>${module.isPublished?'Published':'Unpublished'} - Order ${module.sortOrder}</small></span><div><button type="button" class="admin-button button-light" data-edit-module="${module.id}">Edit module</button><button type="button" class="admin-button button-light" data-delete-module="${module.id}">Delete module</button></div></div>
              <form class="admin-lms-edit-form" data-edit-module-form="${module.id}" hidden><label>Module title<input name="title" required maxlength="160" value="${escapeHtml(module.title)}"></label><label>Description<textarea name="description" maxlength="5000">${escapeHtml(module.description||'')}</textarea></label><label>Display order<input name="sortOrder" type="number" min="0" value="${module.sortOrder}"></label><label><input name="isPublished" type="checkbox" ${module.isPublished?'checked':''}> Published</label><div class="admin-lms-form-actions"><button type="button" class="admin-button button-light" data-cancel-module="${module.id}">Cancel</button><button type="submit" class="admin-button button-accent">Save module</button></div></form>
              ${module.lessons.map(lesson => `
                <article class="admin-lms-lesson"><div><strong>${escapeHtml(lesson.title)}</strong><small>${lesson.isPublished ? 'Published' : 'Unpublished'} - Order ${lesson.sortOrder}</small><p>${escapeHtml(lesson.description||'No description provided.')}</p>${lesson.videoUrl?`<a href="${escapeHtml(lesson.videoUrl)}" target="_blank" rel="noopener">View lesson video</a>`:''}${lesson.resourceUrl?`<a href="${escapeHtml(lesson.resourceUrl)}" target="_blank" rel="noopener">${escapeHtml(lesson.resourceName||'View lesson resource')}</a>`:''}</div><div><button type="button" class="admin-button button-light" data-edit-lesson="${lesson.id}">Edit lesson</button><button type="button" class="admin-button button-light" data-delete-lesson="${lesson.id}">Delete lesson</button></div></article>
                <form class="admin-lms-edit-form" data-edit-lesson-form="${lesson.id}" hidden><label>Lesson title<input name="title" required maxlength="180" value="${escapeHtml(lesson.title)}"></label><label>Description<textarea name="description" maxlength="10000">${escapeHtml(lesson.description||'')}</textarea></label><label>Video URL<input name="videoUrl" maxlength="2048" value="${escapeHtml(lesson.videoUrl||'')}"><small>Leave blank to remove the video.</small></label><label>Resource URL<input name="resourceUrl" maxlength="2048" value="${escapeHtml(lesson.resourceUrl||'')}"><small>Leave blank to remove the material.</small></label><label>Or upload a replacement PDF/TXT (max 10 MB)<input name="resourceFile" type="file" accept=".pdf,.txt,application/pdf,text/plain"></label><label>Resource label<input name="resourceName" maxlength="180" value="${escapeHtml(lesson.resourceName||'')}"></label><label>Lesson order<input name="sortOrder" type="number" min="0" value="${lesson.sortOrder}"></label><label><input name="isPublished" type="checkbox" ${lesson.isPublished?'checked':''}> Published</label><div class="admin-lms-form-actions"><button type="button" class="admin-button button-light" data-cancel-lesson="${lesson.id}">Cancel</button><button type="submit" class="admin-button button-accent">Save lesson</button></div></form>`).join('')}
              <form data-add-lesson="${module.id}">
                <input name="title" required maxlength="180" placeholder="Lesson title">
                <textarea name="description" maxlength="10000" placeholder="Description"></textarea>
                <input name="videoUrl" maxlength="2048" placeholder="Video URL">
                <input name="resourceUrl" maxlength="2048" placeholder="PDF or material URL">
                <label>Or upload a PDF/TXT material (max 10 MB)<input name="resourceFile" type="file" accept=".pdf,.txt,application/pdf,text/plain"></label>
                <input name="resourceName" maxlength="180" placeholder="Download label">
                <input name="sortOrder" type="number" min="0" value="0" aria-label="Lesson order">
                <label><input name="isPublished" type="checkbox" checked> Published</label>
                <button type="submit">Add lesson</button>
              </form>
            </section>`).join('') || '<p>No modules yet.</p>'}
        </main>
        <aside class="admin-lms-panel">
          <h2>Student progress</h2>
          ${enrollments.filter(item => item.courseId === selectedCourse).map(item => `
            <div class="admin-lms-progress"><strong>${escapeHtml(item.studentName)}</strong><small>${escapeHtml(item.studentEmail)}</small>
              <span>${item.completedLessons}/${item.totalLessons} lessons · ${item.progress}% · ${escapeHtml(item.status)} · ${item.enrollmentSource === 'test' ? 'TEST ENROLLMENT' : 'Normal enrollment'}</span>
            </div>`).join('') || '<p>No enrollments for this course.</p>'}
        </aside>
      </div>`);

    root.querySelector('.admin-lms-stage9')?.remove();
    const stage9 = document.createElement('section');
    stage9.className = 'admin-lms-shell admin-lms-stage9';
    stage9.innerHTML = `<div class="admin-lms-heading"><div><p>PERSISTENT LMS</p><h2>Assignments, support and calendar</h2></div></div>
      <div class="admin-lms-grid">
        <section class="admin-lms-panel"><h2>Create assignment</h2><form id="admin-stage9-assignment">
          <label>Course<select name="courseId" required>${courses.map(c=>`<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}</select></label>
          <input name="title" required maxlength="180" placeholder="Title"><textarea name="description" placeholder="Description"></textarea><textarea name="instructions" placeholder="Instructions"></textarea>
          <label>Due date<input name="dueAt" type="datetime-local"></label><label>Maximum marks<input name="maxMarks" type="number" min="1" value="100"></label><label><input name="allowResubmission" type="checkbox"> Allow resubmission</label><button>Create assignment</button></form>
          <button type="button" id="admin-stage9-assignment-cancel" hidden>Cancel edit</button>
          <h3>Assignments</h3>${assignments.map(a=>`<p>${escapeHtml(a.title)} · ${escapeHtml(a.course_title)} · ${escapeHtml(a.status)} ${a.status==='published'?`<button type="button" data-edit-assignment="${a.id}">Edit</button><button type="button" data-archive-assignment="${a.id}">Archive</button>`:''}</p>`).join('')||'<p>No assignments.</p>'}</section>
        <section class="admin-lms-panel"><h2>Review submissions</h2>${submissions.map(s=>`<article class="admin-lms-progress"><strong>${escapeHtml(s.assignment_title)} · ${escapeHtml(s.student_name)}</strong><p>${escapeHtml(s.answer)}</p><small>${escapeHtml(s.submitted_at)} · ${escapeHtml(s.status)}</small>${s.attachment_name?`<p><a href="/api/lms/admin/submissions/${s.id}/attachment">Download ${escapeHtml(s.attachment_name)}</a></p>`:''}<form data-review-submission="${s.id}"><input name="marks" type="number" min="0" max="${s.max_marks}" step="0.01" value="${s.marks??''}" placeholder="Marks"><textarea name="feedback" placeholder="Feedback">${escapeHtml(s.feedback||'')}</textarea><button>Save review</button></form></article>`).join('')||'<p>No submissions yet.</p>'}</section>
        <section class="admin-lms-panel"><h2>Support tickets</h2>${tickets.map(t=>`<article class="admin-lms-progress"><strong>${escapeHtml(t.subject)} · ${escapeHtml(t.student_name)}</strong><small>${escapeHtml(t.status)} · ${escapeHtml(t.category)}</small><form data-admin-ticket="${t.id}"><textarea name="body" required placeholder="Reply to student"></textarea><select name="status"><option value="in_progress">In progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select><button>Reply and update</button></form></article>`).join('')||'<p>No open tickets.</p>'}</section>
        <section class="admin-lms-panel"><h2>Calendar event</h2><form id="admin-stage9-event"><input name="title" required maxlength="180" placeholder="Event title"><textarea name="description" placeholder="Details"></textarea><label>Course<select name="courseId"><option value="">All students</option>${courses.map(c=>`<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}</select></label><select name="eventType"><option value="class">Live class</option><option value="announcement">Announcement</option><option value="schedule">Schedule</option><option value="other">Other</option></select><label>Starts<input name="startsAt" type="datetime-local" required></label><label>Ends<input name="endsAt" type="datetime-local"></label><button>Create event</button></form>${events.map(e=>`<form class="admin-stage9-event-edit" data-edit-event="${e.id}"><strong>${escapeHtml(e.title)}</strong><input name="title" required maxlength="180" value="${escapeHtml(e.title)}"><textarea name="description" maxlength="5000">${escapeHtml(e.description||'')}</textarea><label>Course<select name="courseId"><option value="">All students</option>${courses.map(c=>`<option value="${c.id}" ${Number(c.id)===Number(e.course_id)?'selected':''}>${escapeHtml(c.title)}</option>`).join('')}</select></label><select name="eventType"><option value="class" ${e.event_type==='class'?'selected':''}>Live class</option><option value="announcement" ${e.event_type==='announcement'?'selected':''}>Announcement</option><option value="schedule" ${e.event_type==='schedule'?'selected':''}>Schedule</option><option value="other" ${e.event_type==='other'?'selected':''}>Other</option></select><label>Starts<input name="startsAt" type="datetime-local" required value="${datetimeLocal(e.starts_at)}"></label><label>Ends<input name="endsAt" type="datetime-local" value="${datetimeLocal(e.ends_at)}"></label><button>Save event</button><button type="button" data-delete-event="${e.id}">Delete event</button></form>`).join('')}</section>
        <section class="admin-lms-panel"><h2>Send notification</h2><form id="admin-stage9-notification"><input name="title" required maxlength="180" placeholder="Title"><textarea name="body" required placeholder="Message"></textarea><label>Course audience<select name="courseId"><option value="">All active students</option>${courses.map(c=>`<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}</select></label><button>Send notification</button></form></section>
      </div>`;
    root.appendChild(stage9);

    stage9.querySelector('#admin-stage9-assignment')?.addEventListener('submit', async e=>{e.preventDefault();const form=e.currentTarget,d=new FormData(form),id=form.dataset.assignmentId;try{await csrfRequest(id?`/api/lms/admin/assignments/${id}`:'/api/lms/admin/assignments',{method:id?'PUT':'POST',body:JSON.stringify({courseId:Number(d.get('courseId')),title:d.get('title'),description:d.get('description'),instructions:d.get('instructions'),dueAt:d.get('dueAt')||null,maxMarks:Number(d.get('maxMarks')),allowResubmission:d.has('allowResubmission')})});await load();}catch(error){alert(error.message)}});
    stage9.querySelectorAll('[data-edit-assignment]').forEach(button=>button.addEventListener('click',()=>{const assignment=assignments.find(a=>Number(a.id)===Number(button.dataset.editAssignment));if(!assignment)return;const form=stage9.querySelector('#admin-stage9-assignment');form.dataset.assignmentId=assignment.id;form.elements.courseId.value=assignment.course_id;form.elements.courseId.disabled=true;form.elements.title.value=assignment.title;form.elements.description.value=assignment.description;form.elements.instructions.value=assignment.instructions;form.elements.dueAt.value=datetimeLocal(assignment.due_at);form.elements.maxMarks.value=assignment.max_marks;form.elements.allowResubmission.checked=Boolean(assignment.allow_resubmission);form.querySelector('[type="submit"]').textContent='Save assignment';stage9.querySelector('#admin-stage9-assignment-cancel').hidden=false;form.scrollIntoView({behavior:'smooth'});}));
    stage9.querySelector('#admin-stage9-assignment-cancel')?.addEventListener('click',()=>{const form=stage9.querySelector('#admin-stage9-assignment');form.reset();form.elements.courseId.disabled=false;delete form.dataset.assignmentId;form.querySelector('[type="submit"]').textContent='Create assignment';stage9.querySelector('#admin-stage9-assignment-cancel').hidden=true;});
    stage9.querySelectorAll('[data-edit-event]').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(form);try{await csrfRequest(`/api/lms/admin/events/${form.dataset.editEvent}`,{method:'PUT',body:JSON.stringify({title:d.get('title'),description:d.get('description'),courseId:d.get('courseId')?Number(d.get('courseId')):null,eventType:d.get('eventType'),startsAt:d.get('startsAt'),endsAt:d.get('endsAt')||null})});await load();}catch(error){alert(error.message)}}));
    stage9.querySelectorAll('[data-delete-event]').forEach(button=>button.addEventListener('click',async()=>{if(!confirm('Delete this calendar event?'))return;try{await csrfRequest(`/api/lms/admin/events/${button.dataset.deleteEvent}`,{method:'DELETE'});await load();}catch(error){alert(error.message)}}));
    stage9.querySelectorAll('[data-review-submission]').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(form);try{await csrfRequest(`/api/lms/admin/submissions/${form.dataset.reviewSubmission}`,{method:'PUT',body:JSON.stringify({marks:Number(d.get('marks')),feedback:d.get('feedback')})});await load();}catch(error){alert(error.message)}}));
    stage9.querySelectorAll('[data-admin-ticket]').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(form);try{await csrfRequest(`/api/lms/admin/support/${form.dataset.adminTicket}/messages`,{method:'POST',body:JSON.stringify({body:d.get('body'),status:d.get('status')})});await load();}catch(error){alert(error.message)}}));
    stage9.querySelector('#admin-stage9-event')?.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(e.currentTarget);try{await csrfRequest('/api/lms/admin/events',{method:'POST',body:JSON.stringify({title:d.get('title'),description:d.get('description'),courseId:d.get('courseId')?Number(d.get('courseId')):null,eventType:d.get('eventType'),startsAt:d.get('startsAt'),endsAt:d.get('endsAt')||null})});await load();}catch(error){alert(error.message)}});
    stage9.querySelector('#admin-stage9-notification')?.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(e.currentTarget);try{const result=await csrfRequest('/api/lms/admin/notifications',{method:'POST',body:JSON.stringify({title:d.get('title'),body:d.get('body'),courseId:d.get('courseId')?Number(d.get('courseId')):null})});alert(`Sent to ${result.sent} students.`);e.currentTarget.reset();}catch(error){alert(error.message)}});
    stage9.querySelectorAll('[data-archive-assignment]').forEach(button=>button.addEventListener('click',async()=>{try{await csrfRequest(`/api/lms/admin/assignments/${button.dataset.archiveAssignment}`,{method:'DELETE'});await load();}catch(error){alert(error.message)}}));

    root.querySelector('#admin-lms-course')?.addEventListener('change',async event=>{selectedCourse=Number(event.target.value)||null;try{await refreshCourseContent();}catch(error){notify(error.message,'error');}});
    root.querySelector('#admin-lms-test-enroll')?.addEventListener('click',async()=>{const studentId=Number(root.querySelector('#admin-lms-test-student')?.value);if(!Number.isSafeInteger(studentId)||studentId<1){notify('Enter a valid verified student ID.','error');return;}try{const result=await csrfRequest('/api/lms/admin/test-enrollments',{method:'POST',body:JSON.stringify({studentId,courseId:selectedCourse})});await refreshCourseContent();notify(result.message||'Test enrollment created.');}catch(error){notify(error.message,'error');}});
    root.querySelector('#admin-lms-module')?.addEventListener('submit',async event=>{event.preventDefault();const form=new FormData(event.currentTarget);try{await csrfRequest('/api/lms/admin/modules',{method:'POST',body:JSON.stringify({courseId:selectedCourse,title:form.get('title'),description:form.get('description'),sortOrder:Number(form.get('sortOrder')),isPublished:form.get('isPublished')?1:0})});await refreshCourseContent();notify('Course module added.');}catch(error){notify(error.message,'error');}});
    root.querySelectorAll('[data-add-lesson]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();const data=new FormData(event.currentTarget),submit=form.querySelector('[type="submit"]');submit.disabled=true;try{let resourceUrl=data.get('resourceUrl'),resourceName=data.get('resourceName');const file=data.get('resourceFile');if(file&&file.size>0){const uploaded=await uploadMaterial(file);resourceUrl=uploaded.url;resourceName=uploaded.name;}await csrfRequest('/api/lms/admin/lessons',{method:'POST',body:JSON.stringify({moduleId:Number(form.dataset.addLesson),title:data.get('title'),description:data.get('description'),videoUrl:data.get('videoUrl'),resourceUrl,resourceName,additionalResources:[],sortOrder:Number(data.get('sortOrder')),isPublished:data.get('isPublished')?1:0})});await refreshCourseContent();notify('Course lesson added.');}catch(error){submit.disabled=false;notify(error.message,'error');}}));
    root.querySelectorAll('[data-edit-module]').forEach(button=>button.addEventListener('click',()=>{const form=root.querySelector(`[data-edit-module-form="${button.dataset.editModule}"]`);if(form)form.hidden=!form.hidden;}));
    root.querySelectorAll('[data-cancel-module]').forEach(button=>button.addEventListener('click',()=>{const form=root.querySelector(`[data-edit-module-form="${button.dataset.cancelModule}"]`);if(form)form.hidden=true;}));
    root.querySelectorAll('[data-edit-module-form]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();const data=new FormData(form);try{await csrfRequest(`/api/lms/admin/modules/${form.dataset.editModuleForm}`,{method:'PUT',body:JSON.stringify({title:data.get('title'),description:data.get('description'),sortOrder:Number(data.get('sortOrder')),isPublished:data.get('isPublished')?1:0})});await refreshCourseContent();notify('Module details and order saved.');}catch(error){notify(error.message,'error');}}));
    root.querySelectorAll('[data-delete-module]').forEach(button=>button.addEventListener('click',async()=>{if(!window.confirm('Delete this module, all of its lessons, and saved lesson progress? This cannot be undone.'))return;try{await csrfRequest(`/api/lms/admin/modules/${button.dataset.deleteModule}`,{method:'DELETE'});await refreshCourseContent();notify('Module and its lessons deleted.');}catch(error){notify(error.message,'error');}}));
    root.querySelectorAll('[data-edit-lesson]').forEach(button=>button.addEventListener('click',()=>{const form=root.querySelector(`[data-edit-lesson-form="${button.dataset.editLesson}"]`);if(form)form.hidden=!form.hidden;}));
    root.querySelectorAll('[data-cancel-lesson]').forEach(button=>button.addEventListener('click',()=>{const form=root.querySelector(`[data-edit-lesson-form="${button.dataset.cancelLesson}"]`);if(form)form.hidden=true;}));
    root.querySelectorAll('[data-edit-lesson-form]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();const data=new FormData(form),lesson=content.modules.flatMap(module=>module.lessons).find(item=>String(item.id)===form.dataset.editLessonForm),submit=form.querySelector('[type="submit"]');if(!lesson){notify('Lesson could not be found. Reload the course and try again.','error');return;}submit.disabled=true;try{let resourceUrl=data.get('resourceUrl'),resourceName=data.get('resourceName');const file=data.get('resourceFile');if(file&&file.size>0){const uploaded=await uploadMaterial(file);resourceUrl=uploaded.url;resourceName=uploaded.name;}await csrfRequest(`/api/lms/admin/lessons/${lesson.id}`,{method:'PUT',body:JSON.stringify({moduleId:lesson.moduleId,title:data.get('title'),description:data.get('description'),videoUrl:data.get('videoUrl'),resourceUrl,resourceName,additionalResources:lesson.additionalResources||[],sortOrder:Number(data.get('sortOrder')),isPublished:data.get('isPublished')?1:0})});await refreshCourseContent();notify('Lesson details and order saved. Student progress was preserved.');}catch(error){submit.disabled=false;notify(error.message,'error');}}));
    root.querySelectorAll('[data-delete-lesson]').forEach(button=>button.addEventListener('click',async()=>{if(!window.confirm('Delete this lesson and its saved student progress? This cannot be undone.'))return;try{await csrfRequest(`/api/lms/admin/lessons/${button.dataset.deleteLesson}`,{method:'DELETE'});await refreshCourseContent();notify('Lesson deleted.');}catch(error){notify(error.message,'error');}}));

  }

  async function refreshRoute() {
    if (location.hash.replace(/^#\/?/, '') !== 'lms') return;
    shell('<div class="admin-lms-loading" role="status">Loading course curriculum and student progress...</div>');
    try { await load(); }
    catch(error) {
      shell(`<div class="admin-lms-error" role="alert"><p>${escapeHtml(error.message)}</p><button type="button" class="admin-button button-light" id="admin-lms-retry">Retry</button></div>`);
      notify(error.message,'error');
      root.querySelector('#admin-lms-retry')?.addEventListener('click',refreshRoute);
    }
  }

  window.addEventListener('hashchange', () => setTimeout(refreshRoute, 20));
  window.addEventListener('load', () => setTimeout(refreshRoute, 300));
  setTimeout(refreshRoute, 500);
})();
