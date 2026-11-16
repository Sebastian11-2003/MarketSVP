
const express = require('express');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');
const db = require('../config/database');

const router = express.Router();

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Terlalu banyak percobaan. Silakan coba lagi nanti.'
    }
});

// ======================================
// REGISTER BUYER
// ======================================

router.post('/register', authLimiter, async (req, res) => {
    const { nama, email, password } = req.body;

    if (!nama || !email || !password) {
        return res.status(400).json({
            success: false,
            message: 'Semua kolom wajib diisi.'
        });
    }

    const cleanName = nama.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 3 || cleanName.length > 100) {
        return res.status(400).json({
            success: false,
            message: 'Nama harus terdiri dari 3–100 karakter.'
        });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({
            success: false,
            message: 'Format email tidak valid.'
        });
    }

    if (password.length < 8 || password.length > 72) {
        return res.status(400).json({
            success: false,
            message: 'Password harus 8–72 karakter.'
        });
    }

    try {
        const [existing] = await db.execute(
            'SELECT id FROM users WHERE email = ?',
            [cleanEmail]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: 'Email sudah terdaftar.'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const connection = await db.getConnection();

        try {
            await connection.beginTransaction();

            const [result] = await connection.execute(
                `INSERT INTO users (nama, email, password, role)
                 VALUES (?, ?, ?, 'buyer')`,
                [cleanName, cleanEmail, hashedPassword]
            );

            await connection.execute(
                'INSERT INTO carts (user_id) VALUES (?)',
                [result.insertId]
            );

            await connection.commit();

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }

        return res.status(201).json({
            success: true,
            message: 'Registrasi berhasil! Silakan login.'
        });

    } catch (error) {
        console.error('Register error:', error);

        return res.status(500).json({
            success: false,
            message: 'Terjadi kesalahan pada server.'
        });
    }
});

// ======================================
// LOGIN
// ======================================

router.post('/login', authLimiter, async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            success: false,
            message: 'Email dan password wajib diisi.'
        });
    }

    try {
        const cleanEmail = email.trim().toLowerCase();

        const [users] = await db.execute(
            `SELECT id, nama, email, password, role, status
             FROM users
             WHERE email = ?
             LIMIT 1`,
            [cleanEmail]
        );

        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Email atau password salah.'
            });
        }

        const user = users[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: 'Email atau password salah.'
            });
        }

        if (user.status !== 'active') {
            return res.status(403).json({
                success: false,
                message: 'Akun kamu sedang dinonaktifkan.'
            });
        }

        req.session.regenerate((error) => {
            if (error) {
                console.error(error);

                return res.status(500).json({
                    success: false,
                    message: 'Gagal membuat session.'
                });
            }

            req.session.user = {
                id: user.id,
                nama: user.nama,
                email: user.email,
                role: user.role
            };

            req.session.save((saveError) => {
                if (saveError) {
                    console.error(saveError);

                    return res.status(500).json({
                        success: false,
                        message: 'Gagal menyimpan session.'
                    });
                }

                const redirects = {
                    admin: '/admin/dashboard',
                    seller: '/seller/dashboard',
                    buyer: '/'
                };

                return res.json({
                    success: true,
                    message: 'Login berhasil!',
                    user: {
                        nama: user.nama,
                        email: user.email,
                        role: user.role
                    },
                    redirect: redirects[user.role]
                });
            });
        });

    } catch (error) {
        console.error('Login error:', error);

        return res.status(500).json({
            success: false,
            message: 'Terjadi kesalahan pada server.'
        });
    }
});

// ======================================
// LOGOUT
// ======================================

router.post('/logout', (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: 'Gagal logout.'
            });
        }

        res.clearCookie('marketplace.sid');

        return res.json({
            success: true,
            message: 'Logout berhasil.',
            redirect: '/auth'
        });
    });
});

// ======================================
// CHECK SESSION
// ======================================

router.get('/me', (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            success: false,
            message: 'Belum login.'
        });
    }

    return res.json({
        success: true,
        user: req.session.user
    });
});

module.exports = router;
