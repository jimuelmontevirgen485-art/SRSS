// --- UTILITIES ---
function getSession() { return JSON.parse(localStorage.getItem('srss_session')) || null; }
function checkAuth(requiredRole) {
    const session = getSession();
    if (!session || session.role !== requiredRole) window.location.href = 'login.html'; 
}
function logout() { localStorage.removeItem('srss_session'); window.location.href = 'login.html'; }

function getDatabase() { return JSON.parse(localStorage.getItem('srss_database')) || []; }
function saveDatabase(data) { localStorage.setItem('srss_database', JSON.stringify(data)); }
function getEvents() { return JSON.parse(localStorage.getItem('srss_events')) || []; }
function saveEvents(data) { localStorage.setItem('srss_events', JSON.stringify(data)); }
function getGrades() { return JSON.parse(localStorage.getItem('srss_grades')) || {}; }
function saveGrades(data) { localStorage.setItem('srss_grades', JSON.stringify(data)); }
function getProofs() { return JSON.parse(localStorage.getItem('srss_proofs')) || {}; }

// --- MODALS ---
function showAlert(message, type = 'error') {
    const modal = document.getElementById('custom-alert-modal');
    const iconContainer = document.getElementById('alert-icon-container');
    const icon = document.getElementById('alert-icon');
    const titleEl = document.getElementById('alert-title');
    const msgEl = document.getElementById('alert-message');
    msgEl.innerText = message;
    if (type === 'success') { titleEl.innerText = "Success!"; iconContainer.className = 'custom-alert-icon success'; icon.className = 'fa-solid fa-check'; } 
    else if (type === 'info') { titleEl.innerText = "Notice"; iconContainer.className = 'custom-alert-icon info'; icon.className = 'fa-solid fa-circle-info'; } 
    else { titleEl.innerText = "Oops!"; iconContainer.className = 'custom-alert-icon'; icon.className = 'fa-solid fa-circle-exclamation'; }
    modal.style.display = 'flex'; setTimeout(() => { modal.classList.add('show'); }, 10);
}
function closeCustomAlert() {
    const modal = document.getElementById('custom-alert-modal');
    modal.classList.remove('show'); setTimeout(() => { modal.style.display = 'none'; }, 300);
}
function showCustomConfirm(message, callback) {
    document.getElementById('confirm-message').innerText = message;
    window.confirmCallback = callback;
    const modal = document.getElementById('custom-confirm-modal');
    modal.style.display = 'flex'; setTimeout(() => { modal.classList.add('show'); }, 10);
}
function closeCustomConfirm() {
    const modal = document.getElementById('custom-confirm-modal');
    modal.classList.remove('show'); setTimeout(() => { modal.style.display = 'none'; }, 300);
    window.confirmCallback = null;
}

// --- IMAGE VIEWER ---
function openImageViewer(imageData) {
    if (!imageData) return showAlert("Image not found.", "error");
    document.getElementById('viewer-image').src = imageData;
    document.getElementById('image-viewer-modal').style.display = 'flex';
}
function closeImageViewer() {
    document.getElementById('image-viewer-modal').style.display = 'none';
    document.getElementById('viewer-image').src = '';
}

// --- THEME TOGGLE ---
const savedTheme = localStorage.getItem('srss_theme');
const themeIcon = document.getElementById('theme-icon');
if (savedTheme === 'dark') { document.documentElement.classList.add('dark-mode'); if(themeIcon) themeIcon.classList.replace('fa-moon', 'fa-sun'); }
function toggleTheme() {
    const root = document.documentElement; root.classList.toggle('dark-mode');
    if (root.classList.contains('dark-mode')) { localStorage.setItem('srss_theme', 'dark'); if(themeIcon) themeIcon.classList.replace('fa-moon', 'fa-sun'); } 
    else { localStorage.setItem('srss_theme', 'light'); if(themeIcon) themeIcon.classList.replace('fa-sun', 'fa-moon'); }
}

// --- MAIN LOGIC ---
function switchTab(tabName, element) {
    document.querySelectorAll('.admin-view').forEach(view => view.classList.remove('active'));
    document.getElementById(`view-${tabName}`).classList.add('active');
    document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
    if(element) element.classList.add('active');
    
    if (tabName === 'reports') renderReports();
    if (tabName === 'events') renderEvents();
    if (tabName === 'grades') { populateEventDropdowns(); renderGradingTable(); }
}

