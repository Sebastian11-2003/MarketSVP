
document.addEventListener('DOMContentLoaded', () => {

    const $ = (id) => document.getElementById(id);

    let cartItems = [];

    const rupiah = (value) => {
        return 'Rp ' + Number(value).toLocaleString('id-ID');
    };

    const esc = (value) => {
        return String(value ?? '').replace(/[&<>"']/g, (char) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[char]);
    };

    // ==================================
    // API
    // ==================================

    async function api(url, options = {}) {

        const response = await fetch(url, options);
        const result = await response.json();

        if (!response.ok || !result.success) {
            if (response.status === 401) {
                location.replace('/auth');
                throw new Error('Silakan login terlebih dahulu.');
            }

            throw new Error(result.message || 'Terjadi kesalahan.');
        }

        return result;
    }

    // ==================================
    // TOAST
    // ==================================

    function toast(message) {

        const element = $('toast');

        element.textContent = message;
        element.classList.add('show');

        setTimeout(() => {
            element.classList.remove('show');
        }, 2500);
    }

    // ==================================
    // LOAD CART
    // ==================================

    async function loadCart() {

        const container = $('cartItems');

        container.innerHTML = `
            <div class="cart-loading">
                <div class="spinner"></div>
                <p>Memuat keranjang...</p>
            </div>
        `;

        try {

            const result = await api('/api/cart');

            cartItems = result.data.map(item => ({
                ...item,
                selected: true
            }));

            renderCart();

        } catch (error) {

            container.innerHTML = `
                <div class="cart-empty">
                    <span>⚠️</span>
                    <strong>Gagal memuat keranjang</strong>
                    <p>${esc(error.message)}</p>
                    <button onclick="location.reload()">
                        Coba Lagi
                    </button>
                </div>
            `;

        }

    }

    // ==================================
    // RENDER CART
    // ==================================

    function renderCart() {

        const container = $('cartItems');

        const totalItems = cartItems.reduce(
            (total, item) => total + Number(item.quantity),
            0
        );

        $('cartTotalItems').textContent =
            `${totalItems} Produk`;

        if (!cartItems.length) {

            container.innerHTML = `
                <div class="cart-empty">

                    <span>🛒</span>

                    <h3>Keranjangmu masih kosong</h3>

                    <p>
                        Yuk, temukan produk menarik dan mulai berbelanja!
                    </p>

                    <a href="/">
                        Mulai Belanja
                    </a>

                </div>
            `;

            $('selectAll').checked = false;
            $('selectAll').disabled = true;

            updateSummary();

            return;
        }

        $('selectAll').disabled = false;

        $('selectAll').checked =
            cartItems.every(item => item.selected);

        container.innerHTML = cartItems.map(item => {

            const unavailable =
                item.product_status !== 'active' ||
                Number(item.stok) <= 0;

            const image = item.gambar
                ? `<img src="/${esc(item.gambar)}" alt="${esc(item.nama_produk)}">`
                : `<span>🛍️</span>`;

            return `

                <article class="cart-item">

                    <input
                        type="checkbox"
                        class="cart-checkbox"
                        data-id="${item.cart_item_id}"
                        ${item.selected ? 'checked' : ''}
                        ${unavailable ? 'disabled' : ''}
                    >

                    <div class="cart-item-image">
                        ${image}
                    </div>

                    <div class="cart-item-info">

                        <span class="cart-store">
                            🏪 ${esc(item.nama_toko)}
                        </span>

                        <h3>${esc(item.nama_produk)}</h3>

                        <div class="cart-item-price">
                            ${rupiah(item.harga)}
                        </div>

                        <span class="cart-stock">
                            Stok: ${Number(item.stok)}
                        </span>

                        ${unavailable ? `
                            <span class="cart-unavailable">
                                Produk tidak tersedia
                            </span>
                        ` : ''}

                    </div>

                    <div class="cart-item-actions">

                        <div class="quantity-control">

                            <button
                                data-action="minus"
                                data-id="${item.cart_item_id}"
                                ${Number(item.quantity) <= 1 ? 'disabled' : ''}
                            >
                                −
                            </button>

                            <span>${Number(item.quantity)}</span>

                            <button
                                data-action="plus"
                                data-id="${item.cart_item_id}"
                                ${Number(item.quantity) >= Number(item.stok) || unavailable ? 'disabled' : ''}
                            >
                                +
                            </button>

                        </div>

                        <strong class="cart-item-subtotal">
                            ${rupiah(Number(item.harga) * Number(item.quantity))}
                        </strong>

                        <button
                            class="remove-cart"
                            data-action="remove"
                            data-id="${item.cart_item_id}"
                        >
                            Hapus
                        </button>

                    </div>

                </article>

            `;

        }).join('');

        updateSummary();

    }

    // ==================================
    // SUMMARY
    // ==================================

    function updateSummary() {

        const selected = cartItems.filter(
            item => item.selected &&
                item.product_status === 'active' &&
                Number(item.stok) > 0
        );

        const quantity = selected.reduce(
            (total, item) => total + Number(item.quantity),
            0
        );

        const subtotal = selected.reduce(
            (total, item) =>
                total + Number(item.harga) * Number(item.quantity),
            0
        );

        $('summaryQuantity').textContent =
            `${quantity} produk`;

        $('summarySubtotal').textContent =
            rupiah(subtotal);

        $('summaryTotal').textContent =
            rupiah(subtotal);

        $('checkoutButton').disabled = selected.length === 0;

    }

    // ==================================
    // PILIH SEMUA
    // ==================================

    $('selectAll').addEventListener('change', (event) => {

        cartItems.forEach(item => {
            if (
                item.product_status === 'active' &&
                Number(item.stok) > 0
            ) {
                item.selected = event.target.checked;
            }
        });

        renderCart();

    });

    // ==================================
    // PILIH PRODUK
    // ==================================

    $('cartItems').addEventListener('change', (event) => {

        const checkbox = event.target.closest('.cart-checkbox');

        if (!checkbox) return;

        const item = cartItems.find(
            item => Number(item.cart_item_id) === Number(checkbox.dataset.id)
        );

        if (!item) return;

        item.selected = checkbox.checked;

        renderCart();

    });

    // ==================================
    // UPDATE QUANTITY
    // ==================================

    async function updateQuantity(id, quantity) {

        try {

            await api(`/api/cart/${id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ quantity })
            });

            const item = cartItems.find(
                item => Number(item.cart_item_id) === Number(id)
            );

            if (item) {
                item.quantity = quantity;
            }

            renderCart();

        } catch (error) {

            toast(error.message);

        }

    }

    // ==================================
    // CART ACTIONS
    // ==================================

    $('cartItems').addEventListener('click', async (event) => {

        const button = event.target.closest('[data-action]');

        if (!button) return;

        const id = Number(button.dataset.id);

        const item = cartItems.find(
            item => Number(item.cart_item_id) === id
        );

        if (!item) return;

        const action = button.dataset.action;

        if (action === 'minus') {

            if (Number(item.quantity) > 1) {
                await updateQuantity(id, Number(item.quantity) - 1);
            }

        }

        if (action === 'plus') {

            if (Number(item.quantity) < Number(item.stok)) {
                await updateQuantity(id, Number(item.quantity) + 1);
            }

        }

        if (action === 'remove') {

            if (!confirm(`Hapus ${item.nama_produk} dari keranjang?`)) {
                return;
            }

            try {

                await api(`/api/cart/${id}`, {
                    method: 'DELETE'
                });

                cartItems = cartItems.filter(
                    item => Number(item.cart_item_id) !== id
                );

                renderCart();

                toast('Produk berhasil dihapus.');

            } catch (error) {

                toast(error.message);

            }

        }

    });

    // ==================================
    // CHECKOUT
    // ==================================


    $('checkoutButton').addEventListener('click', () => {

        const selected = cartItems.filter(
            item => item.selected &&
                item.product_status === 'active' &&
                Number(item.stok) > 0
        );

        if (!selected.length) {
            toast('Pilih produk terlebih dahulu.');
            return;
        }

        const selectedIds = selected.map(
            item => item.cart_item_id
        );

        location.href = `/checkout?items=${selectedIds.join(',')}`;

    });


    // ==================================
    // INIT
    // ==================================

    loadCart();

});
