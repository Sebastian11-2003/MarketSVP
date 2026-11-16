
document.addEventListener('DOMContentLoaded', () => {

    const $ = id => document.getElementById(id);

    const params = new URLSearchParams(location.search);
    const itemIds = (params.get('items') || '')
        .split(',')
        .filter(Boolean);

    let checkoutItems = [];
    let addresses = [];

    const rupiah = value =>
        'Rp ' + Number(value).toLocaleString('id-ID');

    const esc = value =>
        String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[char]);

    // ==================================
    // API
    // ==================================

    async function api(url, options = {}) {

        const response = await fetch(url, options);

        const result = await response.json();

        if (!response.ok || !result.success) {

            if (response.status === 401) {
                location.replace('/auth');
                throw new Error('Silakan login kembali.');
            }

            throw new Error(
                result.message || 'Terjadi kesalahan.'
            );

        }

        return result;

    }

    // ==================================
    // TOAST
    // ==================================

    function toast(message) {

        const element = $('checkoutToast');

        element.textContent = message;
        element.classList.add('show');

        setTimeout(() => {
            element.classList.remove('show');
        }, 3000);

    }

    // ==================================
    // LOAD DATA
    // ==================================

    async function loadCheckout() {

        if (!itemIds.length) {
            $('checkoutContent').innerHTML = `
                <div class="checkout-error">
                    Tidak ada produk yang dipilih.
                    <a href="/cart">Kembali ke keranjang</a>
                </div>
            `;
            return;
        }

        try {

            const result = await api(
                `/api/orders/checkout-data?items=${encodeURIComponent(itemIds.join(','))}`
            );

            checkoutItems = result.items;
            addresses = result.addresses;

            renderCheckout();

        } catch (error) {

            $('checkoutContent').innerHTML = `
                <div class="checkout-error">
                    <h3>Gagal memuat checkout</h3>
                    <p>${esc(error.message)}</p>
                    <a href="/cart">Kembali ke keranjang</a>
                </div>
            `;

        }

    }

    // ==================================
    // RENDER ALAMAT
    // ==================================

    function renderAddresses() {

        if (!addresses.length) {

            return `
                <div class="no-address">
                    <strong>Belum ada alamat pengiriman</strong>
                    <p>Tambahkan alamat terlebih dahulu.</p>
                </div>
            `;

        }

        return addresses.map(address => `

            <label class="address-option">

                <input
                    type="radio"
                    name="address_id"
                    value="${address.id}"
                    ${Number(address.is_default) === 1 ||
                      addresses[0].id === address.id ? 'checked' : ''}
                >

                <div class="address-option-content">

                    <div class="address-name">
                        ${esc(address.nama_penerima)}
                        ${Number(address.is_default) === 1
                            ? '<span class="default-label">Utama</span>'
                            : ''}
                    </div>

                    <p>${esc(address.nomor_hp)}</p>

                    <p>
                        ${esc(address.alamat_lengkap)},
                        ${esc(address.kecamatan)},
                        ${esc(address.kota)},
                        ${esc(address.provinsi)}
                        ${esc(address.kode_pos)}
                    </p>

                </div>

            </label>

        `).join('');

    }

    // ==================================
    // RENDER PRODUK
    // ==================================

    function renderProducts() {

        return checkoutItems.map(item => {

            const image = item.gambar
                ? `<img src="/${esc(item.gambar)}" alt="${esc(item.nama_produk)}">`
                : '<span>🛍️</span>';

            return `

                <div class="checkout-product">

                    <div class="checkout-product-image">
                        ${image}
                    </div>

                    <div class="checkout-product-info">

                        <span>${esc(item.nama_toko)}</span>

                        <h4>${esc(item.nama_produk)}</h4>

                        <p>
                            ${rupiah(item.harga)}
                            × ${Number(item.quantity)}
                        </p>

                    </div>

                    <strong>
                        ${rupiah(Number(item.harga) * Number(item.quantity))}
                    </strong>

                </div>

            `;

        }).join('');

    }

    // ==================================
    // RENDER CHECKOUT
    // ==================================

    function renderCheckout() {

        const subtotal = checkoutItems.reduce(
            (total, item) =>
                total + Number(item.harga) * Number(item.quantity),
            0
        );

        const totalQuantity = checkoutItems.reduce(
            (total, item) => total + Number(item.quantity),
            0
        );

        const invalidItems = checkoutItems.some(
            item => item.product_status !== 'active' ||
                Number(item.quantity) > Number(item.stok)
        );

        $('checkoutContent').innerHTML = `

            <div class="checkout-layout">

                <div class="checkout-main">

                    <!-- ALAMAT -->

                    <section class="checkout-card">

                        <div class="checkout-card-heading">

                            <div>
                                <span class="checkout-step">01</span>
                                <h2>Alamat Pengiriman</h2>
                            </div>

                            <button
                                type="button"
                                class="add-address-button"
                                id="addAddressButton"
                            >
                                + Tambah Alamat
                            </button>

                        </div>

                        <div id="addressList">
                            ${renderAddresses()}
                        </div>

                        <form id="addressForm" class="address-form" hidden>

                            <h3>Tambah Alamat Baru</h3>

                            <div class="address-form-grid">

                                <div class="form-field">
                                    <label>Nama Penerima *</label>
                                    <input name="nama_penerima" required maxlength="100">
                                </div>

                                <div class="form-field">
                                    <label>Nomor HP *</label>
                                    <input name="nomor_hp" required maxlength="20">
                                </div>

                                <div class="form-field">
                                    <label>Provinsi *</label>
                                    <input name="provinsi" required maxlength="100">
                                </div>

                                <div class="form-field">
                                    <label>Kota *</label>
                                    <input name="kota" required maxlength="100">
                                </div>

                                <div class="form-field">
                                    <label>Kecamatan</label>
                                    <input name="kecamatan" maxlength="100">
                                </div>

                                <div class="form-field">
                                    <label>Kode Pos</label>
                                    <input name="kode_pos" maxlength="10">
                                </div>

                                <div class="form-field full-field">
                                    <label>Alamat Lengkap *</label>
                                    <textarea
                                        name="alamat_lengkap"
                                        required
                                        rows="3"
                                    ></textarea>
                                </div>

                            </div>

                            <div class="address-form-actions">

                                <button type="button" id="cancelAddress">
                                    Batal
                                </button>

                                <button type="submit">
                                    Simpan Alamat
                                </button>

                            </div>

                        </form>

                    </section>


                    <!-- PRODUK -->

                    <section class="checkout-card">

                        <div class="checkout-card-heading">

                            <div>
                                <span class="checkout-step">02</span>
                                <h2>Produk Pesanan</h2>
                            </div>

                            <span class="checkout-item-count">
                                ${totalQuantity} Produk
                            </span>

                        </div>

                        <div class="checkout-products">
                            ${renderProducts()}
                        </div>

                    </section>


                    <!-- PEMBAYARAN -->

                    <section class="checkout-card">

                        <div class="checkout-card-heading">

                            <div>
                                <span class="checkout-step">03</span>
                                <h2>Metode Pembayaran</h2>
                            </div>

                        </div>

                        <div class="payment-options">

                            <label class="payment-option">
                                <input
                                    type="radio"
                                    name="metode"
                                    value="bank_transfer"
                                    checked
                                >
                                <span>🏦</span>
                                <div>
                                    <strong>Transfer Bank</strong>
                                    <small>Pembayaran melalui transfer bank</small>
                                </div>
                            </label>

                            <label class="payment-option">
                                <input
                                    type="radio"
                                    name="metode"
                                    value="e_wallet"
                                >
                                <span>📱</span>
                                <div>
                                    <strong>E-Wallet</strong>
                                    <small>Pembayaran melalui dompet digital</small>
                                </div>
                            </label>

                            <label class="payment-option">
                                <input
                                    type="radio"
                                    name="metode"
                                    value="virtual_account"
                                >
                                <span>💳</span>
                                <div>
                                    <strong>Virtual Account</strong>
                                    <small>Pembayaran melalui virtual account</small>
                                </div>
                            </label>

                            <label class="payment-option">
                                <input
                                    type="radio"
                                    name="metode"
                                    value="cod"
                                >
                                <span>🚚</span>
                                <div>
                                    <strong>COD</strong>
                                    <small>Bayar ketika pesanan diterima</small>
                                </div>
                            </label>

                        </div>

                    </section>

                </div>


                <!-- RINGKASAN -->

                <aside class="checkout-summary">

                    <h2>Ringkasan Pesanan</h2>

                    <div class="checkout-summary-row">
                        <span>Total Produk</span>
                        <strong>${totalQuantity}</strong>
                    </div>

                    <div class="checkout-summary-row">
                        <span>Subtotal</span>
                        <strong>${rupiah(subtotal)}</strong>
                    </div>

                    <div class="checkout-summary-row">
                        <span>Ongkos Kirim</span>
                        <strong>Rp 0</strong>
                    </div>

                    <div class="checkout-summary-divider"></div>

                    <div class="checkout-grand-total">
                        <span>Total Pembayaran</span>
                        <strong>${rupiah(subtotal)}</strong>
                    </div>

                    <button
                        type="button"
                        id="placeOrderButton"
                        class="place-order-button"
                        ${!addresses.length || invalidItems ? 'disabled' : ''}
                    >
                        Buat Pesanan
                    </button>

                    <p class="checkout-disclaimer">
                        Dengan membuat pesanan, kamu menyetujui
                        proses transaksi MarketSVP.
                    </p>

                </aside>

            </div>

        `;

        bindCheckoutEvents();

    }

    // ==================================
    // EVENT CHECKOUT
    // ==================================

    function bindCheckoutEvents() {

        $('addAddressButton').addEventListener('click', () => {
            $('addressForm').hidden = false;
        });

        $('cancelAddress').addEventListener('click', () => {
            $('addressForm').hidden = true;
        });

        $('addressForm').addEventListener('submit', async event => {

            event.preventDefault();

            const form = event.currentTarget;

            const data = Object.fromEntries(
                new FormData(form).entries()
            );

            try {

                const result = await api('/api/orders/addresses', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(data)
                });

                addresses.push(result.address);

                toast('Alamat berhasil disimpan.');

                renderCheckout();

            } catch (error) {

                toast(error.message);

            }

        });

        $('placeOrderButton').addEventListener('click', placeOrder);

    }

    // ==================================
    // BUAT PESANAN
    // ==================================

    async function placeOrder() {

        const address = document.querySelector(
            'input[name="address_id"]:checked'
        );

        const payment = document.querySelector(
            'input[name="metode"]:checked'
        );

        if (!address) {
            toast('Pilih alamat pengiriman terlebih dahulu.');
            return;
        }

        if (!payment) {
            toast('Pilih metode pembayaran.');
            return;
        }

        const button = $('placeOrderButton');

        button.disabled = true;
        button.textContent = 'Memproses pesanan...';

        try {

            const result = await api('/api/orders/checkout', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    items: itemIds,
                    address_id: address.value,
                    metode: payment.value
                })
            });

            $('checkoutContent').hidden = true;
            $('checkoutSuccess').hidden = false;

            $('successOrderCode').textContent = result.order_code;

        } catch (error) {

            toast(error.message);

            button.disabled = false;
            button.textContent = 'Buat Pesanan';

        }

    }

    // ==================================
    // INIT
    // ==================================

    loadCheckout();

});
