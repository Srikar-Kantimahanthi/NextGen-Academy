function isAdminDemoEnrollmentEnabled(env = process.env) {
  if (env.NODE_ENV === 'production') {
    return env.ADMIN_DEMO_ENROLLMENT_ENABLED === 'true';
  }
  return env.TEST_ENROLLMENT_ENABLED === 'true';
}

module.exports = { isAdminDemoEnrollmentEnabled };
