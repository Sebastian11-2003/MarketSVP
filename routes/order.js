
const express = require('express');
const crypto = require('crypto');
const db = require('../config/database');

const router = express.Router();

// ======================================
// MIDDLEWARE BUYER
// ======================================

function buyerOnly(req, res, next) {

    if (!req.session.user) {
        return res.status(401).json({
            success: false,
            message: 'Silakan login terlebih dahulu.'
        });
    }

    if (req.session.user.role !== 'buyer') {
        return res.status(403).json({
            success: false,
            message: 'Akses hanya untuk buyer.'
        });
    }

    next();
}

router.use(buyerOnly);

// ======================================
// HELPER ID CART
// ======================================

function parseItemIds(value) {

    if (!value) return [];

    const ids = String(value)
        .split(',')
        .map(Number);

    if (
        !ids.length ||
        ids.some(id => !Number.isInteger(id) || id <= 0)
    ) {
        return [];
    }

    return [...new Set(ids)];
}

// ======================================
// DATA CHECKOUT
// ======================================

router.get('/checkout-data', async (req, res) => {

    try {

        const ids = parseItemIds(req.query.items);

        if (!ids.length) {
            return res.status(400).json({
                success: false,
                message: 'Tidak ada produk yang dipilih.'
            });
        }

        const placeholders = ids.map(() => '?').join(',');

        const [items] = await db.execute(`
            SELECT
                ci.id AS cart_item_id,
                ci.product_id,
                ci.quantity,

                p.nama_produk,
                p.harga,
                p.stok,
                p.berat,
                p.status AS product_status,

                s.id AS store_id,
                s.nama_toko,

                pi.image AS gambar

            FROM cart_items ci

            INNER JOIN carts c
                ON c.id = ci.cart_id

            INNER JOIN products p
                ON p.id = ci.product_id

            INNER JOIN stores s
                ON s.id = p.store_id

            LEFT JOIN product_images pi
                ON pi.product_id = p.id
                AND pi.is_primary = 1

            WHERE c.user_id = ?
            AND ci.id IN (${placeholders})

            ORDER BY s.id, ci.created_at DESC
        `, [req.session.user.id, ...ids]);

        if (items.length !== ids.length) {
            return res.status(400).json({
                success: false,
                message: 'Sebagian produk tidak ditemukan di keranjang.'
            });
        }

        const [addresses] = await db.execute(`
            SELECT *
            FROM addresses
            WHERE user_id = ?
            ORDER BY is_default DESC, id DESC
        `, [req.session.user.id]);

        res.json({
            success: true,
            items,
            addresses
        });

    } catch (error) {

        console.error('Checkout data error:', error);

        res.status(500).json({
            success: false,
            message: 'Gagal mengambil data checkout.'
        });

    }

});

// ======================================
// TAMBAH ALAMAT
// ======================================

