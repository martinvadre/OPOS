const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const dataDir = path.join(__dirname, '..', '.opos-preview');
fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
function seed(file, data) {
  try { fs.writeFileSync(file, JSON.stringify(data), { flag: 'wx', mode: 0o600 }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
}

function seedAccount(directory, username, password) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  seed(path.join(directory, 'credentials.json'), { username, passwordHash: `${salt}:${hash}` });
}

seedAccount(dataDir, 'admin', '1234');
const demo = path.join(dataDir, 'demo-shop');
seedAccount(demo, 'demo-shop', 'demo-shop-1234');
seed(path.join(demo, 'pos-data.json'), { shopName: 'Market demo', products: [], sales: [] });

process.env.POS_PREVIEW = '1';
process.env.POS_DATA_DIR = dataDir;
require('../server').listen(3000, '127.0.0.1', () => {
  console.log('OPOS app owner preview: http://127.0.0.1:3000/owner');
  console.log('OPOS shop preview: http://127.0.0.1:3000/manage');
  console.log('OPOS device preview: http://127.0.0.1:3000/pos');
});
