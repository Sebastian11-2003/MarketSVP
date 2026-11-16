
const express = require('express');
const db = require('../config/database');

const router = express.Router();

// ======================================
// TAMBAH PRODUK KE KERANJANG
// ======================================

router.post('/add', async (req, res) => {

    const user = req.session.user;

    if (!user) {
        return res.status(401).json({
            success: false,
            message: 'Silakan login terlebih dahulu.'
        });
    }

    if (user.role !== 'buyer') {
        return res.status(403).json({
            success: false,
            message: 'Hanya pembeli yang dapat berbelanja.'
        });
    }

    const productId = Number(req.body.product_id);

    if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Produk tidak valid.'
        });
    }

    let connection;

    try {

        connection = await db.getConnection();

        await connection.beginTransaction();

        // Periksa produk
        const [products] = await connection.execute(`
            SELECT id, nama_produk, stok
            FROM products
            WHERE id = ?
            AND status = 'active'
            FOR UPDATE
        `, [productId]);

        if (!products.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: 'Produk tidak ditemukan.'
            });
        }

        const product = products[0];

        if (Number(product.stok) <= 0) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: 'Stok produk sudah habis.'
            });
        }

        // Ambil keranjang pembeli
        const [carts] = await connection.execute(`
            SELECT id
            FROM carts
            WHERE user_id = ?
            LIMIT 1
        `, [user.id]);

        let cartId;

        if (carts.length) {
            cartId = carts[0].id;
        } else {
            const [newCart] = await connection.execute(`
                INSERT INTO carts (user_id)
                VALUES (?)
            `, [user.id]);

            cartId = newCart.insertId;
        }

        // Periksa apakah produk sudah ada di keranjang
        const [items] = await connection.execute(`
            SELECT id, quantity
            FROM cart_items
            WHERE cart_id = ?
            AND product_id = ?
            LIMIT 1
        `, [cartId, productId]);

        if (items.length) {

            if (Number(items[0].quantity) >= Number(product.stok)) {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: 'Jumlah produk di keranjang sudah mencapai batas stok.'
                });
            }

            await connection.execute(`
                UPDATE cart_items
                SET quantity = quantity + 1
                WHERE id = ?
            `, [items[0].id]);

        } else {

            await connection.execute(`
                INSERT INTO cart_items (
                    cart_id,
                    product_id,
                    quantity
                )
                VALUES (?, ?, 1)
            `, [cartId, productId]);

        }

        await connection.commit();

        res.json({
            success: true,
            message: `${product.nama_produk} berhasil ditambahkan ke keranjang.`
        });

    } catch (error) {

        if (connection) {
            await connection.rollback();
        }

        console.error('Add to cart error:', error);

        res.status(500).json({
            success: false,
            message: 'Gagal menambahkan produk ke keranjang.'
        });

    } finally {

        if (connection) {
            connection.release();
        }

    }

});

// ======================================
// AMBIL ISI KERANJANG BUYER
// ======================================

router.get('/', async (req, res) => {

    const user = req.session.user;

    if (!user) {
        return res.status(401).json({
            success: false,
            message: 'Silakan login terlebih dahulu.'
        });
    }

    if (user.role !== 'buyer') {
        return res.status(403).json({
            success: false,
            message: 'Hanya buyer yang dapat mengakses keranjang.'
        });
    }

    try {

        const [carts] = await db.execute(`
            SELECT id
            FROM carts
            WHERE user_id = ?
            LIMIT 1
        `, [user.id]);

        if (!carts.length) {
            return res.json({
                success: true,
                data: [],
                total_items: 0
            });
        }

        const [items] = await db.execute(`
            SELECT
                ci.id AS cart_item_id,
                ci.product_id,
                ci.quantity,
                p.nama_produk,
                p.harga,
                p.stok,
                p.status AS product_status,
                s.nama_toko,
                pi.image AS gambar

            FROM cart_items ci

            INNER JOIN products p
                ON p.id = ci.product_id

            INNER JOIN stores s
                ON s.id = p.store_id

            LEFT JOIN product_images pi
                ON pi.product_id = p.id
                AND pi.is_primary = 1

            WHERE ci.cart_id = ?

            ORDER BY ci.created_at DESC
        `, [carts[0].id]);

        res.json({
            success: true,
            data: items,
            total_items: items.reduce(
                (total, item) => total + Number(item.quantity),
                0
            )
        });

    } catch (error) {

        console.error('Get cart error:', error);

        res.status(500).json({
            success: false,
            message: 'Gagal mengambil isi keranjang.'
        });

    }

});

// ======================================
// UPDATE JUMLAH PRODUK
// ======================================

router.patch('/:id', async (req, res) => {

    const user = req.session.user;

    if (!user || user.role !== 'buyer') {
        return res.status(401).json({
            success: false,
            message: 'Akses tidak diizinkan.'
        });
    }

    const itemId = Number(req.params.id);
    const quantity = Number(req.body.quantity);

    if (
        !Number.isInteger(itemId) ||
        itemId <= 0 ||
        !Number.isInteger(quantity) ||
        quantity < 1
    ) {
        return res.status(400).json({
            success: false,
            message: 'Jumlah produk tidak valid.'
        });
    }

    try {

        const [items] = await db.execute(`
            SELECT
                ci.id,
                p.stok,
                p.status

            FROM cart_items ci

            INNER JOIN carts c
                ON c.id = ci.cart_id

            INNER JOIN products p
                ON p.id = ci.product_id

            WHERE ci.id = ?
            AND c.user_id = ?
            LIMIT 1
        `, [itemId, user.id]);

        if (!items.length) {
            return res.status(404).json({
                success: false,
                message: 'Produk tidak ditemukan.'
            });
        }

        if (items[0].status !== 'active') {
            return res.status(400).json({
                success: false,
                message: 'Produk tidak tersedia.'
            });
        }

        if (quantity > Number(items[0].stok)) {
            return res.status(400).json({
                success: false,
                message: 'Jumlah melebihi stok.'
            });
        }

        await db.execute(`
            UPDATE cart_items
            SET quantity = ?
            WHERE id = ?
        `, [quantity, itemId]);

        res.json({
            success: true,
            message: 'Jumlah berhasil diperbarui.'
        });

    } catch (error) {

        console.error('Update cart error:', error);

        res.status(500).json({
            success: false,
            message: 'Gagal memperbarui jumlah.'
        });

    }

});


// ======================================
// HAPUS PRODUK DARI KERANJANG
// ======================================

router.delete('/:id', async (req, res) => {

    const user = req.session.user;

    if (!user || user.role !== 'buyer') {
        return res.status(401).json({
            success: false,
            message: 'Akses tidak diizinkan.'
        });
    }

    const itemId = Number(req.params.id);

    if (!Number.isInteger(itemId) || itemId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'ID produk tidak valid.'
        });
    }

    try {

        const [result] = await db.execute(`
            DELETE ci
            FROM cart_items ci

            INNER JOIN carts c
                ON c.id = ci.cart_id

            WHERE ci.id = ?
            AND c.user_id = ?
        `, [itemId, user.id]);

        if (!result.affectedRows) {
            return res.status(404).json({
                success: false,
                message: 'Produk tidak ditemukan.'
            });
        }

        res.json({
            success: true,
            message: 'Produk berhasil dihapus.'
        });

    } catch (error) {

        console.error('Delete cart error:', error);

        res.status(500).json({
            success: false,
            message: 'Gagal menghapus produk.'
        });

    }

});


module.exports = router;
