
document.addEventListener('DOMContentLoaded', () => {

    const loginTab = document.getElementById('loginTab');
    const registerTab = document.getElementById('registerTab');

    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');

    const loginFormElement = document.getElementById('loginFormElement');
    const registerFormElement = document.getElementById('registerFormElement');

    const tabIndicator = document.getElementById('tabIndicator');
    const authMessage = document.getElementById('authMessage');

    // ==================================
    // SWITCH LOGIN / REGISTER
    // ==================================

    function showLogin() {
        loginTab.classList.add('active');
        registerTab.classList.remove('active');

        loginForm.classList.add('active');
        registerForm.classList.remove('active');

        tabIndicator.classList.remove('register');

        clearMessage();
    }

    function showRegister() {
        registerTab.classList.add('active');
        loginTab.classList.remove('active');

        registerForm.classList.add('active');
        loginForm.classList.remove('active');

        tabIndicator.classList.add('register');

        clearMessage();
    }

    loginTab.addEventListener('click', showLogin);
    registerTab.addEventListener('click', showRegister);

    document.getElementById('goRegister')
        .addEventListener('click', showRegister);

    document.getElementById('goLogin')
        .addEventListener('click', showLogin);


    // ==================================
    // MESSAGE
    // ==================================

    function showMessage(message, type = 'error') {
        authMessage.textContent = message;
        authMessage.className = `auth-message show ${type}`;
    }

    function clearMessage() {
        authMessage.textContent = '';
        authMessage.className = 'auth-message';
    }


    // ==================================
    // BUTTON LOADING
    // ==================================

    function setLoading(button, loading, originalText) {
        button.disabled = loading;
        button.textContent = loading
            ? 'Memproses...'
            : originalText;
    }


    // ==================================
    // PASSWORD VISIBILITY
    // ==================================

    document.querySelectorAll('.toggle-password')
        .forEach(button => {

            button.addEventListener('click', () => {
                const input = document.getElementById(
                    button.dataset.target
                );

                if (input.type === 'password') {
                    input.type = 'text';
                    button.textContent = 'Sembunyikan';
                } else {
                    input.type = 'password';
                    button.textContent = 'Lihat';
                }
            });

        });


    // ==================================
    // REGISTER
    // ==================================

    registerFormElement.addEventListener('submit', async (e) => {
        e.preventDefault();

        clearMessage();

        const button = registerFormElement.querySelector(
            '.submit-btn'
        );

        const originalText = 'Buat Akun';

        const formData = {
            nama: document.getElementById('registerName').value.trim(),
            email: document.getElementById('registerEmail').value.trim(),
            password: document.getElementById('registerPassword').value
        };

        setLoading(button, true, originalText);

        try {
            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formData)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || 'Registrasi gagal.');
            }

            showMessage(result.message, 'success');

            registerFormElement.reset();

            document.getElementById('loginEmail').value =
                formData.email;

            document.getElementById('loginPassword').value = '';

            setTimeout(() => {
                showLogin();
                showMessage(
                    'Akun berhasil dibuat. Silakan login.',
                    'success'
                );
            }, 1200);

        } catch (error) {
            showMessage(error.message, 'error');

        } finally {
            setLoading(button, false, originalText);
        }
    });


    // ==================================
    // LOGIN
    // ==================================

    loginFormElement.addEventListener('submit', async (e) => {
        e.preventDefault();

        clearMessage();

        const button = loginFormElement.querySelector(
            '.submit-btn'
        );

        const originalText = 'Masuk Sekarang';

        const formData = {
            email: document.getElementById('loginEmail').value.trim(),
            password: document.getElementById('loginPassword').value
        };

        setLoading(button, true, originalText);

        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formData)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || 'Login gagal.');
            }

            showMessage(result.message, 'success');

            window.location.assign(result.redirect);

        } catch (error) {
            showMessage(error.message, 'error');

        } finally {
            setLoading(button, false, originalText);
        }
    });


    // ==================================
    // CHECK EXISTING SESSION
    // ==================================

    async function checkSession() {
        try {
            const response = await fetch('/api/auth/me');

            if (!response.ok) return;

            const result = await response.json();

            if (result.success) {
                const redirects = {
                    admin: '/admin/dashboard',
                    seller: '/seller/dashboard',
                    buyer: '/shop'
                };

                window.location.replace(
                    redirects[result.user.role] || '/shop'
                );
            }

        } catch (error) {
            console.error('Session check:', error);
        }
    }

    checkSession();

});
