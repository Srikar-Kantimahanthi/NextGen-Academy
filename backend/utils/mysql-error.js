const missingTableMessage = /^Table '(?:[^'.]+\.)?([A-Za-z0-9_]+)' doesn't exist$/i;

function getMissingTableName(error) {
  if (!error || error.code !== 'ER_NO_SUCH_TABLE') return undefined;
  const message = typeof error.sqlMessage === 'string' ? error.sqlMessage : error.message;
  if (typeof message !== 'string') return undefined;
  const match = missingTableMessage.exec(message);
  return match ? match[1] : undefined;
}

module.exports = { getMissingTableName };
