document.addEventListener('DOMContentLoaded', () => {
    // Check Authentication
    if (sessionStorage.getItem('isUserLoggedIn') !== 'true') {
        window.location.href = 'index.html';
        return;
    }

    // DOM Elements
    const userLogoutBtn = document.getElementById('userLogoutBtn');
    const searchForm = document.getElementById('searchForm');
    const statusSearchInput = document.getElementById('statusSearchInput');

    // Result Elements
    const resultContainer = document.getElementById('resultContainer');
    const studentsWrapper = document.getElementById('studentsWrapper');
    const excelTableBody = document.getElementById('excelTableBody');
    const rangeHeader = document.getElementById('rangeHeader');
    const noDataTextUser = document.getElementById('noDataTextUser');
    const saveBtnWrapper = document.getElementById('saveBtnWrapper');
    const saveRemarksBtn = document.getElementById('saveRemarksBtn');
    const toast = document.getElementById('toast');

    // Logout Logic
    if (userLogoutBtn) {
        userLogoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            sessionStorage.removeItem('isUserLoggedIn');
            window.location.href = 'index.html';
        });
    }

    // Search Form Logic
    if (searchForm) {
        searchForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const searchTerm = statusSearchInput.value.trim();
            if (!searchTerm) return;
            checkStatus(searchTerm);
        });
    }

    async function checkStatus(searchTerm) {
        // Fetch students by access code from SQLite via API
        let matchedStudents = [];
        try {
            const res = await fetch(`/api/students/code/${encodeURIComponent(searchTerm)}`);
            matchedStudents = await res.json();
        } catch (err) {
            console.error('API Error:', err);
            noDataTextUser.style.display = 'block';
            noDataTextUser.innerHTML = 'Server connection error. Please try again.';
            return;
        }

        // Bind Save Remarks Button
        if (saveRemarksBtn) {
            saveRemarksBtn.onclick = async () => {
                const inputs = document.querySelectorAll('.remark-input');
                const remarks = [];
                inputs.forEach(input => {
                    remarks.push({
                        id: input.getAttribute('data-id'),
                        remark: input.value
                    });
                });

                if (remarks.length > 0) {
                    try {
                        const res = await fetch('/api/remarks', {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ remarks })
                        });
                        const result = await res.json();

                        if (toast) {
                            toast.textContent = `Saved remarks for ${result.updated} records!`;
                            toast.classList.add('show');
                            setTimeout(() => toast.classList.remove('show'), 3000);
                        }
                    } catch (err) {
                        alert('Failed to save remarks. Please try again.');
                    }
                }
            };
        }

        // Show Results Section
        resultContainer.classList.remove('hidden');
        if (excelTableBody) excelTableBody.innerHTML = '';
        noDataTextUser.style.display = 'none';
        rangeHeader.style.display = 'none';
        studentsWrapper.style.display = 'none';
        if (saveBtnWrapper) saveBtnWrapper.style.display = 'none';

        if (matchedStudents.length > 0) {
            let activeFound = false;
            let inactiveCount = 0;

            // Sort by serial number
            matchedStudents.sort((a, b) => parseInt(a.serial_number) - parseInt(b.serial_number));

            matchedStudents.forEach(student => {
                if (student.code_status !== 'inactive') {
                    activeFound = true;
                    const row = document.createElement('tr');
                    row.innerHTML = `
                        <td>${student.serial_number || 'N/A'}</td>
                        <td><strong>${student.student_name || 'N/A'}</strong></td>
                        <td>${student.father_name || 'N/A'}</td>
                        <td>${student.mobile_number || 'N/A'}</td>
                        <td>${student.address || 'N/A'}</td>
                        <td>${student.community || 'N/A'}</td>
                        <td>${student.scheme_name || 'N/A'}</td>
                        <td style="min-width: 200px;">
                            <input type="text" class="remark-input" data-id="${student.id}" value="${student.remark || ''}" placeholder="Add remark..." style="width: 100%; padding: 0.5rem; border: 1.5px solid var(--border); border-radius: var(--radius-sm); font-family: inherit; font-size: 0.85rem; outline: none; transition: border-color 0.2s;">
                        </td>
                    `;
                    if (excelTableBody) excelTableBody.appendChild(row);
                } else {
                    inactiveCount++;
                }
            });

            if (activeFound) {
                rangeHeader.style.display = 'block';
                studentsWrapper.style.display = 'block';
                if (saveBtnWrapper) saveBtnWrapper.style.display = 'block';
            } else if (inactiveCount === matchedStudents.length) {
                noDataTextUser.style.display = 'block';
                noDataTextUser.innerHTML = 'Administrative Hold: This code has been deactivated by the administrator.';
            }
        } else {
            noDataTextUser.style.display = 'block';
            noDataTextUser.innerHTML = 'Invalid Code';
        }
    }
});