// --- SEARCH FUNCTION ---
function filterTable() {
    const query = document.getElementById('table-search').value.toLowerCase().trim();
    const db = getDatabase();
    let searchResults = db.filter(student => {
        const nameMatch = student.name.toLowerCase().includes(query);
        const idMatch = (student.customId || '').toLowerCase().includes(query);
        const defaultIdMatch = `#${student.id.toString().padStart(4, '0')}`.includes(query);
        return nameMatch || idMatch || defaultIdMatch;
    });
    const resultIds = searchResults.map(s => s.id);

    document.querySelectorAll('.student-row').forEach(row => {
        const onclickAttr = row.getAttribute('onclick');
        let studentId = null;
        if (onclickAttr) {
            const match = onclickAttr.match(/\((\d+)\)/);
            if (match) studentId = parseInt(match[1]);
        }
        const isVisible = query === "" || resultIds.includes(studentId);
        row.style.display = isVisible ? '' : 'none';
    });
}

// --- RENDER MAIN TABLE ---
function renderAdminTable() {
    const db = getDatabase();
    const tbody = document.getElementById('admin-table-body');
    if(!tbody) return; 
    let enrolled = 0; let graduated = 0; let dropped = 0;
    db.forEach(student => {
        if (student.status === 'Graduated') graduated++;
        else if (student.status === 'Dropped Out') dropped++;
        else enrolled++;
    });
    document.getElementById('stat-total').innerText = db.length;
    document.getElementById('stat-enrolled').innerText = enrolled;
    document.getElementById('stat-graduated').innerText = graduated;
    document.getElementById('stat-dropped').innerText = dropped;

    tbody.innerHTML = db.map(student => {
        const displayId = student.customId ? student.customId : `#${student.id.toString().padStart(4, '0')}`;
        const currentStatus = student.status || 'Enrolled';
        let badgeClass = 'status-enrolled'; let containerClass = 'enrolled';
        if (currentStatus === 'Graduated') { badgeClass = 'status-graduated'; containerClass = 'graduated'; }
        if (currentStatus === 'Dropped Out') { badgeClass = 'status-dropped'; containerClass = 'dropped'; }

        const statusDropdown = `
            <div class="status-dropdown-container ${containerClass}">
                <select class="status-select ${badgeClass}" onchange="changeStudentStatus(${student.id}, this.value)" onclick="event.stopPropagation()">
                    <option value="Enrolled" ${currentStatus === 'Enrolled' ? 'selected' : ''}>Enrolled</option>
                    <option value="Graduated" ${currentStatus === 'Graduated' ? 'selected' : ''}>Graduated</option>
                    <option value="Dropped Out" ${currentStatus === 'Dropped Out' ? 'selected' : ''}>Dropped Out</option>
                </select>
            </div>
        `;

        return `<tr class="student-row" onclick="openModal(${student.id})" data-college="${student.college || ''}">
            <td>
                <div style="font-weight: 600;">${student.name}</div>
                <div style="font-size: 11px; color: #2563eb; font-weight: 600;">${displayId}</div>
            </td>
            <td>
                <div style="font-size:12px; color:var(--text-gray);">${student.college || 'N/A'}</div>
                <div style="font-weight: 500;">${student.course || 'N/A'} (${student.year || 'N/A'})</div>
            </td>
            <td>${statusDropdown}</td>
            <td class="admin-actions">
                <button class="btn-icon btn-delete" onclick="event.stopPropagation(); deleteStudent(${student.id})">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        </tr>`;
    }).join('');
}

function changeStudentStatus(id, newStatus) {
    let db = getDatabase();
    const index = db.findIndex(s => s.id === id);
    if (index !== -1) {
        db[index].status = newStatus;
        saveDatabase(db);
        renderAdminTable(); 
        showAlert(`Status changed to ${newStatus}.`, "success");
    }
}

