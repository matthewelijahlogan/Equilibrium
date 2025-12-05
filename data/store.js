const fs = require('fs');
const path = require('path');
const DB_PATH = path.join(__dirname, 'db.json');

function ensure() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = { employees: [], setup: null, lastAssignmentId: 0 };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
  }
}
function read() { ensure(); return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')); }
function write(data) { ensure(); fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2)); }
function update(mutator) { const current = read(); const next = mutator(current); write(next); return next; }

module.exports = { read, write, update, DB_PATH };