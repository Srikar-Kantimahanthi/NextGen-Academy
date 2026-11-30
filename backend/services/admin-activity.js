async function recordAdminActivity(connection, adminId, action, entityType, entityId = null, metadata = {}) {
  const safeMetadata = JSON.stringify(metadata);
  return connection.execute(
    'INSERT INTO admin_activity_logs(admin_id,action,entity_type,entity_id,metadata) VALUES(?,?,?,?,?)',
    [adminId || null, action, entityType, entityId || null, safeMetadata]
  );
}

module.exports = { recordAdminActivity };
