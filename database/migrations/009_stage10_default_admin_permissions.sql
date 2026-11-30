INSERT IGNORE INTO admin_permissions(admin_id,permission_key)
SELECT a.id,p.permission_key FROM admins a
CROSS JOIN (
  SELECT 'dashboard.view' permission_key UNION ALL SELECT 'students.view' UNION ALL SELECT 'students.manage'
  UNION ALL SELECT 'enquiries.view' UNION ALL SELECT 'enquiries.manage' UNION ALL SELECT 'courses.manage'
  UNION ALL SELECT 'trainers.view' UNION ALL SELECT 'trainers.manage' UNION ALL SELECT 'batches.view' UNION ALL SELECT 'batches.manage'
  UNION ALL SELECT 'cms.manage' UNION ALL SELECT 'media.manage' UNION ALL SELECT 'activity.view'
  UNION ALL SELECT 'settings.view' UNION ALL SELECT 'settings.manage'
) p WHERE a.role='admin';
