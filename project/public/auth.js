class Auth {
    constructor() {
        this.messageBox = document.getElementById('messageBox');
        this.email = document.getElementById('email');
        this.password = document.getElementById('password');

        this.maxAttempts = 5;       
        this.attemptDelay = 2000;      

        this.init();
    }

    init() {
        document.getElementById('loginBtn')?.addEventListener('click', () => this.loginWithRetry());
        document.getElementById('registerBtn')?.addEventListener('click', () => this.registerWithRetry());
        this.checkAuth();
    }

    showMessage(text, type = 'info') {
        if (!this.messageBox) return;
        this.messageBox.innerHTML = `<div class="message ${type}">${text}</div>`;
        if (type === 'success') {
            setTimeout(() => this.messageBox.innerHTML = '', 2000);
        }
    }
    async registerWithRetry(attempt = 1) {
        const email = this.email.value.trim();
        const password = this.password.value.trim();

        if (!email || !password) {
            this.showMessage('Заполните все поля', 'error');
            return;
        }
        if (password.length < 6) {
            this.showMessage('Пароль должен быть минимум 6 символов', 'error');
            return;
        }

        this.showMessage('Регистрация...', 'info');

        try {
            const response = await fetch('/api/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            if (!response.ok) {
                throw new Error(`HTTP ошибка ${response.status}`);
            }

            const data = await response.json();
            console.log('Ответ:', data);

            if (data.success) {
                this.showMessage('Регистрация успешна!', 'success');
                this.email.value = '';
                this.password.value = '';
            } else {
                this.showMessage(`${data.error}`, 'error');
            }
        } catch (error) {
            console.error(`Ошибка (попытка ${attempt}):`, error.message);
            if (attempt < this.maxAttempts) {
                this.showMessage('Ошибка соединения. Повтор...', 'error');
                setTimeout(() => this.registerWithRetry(attempt + 1), this.attemptDelay);
            } else {
                this.showMessage('Не удалось связаться с сервером после нескольких попыток', 'error');
            }
        }
    }

    async loginWithRetry(attempt = 1) {
        const email = this.email.value.trim();
        const password = this.password.value.trim();

        if (!email || !password) {
            this.showMessage('Введите email и пароль', 'error');
            return;
        }

        this.showMessage('Вход...', 'info');

        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            if (!response.ok) {
                throw new Error(`HTTP ошибка ${response.status}`);
            }

            const data = await response.json();
            console.log('Ответ:', data);

            if (data.success) {
                this.showMessage('Вход выполнен!', 'success');
                setTimeout(() => window.location.href = '/', 1500);
            } else {
                this.showMessage(`${data.error}`, 'error');
            }
        } catch (error) {
            console.error(`Ошибка (попытка ${attempt}):`, error.message);
            if (attempt < this.maxAttempts) {
                this.showMessage('Ошибка соединения. Повтор...', 'error');
                setTimeout(() => this.loginWithRetry(attempt + 1), this.attemptDelay);
            } else {
                this.showMessage('Не удалось связаться с сервером после нескольких попыток', 'error');
            }
        }
    }

    async checkAuth() {
        try {
            const response = await fetch('/api/check-auth');
            const data = await response.json();
            if (data.authenticated) {
                this.showMessage(`С возвращением, ${data.user.email}!`, 'success');
                setTimeout(() => window.location.href = '/', 1500);
            }
        } catch (error) {
            console.log('Ошибка проверки:', error);
        }
    }
}

document.addEventListener('DOMContentLoaded', () => new Auth());