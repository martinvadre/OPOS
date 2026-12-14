const fs = require('node:fs');
const path = require('node:path');

function loadLocalEnv() {
  if (process.env.OPOS_ENV_FILE === '0') return;
  const file = process.env.OPOS_ENV_FILE || path.join(__dirname, '.env.local');
  if (!fs.existsSync(file)) return;
  process.loadEnvFile(file);
}

module.exports = { loadLocalEnv };
