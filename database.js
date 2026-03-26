const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'students.db');
const db = new Database(dbPath);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');

// Create table if not exists
db.exec(`
    CREATE TABLE IF NOT EXISTS students (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        serial_number TEXT UNIQUE NOT NULL,
        student_name TEXT NOT NULL DEFAULT 'Pending Assignment',
        father_name TEXT DEFAULT 'Pending',
        mobile_number TEXT DEFAULT '',
        address TEXT DEFAULT '',
        community TEXT DEFAULT 'General',
        scheme_name TEXT DEFAULT '',
        access_code TEXT DEFAULT '',
        code_status TEXT DEFAULT 'active',
        remark TEXT DEFAULT '',
        created_date TEXT DEFAULT (DATE('now'))
    )
`);

module.exports = db;
