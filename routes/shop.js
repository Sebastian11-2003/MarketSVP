const express = require('express');
const db = require('../config/database');

const router = express.Router();

// ======================================
// KATEGORI
// ======================================

router.get('/categories', async (req, res) => {
    try {
        const [categories] = await db.execute(`
            SELECT
                c.id,
                c.nama_kategori,
                COUNT(p.id) AS total_produk
            FROM categories c
            LEFT JOIN products p
                ON p.category_id = c.id
                AND p.status = 'active'
                AND p.stok > 0
            WHERE c.status = 'active'
            GROUP BY c.id, c.nama_kategori
            ORDER BY c.nama_kategori ASC
        `);

        res.json({
            success: true,
            data: categories
        });

    } catch (error) {
        console.error('Shop categories error:', error);

        res.status(500).json({
            success: false,
            message: 'Gagal mengambil kategori.'
        });
    }
});

// ======================================
// DAFTAR PRODUK
// ======================================

router.get('/products', async (req, res) => {
    try {
        const {
            search = '',
            category = ''
        } = req.query;

        let sql = `
            SELECT
                p.id,
                p.nama_produk,
                p.deskripsi,
                p.harga,
                p.stok,
                p.category_id,
                c.nama_kategori,
                s.nama_toko,
                (
                    SELECT pi.image
                    FROM product_images pi
                    WHERE pi.product_id = p.id
                    AND pi.is_primary = 1
                    LIMIT 1
                ) AS gambar
            FROM products p
            INNER JOIN categories c
                ON c.id = p.category_id
            INNER JOIN stores s
                ON s.id = p.store_id
            WHERE
                p.status = 'active'
                AND c.status = 'active'
                AND p.stok > 0
        `;

        const params = [];

        if (search.trim()) {
            sql += ` AND (
                p.nama_produk LIKE ?
                OR p.deskripsi LIKE ?
                OR c.nama_kategori LIKE ?
            )`;

            const keyword = `%${search.trim()}%`;

            params.push(keyword, keyword, keyword);
        }

        if (category && Number.isInteger(Number(category))) {
            sql += ` AND p.category_id = ?`;
            params.push(Number(category));
        }

        sql += ` ORDER BY p.id DESC`;

        const [products] = await db.execute(sql, params);

        res.json({
            success: true,
            total: products.length,
            data: products
        });

    } catch (error) {
        console.error('Shop products error:', error);

        res.status(500).json({
            success: false,
            message: 'Gagal mengambil produk.'
        });
    }
});

// ======================================
// DETAIL PRODUK
// ======================================

router.get('/products/:id', async (req, res) => {
    try {
        const [products] = await db.execute(`
            SELECT
                p.id,
                p.nama_produk,
                p.deskripsi,
                p.harga,
                p.stok,
                p.category_id,
                c.nama_kategori,
                s.nama_toko,
                (
                    SELECT pi.image
                    FROM product_images pi
                    WHERE pi.product_id = p.id
                    AND pi.is_primary = 1
                    LIMIT 1
                ) AS gambar
            FROM products p
            INNER JOIN categories c
                ON c.id = p.category_id
            INNER JOIN stores s
                ON s.id = p.store_id
            WHERE
                p.id = ?
                AND p.status = 'active'
                AND c.status = 'active'
            LIMIT 1
        `, [req.params.id]);

        if (!products.length) {
            return res.status(404).json({
                success: false,
                message: 'Produk tidak ditemukan.'
            });
        }

        res.json({
            success: true,
            data: products[0]
        });

    } catch (error) {
        console.error('Shop product detail error:', error);

        res.status(500).json({
            success: false,
            message: 'Gagal mengambil detail produk.'
        });
    }
});

module.exports = router;
