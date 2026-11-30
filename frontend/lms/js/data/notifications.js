window.LMS_NOTIFICATIONS = [
  { id: 'notification-announcement', title: 'A new academy announcement is available', detail: 'Check the Java lab schedule.', route: 'announcements', createdAt: window.LMSDate.at(-1), read: false },
  { id: 'notification-assignment', title: 'An assignment deadline is approaching', detail: 'REST endpoint design · in 5 days', route: 'assignments', createdAt: window.LMSDate.at(0), read: false },
  { id: 'notification-live-class', title: 'A live class is coming up', detail: 'Java lab · in 2 days', route: 'live-classes', createdAt: window.LMSDate.at(0), read: false },
  { id: 'notification-course', title: 'Your learning progress is ready', detail: 'Continue your Python course.', route: 'courses', createdAt: window.LMSDate.at(-3), read: true },
  { id: 'notification-certificate', title: 'A sample certificate is available', detail: 'Software Testing · demo only', route: 'certificates', createdAt: window.LMSDate.at(-21), read: true }
];