// --- RENDER REPORTS (UPDATED WITH NEW ANALYTICS) ---
function renderReports() {
    const db = getDatabase();
    const chartContainer = document.getElementById('college-chart');
    const programContainer = document.getElementById('program-breakdown');
    const yearContainer = document.getElementById('year-level-breakdown');
    const statusContainer = document.getElementById('status-breakdown');
    
    if(!chartContainer) return;
    if(db.length === 0) { 
        chartContainer.innerHTML = '<p style="text-align:center; width:100%;">No data available.</p>'; 
        programContainer.innerHTML = '<p>No data.</p>'; 
        yearContainer.innerHTML = '<p>No data.</p>'; 
        statusContainer.innerHTML = '<p>No data.</p>'; 
        return; 
    }

    // 1. College Bar Chart
    const colleges = {};
    db.forEach(s => { const col = s.college || 'Unassigned'; colleges[col] = (colleges[col] || 0) + 1; });
    const maxCollegeCount = Math.max(...Object.values(colleges));
    chartContainer.innerHTML = '';
    Object.keys(colleges).forEach(col => { 
        const count = colleges[col]; 
        chartContainer.innerHTML += `<div class="bar-wrapper"><div class="bar-value">${count}</div><div class="bar" style="height: ${(count / maxCollegeCount) * 100}%;"></div><div class="bar-label">${col}</div></div>`; 
    });

    // 2. Program List
    const programs = {};
    db.forEach(s => { const p = s.course || 'Unassigned'; programs[p] = (programs[p] || 0) + 1; });
    programContainer.innerHTML = '';
    Object.keys(programs).sort((a,b)=>programs[b]-programs[a]).forEach(prog => {
        programContainer.innerHTML += `<li class="program-item"><span>${prog}</span> <span class="program-count">${programs[prog]} Students</span></li>`;
    });

    // 3. Year Level Distribution
    const years = { "1st Year": 0, "2nd Year": 0, "3rd Year": 0, "4th Year": 0, "Graduated": 0 };
    db.forEach(s => { if(years[s.year] !== undefined) years[s.year]++; });
    yearContainer.innerHTML = '';
    Object.keys(years).forEach(yr => {
        if (yr === 'Graduated' && years[yr] === 0) return; // Hide if empty
        yearContainer.innerHTML += `<div class="year-box"><h4>${yr}</h4><p>${years[yr]}</p></div>`;
    });

    // 4. Status Distribution
    let enrolled = 0; let graduated = 0; let dropped = 0;
    db.forEach(s => {
        if (s.status === 'Graduated') graduated++;
        else if (s.status === 'Dropped Out') dropped++;
        else enrolled++;
    });
    statusContainer.innerHTML = `
        <div class="year-box" style="border-color: #16a34a;"><h4 style="color: #16a34a;">Enrolled</h4><p style="color: #16a34a;">${enrolled}</p></div>
        <div class="year-box" style="border-color: #2563eb;"><h4 style="color: #2563eb;">Graduated</h4><p style="color: #2563eb;">${graduated}</p></div>
        <div class="year-box" style="border-color: #dc2626; grid-column: span 2;"><h4 style="color: #dc2626;">Dropped Out</h4><p style="color: #dc2626;">${dropped}</p></div>
    `;
}

