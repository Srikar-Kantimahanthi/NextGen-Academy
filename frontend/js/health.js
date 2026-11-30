const backendStatus = document.getElementById('backend-status');
const databaseStatus = document.getElementById('database-status');
const statusHint = document.getElementById('status-hint');

function displayStatus(element, label, status) {
  element.textContent = label;
  element.dataset.status = status;
}

async function checkEndpoint(path) {
  const response = await fetch(path, {
    headers: { Accept: 'application/json' }
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.message || 'The status check failed.');
    error.status = response.status;
    throw error;
  }
  return result;
}

async function checkBackend() {
  try {
    const result = await checkEndpoint('/api/health');
    displayStatus(backendStatus, result.status === 'ok' ? 'Running' : 'Unavailable', result.status === 'ok' ? 'ok' : 'error');
  } catch {
    displayStatus(backendStatus, 'Unavailable', 'error');
    statusHint.textContent = 'The backend status check could not reach the API.';
  }
}

async function checkDatabase() {
  try {
    const result = await checkEndpoint('/api/health/database');
    const connected = result.status === 'ok' && result.database === 'connected';
    displayStatus(databaseStatus, connected ? 'Connected' : 'Unavailable', connected ? 'ok' : 'error');
    if (!connected) statusHint.textContent = 'Configure the database in .env and ensure the MySQL server is running.';
  } catch (error) {
    displayStatus(databaseStatus, 'Unavailable', 'error');
    statusHint.textContent = 'The database status check could not reach the API.';
  }
}

checkBackend();
checkDatabase();
