const express = require('express');
const path = require('path');
const session = require('express-session');
const { google } = require('googleapis');
const bcrypt = require('bcrypt');
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
    secret: 'secret-key-123',
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

const SPREADSHEET_ID = '1lUiRqr0fLlwAGeAxFarbasemBBaInuYbBibyra6DHVU';
const CREDENTIALS_PATH = path.join(__dirname, 'google-credentials.json');

const auth = new google.auth.GoogleAuth({
    keyFile: CREDENTIALS_PATH,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});

const sheets = google.sheets({ version: 'v4', auth });

const SHEET_USERS = 'Пользователи';
const SHEET_APPLICATIONS = 'Обращения';

async function getSheetRows(sheetName) {
    try {
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId: SPREADSHEET_ID,
            range: sheetName,
        });
        return response.data.values || [];
    } catch (error) {
        console.error(`Ошибка чтения листа ${sheetName}:`, error.message);
        return null;
    }
}

async function appendSheetRow(sheetName, rowData) {
    try {
        await sheets.spreadsheets.values.append({
            spreadsheetId: SPREADSHEET_ID,
            range: sheetName,
            valueInputOption: 'USER_ENTERED',
            resource: { values: [rowData] },
        });
        return true;
    } catch (error) {
        return false;
    }
}

function convertDriveLinkToDirect(url) {
    if (!url || typeof url !== 'string') return url;
    const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
        return `https://drive.google.com/uc?export=view&id=${match[1]}`;
    }
    return url;
}

let usersCache = [];

async function loadUsersFromSheet() {
    const rows = await getSheetRows(SHEET_USERS);
    if (!rows || rows.length < 2) return;

    const headers = rows[0];
    const idIdx = headers.indexOf('ID');
    const emailIdx = headers.indexOf('Email');
    const passIdx = headers.indexOf('Пароль');
    const dateIdx = headers.indexOf('Дата');

    usersCache = rows.slice(1).map(row => ({
        id: row[idIdx] ? parseInt(row[idIdx]) : null,
        email: row[emailIdx] || '',
        password: row[passIdx] || '',
        createdAt: row[dateIdx] || ''
    })).filter(u => u.id !== null && u.email);
    console.log(`Загружено ${usersCache.length} пользователей`);
}

loadUsersFromSheet();


app.post('/api/register', async (req, res) => {
    const { email, password } = req.body;
    console.log('Регистрация', email);

    const existing = usersCache.find(u => u.email === email);
    if (existing) {
        return res.json({ success: false, error: 'Пользователь с таким email уже существует' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newId = usersCache.length > 0 ? Math.max(...usersCache.map(u => u.id)) + 1 : 1;
    const now = new Date().toLocaleString('ru-RU');
    const rowData = [newId, email, email, hashedPassword, now];

    const appended = await appendSheetRow(SHEET_USERS, rowData);
    if (!appended) {
        return res.json({ success: false, error: 'Ошибка записи в таблицу' });
    }

    const newUser = { id: newId, email, password: hashedPassword, createdAt: now };
    usersCache.push(newUser);

    res.json({
        success: true,
        message: 'Регистрация успешна',
        user: { id: newId, email }
    });
});


app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    console.log('🔑 Вход', email);

    const user = usersCache.find(u => u.email === email);
    if (!user) {
        return res.json({ success: false, error: 'Пользователь не найден' });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
        return res.json({ success: false, error: 'Неверный пароль' });
    }

    req.session.userId = user.id;
    req.session.email = user.email;

    res.json({
        success: true,
        user: { id: user.id, email: user.email }
    });
});

app.get('/api/check-auth', (req, res) => {
    if (req.session.userId) {
        res.json({
            authenticated: true,
            user: { email: req.session.email }
        });
    } else {
        res.json({ authenticated: false });
    }
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});
app.get('/api/my-applications', async (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({ success: false, error: 'Требуется авторизация' });
    }

    try {
        const rows = await getSheetRows(SHEET_APPLICATIONS);
        if (!rows || rows.length === 0) {
            return res.json({ success: true, applications: [] });
        }

        const headers = rows[0].map(h => h ? h.trim() : '');
        const expectedHeaders = {
            time: 'Отметка времени',
            fio: 'ФИО',
            about: 'О себе',
            email: 'Адрес электронной почты',
            type: 'Выберите тип населенного пункта',
            city: 'Название населенного пункта',
            problem: 'Опишите вашу проблему',
            photo: 'Прикрепите фото/видео с изображением проблем',
            status: 'Статус заявки'
        };
        const indices = {};
        for (let [key, name] of Object.entries(expectedHeaders)) {
            indices[key] = headers.indexOf(name);
        }

        if (indices.email === -1) {
            return res.status(500).json({ success: false, error: 'Не найден столбец с email' });
        }

        const userEmail = req.session.email.trim().toLowerCase();
        const applications = [];

        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            const rowEmail = row[indices.email] ? row[indices.email].toString().trim().toLowerCase() : '';
            if (rowEmail === userEmail) {
                const app = {};
                for (let [key, idx] of Object.entries(indices)) {
                    if (idx !== -1 && idx < row.length) {
                        let value = row[idx] !== undefined ? row[idx].toString() : '';
                        if (key === 'photo') {
                            value = convertDriveLinkToDirect(value);
                        }
                        app[expectedHeaders[key]] = value;
                    } else {
                        app[expectedHeaders[key]] = '';
                    }
                }
                if (!app['Статус заявки'] || app['Статус заявки'].trim() === '') {
                    app['Статус заявки'] = 'В обработке';
                }
                applications.push(app);
            }
        }
        res.json({ success: true, applications });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/auth', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'auth.html'));
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`\nСервер запущен: http://localhost:${PORT}`);
    console.log(`Авторизация: http://localhost:${PORT}/auth`);
});