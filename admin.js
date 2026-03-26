document.addEventListener('DOMContentLoaded', () => {
    // Check Authentication
    if (sessionStorage.getItem('isAdminLoggedIn') !== 'true') {
        window.location.href = 'index.html';
        return;
    }

    // Sidebar & Navigation Elements
    const sidebar = document.getElementById('sidebar');
    const menuToggle = document.getElementById('menuToggle');
    const sidebarMenu = document.getElementById('sidebarMenu');
    const sections = {
        secHome: document.getElementById('secHome'),
        secAdd: document.getElementById('secAdd'),
        secList: document.getElementById('secList'),
        secCode: document.getElementById('secCode'),
        secUpload: document.getElementById('secUpload'),
        secReports: document.getElementById('secReports')
    };

    // Form & Logic Elements
    const admissionForm = document.getElementById('admissionForm');
    const serialInput = document.getElementById('serialNumber');
    const accessCodeInput = document.getElementById('accessCode');
    const generateCodeBtn = document.getElementById('generateCodeBtn');

    // Bulk Logic Elements
    const bulkGenerateForm = document.getElementById('bulkGenerateForm');
    const bulkStart = document.getElementById('bulkStart');
    const bulkEnd = document.getElementById('bulkEnd');
    const bulkStatus = document.getElementById('bulkStatus');
    const copyAllCodesBtn = document.getElementById('copyAllCodesBtn');

    // Tables
    const recentTableBody = document.getElementById('recentTableBody');
    const studentTableBody = document.getElementById('studentTableBody');
    const codeTableBody = document.getElementById('codeTableBody');
    const searchInput = document.getElementById('searchInput');
    const sortSerialSelect = document.getElementById('sortSerialSelect');

    let currentSortOrder = 'asc';

    // Stats
    const statTotalStudents = document.getElementById('statTotalStudents');
    const statTotalAdmissions = document.getElementById('statTotalAdmissions');
    const statTotalCodes = document.getElementById('statTotalCodes');

    // Modals
    const editModal = document.getElementById('editModal');
    const editForm = document.getElementById('editForm');
    const toast = document.getElementById('toast');

    // Upload Elements
    const downloadSampleBtn = document.getElementById('downloadSampleBtn');
    const dataFileInput = document.getElementById('dataFileInput');
    const previewFileBtn = document.getElementById('previewFileBtn');
    const previewContainer = document.getElementById('previewContainer');
    const previewTableBody = document.getElementById('previewTableBody');
    const cancelImportBtn = document.getElementById('cancelImportBtn');
    const confirmImportBtn = document.getElementById('confirmImportBtn');
    const uploadStatus = document.getElementById('uploadStatus');

    let pendingUploadData = [];

    // ============================================================
    // API Helper
    // ============================================================
    async function api(url, method = 'GET', body = null) {
        const opts = { method, headers: { 'Content-Type': 'application/json' } };
        if (body) opts.body = JSON.stringify(body);
        const res = await fetch(url, opts);
        return res.json();
    }

    // ============================================================
    // Navigation
    // ============================================================
    if (menuToggle) {
        menuToggle.addEventListener('click', () => sidebar.classList.toggle('open'));
    }

    sidebarMenu.addEventListener('click', async (e) => {
        if (e.target.tagName === 'A') {
            const targetId = e.target.getAttribute('data-target');
            if (!targetId) return;

            sidebarMenu.querySelectorAll('a').forEach(a => a.classList.remove('active'));
            e.target.classList.add('active');

            Object.values(sections).forEach(sec => {
                if (sec) sec.classList.add('hidden');
            });

            if (sections[targetId]) sections[targetId].classList.remove('hidden');

            if (targetId === 'secHome') await renderDashboardStats();
            if (targetId === 'secAdd') {
                const data = await api('/api/next-serial');
                serialInput.value = data.next;
                accessCodeInput.value = '';
            }
            if (targetId === 'secList') await renderStudentList('');
            if (targetId === 'secCode') { await renderCodeManagement(); bulkStatus.style.display = 'none'; }

            if (window.innerWidth <= 768) sidebar.classList.remove('open');
        }
    });

    // Logout
    document.getElementById('logoutBtn')?.addEventListener('click', (e) => {
        e.preventDefault();
        sessionStorage.removeItem('isAdminLoggedIn');
        window.location.href = 'index.html';
    });

    // Generate Code
    const generateSpecificCode = (serialStr) => `STU${serialStr.padStart(3, '0')}`;

    if (generateCodeBtn) {
        generateCodeBtn.addEventListener('click', () => {
            accessCodeInput.value = generateSpecificCode(serialInput.value);
        });
    }

    // ============================================================
    // Bulk Code Assignment
    // ============================================================
    if (bulkGenerateForm) {
        bulkGenerateForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const startNum = parseInt(bulkStart.value);
            const endNum = parseInt(bulkEnd.value);
            const bulkCodeInput = document.getElementById('bulkCodeInput');
            const codeStr = bulkCodeInput ? bulkCodeInput.value.trim() : '';

            if (startNum > endNum) { alert("Start must be ≤ End."); return; }
            if (!codeStr) { alert("Please enter a valid Access Code."); return; }

            const result = await api('/api/codes/assign', 'PUT', {
                startSerial: startNum,
                endSerial: endNum,
                accessCode: codeStr
            });

            bulkStart.value = '';
            bulkEnd.value = '';
            if (bulkCodeInput) bulkCodeInput.value = '';

            bulkStatus.style.display = 'block';
            if (result.updated > 0) {
                bulkStatus.style.backgroundColor = '#d1fae5';
                bulkStatus.style.color = '#065f46';
                bulkStatus.innerHTML = `Success! Assigned <strong>${codeStr}</strong> to ${result.updated} serial number(s).`;
            } else {
                bulkStatus.style.backgroundColor = '#fee2e2';
                bulkStatus.style.color = '#991b1b';
                bulkStatus.innerHTML = `No serial numbers found in range ${startNum}–${endNum}.`;
            }

            await renderCodeManagement();
            if (!sections.secList.classList.contains('hidden')) await renderStudentList(searchInput ? searchInput.value : '');
        });
    }

    // Copy All Codes
    if (copyAllCodesBtn) {
        copyAllCodesBtn.addEventListener('click', async () => {
            const students = await api('/api/students');
            if (students.length === 0) { alert("No codes to copy."); return; }
            const lines = students.map(s => `${s.serial_number} → ${s.access_code || 'None'} (${s.student_name})`).join('\n');
            navigator.clipboard.writeText(lines).then(() => showToast("Codes copied to clipboard!")).catch(() => alert("Clipboard blocked."));
        });
    }

    // ============================================================
    // New Admission
    // ============================================================
    if (admissionForm) {
        admissionForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const payload = {
                serial_number: serialInput.value.trim(),
                access_code: accessCodeInput.value.trim(),
                student_name: document.getElementById('studentName').value.trim(),
                father_name: document.getElementById('fatherName').value.trim(),
                mobile_number: document.getElementById('mobileNumber').value.trim(),
                address: document.getElementById('address').value.trim(),
                community: document.getElementById('community').value,
                scheme_name: document.getElementById('schemeName').value.trim() || 'N/A'
            };

            if (!payload.access_code) { alert("Generate an Access Code first."); return; }

            const result = await api('/api/students', 'POST', payload);

            if (result.error) {
                alert(result.error);
                const next = await api('/api/next-serial');
                serialInput.value = next.next;
                return;
            }

            admissionForm.reset();
            const next = await api('/api/next-serial');
            serialInput.value = next.next;
            accessCodeInput.value = '';
            showToast("Admission saved successfully!");
            document.querySelector('[data-target="secHome"]').click();
        });
    }

    // ============================================================
    // Dashboard Stats
    // ============================================================
    async function renderDashboardStats() {
        const students = await api('/api/students');
        if (statTotalStudents) statTotalStudents.textContent = students.length;
        if (statTotalAdmissions) statTotalAdmissions.textContent = students.length;
        if (statTotalCodes) statTotalCodes.textContent = students.filter(s => s.access_code).length;

        if (!recentTableBody) return;
        recentTableBody.innerHTML = '';
        const recent = [...students].sort((a, b) => b.id - a.id).slice(0, 5);

        recent.forEach(s => {
            recentTableBody.innerHTML += `
                <tr>
                    <td>${s.serial_number}</td>
                    <td>${s.student_name}</td>
                    <td><b style="color:var(--primary)">${s.access_code || '---'}</b></td>
                    <td>${s.created_date || 'N/A'}</td>
                </tr>
            `;
        });
    }

    // ============================================================
    // Student List
    // ============================================================
    async function renderStudentList(filter) {
        if (!studentTableBody) return;
        const students = await api('/api/students');
        const lowered = (filter || '').toLowerCase();

        let filtered = students.filter(s =>
            (s.student_name || '').toLowerCase().includes(lowered) ||
            (s.serial_number || '').toLowerCase().includes(lowered) ||
            (s.access_code || '').toLowerCase().includes(lowered) ||
            (s.mobile_number || '').toLowerCase().includes(lowered) ||
            (s.remark || '').toLowerCase().includes(lowered)
        );

        studentTableBody.innerHTML = '';
        const noData = document.getElementById('noDataText');

        if (filtered.length === 0) {
            if (noData) noData.style.display = 'block';
        } else {
            if (noData) noData.style.display = 'none';

            filtered.sort((a, b) => {
                const numA = parseInt(a.serial_number) || 0;
                const numB = parseInt(b.serial_number) || 0;
                return currentSortOrder === 'desc' ? numB - numA : numA - numB;
            });

            filtered.forEach(s => {
                studentTableBody.innerHTML += `
                    <tr>
                        <td>${s.serial_number}</td>
                        <td>${s.student_name}</td>
                        <td>${s.access_code || '---'}</td>
                        <td>${s.community}</td>
                        <td>${s.scheme_name}</td>
                        <td title="${s.remark || ''}" style="max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${s.remark || '---'}</td>
                        <td class="action-buttons">
                            <button class="btn secondary small edit-btn" data-id="${s.id}">Edit</button>
                            <button class="btn danger small delete-btn" data-id="${s.id}">Delete</button>
                        </td>
                    </tr>
                `;
            });
        }
    }

    // ============================================================
    // Global Action Handlers
    // ============================================================
    document.addEventListener('click', async (e) => {
        // DELETE
        if (e.target.classList.contains('delete-btn')) {
            if (confirm("Permanently delete this student record?")) {
                const id = e.target.getAttribute('data-id');
                await api(`/api/students/${id}`, 'DELETE');
                showToast("Record deleted.");
                await renderStudentList(searchInput ? searchInput.value : '');
                await renderCodeManagement();
                await renderDashboardStats();
            }
        }
        // EDIT OPEN
        if (e.target.classList.contains('edit-btn')) {
            const id = e.target.getAttribute('data-id');
            const students = await api('/api/students');
            const student = students.find(s => s.id.toString() === id);
            if (student) {
                document.getElementById('editOriginalId').value = id;
                document.getElementById('editSerial').value = student.serial_number;
                const ec = document.getElementById('editAccessCode');
                if (ec) ec.value = student.access_code || 'No Code';
                document.getElementById('editName').value = student.student_name === 'Pending Assignment' ? '' : student.student_name;
                document.getElementById('editFather').value = student.father_name === 'Pending' ? '' : student.father_name;
                document.getElementById('editMobile').value = student.mobile_number;
                document.getElementById('editAddress').value = student.address;
                document.getElementById('editCommunity').value = student.community;
                document.getElementById('editScheme').value = student.scheme_name || '';
                const editRm = document.getElementById('editRemark');
                if (editRm) editRm.value = student.remark || '';
                editModal.classList.remove('hidden');
            }
        }
        // TOGGLE CODE STATUS
        if (e.target.classList.contains('toggle-code-btn')) {
            const id = e.target.getAttribute('data-id');
            const result = await api(`/api/codes/toggle/${id}`, 'PUT');
            await renderCodeManagement();
            showToast(`Code is now ${result.status}!`);
        }
        // COPY SINGLE CODE
        if (e.target.classList.contains('copy-code-btn')) {
            const code = e.target.getAttribute('data-code');
            if (code) {
                navigator.clipboard.writeText(code).then(() => showToast("Code copied!")).catch(() => alert("Code: " + code));
            }
        }
    });

    document.getElementById('closeEditBtn')?.addEventListener('click', () => {
        editModal.classList.add('hidden');
    });

    editForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('editOriginalId').value;

        await api(`/api/students/${id}`, 'PUT', {
            student_name: document.getElementById('editName').value.trim() || 'Pending Assignment',
            father_name: document.getElementById('editFather').value.trim() || 'Pending',
            mobile_number: document.getElementById('editMobile').value.trim(),
            address: document.getElementById('editAddress').value.trim(),
            community: document.getElementById('editCommunity').value,
            scheme_name: document.getElementById('editScheme').value.trim(),
            remark: document.getElementById('editRemark')?.value.trim() || ''
        });

        editModal.classList.add('hidden');
        showToast("Successfully updated.");

        if (!sections.secList.classList.contains('hidden')) await renderStudentList(searchInput ? searchInput.value : '');
        if (!sections.secCode.classList.contains('hidden')) await renderCodeManagement();
    });

    searchInput?.addEventListener('input', (e) => renderStudentList(e.target.value));

    sortSerialSelect?.addEventListener('change', (e) => {
        currentSortOrder = e.target.value;
        renderStudentList(searchInput ? searchInput.value : '');
    });

    // ============================================================
    // Access Code Management
    // ============================================================
    async function renderCodeManagement() {
        if (!codeTableBody) return;

        const students = await api('/api/students');
        codeTableBody.innerHTML = '';

        students.forEach(s => {
            const isInactive = s.code_status === 'inactive';
            const statusLabel = isInactive ? '<span style="color:#ef4444; font-weight:bold;">Inactive</span>' : '<span style="color:#10b981; font-weight:bold;">Active</span>';
            const toggleText = isInactive ? 'Activate' : 'Deactivate';
            const toggleClass = isInactive ? 'success' : 'danger';

            let prettyStudentName = s.student_name;
            if (prettyStudentName === 'Pending Assignment') {
                prettyStudentName = `<span style="color:var(--text-muted); font-style: italic;">[ Pending ]</span>`;
            }

            codeTableBody.innerHTML += `
                <tr>
                    <td><b style="letter-spacing:1px;">${s.access_code || '---'}</b></td>
                    <td>${s.serial_number}</td>
                    <td>${prettyStudentName}</td>
                    <td>${statusLabel}</td>
                    <td class="action-buttons">
                        <button class="btn secondary small copy-code-btn" data-code="${s.access_code}">Copy</button>
                        <button class="btn ${toggleClass} small toggle-code-btn" data-id="${s.id}">${toggleText}</button>
                    </td>
                </tr>
            `;
        });
    }

    // ============================================================
    // Excel / CSV Upload
    // ============================================================
    downloadSampleBtn?.addEventListener('click', () => {
        const headers = ['student_name', 'father_name', 'mobile_number', 'address', 'community', 'scheme_name'];
        const csv = headers.join(',') + '\n' + ['John Doe', 'Richard', '9876543210', '123 Fake City', 'General', 'NA'].join(',');
        downloadLocalCSV(csv, 'Sample_Data_Template.csv');
    });

    previewFileBtn?.addEventListener('click', () => {
        const file = dataFileInput.files[0];
        if (!file) { alert("Please select a file first."); return; }
        if (!file.name.endsWith('.csv') && !file.name.endsWith('.xlsx')) {
            alert("Invalid format. Use .csv or .xlsx."); return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const rawJson = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

                if (!rawJson || rawJson.length === 0) { alert('File is empty.'); return; }

                pendingUploadData = [];
                previewTableBody.innerHTML = '';

                rawJson.forEach(row => {
                    const obj = {};
                    for (const [key, value] of Object.entries(row)) {
                        obj[key.trim().toLowerCase()] = String(value).trim();
                    }
                    if (obj['student_name']) pendingUploadData.push(obj);
                });

                if (pendingUploadData.length === 0) {
                    alert("No valid rows found. Ensure 'student_name' column exists.");
                    return;
                }

                pendingUploadData.forEach((s) => {
                    previewTableBody.innerHTML += `
                        <tr>
                            <td><b>${s.student_name}</b></td>
                            <td>${s.father_name || '---'}</td>
                            <td>${s.mobile_number || '---'}</td>
                            <td>${s.address || '---'}</td>
                            <td>${s.community || '---'}</td>
                            <td>${s.scheme_name || '---'}</td>
                        </tr>
                    `;
                });

                uploadStatus.style.display = 'none';
                previewContainer.classList.remove('hidden');
            } catch (error) {
                console.error(error);
                alert("Failed to parse file.");
            }
        };
        reader.readAsArrayBuffer(file);
    });

    cancelImportBtn?.addEventListener('click', () => {
        pendingUploadData = [];
        dataFileInput.value = '';
        previewContainer.classList.add('hidden');
        previewTableBody.innerHTML = '';
        showToast("Upload cancelled.");
    });

    confirmImportBtn?.addEventListener('click', async () => {
        if (pendingUploadData.length === 0) return;

        const result = await api('/api/students/bulk', 'POST', { students: pendingUploadData });

        pendingUploadData = [];
        dataFileInput.value = '';
        previewContainer.classList.add('hidden');
        previewTableBody.innerHTML = '';

        uploadStatus.style.display = 'block';
        uploadStatus.innerHTML = `<span style="color:var(--success);">Import Complete: ${result.added} records added!</span>`;
        showToast(`Inserted ${result.added} rows!`);

        await renderDashboardStats();
        await renderStudentList(searchInput ? searchInput.value : '');
        await renderCodeManagement();
    });

    // ============================================================
    // Reports — Export via Server
    // ============================================================
    document.getElementById('downloadFullReportBtn')?.addEventListener('click', () => {
        window.location.href = '/api/export';
    });

    // ============================================================
    // Utilities
    // ============================================================
    function downloadLocalCSV(csvContent, filename) {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function showToast(msg) {
        if (!toast) return;
        toast.textContent = msg;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 3000);
    }

    // Initialize
    renderDashboardStats();
});