router.post('/addresses', async (req, res) => {

    const {
        nama_penerima,
        nomor_hp,
        provinsi,
        kota,
        kecamatan,
        kode_pos,
        alamat_lengkap
    } = req.body;

    if (
        !nama_penerima?.trim() ||
        !nomor_hp?.trim() ||
        !provinsi?.trim() ||
        !kota?.trim() ||
        !alamat_lengkap?.trim()
    ) {
        return res.status(400).json({
            success: false,
            message: 'Lengkapi data alamat terlebih dahulu.'
        });
    }

    try {

        const [existing] = await db.execute(`
            SELECT id
            FROM addresses
            WHERE user_id = ?
            LIMIT 1
        `, [req.session.user.id]);

        const isDefault = existing.length === 0 ? 1 : 0;

        const [result] = await db.execute(`
            INSERT INTO addresses (
                user_id,
                nama_penerima,
                nomor_hp,
                provinsi,
                kota,
                kecamatan,
                kode_pos,
                alamat_lengkap,
                is_default
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            req.session.user.id,
            nama_penerima.trim(),
            nomor_hp.trim(),
            provinsi.trim(),
            kota.trim(),
            kecamatan?.trim() || null,
            kode_pos?.trim() || null,
            alamat_lengkap.trim(),
            isDefault
        ]);

        const [addresses] = await db.execute(`
            SELECT *
            FROM addresses
            WHERE id = ?
            AND user_id = ?
        `, [result.insertId, req.session.user.id]);

        res.status(201).json({
            success: true,
            message: 'Alamat berhasil ditambahkan.',
            address: addresses[0]
        });

    } catch (error) {

        console.error('Add address error:', error);

        res.status(500).json({
            success: false,
            message: 'Gagal menambahkan alamat.'
        });

    }

});

// ======================================
// BUAT PESANAN
// ======================================

router.post('/checkout', async (req, res) => {

    const ids = parseItemIds(req.body.items);
    const addressId = Number(req.body.address_id);
    const metode = req.body.metode;

    const allowedMethods = [
        'bank_transfer',
        'e_wallet',
        'virtual_account',
        'cod'
    ];

    if (!ids.length) {
        return res.status(400).json({
            success: false,
            message: 'Pilih produk terlebih dahulu.'
        });
    }

    if (!Number.isInteger(addressId) || addressId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Pilih alamat pengiriman.'
        });
    }

    if (!allowedMethods.includes(metode)) {
        return res.status(400).json({
            success: false,
            message: 'Metode pembayaran tidak valid.'
        });
    }

    let connection;

    try {

        connection = await db.getConnection();

        await connection.beginTransaction();

        // ==================================
        // PERIKSA ALAMAT MILIK BUYER
        // ==================================

        const [addresses] = await connection.execute(`
            SELECT *
            FROM addresses
            WHERE id = ?
            AND user_id = ?
            LIMIT 1
            FOR UPDATE
        `, [addressId, req.session.user.id]);

        if (!addresses.length) {

            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: 'Alamat pengiriman tidak ditemukan.'
            });

        }

        const address = addresses[0];

        // ==================================
        // AMBIL PRODUK CART
        // ==================================

        const placeholders = ids.map(() => '?').join(',');

        const [items] = await connection.execute(`
            SELECT
                ci.id AS cart_item_id,
                ci.product_id,
                ci.quantity,

                p.nama_produk,
                p.harga,
                p.stok,
                p.status AS product_status,

                p.store_id

            FROM cart_items ci

            INNER JOIN carts c
                ON c.id = ci.cart_id

            INNER JOIN products p
                ON p.id = ci.product_id

            WHERE c.user_id = ?
            AND ci.id IN (${placeholders})

            FOR UPDATE
        `, [req.session.user.id, ...ids]);

        if (items.length !== ids.length) {

            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: 'Produk keranjang tidak valid.'
            });

        }

        // ==================================
        // VALIDASI STOK DAN SUBTOTAL
        // ==================================

        let subtotal = 0;

        for (const item of items) {

            if (item.product_status !== 'active') {

                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: `${item.nama_produk} sudah tidak tersedia.`
                });

            }

            if (
                Number(item.quantity) < 1 ||
                Number(item.quantity) > Number(item.stok)
            ) {

                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: `Stok ${item.nama_produk} tidak mencukupi.`
                });

            }

            subtotal += Number(item.harga) * Number(item.quantity);

        }

        // ==================================
        // HITUNG TOTAL
        // ==================================

        // Ongkir sementara 0
        const ongkir = 0;

        const totalHarga = subtotal + ongkir;

        // ==================================
        // KODE PESANAN
        // ==================================

        const orderCode =
            'MSVP-' +
            Date.now() +
            '-' +
            crypto.randomBytes(3).toString('hex').toUpperCase();

        // ==================================
        // SIMPAN ORDER
        // ==================================

        const [orderResult] = await connection.execute(`
            INSERT INTO orders (
                user_id,
                address_id,
                order_code,
                nama_penerima,
                nomor_hp,
                alamat_pengiriman,
                subtotal,
                ongkir,
                total_harga,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
        `, [
            req.session.user.id,
            addressId,
            orderCode,
            address.nama_penerima,
            address.nomor_hp,
            [
                address.alamat_lengkap,
                address.kecamatan,
                address.kota,
                address.provinsi,
                address.kode_pos
            ].filter(Boolean).join(', '),
            subtotal,
            ongkir,
            totalHarga
        ]);

        const orderId = orderResult.insertId;

        // ==================================
        // SIMPAN DETAIL ORDER
        // ==================================

        const storeIds = new Set();

        for (const item of items) {

            const quantity = Number(item.quantity);
            const harga = Number(item.harga);
            const itemSubtotal = harga * quantity;

            // Simpan detail produk

            await connection.execute(`
                INSERT INTO order_items (
                    order_id,
                    product_id,
                    store_id,
                    nama_produk,
                    harga,
                    quantity,
                    subtotal
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `, [
                orderId,
                item.product_id,
                item.store_id,
                item.nama_produk,
                harga,
                quantity,
                itemSubtotal
            ]);

            // ==================================
            // KURANGI STOK PRODUK
            // ==================================

            const [stockUpdate] = await connection.execute(`
                UPDATE products
                SET stok = stok - ?
                WHERE id = ?
                AND status = 'active'
                AND stok >= ?
            `, [
                quantity,
                item.product_id,
                quantity
            ]);

            if (!stockUpdate.affectedRows) {

                throw new Error(
                    `Stok ${item.nama_produk} tidak mencukupi.`
                );

            }

            storeIds.add(item.store_id);

        }

        // ==================================
        // BUAT SHIPMENT BERDASARKAN TOKO
        // ==================================

        for (const storeId of storeIds) {

            await connection.execute(`
                INSERT INTO shipments (
                    order_id,
                    store_id,
                    status
                )
                VALUES (?, ?, 'waiting')
            `, [orderId, storeId]);

        }

        // ==================================
        // SIMPAN PEMBAYARAN
        // ==================================

        await connection.execute(`
            INSERT INTO payments (
                order_id,
                metode,
                jumlah,
                status
            )
            VALUES (?, ?, ?, 'pending')
        `, [
            orderId,
            metode,
            totalHarga
        ]);

        // ==================================
        // HAPUS PRODUK DARI CART
        // ==================================

        await connection.execute(`
            DELETE ci
            FROM cart_items ci

            INNER JOIN carts c
                ON c.id = ci.cart_id

            WHERE c.user_id = ?
            AND ci.id IN (${placeholders})
        `, [req.session.user.id, ...ids]);

        // ==================================
        // COMMIT TRANSAKSI
        // ==================================

        await connection.commit();

        res.status(201).json({
            success: true,
            message: 'Pesanan berhasil dibuat.',
            order_code: orderCode,
            order_id: orderId,
            total_harga: totalHarga
        });

    } catch (error) {

        if (connection) {
            await connection.rollback();
        }

        console.error('Create order error:', error);

        res.status(500).json({
            success: false,
            message: 'Gagal membuat pesanan.'
        });

    } finally {

        if (connection) {
            connection.release();
        }

    }

});

module.exports = router;