// --- REST OF THE FUNCTIONS ---
function openModal(id) {
    const student = getDatabase().find(s => s.id === id);
    if (!student) { showAlert("Student data not found.", "error"); return; }
    
    document.getElementById('modal-name').innerText = student.name;
    document.getElementById('modal-custom-id').innerText = student.customId || `#${student.id}`;
    document.getElementById('modal-college').innerText = student.college || 'N/A';
    document.getElementById('modal-course').innerText = student.course || 'N/A';
    document.getElementById('modal-year').innerText = student.year || 'N/A';
    document.getElementById('modal-status').innerText = student.status || 'Enrolled';

    const docGrid = document.getElementById('modal-doc-grid');
    docGrid.innerHTML = '';
    const REQUIRED_DOCS = [
        { id: 'birthcert', name: 'PSA Birth Certificate' },
        { id: 'form137', name: 'Form 137 (Permanent Record)' },
        { id: 'goodmoral', name: 'Certificate of Good Moral' }
    ];

    REQUIRED_DOCS.forEach(docType => {
        const docData = student.docs ? student.docs[docType.id] : null;
        let statusBadge = `<span class="status-badge status-missing">Not Uploaded</span>`;
        let actionButtons = '';
        let previewBtn = '';

        if (docData) {
            if (docData.status === 'Pending') statusBadge = `<span class="status-badge status-pending">Pending</span>`;
            if (docData.status === 'Verified') statusBadge = `<span class="status-badge status-verified">Verified</span>`;
            if (docData.status === 'Rejected') statusBadge = `<span class="status-badge status-rejected">Rejected</span>`;

            previewBtn = `<button class="btn-outline" style="padding: 4px 8px; font-size: 11px; width: auto; margin-right: 10px; border-color: var(--border-color); color: var(--text-dark);" onclick="openImageViewer('${docData.image}')"><i class="fa-solid fa-image"></i> View Image</button>`;
            actionButtons = `
                ${previewBtn}
                <button class="btn-verify" onclick="updateDocStatus(${student.id}, '${docType.id}', 'Verified')"><i class="fa-solid fa-check"></i> Approve</button>
                <button class="btn-reject" onclick="updateDocStatus(${student.id}, '${docType.id}', 'Rejected')"><i class="fa-solid fa-xmark"></i> Reject</button>
            `;
        }
        docGrid.innerHTML += `<div class="doc-review-item"><div><h4>${docType.name}</h4>${statusBadge}</div><div class="doc-review-actions">${actionButtons}</div></div>`;
    });
    document.getElementById('info-modal').style.display = 'flex';
}

function closeModal() { document.getElementById('info-modal').style.display = 'none'; }

function updateDocStatus(studentId, docId, newStatus) {
    let db = getDatabase();
    const index = db.findIndex(s => s.id === studentId);
    if (index !== -1 && db[index].docs && db[index].docs[docId]) {
        db[index].docs[docId].status = newStatus;
        saveDatabase(db);
        openModal(studentId);
        renderAdminTable();
        showAlert(`Document marked as ${newStatus}.`, "success");
    }
}

function deleteStudent(id) {
    showCustomConfirm("Are you sure you want to permanently delete this student record AND their login account?", function() {
        let db = getDatabase();
        const studentToDelete = db.find(s => s.id === id);
        if (studentToDelete) {
            const emailToDelete = studentToDelete.email;
            let updatedDb = db.filter(s => s.id !== id);
            saveDatabase(updatedDb);
            if (emailToDelete) {
                let users = JSON.parse(localStorage.getItem('srss_users')) || [];
                let updatedUsers = users.filter(u => u.email !== emailToDelete);
                localStorage.setItem('srss_users', JSON.stringify(updatedUsers));
            }
            renderAdminTable();
            showAlert("Student and Login Account deleted permanently.", "success");
        }
    });
}

function addEvent() {
    const title = document.getElementById('event-title').value;
    const type = document.getElementById('event-type').value;
    if(!title) return showAlert("Enter event name.", "error");
    let events = getEvents();
    events.push({ id: Date.now(), title, type, isGradingOpen: false, date: new Date().toLocaleDateString() });
    saveEvents(events);
    document.getElementById('event-title').value = '';
    renderEvents();
    populateEventDropdowns();
    showAlert("Event created successfully!", "success");
}

function renderEvents() {
    const list = document.getElementById('events-list');
    if(!list) return;
    const events = getEvents();
    list.innerHTML = events.length === 0 ? '<p style="color:var(--text-gray);">No events created yet.</p>' : '';
    events.forEach(ev => {
        let gradingBtn = '';
        if (ev.type === "Attendance & Graded") {
            gradingBtn = `<button class="btn-primary" style="width:auto; padding: 5px 15px; margin:0; background: ${ev.isGradingOpen ? '#ef4444' : '#16a34a'};" onclick="toggleGrading(${ev.id})">${ev.isGradingOpen ? 'Close Grading' : 'Open Grading'}</button>`;
        } else {
            gradingBtn = `<span class="badge" style="background:#e2e8f0; color:#64748b;">No Grading Required</span>`;
        }
        list.innerHTML += `
            <div class="event-card">
                <div class="event-info"><h4>${ev.title}</h4><p>${ev.type} | Created: ${ev.date}</p></div>
                <div style="display: flex; align-items: center; gap: 15px;">
                    ${ev.type === "Attendance & Graded" ? `<span class="badge ${ev.isGradingOpen ? 'badge-active' : 'badge-inactive'}">${ev.isGradingOpen ? 'Grading Open' : 'Grading Closed'}</span>` : ''}
                    ${gradingBtn}
                </div>
            </div>
        `;
    });
}

