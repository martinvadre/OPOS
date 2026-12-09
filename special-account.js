const { normalizeEmail } = require('./session-cookie');

function configuredValue(name) {
  const value = process.env[name];
  return typeof value === 'string' ? value.trim() : '';
}

function specialAccountUsername() {
  return configuredValue('SPECIAL_ACCOUNT_USERNAME');
}

function specialAccountEmail() {
  return normalizeEmail(configuredValue('SPECIAL_ACCOUNT_EMAIL')) || '';
}

function isReservedUsername(username) {
  const reserved = specialAccountUsername();
  return reserved !== '' && typeof username === 'string' && username.toLowerCase() === reserved.toLowerCase();
}

function specialAccountIdentityLocked(currentUsername, nextUsername, nextEmail) {
  if (!isReservedUsername(currentUsername)) return false;
  if (nextUsername !== currentUsername) return true;
  const assignedEmail = specialAccountEmail();
  return assignedEmail !== '' && nextEmail !== assignedEmail;
}

module.exports = { specialAccountUsername, specialAccountEmail, isReservedUsername, specialAccountIdentityLocked };
