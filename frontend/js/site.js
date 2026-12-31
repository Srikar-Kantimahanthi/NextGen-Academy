(() => {
  'use strict';

  let courses = window.NEXTGEN_COURSES || [];
  let courseCategories = [];
  let cmsPages = [];
  let cmsHomepage = null;
  let cmsPage = null;
  let cmsSections = [];
  let contentLoadNotice = '';
  let siteSettings = {};
  let trainers = window.NEXTGEN_TRAINERS || [];
  let batches = window.NEXTGEN_BATCHES || [];
  let testimonials = window.NEXTGEN_TESTIMONIALS || [];
  let blogs = window.NEXTGEN_BLOGS || [];
  let placementStories = window.NEXTGEN_PLACEMENTS || [];
  let siteAnnouncements = [];
  const page = document.body.dataset.page;
  const content = document.getElementById('page-content');
  let toastTimer;
  let carouselIndex = 0;
  let blogQuery = '';
  let blogCategory = '';
  let globalInteractionsInitialized = false;

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const findCourse = id => courses.find(course => course.id === id);
  const normalizePhone = value => String(value || '').replace(/[\s()-]/g, '');
  const isValidIndianPhone = value => /^(?:\+?91)?[6-9][0-9]{9}$/.test(normalizePhone(value));
  const defaultCourseImage = '/assets/images/course-default.svg';
  document.addEventListener('error', event => {
    const imageNode = event.target;
    if (!(imageNode instanceof HTMLImageElement) || !imageNode.dataset.fallback || imageNode.dataset.fallbackApplied) return;
    imageNode.dataset.fallbackApplied = 'true';
    imageNode.src = imageNode.dataset.fallback;
  }, true);
  const image = (path, alt, className = '', fallback = '') => `<img class="${className}" src="${escapeHtml(path || fallback)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async"${fallback ? ` data-fallback="${escapeHtml(fallback)}"` : ''}>`;
  const emptyState = (message = 'Coming soon. Please check back for updates.') => `<p class="empty-results content-empty">${escapeHtml(message)}</p>`;
  const formatDate = date => {
    const parsed = new Date(`${date || ''}T00:00:00Z`);
    return Number.isNaN(parsed.getTime()) ? 'Date to be announced' : new Intl.DateTimeFormat('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
    }).format(parsed);
  };
  const detailLink = id => `/course-details.html?course=${encodeURIComponent(id)}`;
  const articleLink = id => `/blog-details.html?article=${encodeURIComponent(id)}`;
  const getCourseName = id => findCourse(id)?.title || 'Technology programme';

  function showToast(message) {
    let toast = document.querySelector('.toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.append(toast);
    }
    toast.textContent = message;
    toast.classList.add('visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 3000);
  }

  function renderHeader() {
    const header = document.getElementById('site-header');
    if (!header) return;
    const routes = [
      ['Home', '/index.html', 'home'], ['About', '/about.html', 'about'],
      ['Trainers', '/trainers.html', 'trainers'], ['Batches', '/batches.html', 'batches'],
      ['Placements', '/placements.html', 'placements'], ['Blog', '/blog.html', 'blog'], ['Contact', '/contact.html', 'contact']
    ];
    header.innerHTML = `
      <header class="site-header">
        <a class="brand" href="/index.html" aria-label="NextGen Academy home">
          <span class="brand-mark" aria-hidden="true">N</span><span class="brand-name">NextGen Academy<small>LEARN · BUILD · GROW</small></span>
        </a>
        <nav class="main-nav" id="main-navigation" aria-label="Main navigation">
          ${routes.slice(0, 2).map(([label, href, key]) => `<a class="${page === key ? 'is-active' : ''}" href="${href}">${label}</a>`).join('')}
          <div class="nav-dropdown" id="courses-dropdown">
            <button type="button" aria-expanded="false" aria-controls="courses-menu">Courses
              <svg class="nav-chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
            </button>
            <div class="dropdown-panel" id="courses-menu">
              <a href="/courses.html">Explore all courses</a>
              ${courses.map(course => `<a href="${detailLink(course.id)}">${escapeHtml(course.title)}</a>`).join('')}
            </div>
          </div>
          ${routes.slice(2).map(([label, href, key]) => `<a class="${page === key ? 'is-active' : ''}" href="${href}">${label}</a>`).join('')}
          ${cmsPages.filter(item => item.slug !== 'home').map(item => `<a href="/page.html?slug=${encodeURIComponent(item.slug)}">${escapeHtml(item.title)}</a>`).join('')}
        </nav>
        <div class="header-actions">
          <a class="button button-outline" href="/auth/student-login.html">Student Login</a>
          <a class="button button-primary" href="/contact.html#contact-form">Enquire Now <span aria-hidden="true">↗</span></a>
          <button class="mobile-toggle" id="mobile-toggle" type="button" aria-label="Open navigation menu" aria-controls="main-navigation" aria-expanded="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
        </div>
      </header>
      <button class="mobile-overlay" id="mobile-overlay" type="button" aria-label="Close navigation menu" tabindex="-1"></button>`;

    const nav = document.getElementById('main-navigation');
    const toggle = document.getElementById('mobile-toggle');
    const overlay = document.getElementById('mobile-overlay');
    const closeMenu = () => {
      nav.classList.remove('is-open');
      overlay.classList.remove('is-visible');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open navigation menu');
      document.body.classList.remove('menu-open');
      document.getElementById('courses-dropdown')?.classList.remove('open');
    };
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      nav.classList.toggle('is-open', open);
      overlay.classList.toggle('is-visible', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
      document.body.classList.toggle('menu-open', open);
    });
    overlay.addEventListener('click', closeMenu);
    nav.addEventListener('click', event => {
      const dropdownButton = event.target.closest('#courses-dropdown > button');
      if (dropdownButton) {
        event.preventDefault();
        const dropdown = document.getElementById('courses-dropdown');
        const expanded = dropdownButton.getAttribute('aria-expanded') !== 'true';
        dropdownButton.setAttribute('aria-expanded', String(expanded));
        dropdown.classList.toggle('open', expanded);
        return;
      }
      if (event.target.closest('a')) closeMenu();
    });
    document.addEventListener('click', event => {
      if (toggle.getAttribute('aria-expanded') === 'true' && !nav.contains(event.target) && !toggle.contains(event.target)) closeMenu();
      const dropdown = document.getElementById('courses-dropdown');
      if (dropdown && !dropdown.contains(event.target)) {
        dropdown.classList.remove('open');
        dropdown.querySelector('button').setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        const wasOpen = toggle.getAttribute('aria-expanded') === 'true';
        closeMenu();
        if (wasOpen) toggle.focus();
      }
    });
    updateAccountNavigation(header.querySelector('.header-actions'));
  }

  async function updateAccountNavigation(actions) {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error('Could not check the account session.');
      const result = await response.json();
      if (!result.authenticated || !actions) return;
      const login = actions.querySelector('a[href="/auth/student-login.html"]');
      if (!login) return;
      login.href = result.user.type === 'admin' ? '/admin/' : '/lms/';
      login.textContent = result.user.type === 'admin' ? 'Admin Portal' : 'My Learning';
      login.setAttribute('aria-label', `${login.textContent} for ${result.user.name}`);
      const signOut = document.createElement('button');
      signOut.className = 'button button-outline';
      signOut.type = 'button';
      signOut.textContent = 'Sign out';
      signOut.addEventListener('click', async () => {
        try {
          const csrfResponse = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
          const csrf = await csrfResponse.json();
          if (!csrfResponse.ok) throw new Error(csrf.message || 'Could not verify the sign-out request.');
          const logoutResponse = await fetch('/api/auth/logout', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'X-CSRF-Token': csrf.csrfToken }
          });
          if (!logoutResponse.ok) {
            const error = await logoutResponse.json().catch(() => ({}));
            throw new Error(error.message || 'Sign out failed. Please try again.');
          }
          location.reload();
        } catch (error) {
          showToast(error.message);
        }
      });
      actions.insertBefore(signOut, actions.querySelector('.button-primary'));
    } catch (error) {
      showToast(error.message);
    }
  }

  function renderFooter() {
    const footer = document.getElementById('site-footer');
    if (!footer) return;
    footer.innerHTML = `
      <footer class="site-footer">
        <div class="footer-main">
          <div class="footer-brand"><a class="brand" href="/index.html"><span class="brand-mark" aria-hidden="true">N</span><span class="brand-name">NextGen Academy<small>LEARN · BUILD · GROW</small></span></a>
            <p>Practical technology learning led by people who build, teach and care about how you grow. Sample programme information is for demonstration.</p>
          </div>
          <div class="footer-column"><h3>Explore</h3><a href="/about.html">About the academy</a><a href="/courses.html">All courses</a><a href="/trainers.html">Meet the trainers</a><a href="/batches.html">Upcoming batches</a></div>
          <div class="footer-column"><h3>Learn more</h3><a href="/placements.html">Career support</a><a href="/testimonials.html">Student reviews</a><a href="/blog.html">Insights & guides</a><a href="/contact.html">Contact & enquiries</a></div>
          <div class="footer-column"><h3>Get in touch</h3><p>Demo address: Bengaluru, Karnataka, India</p><a href="mailto:hello@nextgenacademy.example">hello@nextgenacademy.example</a><a href="tel:+918000000000">+91 80000 00000 · sample</a><p>Social channels will be added before launch.</p></div>
        </div>
        <div class="footer-bottom"><span>© ${new Date().getFullYear()} NextGen Academy. Public website demo.</span><span>Sample course, trainer, batch and learner content.</span><a href="#top">Back to top ↑</a></div>
      </footer>
      <button class="back-to-top" type="button" aria-label="Back to top">↑</button>`;
    const backTop = footer.querySelector('.back-to-top');
    window.addEventListener('scroll', () => backTop.classList.toggle('visible', window.scrollY > 420), { passive: true });
    backTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  function pageBanner(kicker, title, description) {
    return `<section class="page-heading"><div class="wrap page-heading-inner"><div><p class="eyebrow">${escapeHtml(kicker)}</p><h1>${title}</h1><p>${escapeHtml(description)}</p></div><div class="page-heading-art" aria-hidden="true">${image('/assets/images/course-data.svg', '')}</div></div></section>`;
  }

  function courseCard(course) {
    return `<article class="course-card reveal">
      <a class="course-image" href="${detailLink(course.id)}" tabindex="-1" aria-hidden="true">${image(course.image, `${course.title} course illustration`, '', defaultCourseImage)}<span class="course-tag">${escapeHtml(course.category)}</span></a>
      <div class="course-body"><div class="course-meta"><span>${escapeHtml(course.level)}</span><span>${(course.mode || []).length} ${(course.mode || []).length === 1 ? 'learning mode' : 'learning modes'}</span></div>
        <h3><a href="${detailLink(course.id)}">${escapeHtml(course.title)}</a></h3><p>${escapeHtml(course.short)}</p>
        <div class="course-footer"><span class="course-duration">${escapeHtml(course.duration)} · instructor-led</span><a class="button button-outline" href="${detailLink(course.id)}">View details <span aria-hidden="true">↗</span></a></div>
      </div>
    </article>`;
  }

  function trainerCard(trainer) {
    return `<article class="trainer-card reveal"><div class="trainer-image">${image(trainer.image, `Illustrated profile of ${trainer.name}`)}</div>
      <div class="trainer-body"><p class="speciality">${escapeHtml(trainer.specialty)}</p><h3>${escapeHtml(trainer.name)}</h3><p>${escapeHtml(trainer.bio)}</p>
        <p class="experience">${escapeHtml(trainer.experience)} of industry experience · sample profile</p><div class="skill-list">${trainer.skills.map(skill => `<span class="skill-chip">${escapeHtml(skill)}</span>`).join('')}</div>
      </div></article>`;
  }

  function testimonialCard(review) {
    return `<article class="testimonial-card"><div class="rating" aria-label="${review.rating} out of 5 stars">${'★'.repeat(review.rating)}<span class="sr-only">${review.rating} out of 5 stars</span></div>
      <blockquote>“${escapeHtml(review.quote)}”</blockquote><div class="testimonial-person">${image(review.image, '')}<div><strong>${escapeHtml(review.name)}</strong><span>${escapeHtml(review.role)} · demo review</span></div></div>
    </article>`;
  }

  function batchCard(batch) {
    const course = findCourse(batch.courseId);
    return `<article class="batch-card reveal"><span class="batch-date">Starts ${formatDate(batch.start)}</span><div class="batch-body"><h3>${escapeHtml(course?.title || 'Technology course')}</h3>
      <div class="batch-details"><span>Schedule <strong>${escapeHtml(batch.time)}</strong></span><span>Mode <strong>${escapeHtml(batch.mode)}</strong></span><span>Duration <strong>${escapeHtml(batch.duration)}</strong></span><span>Availability <strong>${escapeHtml(batch.seats)}</strong></span></div>
      <a class="button button-outline" href="/contact.html?course=${encodeURIComponent(batch.courseId)}#contact-form">Ask about this batch <span aria-hidden="true">↗</span></a></div></article>`;
  }

  function blogCard(blog) {
    return `<article class="blog-card reveal"><a class="blog-image" href="${articleLink(blog.id)}" tabindex="-1" aria-hidden="true">${image(blog.image, `${blog.title} illustration`)}</a>
      <div class="blog-body"><span class="tag-label">${escapeHtml(blog.category)}</span><div class="blog-meta"><span>${formatDate(blog.date)}</span><span>${escapeHtml(blog.readTime)}</span></div>
        <h3><a href="${articleLink(blog.id)}">${escapeHtml(blog.title)}</a></h3><p>${escapeHtml(blog.excerpt)}</p><a class="button-link" href="${articleLink(blog.id)}">Read article <span aria-hidden="true">→</span></a>
      </div></article>`;
  }

  function enquiryForm(compact = false, courseOptions = true) {
    return `<form id="contact-form" class="form-panel ${compact ? 'compact-form' : ''}" data-enquiry-form>
      <h2>${compact ? 'Let’s plan your next step.' : 'Send a course enquiry'}</h2>
      <p>Share a few details and our team will follow up with you.</p>
      <div class="form-grid">
        <div class="form-field"><label for="enquiry-name">Your name *</label><input id="enquiry-name" name="name" autocomplete="name" required minlength="2" placeholder="e.g. Ananya Rao"></div>
        <div class="form-field"><label for="enquiry-email">Email address *</label><input id="enquiry-email" name="email" type="email" autocomplete="email" required placeholder="you@example.com"></div>
        <div class="form-field"><label for="enquiry-phone">Phone number *</label><input id="enquiry-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" title="Enter a valid 10-digit Indian mobile number, optionally with +91." required placeholder="+91 98765 43210"></div>
        <div class="form-field"><label for="enquiry-subject">Subject</label><input id="enquiry-subject" name="subject" maxlength="160" placeholder="How can we help?"></div>
        <div class="form-trap" aria-hidden="true"><label for="enquiry-website">Leave this field empty</label><input id="enquiry-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
        ${courseOptions ? `<div class="form-field"><label for="enquiry-course">Course of interest</label><select id="enquiry-course" name="course"><option value="">Choose a course</option>${courses.map(course => `<option value="${escapeHtml(course.id)}">${escapeHtml(course.title)}</option>`).join('')}</select></div>` : ''}
        <div class="form-field full"><label for="enquiry-message">Message *</label><textarea id="enquiry-message" name="message" minlength="10" maxlength="5000" placeholder="Tell us what you would like to learn." required></textarea></div>
        <div class="form-field full"><button class="button button-primary" type="submit">Send enquiry <span aria-hidden="true">↗</span></button></div>
      </div>
      <p class="form-success" aria-live="polite"></p><p class="form-disclaimer">Your enquiry is securely sent to the academy team.</p>
    </form>`;
  }

  function homePage() {
    const featuredBlogs = blogs.slice(0, 3);
    const banner = cmsHomepage?.banners?.[0];
    const extraBanners = (cmsHomepage?.banners || []).slice(1);
    const heroTitle = banner?.title || 'Build skills for what’s next.';
    const heroSubtitle = banner?.subtitle || 'Learn in-demand technology with a clear, hands-on approach. From your first line of code to your next career chapter, start with the skills that move you forward.';
    const heroImage = banner?.imageUrl || '/assets/images/hero-classroom.svg';
    const heroLink = banner?.linkUrl || '/courses.html';
    const heroLinkText = banner?.linkText || 'Explore courses';
    return `
      <section class="hero"><div class="hero-grid">
        <div class="hero-copy"><p class="eyebrow">Practical learning. Real momentum.</p><h1>${escapeHtml(heroTitle)}</h1>
          <p>${escapeHtml(heroSubtitle)}</p>
          <div class="hero-buttons"><a class="button button-primary" href="${escapeHtml(heroLink)}">${escapeHtml(heroLinkText)} <span aria-hidden="true">↗</span></a><a class="button button-white" href="/contact.html#contact-form">Enquire now</a></div>
          <div class="hero-note"><span>Mentor-led sessions</span><span>Project-based practice</span><span>Flexible learning modes</span></div>
        </div>
        <div class="hero-art">${image(heroImage, 'Illustration of learners working together in a modern technology classroom')}<div class="hero-floating-card"><strong>Learn by building</strong><span>Small steps. Useful skills.</span></div></div>
      </div></section>
      ${extraBanners.length ? `<section class="cms-banner-strip" aria-label="More academy updates">${extraBanners.map(item => `<article class="cms-banner-card">${item.imageUrl ? image(item.imageUrl, '') : ''}<div><h2>${escapeHtml(item.title)}</h2><p>${escapeHtml(item.subtitle)}</p>${item.linkUrl && item.linkText ? `<a class="button-link" href="${escapeHtml(item.linkUrl)}">${escapeHtml(item.linkText)} <span aria-hidden="true">→</span></a>` : ''}</div></article>`).join('')}</section>` : ''}
      <section class="wrap stats-strip" aria-label="Academy highlights">
        <div class="stat-item"><strong>12+</strong><span>years of combined trainer experience</span></div><div class="stat-item"><strong>6</strong><span>sample learning pathways</span></div><div class="stat-item"><strong>3</strong><span>flexible training formats</span></div><div class="stat-item"><strong>1:1</strong><span>guided learning conversations</span></div>
      </section>
      <p class="demo-disclaimer">Illustrative academy highlights for this frontend demo; not verified student or employment outcomes.</p>
      <section class="section"><div class="wrap"><div class="section-heading left"><div><p class="eyebrow">Find your next skill</p><h2>Popular learning paths</h2></div><p>Focused, instructor-led programmes designed around practice, thoughtful feedback and useful foundations.</p></div>
        <div class="course-grid">${courses.map(courseCard).join('')}</div><div class="section-action"><a class="button button-outline" href="/courses.html">Explore all courses <span aria-hidden="true">↗</span></a></div>
      </div></section>
      <section class="section section-soft"><div class="wrap"><div class="section-heading"><p class="eyebrow">Learning that sticks</p><h2>More than a class. A way forward.</h2><p>Build understanding through supportive teaching, deliberate practice and useful conversations.</p></div>
        <div class="why-grid">
          ${[
            ['✦', 'Trainers who teach', 'Learn with experienced practitioners who make space for questions and thoughtful feedback.'],
            ['⌘', 'Practice with purpose', 'Strengthen new concepts through guided exercises and useful, incremental challenges.'],
            ['▣', 'Build real projects', 'Apply your learning to scoped projects that help you explain how you approach a problem.'],
            ['↗', 'Career preparation', 'Develop interview readiness, portfolio habits and a clearer way to talk about your skills.'],
            ['◷', 'Flexible learning', 'Find online, classroom and team-learning options to suit different schedules.'],
            ['◎', 'Supportive community', 'Learn alongside peers and get guidance as you work through the unfamiliar parts.']
          ].map(([icon,title,description]) => `<article class="why-card reveal"><span class="why-icon" aria-hidden="true">${icon}</span><h3>${title}</h3><p>${description}</p></article>`).join('')}
        </div>
      </div></section>
      <section class="section"><div class="wrap"><div class="section-heading"><p class="eyebrow">Choose how you learn</p><h2>Training built around your day</h2><p>Programme schedules and availability are illustrative and are confirmed with each cohort.</p></div>
        <div class="mode-grid"><article class="mode-card reveal"><span>01 · LIVE GUIDANCE</span><h3>Online learning</h3><p>Join instructor-led live sessions, collaborate remotely and revisit guided notes between classes.</p></article><article class="mode-card reveal"><span>02 · LEARN TOGETHER</span><h3>Classroom learning</h3><p>Practise in person with trainers and peers in the Bengaluru classroom. Locations are subject to confirmation.</p></article><article class="mode-card reveal"><span>03 · FOR TEAMS</span><h3>Corporate training</h3><p>Discuss a tailored team programme covering outcomes, cohort size and delivery with the academy.</p></article></div>
      </div></section>
      <section class="section section-soft"><div class="wrap"><div class="section-heading left"><div><p class="eyebrow">Meet your mentors</p><h2>Learn from people who build</h2></div><a class="button-link" href="/trainers.html">Meet all trainers <span aria-hidden="true">→</span></a></div>
        ${trainers.length ? `<div class="trainer-grid">${trainers.slice(0,4).map(trainerCard).join('')}</div>` : emptyState()}
      </div></section>
      <section class="section"><div class="wrap"><div class="section-heading left"><div><p class="eyebrow">Plan your next step</p><h2>Upcoming learning cohorts</h2></div><p>Sample schedules to help you explore. Dates and seats must be confirmed before enrolment.</p></div>
        ${batches.length ? `<div class="batch-grid">${batches.slice(0,3).map(batchCard).join('')}</div><div class="section-action"><a class="button button-outline" href="/batches.html">See all sample batches <span aria-hidden="true">↗</span></a></div>` : emptyState()}
      </div></section>
      <section class="section section-soft"><div class="wrap"><div class="section-heading left"><div><p class="eyebrow">Careers, with care</p><h2>Prepare with purpose</h2></div><p>Career guidance can help make your next steps clearer. It cannot guarantee an interview, offer or placement.</p></div>
        ${placementStories.length ? `<div class="story-grid">${placementStories.slice(0,3).map(storyCard).join('')}</div><p class="demo-disclaimer">Learner stories are fictional demonstrations. No placements, salaries or employer relationships are claimed.</p>` : emptyState()}
        <div class="section-action"><a class="button-link" href="/placements.html">Explore career support <span aria-hidden="true">→</span></a></div>
      </div></section>
      ${testimonials.length ? `<section class="section"><div class="wrap"><div class="section-heading"><p class="eyebrow">A learner’s perspective</p><h2>Learning, in their words</h2><p>Example review copy for the site preview. These are not verified student testimonials.</p></div>
        <div class="testimonial-track-wrap"><div class="testimonial-track" id="testimonial-track">${testimonials.map(review => `<div class="testimonial-slide">${testimonialCard(review)}</div>`).join('')}</div></div>
        <div class="carousel-controls"><button type="button" data-carousel="-1" aria-label="Previous reviews">←</button><button type="button" data-carousel="1" aria-label="Next reviews">→</button></div><p class="demo-disclaimer">Demonstration testimonials — not real or verified reviews.</p>
      </div></section>` : `<section class="section"><div class="wrap">${emptyState()}</div></section>`}
      <section class="section section-soft"><div class="wrap"><div class="section-heading left"><div><p class="eyebrow">Ideas for your journey</p><h2>Notes from the learning desk</h2></div><a class="button-link" href="/blog.html">Visit the blog <span aria-hidden="true">→</span></a></div>
        ${featuredBlogs.length ? `<div class="blog-grid">${featuredBlogs.map(blogCard).join('')}</div>` : emptyState('Coming soon. New learning guides are on the way.')}
      </div></section>
      <section class="cta-band"><div class="wrap cta-band-inner"><div><h2>Curious about a course?</h2><p>Tell us what you’re exploring. We’ll help you find the next conversation.</p></div><a class="button button-white" href="/contact.html#contact-form">Talk to the academy <span aria-hidden="true">↗</span></a></div></section>
      <section class="section" id="home-enquiry"><div class="wrap split-section"><div class="split-copy"><p class="eyebrow">Start a conversation</p><h2>Your next chapter starts with a question.</h2><p>Tell us what you are curious about and the academy team can follow up.</p><ul class="check-list"><li>Compare course topics and schedules</li><li>Ask about learning modes and prerequisites</li><li>Explore a learning path that feels right</li></ul></div>${enquiryForm(true)}</div></section>`;
  }

  function aboutPage() {
    return `${pageBanner('A little about us','Learn with <span>purpose.</span>','NextGen Academy is a fictional learning brand for a public website demonstration. Explore the teaching approach and the kind of practical learning experience we plan to build.')}
      <section class="section"><div class="wrap split-section"><div class="split-copy"><p class="eyebrow">Our introduction</p><h2>Technology changes. A strong foundation travels.</h2><p>NextGen Academy is being designed for curious learners who want to understand how software, data and cloud systems work — and practise putting that understanding to use.</p><p>Our sample programmes pair clear foundations with applied exercises, supportive feedback and thoughtful conversations about the next step.</p><div class="about-quote">“We believe confident learning is built one good question, one useful experiment and one kind review at a time.”</div></div><div class="split-art">${image('/assets/images/hero-classroom.svg','Illustration of an inclusive technology classroom where learners practise together')}</div></div></section>
      <section class="section section-soft"><div class="wrap"><div class="section-heading"><p class="eyebrow">What guides us</p><h2>A mission with room to grow</h2><p>Our vision and mission are guiding ideas for the fictional academy brand, not claims about an operating institution.</p></div><div class="value-grid"><article class="value-card reveal"><h3>Our mission</h3><p>Make high-quality, practical technology learning more approachable through clear teaching, relevant practice and a supportive community.</p></article><article class="value-card reveal"><h3>Our vision</h3><p>Help more people build the confidence to explore technology, make useful things and shape their own learning journey.</p></article></div></div></section>
      <section class="section"><div class="wrap"><div class="section-heading"><p class="eyebrow">The learning experience</p><h2>A thoughtful path from idea to practice</h2><p>Each sample module is designed to give learners a chance to understand, try, reflect and improve.</p></div><div class="method-steps">${[['Understand','Start with clear concepts, shared vocabulary and an example.'],['Practise','Try a small, guided exercise while the idea is fresh.'],['Build','Combine the learning in a scoped, useful project.'],['Reflect','Review your approach, share your work and identify a next step.']].map(([title,copy])=>`<article class="method-step reveal"><h3>${title}</h3><p>${copy}</p></article>`).join('')}</div></div></section>
      <section class="section section-soft"><div class="wrap"><div class="section-heading"><p class="eyebrow">Why learners may choose us</p><h2>Support that makes learning human</h2></div><div class="why-grid">${[['People-first teaching','Learn with space to ask questions, revisit a concept and receive constructive feedback.'],['Hands-on foundations','Connect course concepts to practical exercises and small buildable projects.'],['Clear course outlines','Understand sample prerequisites, learning goals and module outlines before choosing.'],['Career preparation','Practise talking about your skills. Career support is guidance, never a job guarantee.'],['Flexible formats','Explore sample online, classroom and corporate training modes.'],['A learning community','Build with peers and take an encouraging, step-by-step approach.']].map(([title,copy])=>`<article class="why-card reveal"><span class="why-icon" aria-hidden="true">✦</span><h3>${title}</h3><p>${copy}</p></article>`).join('')}</div></div></section>
      <section class="section"><div class="wrap split-section"><div class="split-art">${image('/assets/images/course-java.svg','Illustration of an instructor-led programming lesson on a classroom display')}</div><div class="split-copy"><p class="eyebrow">An environment to learn</p><h2>Designed for focus, questions and practice</h2><p>Classroom and online environment details are placeholders in this concept. A real location, equipment and accessibility information should be confirmed before enrolment.</p><ul class="check-list"><li>Guided lesson notes and practice prompts</li><li>Peer discussion and collaborative exercises</li><li>A calm, accessible learning environment</li></ul></div></div></section>
      ${ctaBand('Ready to explore?','Browse the sample programmes and start a conversation.')}`;
  }

  function coursesPage() {
    const categories = courseCategories.length
      ? courseCategories.map(category => category.name)
      : [...new Set(courses.map(course => course.category))];
    return `${pageBanner('Explore the programme library','Courses for <span>what’s next.</span>','Explore sample instructor-led programmes across software development, data, quality engineering and cloud infrastructure. Course details are illustrative.')}
      <section class="section"><div class="wrap">
        <h2 class="sr-only">Sample course catalogue</h2>
        <div class="filter-bar" aria-label="Filter course catalogue"><label class="sr-only" for="course-search">Search courses</label><input id="course-search" type="search" placeholder="Search courses, skills or topics…">
          <label class="sr-only" for="course-category">Filter by category</label><select id="course-category"><option value="">All categories</option>${categories.map(category=>`<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('')}</select>
          <label class="sr-only" for="course-level">Filter by level</label><select id="course-level"><option value="">All experience levels</option>${[...new Set(courses.map(course=>course.level))].map(level=>`<option value="${escapeHtml(level)}">${escapeHtml(level)}</option>`).join('')}</select>
          <label class="sr-only" for="course-mode">Filter by mode</label><select id="course-mode"><option value="">All learning modes</option><option>Online</option><option>Classroom</option><option>Corporate</option></select>
        </div>
        <p class="results-count" id="course-results-count" aria-live="polite"></p><div class="course-grid" id="catalogue-grid"></div><p class="empty-results" id="course-empty" hidden>No courses match those filters. Try a broader search.</p>
      </div></section>${ctaBand('Not sure what fits?','Ask us about prerequisites, schedules and the sample course outlines.')}`;
  }

  function renderCatalogue() {
    const grid = document.getElementById('catalogue-grid');
    if (!grid) return;
    const query = document.getElementById('course-search').value.trim().toLowerCase();
    const category = document.getElementById('course-category').value;
    const level = document.getElementById('course-level').value;
    const mode = document.getElementById('course-mode').value;
    const visible = courses.filter(course => {
      const searchable = `${course.title} ${course.short} ${course.category} ${(course.outcomes || []).join(' ')}`.toLowerCase();
      return (!query || searchable.includes(query)) && (!category || course.category === category) && (!level || course.level === level) && (!mode || course.mode.includes(mode));
    });
    grid.innerHTML = visible.map(courseCard).join('');
    document.getElementById('course-results-count').textContent = `${visible.length} sample ${visible.length === 1 ? 'course' : 'courses'} shown`;
    document.getElementById('course-empty').hidden = visible.length > 0;
    observeReveals();
  }

  function courseDetailPage() {
    const id = new URLSearchParams(location.search).get('course') || courses[0]?.id;
    const course = findCourse(id);
    if (!course) return `${pageBanner('Course information','Course not found','This course link may be out of date. Browse the sample course catalogue to find another learning path.')}<section class="section"><div class="wrap"><a class="button button-primary" href="/courses.html">Browse courses</a></div></section>`;
    const trainer = trainers.find(person => person && person.name && course.trainer && person.name === course.trainer);
    const related = courses.filter(item => item.id !== course.id).slice(0,3);
    return `    <section class="course-detail-hero"><div class="wrap course-detail-grid"><div><p class="eyebrow">${escapeHtml(course.category)} · COURSE</p><h1>${escapeHtml(course.title)}</h1><p>${escapeHtml(course.overview)}</p><div class="detail-facts"><span>${escapeHtml(course.duration)}</span><span>${escapeHtml(course.level)}</span><span>${(course.mode || []).map(escapeHtml).join(' · ')}</span></div><a class="button button-primary" href="/contact.html?course=${encodeURIComponent(course.id)}#contact-form">Enquire about this course <span aria-hidden="true">↗</span></a></div>${image(course.image,`${course.title} learning illustration`,'',defaultCourseImage)}</div></section>
      <section class="section"><div class="wrap detail-layout"><div class="detail-content">
        <section><p class="eyebrow">THE PROGRAMME</p><h2>Course overview</h2><p>${escapeHtml(course.overview)}</p><p>Duration, fees, schedule, training mode and curriculum shown on this page are sample information for the website demonstration. Confirm actual programme details before enrolment.</p></section>
        ${(course.outcomes || []).length ? `<section class="section-subsection"><p class="eyebrow">WHAT YOU’LL LEARN</p><h2>Learning outcomes</h2><ul class="check-list">${course.outcomes.map(outcome=>`<li>${escapeHtml(outcome)}</li>`).join('')}</ul></section>` : ''}
        ${(course.modules || []).length ? `<section class="section-subsection"><p class="eyebrow">MODULE BY MODULE</p><h2>Course curriculum</h2><ol class="module-list">${course.modules.map((module,index)=>`<li><h3>Module ${index+1} · ${escapeHtml(module.title)}</h3><p>${escapeHtml(module.lessons)}</p></li>`).join('')}</ol></section>` : ''}
        <section class="section-subsection"><p class="eyebrow">GETTING STARTED</p><h2>Prerequisites</h2><p>${escapeHtml(course.prerequisites)}</p></section>
        ${(course.faqs || []).length ? `<section class="section-subsection"><p class="eyebrow">GOOD TO KNOW</p><h2>Frequently asked questions</h2><div class="faq-list">${course.faqs.map(faq=>`<details><summary>${escapeHtml(faq.q)}</summary><p>${escapeHtml(faq.a)}</p></details>`).join('')}</div></section>` : ''}
      </div><aside class="detail-sidebar"><p class="eyebrow">SAMPLE COURSE SUMMARY</p><h3>${escapeHtml(course.title)}</h3><div class="batch-details"><span>Duration <strong>${escapeHtml(course.duration)}</strong></span><span>Experience <strong>${escapeHtml(course.level)}</strong></span><span>Training <strong>${course.mode.map(escapeHtml).join(' / ')}</strong></span><span>Indicative fee <strong>${escapeHtml(course.fee)}*</strong></span></div><p class="form-disclaimer">*Illustrative sample fee, not an offer. Confirm current fees, taxes and training details with the academy.</p>
        ${trainer ? `<div class="trainer-mini">${image(trainer.image,`Illustrated profile of ${trainer.name}`)}<div><strong>${escapeHtml(trainer.name)}</strong><span>${escapeHtml(trainer.specialty)}</span></div></div>` : ''}<a class="button button-primary" href="/contact.html?course=${encodeURIComponent(course.id)}#contact-form">Request course information</a></aside></div></section>
      <section class="section section-soft"><div class="wrap"><div class="section-heading"><p class="eyebrow">Keep exploring</p><h2>Related learning paths</h2></div><div class="course-grid">${related.map(courseCard).join('')}</div></div></section>`;
  }

  function trainersPage() {
    return `${pageBanner('Meet the people who teach','Learn with <span>experienced guides.</span>','Meet the fictional sample faculty behind the NextGen Academy course catalogue. Profiles, experience and certifications are representative examples, not verified biographies.')}
      <section class="section"><div class="wrap"><h2 class="sr-only">Sample trainer profiles</h2>${trainers.length ? `<div class="trainer-grid">${trainers.map(trainerCard).join('')}</div><p class="demo-disclaimer">All trainer names, profiles and certifications are illustrative demonstration content.</p>` : emptyState()}</div></section>${ctaBand('Looking for a particular skill?','Explore the courses and see the sample faculty matched with each pathway.')}`;
  }

  function batchesPage() {
    return `${pageBanner('Find a learning schedule','A time to <span>begin.</span>','Browse sample upcoming cohorts with illustrative schedules. Dates, training locations, availability and tuition must be confirmed with the academy.')}
      <section class="section"><div class="wrap"><h2 class="sr-only">Sample upcoming course batches</h2>${batches.length ? `<div class="batch-grid">${batches.map(batchCard).join('')}</div><p class="demo-disclaimer">Sample cohort dates and availability for demonstration only. No enrolment is being accepted on this page.</p>` : emptyState()}</div></section>
      <section class="section section-soft"><div class="wrap split-section"><div class="split-copy"><p class="eyebrow">Planning as a team?</p><h2>Bring learning to your team</h2><p>We can discuss a sample corporate learning plan around a team’s goals, experience levels and schedule. Programme availability is not yet confirmed.</p><ul class="check-list"><li>Topics aligned to your team’s learning goals</li><li>Online or classroom format conversations</li><li>Scoped learning sessions and practice exercises</li></ul><a class="button button-primary" href="/contact.html#contact-form">Ask about team training</a></div><div class="split-art">${image('/assets/images/hero-classroom.svg','Illustration of a small technology team learning together')}</div></div></section>`;
  }

  function storyCard(story) {
    return `<article class="story-card reveal"><div class="story-image">${image(story.image,`Illustrated profile for sample learner ${story.name}`)}</div><div class="story-body"><h3>${escapeHtml(story.name)}</h3><p class="story-role">${escapeHtml(story.role)}</p><p>Sample learning path: ${escapeHtml(getCourseName(story.courseId))}</p><p>“${escapeHtml(story.quote)}”</p><span class="story-company">${escapeHtml(story.company)}</span><span class="form-disclaimer">${escapeHtml(story.packageLabel)}</span></div></article>`;
  }

  function placementsPage() {
    return `${pageBanner('Career development, with context','Skills are the start.<br><span>Keep growing.</span>','Explore how structured practice, portfolio-building and interview preparation can support a job search. Career support can never guarantee an interview, job or salary.')}
      <section class="section"><div class="wrap"><div class="stories-note"><strong>Demonstration content:</strong> The stories and example indicators below are fictional placeholders. They are not verified student outcomes, placement rates, employer partnerships or salary claims.</div>
        <div class="story-metrics"><article class="story-metric"><strong>Portfolio</strong><span>sample project guidance</span></article><article class="story-metric"><strong>Practice</strong><span>sample interview preparation</span></article><article class="story-metric"><strong>Next steps</strong><span>individual career conversations</span></article></div>
      </div></section>
      <section class="section section-soft"><div class="wrap"><div class="section-heading"><p class="eyebrow">Illustrative learner stories</p><h2>Learning journeys, in progress</h2><p>Fictional sample profiles show how a learner might describe a practice project or a career preparation experience.</p></div>${placementStories.length ? `<div class="story-grid">${placementStories.map(storyCard).join('')}</div><p class="demo-disclaimer">Names, roles, profiles and learner quotes are created for this demo. No employer endorsement or hiring result is implied.</p>` : emptyState()}</div></section>
      <section class="section"><div class="wrap"><div class="section-heading"><p class="eyebrow">Support for the journey</p><h2>Prepare, practise, reflect</h2></div><div class="why-grid">${[['A portfolio with a story','Learn to describe the problem, decisions and trade-offs behind a project.'],['Interview practice','Use structured practice to communicate your approach and ask thoughtful questions.'],['Career conversations','Explore next steps based on your interests, existing skills and goals.'],['Resume feedback','Get guidance on presenting relevant skills honestly and clearly.'],['Professional habits','Practise collaboration, documentation and asking for feedback.'],['No promises, just support','Career guidance can support a search; hiring decisions belong to employers.']].map(([title,copy])=>`<article class="why-card reveal"><span class="why-icon" aria-hidden="true">↗</span><h3>${title}</h3><p>${copy}</p></article>`).join('')}</div></div></section>
      ${ctaBand('Let’s talk about your goals','Share what you want to learn and explore a practical next step.')}`;
  }

  function testimonialsPage() {
    return `${pageBanner('Words from the learning journey','Progress looks <span>different for everyone.</span>','A collection of example learner reflections for the NextGen Academy public-site demo. These are fictional reviews, not verified student testimonials.')}
      <section class="section"><div class="wrap">${testimonials.length ? `<p class="review-note">All ratings, names, photos and reviews below are demonstration content; they are not endorsements.</p><div class="testimonial-grid">${testimonials.map(review=>`<div class="reveal">${testimonialCard(review)}<p class="demo-disclaimer">${escapeHtml(getCourseName(review.courseId))} · fictional review</p></div>`).join('')}</div>` : emptyState('Coming soon. Learner reviews will appear here.')}</div></section>
      ${ctaBand('What would you like to learn?','Explore the sample courses or ask us a question.')}`;
  }

  function blogPage() {
    const categories = [...new Set(blogs.map(blog=>blog.category))];
    if (!blogs.length) return `${pageBanner('Ideas for your learning journey','The learning <span>desk.</span>','Practical notes on technology, learning habits and early career growth from our sample editorial team.')}<section class="section"><div class="wrap">${emptyState('Coming soon. New learning guides are on the way.')}</div></section>`;
    return `${pageBanner('Ideas for your learning journey','The learning <span>desk.</span>','Practical notes on technology, learning habits and early career growth from our sample editorial team.')}
      <section class="section"><div class="wrap">
        <h2 class="sr-only">Featured article</h2><article class="featured-blog reveal"><a class="featured-blog-image" href="${articleLink(blogs[0].id)}" tabindex="-1" aria-hidden="true">${image(blogs[0].image,blogs[0].title)}</a><div class="featured-blog-copy"><span class="tag-label">FEATURED · ${escapeHtml(blogs[0].category)}</span><h3>${escapeHtml(blogs[0].title)}</h3><p>${escapeHtml(blogs[0].excerpt)}</p><div class="blog-meta"><span>${formatDate(blogs[0].date)}</span><span>${escapeHtml(blogs[0].readTime)}</span><span>${escapeHtml(blogs[0].author)}</span></div><a class="button-link" href="${articleLink(blogs[0].id)}">Read the article <span aria-hidden="true">→</span></a></div></article>
        <div class="section-heading left" style="margin-top:48px"><div><p class="eyebrow">From the learning desk</p><h2>More ideas for your path</h2></div></div>
        <div class="blog-toolbar"><label class="sr-only" for="blog-search">Search articles</label><input id="blog-search" type="search" placeholder="Search ideas, skills or topics…"><label class="sr-only" for="blog-category">Filter articles by topic</label><select id="blog-category"><option value="">All topics</option>${categories.map(category=>`<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('')}</select></div>
        <p class="results-count" id="blog-count" aria-live="polite"></p><div class="blog-grid" id="blog-grid"></div><p class="empty-results" id="blog-empty" hidden>No articles match that search. Try another topic.</p>
      </div></section>`;
  }

  function renderBlogs() {
    const grid = document.getElementById('blog-grid');
    if (!grid) return;
    const visible = blogs.filter(blog => {
      const matchesCategory = !blogCategory || blog.category === blogCategory;
      const matchesQuery = !blogQuery || `${blog.title} ${blog.category} ${blog.excerpt} ${blog.author}`.toLowerCase().includes(blogQuery);
      return matchesCategory && matchesQuery;
    });
    grid.innerHTML = visible.map(blogCard).join('');
    document.getElementById('blog-count').textContent = `${visible.length} ${visible.length === 1 ? 'article' : 'articles'}`;
    document.getElementById('blog-empty').hidden = visible.length > 0;
    observeReveals();
  }

  function blogDetailPage() {
    const id = new URLSearchParams(location.search).get('article') || blogs[0]?.id;
    const article = blogs.find(item=>item.id === id);
    if (!article) return `${pageBanner('From the learning desk','Article not found','This article link may be out of date. Browse the sample learning guides for another idea.')}<section class="section"><div class="wrap"><a class="button button-primary" href="/blog.html">Browse articles</a></div></section>`;
    const related = blogs.filter(item=>item.id !== article.id).slice(0,3);
    return `<section class="wrap article"><header class="article-heading"><a class="button-link" href="/blog.html">← All insights</a><p class="eyebrow" style="margin-top:19px">${escapeHtml(article.category)} · SAMPLE ARTICLE</p><h1>${escapeHtml(article.title)}</h1><p class="article-meta">By ${escapeHtml(article.author)} · ${formatDate(article.date)} · ${escapeHtml(article.readTime)}</p></header>
      ${image(article.image,`${article.title} illustration`,'article-cover')}<article class="article-copy">${article.paragraphs.map(paragraph=>`<p>${escapeHtml(paragraph)}</p>`).join('')}<p><strong>This sample article is educational demonstration content and is not professional, legal or career advice.</strong></p></article></section>
      <section class="section section-soft"><div class="wrap"><div class="section-heading"><p class="eyebrow">Keep reading</p><h2>Related learning guides</h2></div><div class="blog-grid">${related.map(blogCard).join('')}</div></div></section>`;
  }

  function contactPage() {
    const requestedCourse = new URLSearchParams(location.search).get('course') || '';
    return `${pageBanner('A helpful conversation starts here','We’d love to <span>hear from you.</span>','Ask a course question, explore a training mode or find out what information to consider before you decide. Send a message and the academy team can follow up.')}
      <section class="section"><div class="wrap contact-grid"><div class="contact-info"><h2 class="sr-only">Contact details</h2>
        <article class="contact-card"><p class="eyebrow">VISIT</p><h3>Sample academy address</h3><p>Bengaluru, Karnataka, India<br>Exact location to be confirmed before launch.</p></article>
        <article class="contact-card"><p class="eyebrow">EMAIL</p><h3>Send a note</h3><p><a href="mailto:hello@nextgenacademy.example">hello@nextgenacademy.example</a><br>Demonstration contact address.</p></article>
        <article class="contact-card"><p class="eyebrow">CALL</p><h3>Talk with our team</h3><p><a href="tel:+918000000000">+91 80000 00000</a><br>Sample number — not a monitored phone line.</p></article>
        <div class="map-placeholder"><span aria-hidden="true">⌖</span><br>Map preview placeholder<br><small>A verified academy location has not been added.</small></div>
        <article class="contact-card"><h3>Follow along</h3><p>Official social channels will be added once available. These sample links are intentionally not connected.</p></article>
      </div>${enquiryForm(false)}</div></section>
      <section class="section section-soft"><div class="wrap section-heading"><p class="eyebrow">Looking for a programme?</p><h2>Explore before you decide</h2><p>Compare the sample course outlines, level, format and prerequisites. Confirm current details directly with the academy before enrolling.</p><div class="section-action"><a class="button button-primary" href="/courses.html">View sample courses</a></div></div></section>`;
  }

  function ctaBand(title, description) {
    return `<section class="cta-band"><div class="wrap cta-band-inner"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(description)}</p></div><a class="button button-white" href="/contact.html#contact-form">Contact the academy <span aria-hidden="true">↗</span></a></div></section>`;
  }

  const renderers = {
    home: homePage, about: aboutPage, courses: coursesPage,
    'course-details': courseDetailPage, 'cms-page': cmsPageRenderer, trainers: trainersPage,
    batches: batchesPage, placements: placementsPage, testimonials: testimonialsPage,
    blog: blogPage, 'blog-details': blogDetailPage, contact: contactPage
  };

  function cmsPageRenderer() {
    if (!cmsPage) return `${pageBanner('Page unavailable','This page is not available.','The page may be unpublished or its address may have changed.')}<section class="section"><div class="wrap"><a class="button button-primary" href="/index.html">Return home</a></div></section>`;
    return `<section class="page-heading"><div class="wrap page-heading-inner"><div><p class="eyebrow">NEXTGEN ACADEMY</p><h1>${escapeHtml(cmsPage.title)}</h1><p>${escapeHtml(cmsPage.description)}</p></div></div></section>`;
  }

  function renderCmsSections(sections) {
    if (!sections.length) return '';
    return `<section class="section cms-managed-content"><div class="wrap cms-section-list">${sections.map(section => `<article class="cms-public-section">${section.imageUrl ? image(section.imageUrl, section.heading) : ''}<div><h2>${escapeHtml(section.heading)}</h2>${String(section.body || '').split(/\n\s*\n/).filter(Boolean).map(paragraph => `<p>${escapeHtml(paragraph).replace(/\r?\n/g, '<br>')}</p>`).join('')}${section.linkUrl && section.linkText ? `<a class="button button-outline" href="${escapeHtml(section.linkUrl)}">${escapeHtml(section.linkText)} <span aria-hidden="true">↗</span></a>` : ''}</div></article>`).join('')}</div></section>`;
  }

  function observeReveals() {
    const items = document.querySelectorAll('.reveal:not(.is-visible)');
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      items.forEach(item=>item.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    },{ threshold:.08 });
    items.forEach(item=>observer.observe(item));
  }

  function currentCarouselVisible() {
    if (window.matchMedia('(max-width: 620px)').matches) return 1;
    if (window.matchMedia('(max-width: 890px)').matches) return 2;
    return 3;
  }

  function updateCarousel() {
    const track = document.getElementById('testimonial-track');
    if (!track) return;
    const visible = currentCarouselVisible();
    const maxIndex = Math.max(0, testimonials.length - visible);
    carouselIndex = Math.min(maxIndex,Math.max(0,carouselIndex));
    track.style.transform = `translateX(-${carouselIndex * 100 / visible}%)`;
    track.querySelectorAll('.testimonial-slide').forEach(slide=>slide.style.flexBasis = `${100/visible}%`);
  }

  function initializeInteractions() {
    const catalogueGrid = document.getElementById('catalogue-grid');
    if (catalogueGrid) {
      ['course-search','course-category','course-level','course-mode'].forEach(id=>{
        document.getElementById(id).addEventListener('input',renderCatalogue);
      });
      renderCatalogue();
    }
    const blogSearch = document.getElementById('blog-search');
    if (blogSearch) {
      blogSearch.addEventListener('input',()=>{blogQuery=blogSearch.value.trim().toLowerCase();renderBlogs();});
      document.getElementById('blog-category').addEventListener('change',event=>{blogCategory=event.target.value;renderBlogs();});
      renderBlogs();
    }
    updateCarousel();
    if (!globalInteractionsInitialized) {
      window.addEventListener('resize',updateCarousel,{passive:true});
      document.addEventListener('click',event=>{
        const carouselButton=event.target.closest('[data-carousel]');
        if (carouselButton) {
          const maxIndex=Math.max(0,testimonials.length-currentCarouselVisible());
          carouselIndex=(carouselIndex+Number(carouselButton.dataset.carousel)+maxIndex+1)%(maxIndex+1);
          updateCarousel();
        }
        const notReady=event.target.closest('[data-not-ready]');
        if (notReady) {
          event.preventDefault();
          showToast(notReady.dataset.notReady);
        }
      });
      globalInteractionsInitialized = true;
    }
    document.querySelectorAll('[data-enquiry-form]').forEach(form=>{
      const phoneInput = form.elements.phone;
      const validatePhone = () => phoneInput.setCustomValidity(isValidIndianPhone(phoneInput.value) ? '' : 'Enter a valid 10-digit Indian mobile number, optionally with +91.');
      phoneInput.addEventListener('input', validatePhone);
      form.addEventListener('submit',async event=>{
        event.preventDefault();
        const success=form.querySelector('.form-success');
        success.textContent='';
        validatePhone();
        if (!form.reportValidity()) {
          form.querySelector(':invalid')?.focus();
          return;
        }
        success.textContent='Sending your enquiry...';
        const button=form.querySelector('[type="submit"]');
        button.disabled=true;
        try {
          const selectedCourse=courseSelect?.selectedOptions[0];
          const response=await fetch('/api/public/enquiries',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({name:form.elements.name.value,email:form.elements.email.value,phone:normalizePhone(form.elements.phone.value),subject:form.elements.subject.value,course:selectedCourse?.value||'',courseTitle:selectedCourse?.textContent||'',message:form.elements.message.value,website:form.elements.website.value})});
          const result=await response.json().catch(()=>({}));
          if(!response.ok)throw new Error(result.message||'Your enquiry could not be sent. Please try again.');
          success.textContent='Thank you. Your enquiry has been received.';
          form.reset();
        } catch(error) { console.error('Public enquiry submission failed:', error); success.textContent='Your enquiry could not be sent. Please try again in a moment.'; }
        finally { button.disabled=false; }
      });
    });
    const courseSelect=document.getElementById('enquiry-course');
    const queryCourse=new URLSearchParams(location.search).get('course');
    if (courseSelect && courses.some(course=>course.id===queryCourse)) courseSelect.value=queryCourse;
  }

  async function fetchCms(path) {
    const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`CMS request failed with status ${response.status}.`);
    return response.json();
  }

  async function loadCmsContent() {
    const pageSlug = page === 'cms-page' ? new URLSearchParams(location.search).get('slug') : page;
    const requests = [
      fetchCms('/api/cms/public/courses'),
      fetchCms('/api/cms/public/categories'),
      fetchCms('/api/cms/public/pages'),
      page === 'home' ? fetchCms('/api/cms/public/homepage') : fetchCms(`/api/cms/public/pages/${encodeURIComponent(pageSlug || '')}`)
    ];
    const labels = ['courses', 'categories', 'website pages', 'page content'];
    const results = await Promise.allSettled(requests);
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        contentLoadNotice ||= `Live ${labels[index]} could not be loaded. Existing public sample content remains available where applicable.`;
      }
    });
    if (results[0].status === 'fulfilled' && results[0].value) {
      courses = results[0].value.items.map(course => ({
        ...course,
        id: course.slug || course.id,
        image: course.image || '',
        short: course.short || '',
        overview: course.overview || '',
        mode: Array.isArray(course.mode) ? course.mode : [],
        outcomes: Array.isArray(course.outcomes) ? course.outcomes : [],
        modules: Array.isArray(course.modules) ? course.modules : [],
        faqs: Array.isArray(course.faqs) ? course.faqs : []
      }));
    }
    if (results[1].status === 'fulfilled' && results[1].value) courseCategories = results[1].value.items || [];
    if (results[2].status === 'fulfilled' && results[2].value) cmsPages = results[2].value.items || [];
    if (results[3].status === 'fulfilled' && results[3].value) {
      if (page === 'home') {
        cmsHomepage = results[3].value;
        cmsPage = cmsHomepage.page;
        cmsSections = cmsHomepage.sections || [];
      } else {
        cmsPage = results[3].value.page;
        cmsSections = results[3].value.sections || [];
      }
    }
    const liveContent = await Promise.allSettled([
      fetchCms('/api/public/trainers'), fetchCms('/api/public/batches'),
      fetchCms('/api/public/content/testimonials'), fetchCms('/api/public/content/blogs'),
      fetchCms('/api/public/content/placements'), fetchCms('/api/public/content/announcements')
    ]);
    liveContent.forEach((result, index) => {
      if (result.status === 'rejected') console.error(`Public live content request ${index + 1} failed:`, result.reason);
    });
    if (liveContent[0].status === 'fulfilled' && liveContent[0].value) trainers = (liveContent[0].value.items || []).map(item => ({id:item.slug,name:item.name,image:item.image_url,specialty:item.designation,bio:item.biography,experience:item.experience,skills:Array.isArray(item.expertise)?item.expertise:[],certifications:item.qualifications}));
    if (liveContent[1].status === 'fulfilled' && liveContent[1].value) batches = (liveContent[1].value.items || []).map(item => ({id:String(item.id),courseId:item.course_slug,start:String(item.starts_at||'').slice(0,10),duration:'',time:item.schedule,mode:item.schedule,courseTitle:item.course_title,trainerName:item.trainer_name}));
    if (liveContent[2].status === 'fulfilled' && liveContent[2].value) testimonials = (liveContent[2].value.items || []).map((item,index) => ({id:String(index+1),name:item.name,image:item.image_url,courseId:'',quote:item.quote,rating:item.rating,courseTitle:item.course_title}));
    if (liveContent[3].status === 'fulfilled' && liveContent[3].value) blogs = (liveContent[3].value.items || []).map(item => ({id:item.slug,title:item.title,image:item.image_url,author:item.author,category:item.category||'Academy',excerpt:item.excerpt,date:String(item.published_at||'').slice(0,10),readTime:'',paragraphs:String(item.content||'').split(/\n\s*\n/)}));
    if (liveContent[4].status === 'fulfilled' && liveContent[4].value) placementStories = (liveContent[4].value.items || []).map(item => ({id:String(item.id),name:item.student_name,image:item.image_url,role:item.designation,courseId:'',quote:item.description,company:item.company,packageLabel:'',courseTitle:item.course_title}));
    if (liveContent[5].status === 'fulfilled' && liveContent[5].value) siteAnnouncements = liveContent[5].value.items || [];
    try { const config=await fetchCms('/api/public/settings');siteSettings=config?.settings||{}; } catch (error) { console.error('Public settings request failed:', error); contentLoadNotice ||= 'Public academy settings could not be loaded.'; }
  }

  function applyPublicSettings() {
    if (siteSettings.academy_name) document.querySelectorAll('.brand-name').forEach(node=>{if(node.firstChild)node.firstChild.textContent=siteSettings.academy_name;});
    if (siteSettings.logo_url) document.querySelectorAll('.brand-mark').forEach(node=>{const imageNode=document.createElement('img');imageNode.src=siteSettings.logo_url;imageNode.alt='';imageNode.width=36;imageNode.height=36;node.replaceChildren(imageNode);});
    if (siteSettings.favicon_url) { let iconLink=document.querySelector('link[rel="icon"]');if(!iconLink){iconLink=document.createElement('link');iconLink.rel='icon';document.head.append(iconLink);}iconLink.href=siteSettings.favicon_url; }
    if (siteSettings.contact_email) document.querySelectorAll('a[href^="mailto:"]').forEach(node=>{node.href=`mailto:${siteSettings.contact_email}`;node.textContent=siteSettings.contact_email;});
    if (siteSettings.contact_phone) document.querySelectorAll('a[href^="tel:"]').forEach(node=>{node.href=`tel:${siteSettings.contact_phone.replace(/[^+\d]/g,'')}`;node.textContent=siteSettings.contact_phone;});
    if (siteSettings.address) document.querySelectorAll('.contact-card').forEach(node=>{if(node.querySelector('.eyebrow')?.textContent.trim()==='VISIT'){const p=node.querySelector('p:last-child');if(p)p.textContent=siteSettings.address;}});
    if (siteSettings.seo_title) document.title=siteSettings.seo_title;
    if (siteSettings.seo_description) {const meta=document.querySelector('meta[name="description"]');if(meta)meta.content=siteSettings.seo_description;}
    const socialKeys=['facebook_url','instagram_url','linkedin_url','youtube_url'].filter(key=>siteSettings[key]);
    if(socialKeys.length){const footerSocial=document.querySelector('.site-footer .footer-column:last-child p:last-child');if(footerSocial){footerSocial.replaceChildren();socialKeys.forEach((key,index)=>{if(index)footerSocial.append(document.createTextNode(' · '));const a=document.createElement('a');a.href=siteSettings[key];a.rel='noopener noreferrer';a.textContent=key.replace('_url','');footerSocial.append(a);});}}
  }

  function applyManagedMetadata() {
    const managedPage = page === 'home' ? cmsHomepage?.page : cmsPage;
    if (!managedPage) return;
    if (managedPage.meta_title || managedPage.title) document.title = managedPage.meta_title || managedPage.title;
    const description = managedPage.meta_description || managedPage.description;
    const meta = document.querySelector('meta[name="description"]');
    if (meta && description) meta.content = description;
    if (page !== 'home' && page !== 'cms-page' && page !== 'course-details') {
      const heading = content.querySelector('h1');
      if (heading) heading.textContent = managedPage.title;
      const intro = content.querySelector('.page-heading-inner > div > p:last-child');
      if (intro && managedPage.description) intro.textContent = managedPage.description;
    }
  }

  async function initializeSite() {
    renderHeader();
    renderFooter();
    const render = renderers[page];
    if (render && content) content.innerHTML = render();
    else if (content) content.innerHTML = pageBanner('Welcome to NextGen Academy','Learn skills for <span>what’s next.</span>','Explore the public learning website.');
    observeReveals();
    initializeInteractions();
    await loadCmsContent();
    renderHeader();
    if (render && content) content.innerHTML = render();
    else if (content) content.innerHTML = pageBanner('Welcome to NextGen Academy','Learn skills for <span>what’s next.</span>','Explore the public learning website.');
    if (content && page === 'home' && siteAnnouncements.length) content.insertAdjacentHTML('afterbegin', `<section class="section section-soft"><div class="wrap"><p class="eyebrow">ACADEMY UPDATES</p>${siteAnnouncements.map(item => `<article class="panel"><h2>${escapeHtml(item.title)}</h2><p>${escapeHtml(item.body)}</p></article>`).join('')}</div></section>`);
    if (content && cmsSections.length) content.insertAdjacentHTML('beforeend', renderCmsSections(cmsSections));
    if (content && contentLoadNotice) content.insertAdjacentHTML('afterbegin', `<p class="cms-content-notice" role="status">${escapeHtml(contentLoadNotice)}</p>`);
    document.title=({
      home:'NextGen Academy | Build skills for what’s next',
      about:'About NextGen Academy | Learn with purpose',
      courses:'IT Training Courses | NextGen Academy',
      'course-details':`${findCourse(new URLSearchParams(location.search).get('course'))?.title || 'Course details'} | NextGen Academy`,
      trainers:'Meet Our Trainers | NextGen Academy',
      batches:'Upcoming Batches | NextGen Academy',
      placements:'Career Support & Stories | NextGen Academy',
      testimonials:'Student Reviews | NextGen Academy',
      blog:'Insights & Learning Guides | NextGen Academy',
      'blog-details':`${blogs.find(item=>item.id===new URLSearchParams(location.search).get('article'))?.title || 'Article'} | NextGen Academy`,
      'cms-page':`${cmsPage?.meta_title || cmsPage?.title || 'Page'} | NextGen Academy`,
      contact:'Contact & Course Enquiries | NextGen Academy'
    })[page] || document.title;
    applyManagedMetadata();
    applyPublicSettings();
    initializeInteractions();
    observeReveals();
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  initializeSite().catch(error => {
    console.error('Public website initialization failed:', error);
    if (content) content.innerHTML = '<p class="cms-content-notice" role="alert">Website content could not be loaded. Please refresh the page or try again later.</p>';
  });
})();