function toggleGrading(id) {
    let events = getEvents();
    const index = events.findIndex(e => e.id === id);
    if(index !== -1) { events[index].isGradingOpen = !events[index].isGradingOpen; saveEvents(events); renderEvents(); }
}

function populateEventDropdowns() {
    const events = getEvents();
    const gradeSelect = document.getElementById('grading-event-select');
    if(!gradeSelect) return;
    let options = '<option value="">-- Select Graded Event --</option>';
    events.forEach(ev => { if (ev.type === "Attendance & Graded") options += `<option value="${ev.id}">${ev.title}</option>`; });
    gradeSelect.innerHTML = options;
}

function renderGradingTable() {
    const eventId = document.getElementById('grading-event-select').value;
    const tbody = document.getElementById('grading-table-body');
    if(!eventId) { tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Select an event above.</td></tr>'; return; }

    const event = getEvents().find(e => e.id == eventId);
    if(!event.isGradingOpen) { tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#ef4444;">Grading is closed for this event.</td></tr>'; return; }

    const db = getDatabase();
    const grades = getGrades();
    const proofs = getProofs(); 
    tbody.innerHTML = '';

    db.forEach(student => {
        const currentGrade = grades[eventId] && grades[eventId][student.id] ? grades[eventId][student.id] : '';
        const studentProof = proofs[eventId] && proofs[eventId][student.id] ? proofs[eventId][student.id] : null;

        let proofHtml = `<span style="color:#ef4444; font-size:12px;">No Proof Submitted</span>`;
        let actionHtml = '';
        let inputHtml = `<span style="color:#94a3b8; font-size:12px;">Waiting for attendance...</span>`;

        if (studentProof) {
            proofHtml = `<button class="btn-outline" style="padding: 4px 8px; font-size: 11px; width: auto; border-color: var(--border-color); color: var(--text-dark);" onclick="openImageViewer('${studentProof}')"><i class="fa-solid fa-image"></i> View Proof</button>`;
            inputHtml = `<input type="number" step="0.1" min="1.0" max="5.0" class="input-grade" id="grade-${student.id}" value="${currentGrade}" placeholder="1.0 - 5.0">`;
            actionHtml = `<button class="btn-primary" style="width:auto; padding:5px 15px; margin:0;" onclick="saveStudentGrade('${eventId}', ${student.id})">Save</button>`;
        } else if (currentGrade) {
            proofHtml = `<span style="color:#d97706; font-size:12px;">Grade given, but no proof found.</span>`;
            inputHtml = `<input type="number" step="0.1" min="1.0" max="5.0" class="input-grade" id="grade-${student.id}" value="${currentGrade}" placeholder="1.0 - 5.0">`;
            actionHtml = `<button class="btn-primary" style="width:auto; padding:5px 15px; margin:0;" onclick="saveStudentGrade('${eventId}', ${student.id})">Save</button>`;
        }
        tbody.innerHTML += `<tr><td style="font-weight:600;">${student.name}</td><td>${proofHtml}</td><td>${inputHtml}</td><td style="text-align: right;">${actionHtml}</td></tr>`;
    });
}

function saveStudentGrade(eventId, studentId) {
    const val = parseFloat(document.getElementById(`grade-${studentId}`).value);
    if(isNaN(val) || val < 1.0 || val > 5.0) return showAlert("Invalid Grade. Must be between 1.0 and 5.0", "error");
    let grades = getGrades();
    if(!grades[eventId]) grades[eventId] = {};
    grades[eventId][studentId] = val.toFixed(1); 
    saveGrades(grades);
    showAlert("Grade saved successfully!", "success");
}

function exportToCSV() {
    const db = getDatabase();
    let csvContent = "data:text/csv;charset=utf-8,Name,College,Program,Year,Status\n";
    db.forEach(s => csvContent += `"${s.name}","${s.college}","${s.course}","${s.year}","${s.status || 'Enrolled'}"\n`);
    const link = document.createElement("a"); link.setAttribute("href", encodeURI(csvContent)); link.setAttribute("download", "students.csv");
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    showAlert("CSV Exported successfully!", "success");
}