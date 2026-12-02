// Login / sign-up / forgot-password for login.html, talking to the server database.

function getSessionSafe() {
    try { return JSON.parse(localStorage.getItem('srss_session')); } catch (e) { return null; }
}

// Already logged in? Go straight to the right dashboard.
(function () {
    const s = getSessionSafe();
    if (s && s.role) window.location.href = s.role === 'admin' ? 'admin.html' : 'student.html';
})();

async function api(path, body) {
    let res;
    try {
        res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch (e) {
        throw new Error('Cannot reach the server. Is it running?');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
}

function togglePassword(id, icon) {
    const input = document.getElementById(id);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    icon.classList.toggle('fa-eye', !show);
    icon.classList.toggle('fa-eye-slash', show);
}

function toggleForms(e) {
    if (e) e.preventDefault();
    const login = document.getElementById('login-card');
    const signup = document.getElementById('signup-card');
    const showSignup = signup.style.display === 'none';
    signup.style.display = showSignup ? 'block' : 'none';
    login.style.display = showSignup ? 'none' : 'block';
}

// ---- Login ----
document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        const user = await api('/api/login', {
            email: document.getElementById('login-email').value,
            password: document.getElementById('login-password').value,
        });
        localStorage.setItem('srss_session', JSON.stringify(user));
        window.location.href = user.role === 'admin' ? 'admin.html' : 'student.html';
    } catch (err) { showAlert(err.message, 'error', 'Login failed'); }
});

// ---- Sign up ----
document.getElementById('signup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = (id) => document.getElementById(id).value;
    try {
        const user = await api('/api/signup', {
            name: val('signup-name'), email: val('signup-email'), password: val('signup-password'),
            sex: val('signup-sex'), dob: val('signup-dob'), address: val('signup-address'),
            contact: val('signup-contact'), guardian: val('signup-guardian'),
            college: val('signup-college'), course: val('signup-course'),
            year: val('signup-year'), section: val('signup-section'),
        });
        // Account created: log in automatically
        localStorage.setItem('srss_session', JSON.stringify(user));
        window.location.href = 'student.html';
    } catch (err) { showAlert(err.message, 'error', 'Sign up failed'); }
});

// ---- Forgot password (2 steps: verify email, then set new password) ----
let forgotVerified = false;

function openForgotModal(e) {
    if (e) e.preventDefault();
    forgotVerified = false;
    document.getElementById('forgot-form').reset();
    document.getElementById('forgot-email').readOnly = false;
    document.getElementById('new-pass-group').style.display = 'none';
    document.getElementById('forgot-submit-btn').innerText = 'Verify Email';
    document.getElementById('forgot-modal').style.display = 'flex';
}

document.getElementById('forgot-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('forgot-email').value;
    try {
        if (!forgotVerified) {
            const r = await api('/api/forgot/check', { email });
            if (!r.exists) return showAlert('No account found with that email.', 'error');
            forgotVerified = true;
            document.getElementById('forgot-email').readOnly = true;
            document.getElementById('new-pass-group').style.display = 'block';
            document.getElementById('forgot-submit-btn').innerText = 'Reset Password';
            document.getElementById('forgot-new-password').focus();
        } else {
            await api('/api/forgot/reset', { email, newPassword: document.getElementById('forgot-new-password').value });
            document.getElementById('forgot-modal').style.display = 'none';
            showAlert('Your password was changed. You can log in now.', 'success');
        }
    } catch (err) { showAlert(err.message, 'error'); }
});
