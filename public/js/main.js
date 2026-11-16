
document.addEventListener('DOMContentLoaded', () => {

    const $ = (id) => document.getElementById(id);

    let selectedCategory = '';
    let searchKeyword = '';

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

    async function api(url) {

        const response = await fetch(url);

        const result = await response.json();

        if (!response.ok || !result.success) {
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

        const element = $('toast');

        if (!element) return;

        element.textContent = message;
        element.classList.add('show');

        setTimeout(() => {
            element.classList.remove('show');
        }, 2500);
    }

    // ==================================
    // SESSION
    // ==================================

    async function loadAccount() {

        const account = $('accountArea');

        if (!account) return;

        try {

            const result = await api('/api/auth/me');

            const user = result.user;

            if (user.role !== 'buyer') {
                return;
            }

            account.innerHTML = `
                <span class="buyer-name">
                    Halo, ${esc(user.nama)}
                </span>

                <button
                    class="login-button"
                    id="logoutButton"
                >
                    Keluar
                </button>
            `;

            $('logoutButton').addEventListener('click', async () => {

                try {

                    const response = await fetch('/api/auth/logout', {
                        method: 'POST'
                    });

                    const result = await response.json();

                    if (result.success) {
                        location.replace('/auth');
                    }

                } catch (error) {
                    toast('Gagal logout.');
                }

            });

        } catch (error) {
            // Pengunjung belum login.
        }
    }

    // ==================================
    // KATEGORI
    // ==================================

    async function loadCategories() {

        const result = await api('/api/shop/categories');

        const categories = result.data;

        $('categoryList').innerHTML = `
            <button
                class="category-card active"
                data-category=""
            >
                <span class="category-icon">▦</span>
                <strong>Semua Produk</strong>
            </button>

            ${categories.map((category) => `
                <button
                    class="category-card"
                    data-category="${category.id}"
                >
                    <span class="category-icon">▤</span>

                    <strong>
                        ${esc(category.nama_kategori)}
                    </strong>
                </button>
            `).join('')}
        `;

        $('categoryList').addEventListener('click', (event) => {

            const button = event.target.closest('[data-category]');

            if (!button) return;

            selectedCategory = button.dataset.category;

            document.querySelectorAll('.category-card')
                .forEach((item) => {
                    item.classList.toggle(
                        'active',
                        item === button
                    );
                });

            loadProducts();
        });
    }

    // ==================================
    // DAFTAR PRODUK
    // ==================================

    async function loadProducts() {

        const grid = $('productGrid');

        grid.innerHTML = `
            <div class="loading">
                <div class="spinner"></div>
                <p>Memuat produk...</p>
            </div>
        `;

        try {

            const params = new URLSearchParams();

            if (searchKeyword) {
                params.set('search', searchKeyword);
            }

            if (selectedCategory) {
                params.set('category', selectedCategory);
            }

            const result = await api(
                '/api/shop/products?' + params.toString()
            );

            const products = result.data;

            $('productCount').textContent =
                `${products.length} produk ditemukan`;

            if (!products.length) {

                grid.innerHTML = `
                    <div class="empty-state">
                        <span style="font-size:40px">📦</span>

                        <strong>Produk tidak ditemukan</strong>

                        <p>
                            Coba gunakan kata kunci atau kategori lainnya.
                        </p>
                    </div>
                `;

                return;
            }

            grid.innerHTML = products.map((product) => `

                <article class="product-card">

                    <div class="product-image">
    ${product.gambar
                    ? `<img
            src="/${esc(product.gambar)}"
            alt="${esc(product.nama_produk)}"
            onerror="this.style.display='none'"
        >`
                    : '<span>🛍️</span>'
                }
</div>

                    <div class="product-info">

                        <span class="product-category">
                            ${esc(product.nama_kategori)}
                        </span>

                        <h3 class="product-name">
                            ${esc(product.nama_produk)}
                        </h3>

                        <p class="product-description">
                            ${esc(product.deskripsi || 'Produk pilihan Market SVP.')}
                        </p>

                        <div class="product-price">
                            ${rupiah(product.harga)}
                        </div>

                        <div class="product-stock">
                            Stok tersedia: ${Number(product.stok)}
                        </div>

                        <div class="product-store">
                            🏪 ${esc(product.nama_toko)}
                        </div>

                        <button
                            class="product-button"
                            data-product="${product.id}"
                        >
                            Lihat Produk
                        </button>

                    </div>

                </article>

            `).join('');

        } catch (error) {

            grid.innerHTML = `
                <div class="empty-state">
                    <strong>Gagal memuat produk</strong>
                    <p>${esc(error.message)}</p>
                </div>
            `;

        }
    }

    // ==================================
    // PENCARIAN
    // ==================================

    function searchProducts() {

        searchKeyword = $('searchInput').value.trim();

        loadProducts();

    }

    $('searchBtn').addEventListener('click', searchProducts);

    $('searchInput').addEventListener('keydown', (event) => {

        if (event.key === 'Enter') {
            searchProducts();
        }

    });

    // ==================================
    // MODAL DETAIL PRODUK
    // ==================================

    function createProductModal() {

        if ($('productModal')) return;

        document.body.insertAdjacentHTML('beforeend', `
            <div class="product-modal" id="productModal">

                <div class="product-modal-content">

                    <button
                        class="product-modal-close"
                        id="closeProductModal"
                        type="button"
                    >
                        &times;
                    </button>

                    <div id="productDetailContent">
                        <div class="loading">
                            <div class="spinner"></div>
                            <p>Memuat detail produk...</p>
                        </div>
                    </div>

                </div>

            </div>
        `);

        $('closeProductModal').addEventListener(
            'click',
            closeProductModal
        );

        $('productModal').addEventListener('click', (event) => {

            if (event.target.id === 'productModal') {
                closeProductModal();
            }

        });
    }

    function closeProductModal() {

        const modal = $('productModal');

        if (modal) {
            modal.classList.remove('show');
            document.body.style.overflow = '';
        }
    }

    // ==================================
    // TAMPILKAN DETAIL PRODUK
    // ==================================

    async function showProductDetail(productId) {

        createProductModal();

        const modal = $('productModal');
        const content = $('productDetailContent');

        modal.classList.add('show');
        document.body.style.overflow = 'hidden';

        content.innerHTML = `
            <div class="loading">
                <div class="spinner"></div>
                <p>Memuat detail produk...</p>
            </div>
        `;

        try {

            const result = await api(
                `/api/shop/products/${productId}`
            );

            const product = result.data;

            content.innerHTML = `

                <div class="product-detail">

                    <div class="product-detail-image">
    ${product.gambar
                    ? `<img
            src="/${esc(product.gambar)}"
            alt="${esc(product.nama_produk)}"
            onerror="this.style.display='none'"
        >`
                    : '<span>🛍️</span>'
                }
</div>

                    <div class="product-detail-info">

                        <span class="product-category">
                            ${esc(product.nama_kategori)}
                        </span>

                        <h2>
                            ${esc(product.nama_produk)}
                        </h2>

                        <div class="product-detail-price">
                            ${rupiah(product.harga)}
                        </div>

                        <div class="product-detail-stock">
                            Stok tersedia: ${Number(product.stok)}
                        </div>

                        <div class="product-detail-divider"></div>

                        <h3>Deskripsi Produk</h3>

                        <p class="product-detail-description">
                            ${esc(product.deskripsi || 'Tidak ada deskripsi produk.')}
                        </p>

                        <div class="product-detail-store">

                            <span>🏪</span>

                            <div>
                                <small>Penjual</small>

                                <strong>
                                    ${esc(product.nama_toko)}
                                </strong>
                            </div>

                        </div>

                        <div class="product-detail-actions">

                            <button
                                class="add-cart-button"
                                id="addCartButton"
                                data-product="${product.id}"
                                ${Number(product.stok) <= 0 ? 'disabled' : ''}
                            >
                                🛒 Tambah ke Keranjang
                            </button>

                        </div>

                    </div>

                </div>

            `;

        } catch (error) {

            content.innerHTML = `
                <div class="empty-state">
                    <strong>Gagal memuat detail produk</strong>
                    <p>${esc(error.message)}</p>
                </div>
            `;

        }
    }

    // ==================================
    // EVENT TOMBOL PRODUK
    // ==================================

    $('productGrid').addEventListener('click', (event) => {

        const button = event.target.closest('[data-product]');

        if (!button) return;

        const productId = button.dataset.product;

        showProductDetail(productId);

    });

    // ==================================
    // TAMBAH KE KERANJANG
    // ==================================

    document.addEventListener('click', async (event) => {

        const button = event.target.closest('#addCartButton');

        if (!button) return;

        const productId = button.dataset.product;

        button.disabled = true;
        button.textContent = 'Menambahkan...';

        try {

            const response = await fetch('/api/cart/add', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    product_id: productId
                })
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(
                    result.message || 'Gagal menambahkan produk.'
                );
            }

            toast(result.message);

            button.textContent = '✓ Berhasil Ditambahkan';

        } catch (error) {

            toast(error.message);

            button.disabled = false;
            button.textContent = '🛒 Tambah ke Keranjang';

        }

    });

    // ==================================
    // TUTUP MODAL DENGAN ESCAPE
    // ==================================

    document.addEventListener('keydown', (event) => {

        if (event.key === 'Escape') {
            closeProductModal();
        }

    });

    // ==================================
    // KERANJANG
    // ==================================

    // ==================================
    // KERANJANG
    // ==================================

    $('cartButton').addEventListener('click', async () => {

        try {

            const result = await api('/api/auth/me');

            if (result.user.role !== 'buyer') {
                toast('Hanya buyer yang dapat mengakses keranjang.');
                return;
            }

            location.href = '/cart';

        } catch (error) {

            location.href = '/auth';

        }

    });

    // ==================================
    // INIT
    // ==================================

    async function init() {

        await loadAccount();

        await loadCategories();

        await loadProducts();

    }

    init().catch((error) => {
        console.error(error);
        toast('Gagal memuat halaman marketplace.');
    });

});
