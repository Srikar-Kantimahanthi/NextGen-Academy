const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const healthRoutes = require('./routes/health.routes');
const { router: authRoutes } = require('./routes/auth.routes');
const cmsRoutes = require('./routes/cms.routes');
const lmsRoutes = require('./routes/lms.routes');
const persistentLmsRoutes = require('./routes/lms-persistent.routes');
const adminOperationsRoutes = require('./routes/admin-operations.routes');
const { sessionMiddleware } = require('./config/session');
const { getSessionAccount } = require('./middleware/auth');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();
const frontendDirectory = path.resolve(__dirname, '..', 'frontend');

app.disable('x-powered-by');
if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json({ limit: '100kb' }));
app.use('/api/health', healthRoutes);
app.use('/api/auth', sessionMiddleware, authRoutes);
app.use('/api/cms', sessionMiddleware, cmsRoutes);
app.use('/api/lms', sessionMiddleware, lmsRoutes);
app.use('/api/lms', sessionMiddleware, persistentLmsRoutes);
app.use('/api', sessionMiddleware, adminOperationsRoutes);
app.use('/api', notFoundHandler);

function protectPagePrefix(prefix, role, loginPath) {
  app.use(prefix, (request, response, next) => {
    if (!['/', '/index.html'].includes(request.path)) return next();
    response.set('Cache-Control', 'no-store');
    sessionMiddleware(request, response, error => {
      if (error) return next(error);
      getSessionAccount(request).then(user => {
        if (!user) return response.redirect(302, loginPath);
        if (user.type !== role) return response.status(403).send('Access denied.');
        next();
      }).catch(next);
    });
  });
}

protectPagePrefix('/admin', 'admin', '/auth/admin-login.html');
protectPagePrefix('/lms', 'student', '/auth/student-login.html');

app.use('/auth', (request, response, next) => {
  const loginPages = ['/student-login.html', '/student-signup.html', '/admin-login.html'];
  if (!loginPages.includes(request.path)) return next();
  sessionMiddleware(request, response, error => {
    if (error) return next(error);
    getSessionAccount(request).then(user => {
      if (!user) return next();
      response.redirect(302, user.type === 'admin' ? '/admin/' : '/lms/');
    }).catch(next);
  });
});

app.use(express.static(frontendDirectory));
app.get('*', (request, response, next) => {
  response.status(404).sendFile(path.join(frontendDirectory, '404.html'), error => {
    if (error) next(error);
  });
});
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
