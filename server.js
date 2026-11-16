
require('dotenv').config();

const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const path = require('path');
const authRoutes = require('./routes/auth');
const db = require('./config/database');
const { isAuthenticated } = require('./middleware/auth');
const { authorizeRole } = require('./middleware/role');
const adminRoutes = require('./routes/admin');
const app = express();
const shopRoutes = require('./routes/shop');
const cartRoutes = require('./routes/cart');
const orderRoutes = require('./routes/order');
// ==================================
// MIDDLEWARE
// ==================================

app.use(helmet({
    contentSecurityPolicy: false
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, 'public')));

// ==================================
// SESSION
// ==================================

app.use(session({
    name: 'marketplace.sid',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,

    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000
    }
}));

/// AUTH ROUTE
app.use('/api/auth', authRoutes);

app.use('/api/admin', adminRoutes);
app.use('/api/shop', shopRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
// ==================================
// DATABASE TEST
// ==================================

app.get('/api/health', async (req, res) => {
    try {
        await db.query('SELECT 1');

        res.json({
            success: true,
            message: 'Marketplace server dan database terhubung!'
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: 'Koneksi database gagal'
        });
    }
});

// Halaman autentikasi
app.get('/auth', (req, res) => {
    if (req.session.user) {
        const redirects = {
            admin: '/admin/dashboard',
            seller: '/seller/dashboard',
            buyer: '/shop'
        };

        return res.redirect(redirects[req.session.user.role]);
    }

    res.sendFile(
        path.join(__dirname, 'views', 'auth.html')
    );
});

// // Halaman awal sementara
// app.get('/', (req, res) => {
//     res.redirect('/auth');
// });

// Dashboard sementara untuk pengujian
// ==================================
// HALAMAN BUYER
// ==================================

app.get('/', (req, res) => {
    if (req.session.user) {
        const role = req.session.user.role;

        if (role === 'admin') {
            return res.redirect('/admin/dashboard');
        }

        if (role === 'seller') {
            return res.redirect('/seller/dashboard');
        }
    }

    res.sendFile(
        path.join(__dirname, 'views', 'index.html')
    );
});

// Alias halaman Buyer
app.get('/shop', (req, res) => {
    res.redirect('/');
});

app.get('/seller/dashboard', isAuthenticated, authorizeRole('seller'), (req, res) => {
    res.send(`Selamat datang, ${req.session.user.nama}! Dashboard Seller.`);
});

app.get('/admin/dashboard', isAuthenticated, authorizeRole('admin'), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'admin', 'dashboard.html'));
});


app.get('/cart', (req, res) => {

    if (!req.session.user) {
        return res.redirect('/auth');
    }

    if (req.session.user.role !== 'buyer') {
        return res.redirect('/');
    }

    res.sendFile(path.join(__dirname, 'views', 'cart.html'));

});
// ==================================
// HALAMAN CHECKOUT BUYER
// ==================================

app.get('/checkout', (req, res) => {

    if (!req.session.user) {
        return res.redirect('/auth');
    }

    if (req.session.user.role !== 'buyer') {
        return res.redirect('/');
    }

    res.sendFile(
        path.join(__dirname, 'views', 'checkout.html')
    );

});
// ==================================
// SERVER
// ==================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Marketplace berjalan di http://localhost:${PORT}`);
});
