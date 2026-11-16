
const express = require('express');
const db = require('../config/database');
const { isAuthenticated } = require('../middleware/auth');
const { authorizeRole } = require('../middleware/role');

const fs = require('fs');
const path = require('path');
const multer = require('multer');

const router = express.Router();

// Semua route admin wajib login dan memiliki role admin
router.use(isAuthenticated, authorizeRole('admin'));

const fail = (res, code, message) =>
    res.status(code).json({ success: false, message });

const slugify = (t) =>
    t.toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 100) || 'item';

const uniq = () => Date.now().toString(36).slice(-5);

// ======================================
// UPLOAD FOTO PRODUK
// ======================================

const uploadDir = path.join(
    __dirname,
    '../public/images/uploads/products'
);

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },

    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();

        cb(
            null,
            `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`
        );
    }
});

const upload = multer({
    storage,

    limits: {
        fileSize: 5 * 1024 * 1024
    },

    fileFilter: (req, file, cb) => {
        const allowed = [
            'image/jpeg',
            'image/png',
            'image/webp'
        ];

        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Foto harus berformat JPG, PNG, atau WEBP.'));
        }
    }
});

// Menangani error upload agar respons tetap berupa JSON
function uploadProductImage(req, res, next) {
    upload.single('image')(req, res, (err) => {
        if (!err) return next();

        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return fail(res, 400, 'Ukuran foto maksimal 5 MB.');
            }

            return fail(res, 400, 'Terjadi kesalahan saat mengunggah foto.');
        }

        return fail(
            res,
            400,
            err.message || 'Foto gagal diunggah.'
        );
    });
}

// Membersihkan file foto jika penyimpanan database gagal
function removeUploadedFile(file) {
    if (!file) return;

    try {
        if (fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
        }
    } catch (err) {
        console.error('Gagal menghapus file foto:', err);
    }
}

// ======================================
// TOKO ADMIN
// ======================================

async function getStoreId(user) {
    const [rows] = await db.execute(
        'SELECT id FROM stores WHERE user_id = ?',
        [user.id]
    );

    if (rows.length) {
        return rows[0].id;
    }

    const [r] = await db.execute(
        'INSERT INTO stores (user_id, nama_toko, slug) VALUES (?, ?, ?)',
        [
            user.id,
            'Market SVP',
            `market-svp-${uniq()}`
        ]
    );

    return r.insertId;
}

// ======================================
// DASHBOARD ADMIN
// ======================================

router.get('/dashboard', async (req, res) => {
    try {
        const [users] = await db.query(
            'SELECT COUNT(*) AS total FROM users'
        );

        const [products] = await db.query(
            'SELECT COUNT(*) AS total FROM products'
        );

        const [stores] = await db.query(
            'SELECT COUNT(*) AS total FROM stores'
        );

        const [orders] = await db.query(
            'SELECT COUNT(*) AS total FROM orders'
        );

        res.json({
            success: true,
            admin: req.session.user,
            statistics: {
                users: users[0].total,
                products: products[0].total,
                stores: stores[0].total,
                orders: orders[0].total
            }
        });
    } catch (error) {
        console.error('Dashboard Admin Error:', error);
        fail(res, 500, 'Gagal mengambil statistik dashboard.');
    }
});

// ======================================
// KATEGORI
// ======================================

const CATEGORY_SQL = `
    SELECT
        c.id,
        c.nama_kategori,
        c.status,
        COUNT(p.id) AS total_produk
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id
    GROUP BY c.id
    ORDER BY c.id
`;

router.get('/categories', async (req, res) => {
    try {
        let [rows] = await db.query(CATEGORY_SQL);

        if (!rows.length) {
            await db.execute(
                'INSERT INTO categories (nama_kategori, slug) VALUES (?, ?)',
                ['Umum', 'umum']
            );

            [rows] = await db.query(CATEGORY_SQL);
        }

        res.json({
            success: true,
            data: rows
        });
    } catch (e) {
        console.error(e);
        fail(res, 500, 'Gagal mengambil kategori.');
    }
});

router.post('/categories', async (req, res) => {
    const nama = (req.body.nama_kategori || '').trim();

    if (nama.length < 2 || nama.length > 100) {
        return fail(
            res,
            400,
            'Nama kategori harus 2–100 karakter.'
        );
    }

    try {
        await db.execute(
            'INSERT INTO categories (nama_kategori, slug) VALUES (?, ?)',
            [
                nama,
                `${slugify(nama)}-${uniq()}`
            ]
        );

        res.status(201).json({
            success: true,
            message: 'Kategori ditambahkan.'
        });
    } catch (e) {
        console.error(e);
        fail(res, 500, 'Gagal menambah kategori.');
    }
});

// ======================================
// PRODUK
// ======================================

function parseProduct(b) {
    const nama = (b.nama_produk || '').trim();
    const harga = Number(b.harga);
    const stok = Number(b.stok);
    const cat = Number(b.category_id);

    if (nama.length < 2 || nama.length > 200) {
        return {
            error: 'Nama produk harus 2–200 karakter.'
        };
    }

    if (
        !Number.isFinite(harga) ||
        harga <= 0 ||
        harga > 9999999999999
    ) {
        return {
            error: 'Harga harus lebih dari 0.'
        };
    }

    if (!Number.isInteger(stok) || stok < 0) {
        return {
            error: 'Stok harus bilangan bulat 0 atau lebih.'
        };
    }

    if (!Number.isInteger(cat) || cat < 1) {
        return {
            error: 'Pilih kategori.'
        };
    }

    return {
        nama,
        harga,
        stok,
        cat,
        deskripsi: (b.deskripsi || '').trim() || null
    };
}

