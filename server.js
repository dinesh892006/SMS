const express = require('express');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// ============================================================
// API ROUTES — Students CRUD
// ============================================================

// GET all students
app.get('/api/students', (req, res) => {
    try {
        const students = db.prepare('SELECT * FROM students ORDER BY CAST(serial_number AS INTEGER) ASC').all();
        res.json(students);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET students by access code
app.get('/api/students/code/:code', (req, res) => {
    try {
        const code = req.params.code.toLowerCase();
        const students = db.prepare(
            'SELECT * FROM students WHERE LOWER(access_code) = ? ORDER BY CAST(serial_number AS INTEGER) ASC'
        ).all(code);
        res.json(students);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET next serial number
app.get('/api/next-serial', (req, res) => {
    try {
        const row = db.prepare('SELECT MAX(CAST(serial_number AS INTEGER)) as maxSerial FROM students').get();
        const next = (row.maxSerial || 0) + 1;
        res.json({ next: next.toString() });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST add single student
app.post('/api/students', (req, res) => {
    try {
        const { serial_number, student_name, father_name, mobile_number, address, community, scheme_name, access_code } = req.body;

        // Check duplicate serial
        const existing = db.prepare('SELECT id FROM students WHERE serial_number = ?').get(serial_number);
        if (existing) {
            return res.status(400).json({ error: 'Duplicate serial number.' });
        }

        const stmt = db.prepare(`
            INSERT INTO students (serial_number, student_name, father_name, mobile_number, address, community, scheme_name, access_code, code_status, remark, created_date)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', '', DATE('now'))
        `);
        const result = stmt.run(serial_number, student_name, father_name, mobile_number, address, community, scheme_name, access_code);

        res.json({ success: true, id: result.lastInsertRowid });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST bulk import students
app.post('/api/students/bulk', (req, res) => {
    try {
        const { students } = req.body;
        if (!students || !Array.isArray(students) || students.length === 0) {
            return res.status(400).json({ error: 'No data provided.' });
        }

        // Get max serial
        const row = db.prepare('SELECT MAX(CAST(serial_number AS INTEGER)) as maxSerial FROM students').get();
        let maxSerial = row.maxSerial || 0;

        const stmt = db.prepare(`
            INSERT INTO students (serial_number, student_name, father_name, mobile_number, address, community, scheme_name, access_code, code_status, remark, created_date)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', '', DATE('now'))
        `);

        const insertMany = db.transaction((items) => {
            let added = 0;
            for (const s of items) {
                maxSerial++;
                const serialStr = maxSerial.toString();
                const code = 'STU' + serialStr.padStart(3, '0');
                stmt.run(serialStr, s.student_name, s.father_name || 'N/A', s.mobile_number || '', s.address || '', s.community || 'General', s.scheme_name || '', code);
                added++;
            }
            return added;
        });

        const count = insertMany(students);
        res.json({ success: true, added: count });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT update student
app.put('/api/students/:id', (req, res) => {
    try {
        const { student_name, father_name, mobile_number, address, community, scheme_name, remark } = req.body;

        const stmt = db.prepare(`
            UPDATE students SET student_name = ?, father_name = ?, mobile_number = ?, address = ?, community = ?, scheme_name = ?, remark = ?
            WHERE id = ?
        `);
        stmt.run(student_name, father_name, mobile_number, address, community, scheme_name, remark || '', req.params.id);

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE student
app.delete('/api/students/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM students WHERE id = ?').run(req.params.id);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================================
// API ROUTES — Access Codes
// ============================================================

// PUT assign code to range
app.put('/api/codes/assign', (req, res) => {
    try {
        const { startSerial, endSerial, accessCode } = req.body;

        const stmt = db.prepare('UPDATE students SET access_code = ? WHERE CAST(serial_number AS INTEGER) BETWEEN ? AND ?');
        const result = stmt.run(accessCode, startSerial, endSerial);

        res.json({ success: true, updated: result.changes });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT toggle code status
app.put('/api/codes/toggle/:id', (req, res) => {
    try {
        const student = db.prepare('SELECT code_status FROM students WHERE id = ?').get(req.params.id);
        if (!student) return res.status(404).json({ error: 'Not found' });

        const newStatus = student.code_status === 'inactive' ? 'active' : 'inactive';
        db.prepare('UPDATE students SET code_status = ? WHERE id = ?').run(newStatus, req.params.id);

        res.json({ success: true, status: newStatus });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================================
// API ROUTES — Remarks (User Portal)
// ============================================================

// PUT save remarks in bulk
app.put('/api/remarks', (req, res) => {
    try {
        const { remarks } = req.body;
        if (!remarks || !Array.isArray(remarks)) {
            return res.status(400).json({ error: 'Invalid data.' });
        }

        const stmt = db.prepare('UPDATE students SET remark = ? WHERE id = ?');
        const updateMany = db.transaction((items) => {
            let count = 0;
            for (const r of items) {
                stmt.run(r.remark, r.id);
                count++;
            }
            return count;
        });

        const updated = updateMany(remarks);
        res.json({ success: true, updated });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================================
// API ROUTES — Export
// ============================================================

app.get('/api/export', (req, res) => {
    try {
        const students = db.prepare('SELECT * FROM students ORDER BY CAST(serial_number AS INTEGER) ASC').all();

        const headers = ['Serial Number', 'Student Name', 'Father Name', 'Mobile Number', 'Address', 'Community', 'Scheme Name', 'Remark'];
        const escapeCsv = (str) => `"${(str || '').toString().replace(/"/g, '""')}"`;
        const rows = students.map(s => [s.serial_number, s.student_name, s.father_name, s.mobile_number, s.address, s.community, s.scheme_name, s.remark || ''].map(escapeCsv).join(','));
        const csvContent = headers.join(',') + '\n' + rows.join('\n');

        res.setHeader('Content-Disposition', 'attachment; filename=Full_Admissions_Report.csv');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.send(csvContent);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`✅ Student Admission System running at http://localhost:${PORT}`);
});
