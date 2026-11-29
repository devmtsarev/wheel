// The reference service keeps a single SQLite transaction boundary for its small ledger.
// v8 preserves shared references (the queue and its item index refer to the same objects).
'use strict';
const { DatabaseSync } = require('node:sqlite');
const { serialize, deserialize } = require('node:v8');

function openJournal(path, initial) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY CHECK(id=1), data BLOB NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO ledger VALUES (1,?)').run(serialize(initial));
  const select = db.prepare('SELECT data FROM ledger WHERE id=1');
  const update = db.prepare('UPDATE ledger SET data=? WHERE id=1');
  const read = () => deserialize(select.get().data);
  return {
    read,
    write(change, save = true) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const state = read();
        const result = change(state); // synchronous: external I/O belongs after COMMIT
        if (save) update.run(serialize(state));
        db.exec('COMMIT');
        return result;
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
    close() { db.close(); },
  };
}
module.exports = {openJournal};
