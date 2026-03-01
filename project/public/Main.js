class App {
    constructor() {
        this.authButton = document.getElementById('authButton');
        this.userApplicationsDiv = document.getElementById('userApplications');
        this.applicationsList = document.getElementById('applicationsList');
        this.debugInfo = document.getElementById('debugInfo');

        if (!this.authButton) {
            console.error('Кнопка не найдена!');
            return;
        }

        this.init();
        this.checkAuth();
    }

    init() {
        this.authButton.addEventListener('click', () => this.handleAuthClick());
    }

    async checkAuth() {
        try {
            const response = await fetch('/api/check-auth');
            const data = await response.json();

            if (data.authenticated) {
                this.currentUser = data.user;
                this.updateUIForAuth();
                console.log(`Пользователь ${data.user.email} авторизован`);
                this.loadUserApplications();
            } else {
                this.currentUser = null;
                this.updateUIForGuest();
                console.log('Гость');
            }
        } catch (error) {
            console.error('Ошибка проверки:', error);
        }
    }

    updateUIForAuth() {
        this.authButton.textContent = 'Выйти';
        this.authButton.style.backgroundColor = '#f56565';
        if (this.userApplicationsDiv) {
            this.userApplicationsDiv.style.display = 'block';
        }
    }

    updateUIForGuest() {
        this.authButton.textContent = 'Отследить заявку';
        this.authButton.style.backgroundColor = '';
        if (this.userApplicationsDiv) {
            this.userApplicationsDiv.style.display = 'none';
        }
    }

    handleAuthClick() {
        if (this.currentUser) {
            this.logout();
        } else {
            window.location.href = '/auth';
        }
    }

    async logout() {
        try {
            await fetch('/api/logout', { method: 'POST' });
            this.currentUser = null;
            this.updateUIForGuest();
            console.log('Вы вышли из аккаунта');
        } catch (error) {
            console.error('Ошибка при выходе:', error);
        }
    }

    async loadUserApplications() {
        if (!this.applicationsList) return;
        this.applicationsList.innerHTML = 'Загрузка...';
        if (this.debugInfo) this.debugInfo.innerHTML = '';

        try {
            const response = await fetch('/api/my-applications');
            const data = await response.json();

            if (this.debugInfo) {
                this.debugInfo.innerHTML = `<pre>Ответ сервера:\n${JSON.stringify(data, null, 2)}</pre>`;
            }

            if (data.success) {
                const apps = data.applications;
                if (apps.length === 0) {
                    this.applicationsList.innerHTML = '<p>У вас пока нет заявок.</p>';
                } else {
                    let html = '';
                    apps.forEach((app) => {
                        const getVal = (key) => {
                            return app[key] && app[key].toString().trim() !== '' ? app[key] : '—';
                        };

                        html += `<div style="border: 1px solid #ddd; border-radius: 8px; padding: 15px; margin-bottom: 15px;">`;
                        html += `<p><strong>Дата:</strong> ${getVal('Отметка времени')}</p>`;
                        html += `<p><strong>ФИО:</strong> ${getVal('ФИО')}</p>`;
                        html += `<p><strong>Email:</strong> ${getVal('Адрес электронной почты')}</p>`;
                        html += `<p><strong>Тип населенного пункта:</strong> ${getVal('Выберите тип населенного пункта')}</p>`;
                        html += `<p><strong>Название населенного пункта:</strong> ${getVal('Название населенного пункта')}</p>`;
                        html += `<p><strong>Проблема:</strong> ${getVal('Опишите вашу проблему')}</p>`;
                        html += `<p><strong>Статус заявки:</strong> ${getVal('Статус заявки')}</p>`;

                        const photoField = 'Прикрепите фото/видео с изображением проблем';
                        if (app[photoField] && app[photoField].toString().trim() !== '') {
                            const photoUrl = app[photoField];
                            const isImage = photoUrl.match(/\.(jpeg|jpg|gif|png|webp|bmp)$/i) || photoUrl.includes('drive.google.com/uc');
                            if (isImage) {
                                html += `
                                    <p><strong>Фото/видео:</strong><br>
                                    <img src="${photoUrl}" style="max-width: 300px; max-height: 200px; object-fit: cover; border-radius: 5px; margin-top: 5px;" />
                                    <br><a href="${photoUrl}" target="_blank">открыть оригинал</a>
                                    </p>
                                `;
                            } else {
                                html += `<p><strong>Фото/видео:</strong> <a href="${photoUrl}" target="_blank">ссылка</a></p>`;
                            }
                        }
                        html += `</div>`;
                    });
                    this.applicationsList.innerHTML = html;
                }
            } else {
                this.applicationsList.innerHTML = `<p style="color:red">Ошибка: ${data.error}</p>`;
            }
        } catch (error) {
            this.applicationsList.innerHTML = `<p style="color:red">Ошибка загрузки: ${error.message}</p>`;
        }
    }
}
document.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
})