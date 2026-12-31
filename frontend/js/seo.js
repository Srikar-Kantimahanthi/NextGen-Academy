(() => {
  const canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) return;

  const path = window.location.pathname === '/index.html' ? '/' : window.location.pathname;
  const routeParameters = {
    '/course-details.html': 'course',
    '/blog-details.html': 'article',
    '/page.html': 'slug'
  };
  const parameter = routeParameters[path];
  const value = parameter ? new URLSearchParams(window.location.search).get(parameter) : null;
  const safeValue = value && /^[a-z0-9-]{1,120}$/i.test(value) ? value : null;
  const suffix = safeValue ? `?${parameter}=${encodeURIComponent(safeValue)}` : '';

  canonical.href = `https://nextgen-academy-tau.vercel.app${path}${suffix}`;
})();