// GET semua produk admin beserta foto utama
router.get('/products', async (req, res) => {
    try {
        const storeId = await getStoreId(req.session.user);

        const [rows] = await db.query(
            `
            SELECT
                p.id,
                p.nama_produk,
                p.deskripsi,
                p.harga,
                p.stok,
                p.status,
                p.category_id,
                c.nama_kategori,
                (
                    SELECT pi.image
                    FROM product_images pi
                    WHERE pi.product_id = p.id
                    ORDER BY pi.is_primary DESC, pi.id ASC
                    LIMIT 1
                ) AS gambar
            FROM products p
            JOIN categories c ON c.id = p.category_id
            WHERE p.store_id = ?
            ORDER BY p.id DESC
            `,
            [storeId]
        );

        res.json({
            success: true,
            data: rows
        });
    } catch (e) {
        console.error(e);
        fail(res, 500, 'Gagal mengambil produk.');
    }
});

// TAMBAH PRODUK
router.post('/products', uploadProductImage, async (req, res) => {
    const p = parseProduct(req.body);

    if (p.error) {
        removeUploadedFile(req.file);
        return fail(res, 400, p.error);
    }

    try {
        const storeId = await getStoreId(req.session.user);

        const [result] = await db.execute(
            `
            INSERT INTO products
            (
                store_id,
                category_id,
                nama_produk,
                slug,
                deskripsi,
                harga,
                stok
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            `,
            [
                storeId,
                p.cat,
                p.nama,
                `${slugify(p.nama)}-${uniq()}`,
                p.deskripsi,
                p.harga,
                p.stok
            ]
        );

        // Simpan foto ke tabel product_images
        if (req.file) {
            const imagePath =
                `images/uploads/products/${req.file.filename}`;

            await db.execute(
                `
                INSERT INTO product_images
                (product_id, image, is_primary)
                VALUES (?, ?, 1)
                `,
                [
                    result.insertId,
                    imagePath
                ]
            );
        }

        res.status(201).json({
            success: true,
            message: 'Produk berhasil ditambahkan.'
        });
    } catch (e) {
        removeUploadedFile(req.file);

        if (e.code === 'ER_NO_REFERENCED_ROW_2') {
            return fail(res, 400, 'Kategori tidak ditemukan.');
        }

        console.error(e);
        fail(res, 500, 'Gagal menambah produk.');
    }
});

// EDIT PRODUK
router.put('/products/:id', uploadProductImage, async (req, res) => {
    const p = parseProduct(req.body);

    if (p.error) {
        removeUploadedFile(req.file);
        return fail(res, 400, p.error);
    }

    try {
        const storeId = await getStoreId(req.session.user);

        const [r] = await db.execute(
            `
            UPDATE products
            SET
                category_id = ?,
                nama_produk = ?,
                deskripsi = ?,
                harga = ?,
                stok = ?
            WHERE id = ? AND store_id = ?
            `,
            [
                p.cat,
                p.nama,
                p.deskripsi,
                p.harga,
                p.stok,
                req.params.id,
                storeId
            ]
        );

        if (!r.affectedRows) {
            removeUploadedFile(req.file);
            return fail(res, 404, 'Produk tidak ditemukan.');
        }

        // Jika admin memilih foto baru, jadikan foto tersebut foto utama
        if (req.file) {
            const imagePath =
                `images/uploads/products/${req.file.filename}`;

            await db.execute(
                `
                UPDATE product_images
                SET is_primary = 0
                WHERE product_id = ?
                `,
                [req.params.id]
            );

            await db.execute(
                `
                INSERT INTO product_images
                (product_id, image, is_primary)
                VALUES (?, ?, 1)
                `,
                [
                    req.params.id,
                    imagePath
                ]
            );
        }

        res.json({
            success: true,
            message: 'Produk berhasil diperbarui.'
        });
    } catch (e) {
        removeUploadedFile(req.file);

        if (e.code === 'ER_NO_REFERENCED_ROW_2') {
            return fail(res, 400, 'Kategori tidak ditemukan.');
        }

        console.error(e);
        fail(res, 500, 'Gagal memperbarui produk.');
    }
});

// ======================================
// STATUS PRODUK
// ======================================

router.patch('/products/:id/status', async (req, res) => {
    const { status } = req.body;

    if (!['active', 'inactive'].includes(status)) {
        return fail(res, 400, 'Status tidak valid.');
    }

    try {
        const storeId = await getStoreId(req.session.user);

        const [r] = await db.execute(
            `
            UPDATE products
            SET status = ?
            WHERE id = ? AND store_id = ?
            `,
            [
                status,
                req.params.id,
                storeId
            ]
        );

        if (!r.affectedRows) {
            return fail(res, 404, 'Produk tidak ditemukan.');
        }

        res.json({
            success: true,
            message: status === 'active'
                ? 'Produk diaktifkan.'
                : 'Produk dinonaktifkan.'
        });
    } catch (e) {
        console.error(e);
        fail(res, 500, 'Gagal mengubah status.');
    }
});

module.exports = router;
