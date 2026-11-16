
require('dotenv').config();

const bcrypt = require('bcrypt');
const db = require('./config/database');

async function createAdmin() {
    try {
        const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

        if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
            throw new Error('Data admin belum lengkap di .env');
        }

        if (ADMIN_PASSWORD.length < 5) {
            throw new Error('Password admin minimal 12 karakter');
        }

        const [existing] = await db.execute(
            'SELECT id FROM users WHERE email = ?',
            [ADMIN_EMAIL]
        );

        if (existing.length > 0) {
            throw new Error('Email admin sudah terdaftar');
        }

        const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 5);

        await db.execute(
            `INSERT INTO users (nama, email, password, role)
             VALUES (?, ?, ?, 'admin')`,
            [ADMIN_NAME, ADMIN_EMAIL, hashedPassword]
        );

        console.log('Akun admin berhasil dibuat!');

    } catch (error) {
        console.error('Gagal:', error.message);
    } finally {
        await db.end();
    }
}

createAdmin();
