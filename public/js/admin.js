
document.addEventListener('DOMContentLoaded', () => {
    const $ = (id) => document.getElementById(id);
    const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
    const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));

    let toastTimer, products = [], categories = [];
    let previewUrl = null;

    function toast(msg, type = 'success') {
        const t = $('toast');
        t.textContent = msg;
        t.className = `toast show ${type === 'error' ? 'error' : ''}`;

        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => (t.className = 'toast'), 3000);
    }

    async function api(url, method = 'GET', body) {
        const isFormData = body instanceof FormData;

        const res = await fetch('/api/admin' + url, {
            method,
            headers: body && !isFormData
                ? { 'Content-Type': 'application/json' }
                : {},
            body: body
                ? (isFormData ? body : JSON.stringify(body))
                : undefined
        });

        if (res.status === 401 || res.status === 403) {
            location.replace('/auth');
            throw new Error('Sesi berakhir.');
        }

        let data;

        try {
            data = await res.json();
        } catch {
            throw new Error('Server memberikan respons yang tidak valid.');
        }

        if (!res.ok) {
            throw new Error(data.message || 'Terjadi kesalahan.');
        }

        return data;
    }

    // ---------- Navigasi ----------

    const loaders = {
        overview: loadStats,
        products: loadProducts,
        categories: loadCategories
    };

    function show(view) {
        document.querySelectorAll('.nav-btn').forEach((b) => {
            b.classList.toggle('active', b.dataset.view === view);
        });

        document.querySelectorAll('.view').forEach((v) => {
            v.classList.toggle('active', v.id === 'view-' + view);
        });

        loaders[view]().catch((e) => toast(e.message, 'error'));
    }

    document.querySelectorAll('.nav-btn').forEach((b) => {
        b.addEventListener('click', () => show(b.dataset.view));
    });

    $('logoutBtn').addEventListener('click', async () => {
        await fetch('/api/auth/logout', { method: 'POST' });
        location.replace('/auth');
    });

    // ---------- Ringkasan ----------

    async function loadStats() {
        const { admin, statistics: s } = await api('/dashboard');

        $('adminName').textContent = admin.nama;

        const items = [
            ['Pengguna', s.users],
            ['Produk', s.products],
            ['Pesanan', s.orders]
        ];

        $('stats').innerHTML = items.map(([l, n]) =>
            `<div class="stat"><b>${n}</b><span>${l}</span></div>`
        ).join('');
    }

    // ---------- Kategori ----------

    async function fetchCategories() {
        const { data } = await api('/categories');

        categories = data;

        $('categorySelect').innerHTML = data
            .filter((c) => c.status === 'active')
            .map((c) =>
                `<option value="${c.id}">${esc(c.nama_kategori)}</option>`
            ).join('');

        return data;
    }

    async function loadCategories() {
        const data = await fetchCategories();

        $('catRows').innerHTML = data.map((c) =>
            `<tr>
                <td>${esc(c.nama_kategori)}</td>
                <td>${c.total_produk}</td>
            </tr>`
        ).join('');
    }

    $('catForm').addEventListener('submit', async (e) => {
        e.preventDefault();

        try {
            const r = await api(
                '/categories',
                'POST',
                Object.fromEntries(new FormData(e.target))
            );

            toast(r.message);
            e.target.reset();
            loadCategories();
        } catch (err) {
            toast(err.message, 'error');
        }
    });

    // ---------- Produk ----------

    const form = $('productForm');
    const imageInput = $('productImage');
    const imagePreview = $('imagePreview');

    function showImagePreview(src) {
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            previewUrl = null;
        }

        if (!src) {
            imagePreview.src = '';
            imagePreview.style.display = 'none';
            return;
        }

        imagePreview.src = src;
        imagePreview.style.display = 'block';
    }

    imageInput.addEventListener('change', () => {
        const file = imageInput.files[0];

        if (!file) {
            showImagePreview('');
            return;
        }

        const allowedTypes = [
            'image/jpeg',
            'image/png',
            'image/webp'
        ];

        if (!allowedTypes.includes(file.type)) {
            imageInput.value = '';
            showImagePreview('');
            toast('Foto harus berformat JPG, PNG, atau WEBP.', 'error');
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            imageInput.value = '';
            showImagePreview('');
            toast('Ukuran foto maksimal 5 MB.', 'error');
            return;
        }

        previewUrl = URL.createObjectURL(file);
        imagePreview.src = previewUrl;
        imagePreview.style.display = 'block';
    });

    const statusLabel = {
        active: ['Aktif', ''],
        inactive: ['Nonaktif', 'off'],
        rejected: ['Ditolak', 'bad']
    };

    function resetForm() {
        form.reset();
        form.elements.id.value = '';

        showImagePreview('');

        $('formTitle').textContent = 'Tambah produk';
        $('saveBtn').textContent = 'Tambah produk';
        $('cancelBtn').style.display = 'none';
    }

    $('cancelBtn').addEventListener('click', resetForm);

    async function loadProducts() {
        await fetchCategories();

        const { data } = await api('/products');

        products = data;

        $('productRows').innerHTML = data.length
            ? data.map((p) => {
                const [text, cls] = statusLabel[p.status] || [p.status, 'off'];
                const active = p.status === 'active';

                return `
                    <tr>
                        <td>
                            ${p.gambar
                                ? `<img src="/${esc(p.gambar)}"
                                    alt="${esc(p.nama_produk)}"
                                    style="width:55px;height:55px;object-fit:cover;border-radius:8px;">`
                                : `<span style="color:#999;">Tidak ada foto</span>`
                            }
                        </td>
                        <td>
                            ${esc(p.nama_produk)}
                            <small>${esc(p.nama_kategori)}</small>
                        </td>
                        <td>${rupiah(p.harga)}</td>
                        <td>${p.stok}</td>
                        <td>
                            <span class="badge ${cls}">${text}</span>
                        </td>
                        <td class="actions">
                            <button class="btn small" data-edit="${p.id}">
                                Ubah
                            </button>
                            <button class="btn small"
                                data-id="${p.id}"
                                data-to="${active ? 'inactive' : 'active'}">
                                ${active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                        </td>
                    </tr>
                `;
            }).join('')
            : `<tr>
                <td colspan="6" class="empty">
                    Belum ada produk. Isi formulir di atas untuk menambah produk pertamamu.
                </td>
            </tr>`;
    }

    $('productRows').addEventListener('click', async (e) => {
        const b = e.target.closest('button');

        if (!b) return;

        if (b.dataset.edit) {
            const p = products.find((x) => String(x.id) === b.dataset.edit);

            if (!p) return;

            form.elements.id.value = p.id;
            form.elements.nama_produk.value = p.nama_produk;
            form.elements.harga.value = p.harga;
            form.elements.stok.value = p.stok;
            form.elements.category_id.value = p.category_id;
            form.elements.deskripsi.value = p.deskripsi || '';

            // Tampilkan foto lama ketika mengedit produk
            imageInput.value = '';

            if (p.gambar) {
                showImagePreview('/' + p.gambar);
            } else {
                showImagePreview('');
            }

            $('formTitle').textContent = 'Ubah produk';
            $('saveBtn').textContent = 'Simpan perubahan';
            $('cancelBtn').style.display = '';

            form.scrollIntoView({ behavior: 'smooth' });

            return;
        }

        try {
            const r = await api(
                `/products/${b.dataset.id}/status`,
                'PATCH',
                { status: b.dataset.to }
            );

            toast(r.message);
            await loadProducts();
        } catch (err) {
            toast(err.message, 'error');
        }
    });

    // ---------- Simpan Produk ----------

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        // Jangan ubah FormData menjadi Object.fromEntries,
        // karena file foto harus tetap ikut dikirim.
        const body = new FormData(form);
        const id = body.get('id');

        $('saveBtn').disabled = true;

        try {
            const r = id
                ? await api(`/products/${id}`, 'PUT', body)
                : await api('/products', 'POST', body);

            toast(r.message);

            resetForm();
            await loadProducts();
        } catch (err) {
            toast(err.message, 'error');
        } finally {
            $('saveBtn').disabled = false;
        }
    });

    show('overview');
});
