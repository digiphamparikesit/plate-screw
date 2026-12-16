// ============================================================
// APP.JS — Logika Utama Aplikasi (Versi Final)
// ============================================================
import { sb, signIn, signOut, onAuthChange, selectView, callRpc, escapeHtml, angka, rupiah, todayISO } from './supabase-client.js';

// Elemen DOM
const loginScreen = document.getElementById('login-screen');
const appScreen = document.getElementById('app-screen');
const loginForm = document.getElementById('login-form');
const loginBtn = document.getElementById('login-btn');
const loginError = document.getElementById('login-error');
const btnLogout = document.getElementById('btn-logout');
const userDisplay = document.getElementById('user-display');
const pageTitle = document.getElementById('page-title');
const pageContent = document.getElementById('page-content');
const menuItems = document.querySelectorAll('.menu-item');

let currentUser = null;
let halamanMaster = 1;
let halamanStok = 1;
const PER_HALAMAN = 20;

// ============================================================
// 1. AUTENTIKASI
// ============================================================
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginBtn.disabled = true; loginBtn.textContent = 'Memproses...';
  loginError.style.display = 'none';
  try {
    await signIn(document.getElementById('login-email').value, document.getElementById('login-password').value);
  } catch (err) {
    loginError.textContent = err.message; loginError.style.display = 'block';
    loginBtn.disabled = false; loginBtn.textContent = 'Masuk';
  }
});

btnLogout.addEventListener('click', async () => {
  if (confirm('Yakin ingin keluar?')) await signOut();
});

onAuthChange((event, session) => {
  if (session) {
    currentUser = session.user;
    loginScreen.style.display = 'none'; appScreen.classList.add('show');
    userDisplay.textContent = `👤 ${currentUser.email}`;
    if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') navigateTo('stok');
  } else {
    currentUser = null;
    appScreen.classList.remove('show'); loginScreen.style.display = 'flex';
    loginBtn.disabled = false; loginBtn.textContent = 'Masuk'; loginForm.reset();
    if (event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') {
      loginError.textContent = 'Sesi Anda telah berakhir. Silakan login kembali.';
      loginError.style.display = 'block';
    }
  }
});

// ============================================================
// 2. NAVIGASI
// ============================================================
const tabMap = {
  stok: { title: 'Stok Saat Ini', render: renderStokPanel },
  masterbarang: { title: 'Master Barang', render: renderMasterPanel },
  parlevel: { title: 'Par Level', render: renderParLevelPanel },
  masuk: { title: 'Barang Masuk', render: renderMasukPanel },
  mutasi: { title: 'Mutasi', render: renderMutasiPanel },
  keluar: { title: 'Pengeluaran', render: renderKeluarPanel },
  penyesuaian: { title: 'Penyesuaian', render: renderPenyesuaianPanel },
  approval: { title: 'Approval', render: renderApprovalPanel },
  notifikasi: { title: 'Konsinyasi', render: renderNotifikasiPanel },
  opname: { title: 'Laporan Opname', render: renderOpnamePanel },
  pemakaian: { title: 'Lap. Pemakaian', render: renderPemakaianPanel },
  kartustok: { title: 'Kartu Stok', render: renderKartuStokPanel },
};

menuItems.forEach(item => item.addEventListener('click', () => navigateTo(item.dataset.tab)));

function navigateTo(tab) {
  menuItems.forEach(m => m.classList.toggle('active', m.dataset.tab === tab));
  const config = tabMap[tab];
  if (config) {
    pageTitle.textContent = config.title;
    pageContent.innerHTML = '<div class="empty">Memuat data...</div>';
    config.render();
  }
}

// ============================================================
// 3. PANEL STOK SAAT INI (Gabung Berdasarkan Kode & Status)
// ============================================================
async function renderStokPanel() {
  try {
    const stok = await selectView('v_stok_saat_ini', { order: { column: 'nama_barang' } });
    
    if (stok.length === 0) {
      pageContent.innerHTML = '<div class="card"><div class="empty">Belum ada stok di gudang.</div></div>';
      return;
    }

    const grouped = {};
    stok.forEach(r => {
      // KUNCI UTAMA: Hanya berdasarkan Kode Barang dan Status Kepemilikan
      // (Mengabaikan Vendor dan Batch agar tergabung jadi satu baris)
      const key = `${r.kode_barang}|${r.status_kepemilikan}`;
      
      if (!grouped[key]) {
        grouped[key] = {
          kode_barang: r.kode_barang, 
          nama_barang: r.nama_barang,
          status_kepemilikan: r.status_kepemilikan, 
          total_qty: 0, 
          rincian_gudang: {},
          vendors: new Set() // Untuk menyimpan daftar vendor (jika ada)
        };
      }
      
      grouped[key].total_qty += r.jumlah;
      
      // Kumpulkan rincian per gudang
      if (!grouped[key].rincian_gudang[r.gudang]) {
        grouped[key].rincian_gudang[r.gudang] = 0;
      }
      grouped[key].rincian_gudang[r.gudang] += r.jumlah;

      // Simpan nama vendor
      if (r.vendor) grouped[key].vendors.add(r.vendor);
    });

    const dataArr = Object.values(grouped);
    const totalHalaman = Math.ceil(dataArr.length / PER_HALAMAN);
    if (halamanStok > totalHalaman) halamanStok = totalHalaman;
    
    const startIndex = (halamanStok - 1) * PER_HALAMAN;
    const paginatedData = dataArr.slice(startIndex, startIndex + PER_HALAMAN);

    let html = `<div class="card">
      <h3>Stok Plate & Screw (Ringkasan Total)</h3>
      <div class="sub">Klik pada <strong>Nama Barang</strong> untuk melihat rincian asal gudang.</div>
      <div class="table-wrap"><table>
        <thead><tr><th>Kode</th><th>Nama Barang (Klik)</th><th>Status</th><th>Vendor</th><th class="num">Total Stok</th></tr></thead><tbody>`;
    
    paginatedData.forEach((g, i) => {
      const rowId = `detail-stok-${startIndex + i}`;
      
      // Tampilkan vendor, jika lebih dari satu gabungkan dengan koma
      const vendorText = Array.from(g.vendors).join(', ') || '-';

      html += `<tr>
        <td><strong>${escapeHtml(g.kode_barang)}</strong></td>
        <td>
          <button class="btn-detail" data-target="${rowId}" style="background:none; border:none; color:var(--primary); font-weight:600; font-size:13px; cursor:pointer; text-align:left; padding:0;">
            ${escapeHtml(g.nama_barang)}
          </button>
        </td>
        <td>${g.status_kepemilikan === 'konsinyasi' ? '<span class="badge warn">Konsinyasi</span>' : 'Milik RS'}</td>
        <td>${escapeHtml(vendorText)}</td>
        <td class="num" style="font-weight:bold;">${angka(g.total_qty)}</td>
      </tr>
      <tr id="${rowId}" style="display:none; background:#f8fbfa;">
        <td colspan="5" style="padding:10px 20px; border-bottom:2px solid var(--border);">
          <div style="font-size:12px; color:var(--text-muted); margin-bottom:6px;"><strong>Rincian Lokasi Stok:</strong></div>
          <ul style="margin:0; padding-left:20px; font-size:13px;">
            ${Object.keys(g.rincian_gudang).map(namaGudang => `<li>${escapeHtml(namaGudang)}: <strong>${angka(g.rincian_gudang[namaGudang])}</strong></li>`).join('')}
          </ul>
        </td>
      </tr>`;
    });

    html += `</tbody></table></div>
      <div class="paginasi">
        <span>Menampilkan ${startIndex + 1} - ${Math.min(startIndex + PER_HALAMAN, dataArr.length)} dari ${dataArr.length} barang</span>
        <div>
          <button class="btn-halaman" onclick="ubahHalamanStok(-1)" ${halamanStok === 1 ? 'disabled' : ''}>‹ Sebelumnya</button>
          <span style="margin: 0 10px;">Hal ${halamanStok} / ${totalHalaman}</span>
          <button class="btn-halaman" onclick="ubahHalamanStok(1)" ${halamanStok === totalHalaman ? 'disabled' : ''}>Selanjutnya ›</button>
        </div>
      </div>
    </div>`;
    pageContent.innerHTML = html;

    document.querySelectorAll('.btn-detail').forEach(btn => {
      btn.addEventListener('click', function() {
        const targetId = this.dataset.target;
        const detailRow = document.getElementById(targetId);
        if (detailRow.style.display === 'none') {
          detailRow.style.display = 'table-row'; this.style.color = 'var(--danger)';
        } else {
          detailRow.style.display = 'none'; this.style.color = 'var(--primary)';
        }
      });
    });

  } catch (err) { pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal memuat stok: ${err.message}</div></div>`; }
}

window.ubahHalamanStok = (direction) => {
  halamanStok += direction;
  renderStokPanel();
};

// ============================================================
// 4. PANEL MASTER BARANG
// ============================================================
async function renderMasterPanel() {
  try {
    const kategori = await selectView('kategori_barang');
    const master = await selectView('master_barang', { order: { column: 'kode_barang' } });
    const vendor = await selectView('vendor');

    let optKategori = kategori.map(k => `<option value="${k.nama}">${k.nama}</option>`).join('');
    let optVendor = vendor.map(v => `<option value="${v.nama}">${v.nama}</option>`).join('');

    const totalHalaman = Math.ceil(master.length / PER_HALAMAN);
    if (halamanMaster > totalHalaman) halamanMaster = totalHalaman;
    if (halamanMaster < 1) halamanMaster = 1;

    const startIndex = (halamanMaster - 1) * PER_HALAMAN;
    const paginatedMaster = master.slice(startIndex, startIndex + PER_HALAMAN);

    pageContent.innerHTML = `
      <div class="card">
        <h3>Tambah Barang Baru</h3>
        <form id="form-master">
          <div class="field-grid">
            <div class="field"><label>ID / Kode Barang *</label><input type="text" name="kode_barang" required placeholder="PL-004"></div>
            <div class="field"><label>Nama Barang *</label><input type="text" name="nama_barang" required placeholder="Plate Reconstruction 4.5mm"></div>
            <div class="field"><label>Satuan Jual *</label><input type="text" name="satuan" value="pcs" required></div>
            <div class="field"><label>Jenis Barang *</label><select name="jenis_barang" required><option value="">- Pilih -</option>${optKategori}</select></div>
            <div class="field"><label>HPP (Rp) *</label><input type="number" name="hpp" min="0" required value="0"></div>
            
            <div class="field">
              <label>Status Kepemilikan *</label>
              <select name="status_kepemilikan" id="master-status" required>
                <option value="milik_rs">Milik RS</option>
                <option value="konsinyasi">Konsinyasi</option>
              </select>
            </div>
            <div class="field">
              <label>Vendor (Khusus Konsinyasi)</label>
              <select name="vendor_name" id="master-vendor" disabled>
                <option value="">- Tanpa Vendor -</option>${optVendor}
              </select>
            </div>
            <div class="field"><label>No. Batch / Lot</label><input type="text" name="no_batch" placeholder="-"></div>
          </div>
          <button class="btn" type="submit" style="margin-top:16px;" id="btn-simpan-master">Simpan Barang</button>
          <div class="msg" id="msg-master"></div>
        </form>
      </div>

      <div class="card" style="border: 2px dashed var(--primary-light); background: #f8fbfa;">
        <h3>📤 Upload File CSV</h3>
        <div style="display:flex; gap:10px; align-items:center;">
          <input type="file" id="file-csv" accept=".csv" style="padding:8px; border:1px solid var(--border); border-radius:6px; width:100%; max-width:300px;">
          <button class="btn" id="btn-upload-csv">Upload & Import</button>
        </div>
        <div class="msg" id="msg-csv"></div>
      </div>

      <div class="card">
        <h3>Daftar Barang</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>ID</th><th>Nama Barang</th><th>Jenis</th><th>Vendor</th><th>Status</th><th class="num">HPP</th><th>Aksi</th></tr></thead><tbody>
          ${paginatedMaster.length === 0 ? '<tr><td colspan="7" class="empty">Belum ada data.</td></tr>' : ''}
          ${paginatedMaster.map(b => {
            const vnd = vendor.find(v => v.id === b.vendor_id);
            const isAktif = b.aktif !== false;
            return `<tr style="${!isAktif ? 'opacity:0.5; background:#f9f9f9;' : ''}">
              <td><strong>${escapeHtml(b.kode_barang)}</strong></td>
              <td>${escapeHtml(b.nama_barang)}</td>
              <td>${escapeHtml(b.jenis_barang || '-')}</td>
              <td>${vnd ? escapeHtml(vnd.nama) : '-'}</td>
              <td>${b.status_kepemilikan === 'konsinyasi' ? '<span class="badge warn">Konsinyasi</span>' : 'Milik RS'}</td>
              <td class="num">${rupiah(b.hpp || 0)}</td>
              <td style="white-space:nowrap;">
                ${isAktif ? `
                  <button class="btn secondary btn-edit-master" 
                    data-id="${b.id}" data-kode="${b.kode_barang}" data-nama="${b.nama_barang}" 
                    data-satuan="${b.satuan_jual || b.satuan}" data-hpp="${b.hpp}" 
                    data-jenis="${b.jenis_barang || ''}" 
                    data-status="${b.status_kepemilikan || 'milik_rs'}" data-vendor="${b.vendor_id || ''}"
                    data-batch="${b.no_batch || ''}"
                    style="padding:4px 10px;font-size:11px;margin-right:4px;">Edit</button>
                  <button class="btn secondary btn-hapus-master" data-id="${b.id}" data-kode="${b.kode_barang}" style="padding:4px 10px;font-size:11px;background:#fbeae8;color:var(--danger);">Hapus</button>
                ` : '<span style="font-size:11px;color:var(--text-muted);">Diarsipkan</span>'}
              </td>
            </tr>`;
          }).join('')}
        </tbody></table></div>
        
        <div class="paginasi">
          <span>Menampilkan ${startIndex + 1} - ${Math.min(startIndex + PER_HALAMAN, master.length)} dari ${master.length} barang</span>
          <div>
            <button class="btn-halaman" onclick="ubahHalamanMaster(-1)" ${halamanMaster === 1 ? 'disabled' : ''}>‹ Sebelumnya</button>
            <span style="margin: 0 10px;">Hal ${halamanMaster} / ${totalHalaman}</span>
            <button class="btn-halaman" onclick="ubahHalamanMaster(1)" ${halamanMaster === totalHalaman ? 'disabled' : ''}>Selanjutnya ›</button>
          </div>
        </div>
      </div>

      <!-- MODAL EDIT MASTER BARANG -->
      <div id="modal-edit-master" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:9999; align-items:center; justify-content:center;">
        <div style="background:#fff; padding:24px; border-radius:12px; width:100%; max-width:500px;">
          <h3 style="margin-bottom:16px;">Edit Master Barang</h3>
          <form id="form-edit-master">
            <input type="hidden" name="id">
            <div class="field-grid" style="grid-template-columns: 1fr 1fr;">
              <div class="field full"><label>ID Barang</label><input type="text" name="kode_barang" readonly style="background:#eee;"></div>
              <div class="field full"><label>Nama Barang *</label><input type="text" name="nama_barang" required></div>
              <div class="field"><label>Satuan *</label><input type="text" name="satuan" required></div>
              <div class="field"><label>Jenis Barang *</label><select name="jenis_barang" required><option value="">- Pilih -</option>${optKategori}</select></div>
              <div class="field"><label>HPP (Rp) *</label><input type="number" name="hpp" min="0" required></div>
              
              <div class="field">
                <label>Status Kepemilikan *</label>
                <select name="status_kepemilikan" id="edit-status" required>
                  <option value="milik_rs">Milik RS</option>
                  <option value="konsinyasi">Konsinyasi</option>
                </select>
              </div>
              <div class="field">
                <label>Vendor</label>
                <select name="vendor_name" id="edit-vendor">
                  <option value="">- Tanpa Vendor -</option>${optVendor}
                </select>
              </div>
              <div class="field full"><label>No. Batch / Lot</label><input type="text" name="no_batch"></div>
            </div>
            <div style="margin-top:20px; display:flex; gap:10px; justify-content:flex-end;">
              <button type="button" class="btn secondary" id="btn-batal-edit-master">Batal</button>
              <button type="submit" class="btn" id="btn-submit-edit-master">Simpan Perubahan</button>
            </div>
            <div class="msg" id="msg-edit-master" style="margin-top:10px;"></div>
          </form>
        </div>
      </div>
    `;

    const selStatus = document.getElementById('master-status');
    const selVendor = document.getElementById('master-vendor');
    selStatus.addEventListener('change', (e) => {
      if (e.target.value === 'milik_rs') { selVendor.value = ''; selVendor.disabled = true; } 
      else { selVendor.disabled = false; }
    });

    document.getElementById('form-master').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-simpan-master'); btn.disabled = true; btn.textContent = 'Menyimpan...';
      const msg = document.getElementById('msg-master'); msg.className = 'msg';
      const form = e.target;
      try {
        const vId = vendor.find(v => v.nama === form.vendor_name.value)?.id || null;
        const { error } = await sb.from('master_barang').insert({
          kode_barang: form.kode_barang.value.trim(), nama_barang: form.nama_barang.value.trim(), 
          satuan_jual: form.satuan.value.trim(), hpp: Number(form.hpp.value),
          jenis_barang: form.jenis_barang.value,
          status_kepemilikan: form.status_kepemilikan.value, vendor_id: vId,
          no_batch: form.no_batch.value.trim() || '-'
        });
        if (error) throw new Error(error.message);
        msg.textContent = `✅ Barang berhasil disimpan.`; msg.className = 'msg show ok';
        setTimeout(() => renderMasterPanel(), 1000);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Barang';
      }
    });

    document.getElementById('btn-upload-csv').addEventListener('click', () => {
      const fileInput = document.getElementById('file-csv');
      const file = fileInput.files[0];
      if (!file) return alert('Pilih file CSV terlebih dahulu.');
      
      const reader = new FileReader();
      reader.onload = async function(e) {
        const text = e.target.result;
        const rows = text.split('\n');
        let success = 0; let failed = 0;
        const btn = document.getElementById('btn-upload-csv');
        const msg = document.getElementById('msg-csv');
        btn.disabled = true; btn.textContent = 'Memproses...'; msg.className = 'msg';

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i].trim();
          if (!row || row.startsWith('ID,') || row.startsWith('"ID"') || row.startsWith('kode_barang')) continue;
          let cols = row.split(',');
          if (cols.length < 5) cols = row.split('\t');
          if (cols.length < 5) { failed++; continue; }

          try {
            const vName = cols[5] ? cols[5].replace(/"/g, '').trim() : '';
            const vId = vendor.find(v => v.nama === vName)?.id || null;
            
            const { error } = await sb.from('master_barang').insert({
              kode_barang: cols[0].replace(/"/g, '').trim(), 
              nama_barang: cols[1].replace(/"/g, '').trim(), 
              satuan_jual: cols[2].replace(/"/g, '').trim() || 'pcs',
              hpp: Number(cols[3].replace(/[^0-9]/g, '')) || 0,
              jenis_barang: cols[4].replace(/"/g, '').trim(), 
              vendor_id: vId,
              status_kepemilikan: (cols[6] && cols[6].toLowerCase().includes('konsinyasi')) ? 'konsinyasi' : 'milik_rs', 
              no_batch: (cols[7] ? cols[7].replace(/"/g, '').trim() : '-')
            });
            if (error) throw new Error(); success++;
          } catch (err) { failed++; }
        }
        msg.textContent = `✅ ${success} berhasil di-import. ❌ ${failed} gagal.`;
        msg.className = `msg show ${failed === 0 ? 'ok' : 'err'}`;
        if (success > 0) setTimeout(() => renderMasterPanel(), 1500);
        btn.disabled = false; btn.textContent = 'Upload & Import';
        fileInput.value = '';
      };
      reader.readAsText(file);
    });

    // HAPUS BARANG
    document.querySelectorAll('.btn-hapus-master').forEach(btn => {
      btn.addEventListener('click', async function() {
        if (!confirm(`Arsipkan barang ${this.dataset.kode}?`)) return;
        this.disabled = true; this.textContent = '...';
        try { await sb.from('master_barang').update({ aktif: false }).eq('id', this.dataset.id); renderMasterPanel(); } 
        catch (err) { alert(err.message); this.disabled = false; this.textContent = 'Hapus'; }
      });
    });

    // BUKA MODAL EDIT
    const modal = document.getElementById('modal-edit-master');
    document.querySelectorAll('.btn-edit-master').forEach(btn => {
      btn.addEventListener('click', function() {
        const f = document.getElementById('form-edit-master');
        f.id.value = this.dataset.id; f.kode_barang.value = this.dataset.kode; f.nama_barang.value = this.dataset.nama;
        f.satuan.value = this.dataset.satuan; f.hpp.value = this.dataset.hpp;
        f.jenis_barang.value = this.dataset.jenis;
        f.status_kepemilikan.value = this.dataset.status; f.no_batch.value = this.dataset.batch;
        
        const vName = vendor.find(v => v.id === this.dataset.vendor)?.nama || '';
        f.vendor_name.value = vName;

        if (f.status_kepemilikan.value === 'milik_rs') f.vendor_name.disabled = true;
        else f.vendor_name.disabled = false;
        modal.style.display = 'flex';
      });
    });

    document.getElementById('edit-status').addEventListener('change', (e) => {
      const v = document.getElementById('edit-vendor');
      if (e.target.value === 'milik_rs') { v.value = ''; v.disabled = true; } else { v.disabled = false; }
    });

    document.getElementById('btn-batal-edit-master').addEventListener('click', () => modal.style.display = 'none');

    // SUBMIT EDIT
    document.getElementById('form-edit-master').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-edit-master'); btn.disabled = true; btn.textContent = 'Menyimpan...';
      const msg = document.getElementById('msg-edit-master'); msg.className = 'msg';
      const form = e.target;
      try {
        const vId = vendor.find(v => v.nama === form.vendor_name.value)?.id || null;
        await sb.from('master_barang').update({
          nama_barang: form.nama_barang.value.trim(), satuan_jual: form.satuan.value.trim(),
          hpp: Number(form.hpp.value), jenis_barang: form.jenis_barang.value,
          status_kepemilikan: form.status_kepemilikan.value, vendor_id: vId,
          no_batch: form.no_batch.value.trim() || '-'
        }).eq('id', form.id.value);
        msg.textContent = '✅ Berhasil diupdate.'; msg.className = 'msg show ok';
        setTimeout(() => { modal.style.display = 'none'; renderMasterPanel(); }, 1000);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Perubahan';
      }
    });

  } catch (err) { pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`; }
}

window.ubahHalamanMaster = (direction) => {
  halamanMaster += direction;
  renderMasterPanel();
};

// ============================================================
// 5. PANEL PAR LEVEL
// ============================================================
async function renderParLevelPanel() {
  try {
    const gudang = await selectView('gudang');
    const vendor = await selectView('vendor');
    const master = await selectView('master_barang', { eq: { aktif: true }, order: { column: 'nama_barang' } });
    const parLevel = await selectView('par_level');

    let optGudang = gudang.map(g => `<option value="${g.id}">${g.nama}</option>`).join('');
    let optVendor = vendor.map(v => `<option value="${v.id}">${v.nama}</option>`).join('');
    let optBarang = master.map(m => `<option value="${m.kode_barang}">${m.kode_barang} - ${m.nama_barang}</option>`).join('');

    pageContent.innerHTML = `
      <div class="card">
        <h3>Setel Par Level</h3>
        <form id="form-par">
          <div class="field-grid">
            <div class="field"><label>Barang *</label><select name="barang_id" required><option value="">- Pilih -</option>${optBarang}</select></div>
            <div class="field"><label>Gudang *</label><select name="gudang_id" required>${optGudang}</select></div>
            <div class="field"><label>Status *</label><select name="status" required><option value="milik_rs">Milik RS</option><option value="konsinyasi">Konsinyasi</option></select></div>
            <div class="field"><label>Vendor (Konsinyasi)</label><select name="vendor_id"><option value="">- Tanpa Vendor -</option>${optVendor}</select></div>
            <div class="field"><label>Jumlah Standar *</label><input type="number" name="jumlah_standar" min="0" required value="1"></div>
          </div>
          <button class="btn" type="submit" style="margin-top:16px;" id="btn-simpan-par">Simpan</button>
          <div class="msg" id="msg-par"></div>
        </form>
      </div>
      <div class="card">
        <h3>Daftar Par Level</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>Barang</th><th>Gudang</th><th>Status</th><th>Vendor</th><th class="num">Standar</th></tr></thead><tbody>
          ${parLevel.length === 0 ? '<tr><td colspan="5" class="empty">Belum ada data.</td></tr>' : ''}
          ${parLevel.map(p => {
            const brg = master.find(m => m.id === p.barang_id);
            const gdg = gudang.find(g => g.id === p.gudang_id);
            const vnd = vendor.find(v => v.id === p.vendor_id);
            return `<tr>
              <td>${brg ? escapeHtml(brg.nama_barang) : '-'}</td>
              <td>${gdg ? escapeHtml(gdg.nama) : '-'}</td>
              <td>${p.status_kepemilikan === 'konsinyasi' ? '<span class="badge warn">Konsinyasi</span>' : 'Milik RS'}</td>
              <td>${vnd ? escapeHtml(vnd.nama) : '-'}</td>
              <td class="num">${angka(p.jumlah_standar)}</td>
            </tr>`;
          }).join('')}
        </tbody></table></div>
      </div>
    `;

    const selStatus = document.querySelector('#form-par [name="status"]');
    const selVendor = document.querySelector('#form-par [name="vendor_id"]');
    selStatus.addEventListener('change', (e) => {
      if (e.target.value === 'milik_rs') { selVendor.value = ''; selVendor.disabled = true; } 
      else { selVendor.disabled = false; }
    });

    document.getElementById('form-par').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-simpan-par'); btn.disabled = true; btn.textContent = 'Menyimpan...';
      const msg = document.getElementById('msg-par'); msg.className = 'msg';
      const form = e.target;
      const brg = master.find(m => m.kode_barang === form.barang_id.value);
      if(!brg) return;

      try {
        const { error } = await sb.from('par_level').insert({
          barang_id: brg.id, gudang_id: form.gudang_id.value,
          status_kepemilikan: form.status.value, vendor_id: form.vendor_id.value || null,
          jumlah_standar: Number(form.jumlah_standar.value)
        });
        if (error) throw new Error(error.message);
        msg.textContent = '✅ Par level disimpan.'; msg.className = 'msg show ok';
        setTimeout(() => renderParLevelPanel(), 1500);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan';
      }
    });
  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

// ============================================================
// 6. PANEL BARANG MASUK (Fix HPP & Search)
// ============================================================
async function renderMasukPanel() {
  try {
    const master = await selectView('master_barang', { eq: { aktif: true }, order: { column: 'nama_barang' } });
    const vendor = await selectView('vendor', { order: { column: 'nama' } });
    const riwayat = await selectView('v_kartu_stok', { eq: { jenis: 'masuk' }, order: { column: 'created_at', ascending: false }, limit: 20 });
    
    window.masterBarangCache = master; 
    
    let optBarangSearch = master.map(m => `<option value="${m.kode_barang} - ${m.nama_barang}">`).join('');
    let optVendor = vendor.map(v => `<option value="${v.id}">${v.nama}</option>`).join('');

    pageContent.innerHTML = `
      <div class="card">
        <h3>Penerimaan Barang Masuk</h3>
        <div class="sub">Ketik Kode atau Nama Barang untuk mencari.</div>
        <form id="form-masuk">
          <div class="field-grid">
            <div class="field"><label>Tanggal *</label><input type="date" name="tanggal" id="masuk-tgl" required></div>
            
            <div class="field full">
              <label>Cari Barang (Ketik Kode / Nama) *</label>
              <input type="text" id="masuk-cari-barang" list="list-barang" placeholder="Contoh: 2657 atau PLATE" required autocomplete="off">
              <datalist id="list-barang">
                ${optBarangSearch}
              </datalist>
              <input type="hidden" id="masuk-kode-barang">
            </div>
            
            <div class="field"><label>Jumlah Diterima *</label><input type="number" name="jumlah" min="1" required></div>
            <div class="field"><label>HPP (Rp) *</label><input type="number" name="harga" id="masuk-hpp" min="0" required></div>
            
            <div class="field">
              <label>Status Kepemilikan *</label>
              <select name="status" id="masuk-status" required>
                <option value="milik_rs">Milik RS</option>
                <option value="konsinyasi">Konsinyasi</option>
              </select>
            </div>
            <div class="field">
              <label>Vendor</label>
              <select name="vendor_id" id="masuk-vendor">
                <option value="">- Tanpa Vendor -</option>
                ${optVendor}
              </select>
            </div>
            <div class="field"><label>No. Batch</label><input type="text" name="no_batch" placeholder="-"></div>
          </div>
          <button class="btn" type="submit" style="margin-top:16px;" id="btn-masuk">Simpan Penerimaan</button>
          <div class="msg" id="msg-masuk"></div>
        </form>
      </div>

      <div class="card">
        <h3>Riwayat Barang Masuk (20 Terakhir)</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>Tanggal</th><th>Nama Barang</th><th>Batch</th><th>Status</th><th class="num">Jumlah</th><th class="num">HPP</th><th>Vendor</th></tr></thead><tbody>
          ${riwayat.length === 0 ? '<tr><td colspan="7" class="empty">Belum ada riwayat barang masuk.</td></tr>' : ''}
          ${riwayat.map(r => `<tr>
            <td>${new Date(r.tanggal).toLocaleDateString('id-ID')}</td>
            <td>${escapeHtml(r.nama_barang)}</td>
            <td>${escapeHtml(r.no_batch || '-')}</td>
            <td>${r.status_kepemilikan === 'konsinyasi' ? '<span class="badge warn">Konsinyasi</span>' : 'Milik RS'}</td>
            <td class="num">${angka(r.qty)}</td>
            <td class="num">${rupiah(r.harga_satuan || 0)}</td>
            <td>${escapeHtml(r.vendor || '-')}</td>
          </tr>`).join('')}
        </tbody></table></div>
      </div>
    `;

    document.getElementById('masuk-tgl').value = todayISO();

    const inputCari = document.getElementById('masuk-cari-barang');
    const inputKode = document.getElementById('masuk-kode-barang');

    inputCari.addEventListener('input', function() {
      const val = this.value;
      const barang = window.masterBarangCache.find(m => `${m.kode_barang} - ${m.nama_barang}` === val);
      
      if (barang) {
        inputKode.value = barang.kode_barang;
        document.getElementById('masuk-hpp').value = barang.hpp || 0;
        if (barang.status_kepemilikan) document.getElementById('masuk-status').value = barang.status_kepemilikan;
        if (barang.vendor_id) document.getElementById('masuk-vendor').value = barang.vendor_id;
      } else {
        inputKode.value = ""; 
      }
    });

    document.getElementById('form-masuk').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-masuk'); btn.disabled = true; btn.textContent = 'Menyimpan...';
      const msg = document.getElementById('msg-masuk'); msg.className = 'msg';

      if (!inputKode.value) {
        msg.textContent = '❌ Harap pilih barang dari daftar pencarian yang muncul.';
        msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Penerimaan'; 
        return;
      }

      const hargaInput = document.getElementById('masuk-hpp').value;
      
      try {
        await callRpc('rpc_barang_masuk', {
          p_tanggal: document.getElementById('masuk-tgl').value, 
          p_kode_barang: inputKode.value,
          p_jumlah: Number(document.querySelector('[name="jumlah"]').value), 
          p_harga: Number(hargaInput), // Menggunakan variabel HPP yang benar
          p_status_kepemilikan: document.getElementById('masuk-status').value,
          p_vendor_id: document.getElementById('masuk-vendor').value || null,
          p_no_batch: document.querySelector('[name="no_batch"]').value.trim() || '-',
          p_keterangan: null
        });
        msg.textContent = '✅ Barang masuk berhasil dicatat.'; msg.className = 'msg show ok';
        setTimeout(() => renderMasukPanel(), 1000);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Penerimaan';
      }
    });

  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

// ============================================================
// 7. PANEL MUTASI (REVISI: Status & Vendor otomatis dari Master Barang)
// ============================================================
async function renderMutasiPanel() {
  try {
    const master = await selectView('master_barang', { eq: { aktif: true }, order: { column: 'nama_barang' } });
    const gudang = await selectView('gudang');
    const vendor = await selectView('vendor');

    const riwayat = await selectView('v_kartu_stok', { eq: { jenis: 'mutasi' }, order: { column: 'created_at', ascending: false }, limit: 50 });

    let optBarang = master.map(m => `<option value="${m.kode_barang}">${m.kode_barang} - ${m.nama_barang}</option>`).join('');
    let optGudang = gudang.map(g => `<option value="${g.id}">${g.nama} (${g.tipe})</option>`).join('');
    let optVendor = vendor.map(v => `<option value="${v.id}">${v.nama}</option>`).join('');

    let gPusat = gudang.find(g => g.tipe === 'pusat')?.id || '';
    let gUnit = gudang.find(g => g.tipe === 'unit')?.id || '';

    // Lookup master barang berdasarkan kode
    const masterByKode = Object.fromEntries(master.map(m => [m.kode_barang, m]));

    pageContent.innerHTML = `
      <div class="card">
        <h3>Mutasi Barang (Farmasi ke IBS)</h3>
        <form id="form-mutasi">
          <div class="field-grid">
            <div class="field"><label>Tanggal *</label><input type="date" name="tanggal" id="mutasi-tgl" required></div>
            <div class="field"><label>Pilih Barang *</label><select name="kode_barang" required><option value="">- Pilih -</option>${optBarang}</select></div>
            <div class="field"><label>Jumlah *</label><input type="number" name="jumlah" min="1" required></div>
            <div class="field"><label>Dari Gudang *</label><select name="dari_gudang" required>${optGudang}</select></div>
            <div class="field"><label>Ke Gudang *</label><select name="ke_gudang" required>${optGudang}</select></div>
            <div class="field">
              <label>Status (otomatis dari master)</label>
              <select name="status" disabled style="background:#eee;">
                <option value="milik_rs">Milik RS</option>
                <option value="konsinyasi">Konsinyasi</option>
              </select>
            </div>
            <div class="field">
              <label>Vendor (otomatis dari master)</label>
              <select name="vendor_id" disabled style="background:#eee;">
                <option value="">- Tanpa Vendor -</option>${optVendor}
              </select>
            </div>
          </div>
          <button class="btn" type="submit" style="margin-top:16px;" id="btn-mutasi">Proses Mutasi</button>
          <div class="msg" id="msg-mutasi"></div>
        </form>
      </div>

      <div class="card">
        <h3>Riwayat Mutasi (50 Terakhir)</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>Tanggal</th><th>Barang</th><th>Batch</th><th class="num">Jumlah</th><th>Dari</th><th>Ke</th><th>Aksi</th></tr></thead><tbody>
          ${riwayat.length === 0 ? '<tr><td colspan="7" class="empty">Belum ada riwayat mutasi.</td></tr>' : ''}
          ${riwayat.map(r => `<tr>
            <td>${new Date(r.tanggal).toLocaleDateString('id-ID')}</td>
            <td>${escapeHtml(r.nama_barang)}</td>
            <td>${escapeHtml(r.no_batch || '-')}</td>
            <td class="num">${angka(r.qty)}</td>
            <td>${escapeHtml(r.dari_gudang)}</td>
            <td>${escapeHtml(r.ke_gudang)}</td>
            <td>
              <button class="btn secondary btn-edit-mutasi"
                data-id="${r.id}" data-kode="${r.kode_barang}" data-tgl="${r.tanggal}"
                data-jml="${r.qty}" data-dari="${r.dari_gudang_id || ''}" data-ke="${r.ke_gudang_id || ''}"
                style="padding:4px 10px;font-size:11px;margin-right:4px;">Edit</button>
              <button class="btn secondary btn-hapus-mutasi" data-id="${r.id}" style="padding:4px 10px;font-size:11px;background:#fbeae8;color:var(--danger);">Hapus</button>
            </td>
          </tr>`).join('')}
        </tbody></table></div>
      </div>

      <!-- MODAL EDIT MUTASI -->
      <div id="modal-edit-mutasi" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:9999; align-items:center; justify-content:center;">
        <div style="background:#fff; padding:24px; border-radius:12px; width:100%; max-width:500px;">
          <h3 style="margin-bottom:16px;">Edit Transaksi Mutasi</h3>
          <form id="form-edit-mutasi">
            <input type="hidden" name="id">
            <div class="field-grid" style="grid-template-columns: 1fr 1fr;">
              <div class="field full"><label>Tanggal *</label><input type="date" name="tanggal" required></div>
              <div class="field full"><label>Barang *</label><select name="kode_barang" required><option value="">- Pilih -</option>${optBarang}</select></div>
              <div class="field full"><label>Jumlah *</label><input type="number" name="jumlah" min="1" required></div>
              <div class="field"><label>Dari Gudang *</label><select name="dari_gudang" required>${optGudang}</select></div>
              <div class="field"><label>Ke Gudang *</label><select name="ke_gudang" required>${optGudang}</select></div>
              <div class="field">
                <label>Status (otomatis)</label>
                <select name="status" disabled style="background:#eee;">
                  <option value="milik_rs">Milik RS</option>
                  <option value="konsinyasi">Konsinyasi</option>
                </select>
              </div>
              <div class="field">
                <label>Vendor (otomatis)</label>
                <select name="vendor_id" disabled style="background:#eee;">
                  <option value="">- Tanpa Vendor -</option>${optVendor}
                </select>
              </div>
            </div>
            <div style="margin-top:20px; display:flex; gap:10px; justify-content:flex-end;">
              <button type="button" class="btn secondary" id="btn-batal-edit-mutasi">Batal</button>
              <button type="submit" class="btn" id="btn-submit-edit-mutasi">Simpan Perubahan</button>
            </div>
            <div class="msg" id="msg-edit-mutasi" style="margin-top:10px;"></div>
          </form>
        </div>
      </div>
    `;

    document.getElementById('mutasi-tgl').value = todayISO();
    const f = document.getElementById('form-mutasi');
    if (gPusat) f.dari_gudang.value = gPusat;
    if (gUnit) f.ke_gudang.value = gUnit;

    // ------------------------------------------------------------
    // Helper: isi Status & Vendor otomatis dari master barang
    // ------------------------------------------------------------
    function isiDariMaster(kode, selStatus, selVendor) {
      const b = masterByKode[kode];
      selStatus.value = b?.status_kepemilikan || 'milik_rs';
      selVendor.value = b?.vendor_id || '';
    }

    // Form utama: isi otomatis saat barang dipilih
    f.kode_barang.addEventListener('change', () => {
      isiDariMaster(f.kode_barang.value, f.status, f.vendor_id);
    });

    // ------------------------------------------------------------
    // Submit form utama
    // ------------------------------------------------------------
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-mutasi'); btn.disabled = true; btn.textContent = 'Memproses...';
      const msg = document.getElementById('msg-mutasi'); msg.className = 'msg';

      // Status & vendor diambil langsung dari master (field disabled tidak dipakai)
      const b = masterByKode[f.kode_barang.value];
      if (!b) {
        msg.textContent = '❌ Pilih barang terlebih dahulu.'; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Proses Mutasi';
        return;
      }

      try {
        await callRpc('rpc_mutasi', {
          p_tanggal: f.tanggal.value, p_kode_barang: b.kode_barang,
          p_jumlah: Number(f.jumlah.value), p_dari_gudang: f.dari_gudang.value,
          p_ke_gudang: f.ke_gudang.value,
          p_status: b.status_kepemilikan || 'milik_rs',
          p_vendor_id: b.vendor_id || null,
          p_no_batch: '-', p_keterangan: null
        });
        msg.textContent = '✅ Mutasi berhasil.'; msg.className = 'msg show ok';
        setTimeout(() => renderMutasiPanel(), 1000);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Proses Mutasi';
      }
    });

    // ------------------------------------------------------------
    // Hapus mutasi
    // ------------------------------------------------------------
    document.querySelectorAll('.btn-hapus-mutasi').forEach(btn => {
      btn.addEventListener('click', async function() {
        if (!confirm('Yakin hapus mutasi ini? Stok akan dikembalikan ke gudang asal.')) return;
        this.disabled = true; this.textContent = '...';
        try {
          await callRpc('rpc_hapus_mutasi', { p_transaksi_id: this.dataset.id });
          renderMutasiPanel();
        } catch (err) { alert(err.message); this.disabled = false; this.textContent = 'Hapus'; }
      });
    });

    // ------------------------------------------------------------
    // Modal edit
    // ------------------------------------------------------------
    const modal = document.getElementById('modal-edit-mutasi');
    const formEdit = document.getElementById('form-edit-mutasi');

    // Isi otomatis saat barang diganti di modal edit
    formEdit.kode_barang.addEventListener('change', () => {
      isiDariMaster(formEdit.kode_barang.value, formEdit.status, formEdit.vendor_id);
    });

    document.querySelectorAll('.btn-edit-mutasi').forEach(btn => {
      btn.addEventListener('click', function() {
        formEdit.id.value = this.dataset.id;
        formEdit.tanggal.value = this.dataset.tgl;
        formEdit.kode_barang.value = this.dataset.kode;
        formEdit.jumlah.value = this.dataset.jml;
        formEdit.dari_gudang.value = this.dataset.dari;
        formEdit.ke_gudang.value = this.dataset.ke;
        // Status & vendor mengikuti master barang
        isiDariMaster(this.dataset.kode, formEdit.status, formEdit.vendor_id);
        modal.style.display = 'flex';
      });
    });

    document.getElementById('btn-batal-edit-mutasi').addEventListener('click', () => modal.style.display = 'none');

    formEdit.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-edit-mutasi'); btn.disabled = true; btn.textContent = 'Menyimpan...';
      const msg = document.getElementById('msg-edit-mutasi'); msg.className = 'msg';
      const form = e.target;

      const b = masterByKode[form.kode_barang.value];
      if (!b) {
        msg.textContent = '❌ Pilih barang terlebih dahulu.'; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Perubahan';
        return;
      }

      try {
        await callRpc('rpc_edit_mutasi', {
          p_transaksi_id: form.id.value,
          p_tanggal: form.tanggal.value,
          p_kode_barang: b.kode_barang,
          p_jumlah: Number(form.jumlah.value),
          p_dari_gudang: form.dari_gudang.value,
          p_ke_gudang: form.ke_gudang.value,
          p_status: b.status_kepemilikan || 'milik_rs',
          p_vendor_id: b.vendor_id || null
        });
        msg.textContent = '✅ Berhasil diupdate.'; msg.className = 'msg show ok';
        setTimeout(() => { modal.style.display = 'none'; renderMutasiPanel(); }, 1000);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Perubahan';
      }
    });

  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

// ============================================================
// 8. PANEL PENGELUARAN (REVISI: pilih per BATCH)
// - Setiap batch/status/vendor tampil sebagai pilihan tersendiri
// - batch_id & validasi stok mengikuti baris yang dipilih
// Ganti seluruh fungsi renderKeluarPanel lama di app.js
// ============================================================
async function renderKeluarPanel() {
  try {
    const stokIBS = await selectView('v_stok_saat_ini', { order: { column: 'nama_barang' } });
    const gudangUnit = await selectView('gudang', { eq: { tipe: 'unit' } });
    const gudangIBS = gudangUnit.length > 0 ? gudangUnit[0].id : null;

    // Hanya stok di gudang IBS yang masih ada
    const stokTersedia = stokIBS.filter(s => s.gudang_id === gudangIBS && s.jumlah > 0);

    // Label unik per baris stok (kode + nama + batch + status + vendor + sisa)
    const batchOf = s => (s.no_batch && String(s.no_batch).trim()) || '-';
    const labelOf = s => {
      const status = s.status_kepemilikan === 'konsinyasi' ? 'Konsinyasi' : 'Milik RS';
      const vendor = s.vendor ? ` / ${s.vendor}` : '';
      return `${s.kode_barang} - ${s.nama_barang} | Batch ${batchOf(s)} | ${status}${vendor} | Stok ${s.jumlah}`;
    };
    const stokByLabel = new Map(stokTersedia.map(s => [labelOf(s), s]));

    const optStokSearch = stokTersedia.map(s => `<option value="${escapeHtml(labelOf(s))}"></option>`).join('');

    const riwayat = await selectView('v_laporan_pemakaian_sp', { order: { column: 'created_at', ascending: false }, limit: 50 });

    pageContent.innerHTML = `
      <div class="card">
        <h3>Pengeluaran Barang (Pasien)</h3>
        <form id="form-keluar">
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 24px;">
            <div>
              <h4 style="font-size:14px; color:var(--primary); margin-bottom:12px;">Data Barang</h4>
              <div class="field" style="margin-bottom:12px;"><label>Tanggal Pakai *</label><input type="date" name="tanggal" id="keluar-tgl" required></div>

              <div class="field" style="margin-bottom:12px;">
                <label>Cari Barang / Batch (IBS) *</label>
                <input type="text" id="keluar-cari-barang" list="list-barang-ibs" placeholder="Ketik kode, nama, atau batch..." required autocomplete="off">
                <datalist id="list-barang-ibs">${optStokSearch}</datalist>
              </div>

              <div class="field" style="margin-bottom:12px;">
                <label>Batch Terpilih</label>
                <input type="text" id="keluar-info-stok" readonly style="background:#f4f7f6; font-weight:bold; color:var(--primary);" placeholder="Pilih dari daftar pencarian">
              </div>

              <div class="field" style="margin-bottom:12px;"><label>Jumlah Dipakai *</label><input type="number" name="jumlah" min="1" required></div>
            </div>

            <div>
              <h4 style="font-size:14px; color:var(--primary); margin-bottom:12px;">Data Pasien</h4>
              <div class="field" style="margin-bottom:12px;"><label>Nama Pasien *</label><input type="text" name="nama_pasien" required placeholder="Budi Santoso"></div>
              <div class="field" style="margin-bottom:12px;"><label>No. Rekam Medik *</label><input type="text" name="no_rm" required placeholder="123456"></div>
              <div class="field" style="margin-bottom:12px;"><label>Tujuan / Prosedur *</label><input type="text" name="tujuan" required placeholder="ORIF Femur, dll."></div>
            </div>
          </div>
          <div style="margin-top:16px; border-top:1px dashed var(--border); padding-top:16px;">
            <button class="btn" type="submit" id="btn-keluar">Simpan Pengeluaran</button>
          </div>
          <div class="msg" id="msg-keluar"></div>
        </form>
      </div>

      <div class="card">
        <h3>Riwayat Pengeluaran (50 Terakhir)</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>Tanggal</th><th>Pasien (RM)</th><th>Barang</th><th>Batch</th><th>Status</th><th class="num">Jumlah</th><th>Aksi</th></tr></thead><tbody>
          ${riwayat.length === 0 ? '<tr><td colspan="7" class="empty">Belum ada riwayat.</td></tr>' : ''}
          ${riwayat.map(r => `<tr>
            <td>${new Date(r.tanggal).toLocaleDateString('id-ID')}</td>
            <td>${escapeHtml(r.nama_pasien)} <br><small>${escapeHtml(r.no_rekam_medik)}</small></td>
            <td>${escapeHtml(r.nama_barang)}</td>
            <td>${escapeHtml(r.no_batch || '-')}</td>
            <td>${r.status_kepemilikan === 'konsinyasi' ? '<span class="badge warn">Konsinyasi</span>' : 'Milik RS'}</td>
            <td class="num">${angka(Math.abs(r.jumlah))}</td>
            <td>
              <button class="btn secondary btn-edit-keluar" data-id="${r.id}" data-tgl="${r.tanggal}" data-jml="${Math.abs(r.jumlah)}" data-pasien="${escapeHtml(r.nama_pasien)}" data-rm="${escapeHtml(r.no_rekam_medik)}" data-tujuan="${escapeHtml(r.tujuan)}" style="padding:4px 10px;font-size:11px;margin-right:4px;">Edit</button>
              <button class="btn secondary btn-hapus-keluar" data-id="${r.id}" style="padding:4px 10px;font-size:11px;background:#fbeae8;color:var(--danger);">Hapus</button>
            </td>
          </tr>`).join('')}
        </tbody></table></div>
      </div>

      <!-- MODAL EDIT -->
      <div id="modal-edit-keluar" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:9999; align-items:center; justify-content:center;">
        <div style="background:#fff; padding:24px; border-radius:12px; width:100%; max-width:500px;">
          <h3 style="margin-bottom:16px;">Edit Pengeluaran</h3>
          <form id="form-edit-keluar">
            <input type="hidden" name="id">
            <div class="field-grid" style="grid-template-columns: 1fr 1fr;">
              <div class="field full"><label>Tanggal *</label><input type="date" name="tanggal" required></div>
              <div class="field full"><label>Jumlah Dipakai *</label><input type="number" name="jumlah" min="1" required></div>
              <div class="field full"><label>Nama Pasien *</label><input type="text" name="nama_pasien" required></div>
              <div class="field full"><label>No. RM *</label><input type="text" name="no_rm" required></div>
              <div class="field full"><label>Tujuan *</label><input type="text" name="tujuan" required></div>
            </div>
            <div style="margin-top:20px; display:flex; gap:10px; justify-content:flex-end;">
              <button type="button" class="btn secondary" id="btn-batal-edit-keluar">Batal</button>
              <button type="submit" class="btn" id="btn-submit-edit-keluar">Simpan Perubahan</button>
            </div>
            <div class="msg" id="msg-edit-keluar" style="margin-top:10px;"></div>
          </form>
        </div>
      </div>
    `;

    document.getElementById('keluar-tgl').value = todayISO();

    // ==========================================
    // PILIH BATCH: simpan baris stok yang dipilih
    // ==========================================
    const form = document.getElementById('form-keluar');
    const inputCari = document.getElementById('keluar-cari-barang');
    const infoStok = document.getElementById('keluar-info-stok');
    let stokTerpilih = null;

    inputCari.addEventListener('input', function() {
      stokTerpilih = stokByLabel.get(this.value) || null;
      if (stokTerpilih) {
        const s = stokTerpilih;
        infoStok.value = `Batch ${batchOf(s)} · sisa ${angka(s.jumlah)} ${s.satuan || ''} · ${s.status_kepemilikan === 'konsinyasi' ? 'Konsinyasi' : 'Milik RS'}`;
        form.jumlah.max = s.jumlah;
      } else {
        infoStok.value = '';
        form.jumlah.removeAttribute('max');
      }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-keluar'); btn.disabled = true; btn.textContent = 'Memproses...';
      const msg = document.getElementById('msg-keluar'); msg.className = 'msg';
      const fail = (t) => { msg.textContent = '❌ ' + t; msg.className = 'msg show err'; btn.disabled = false; btn.textContent = 'Simpan Pengeluaran'; };

      if (!stokTerpilih) return fail('Harap pilih barang/batch dari daftar pencarian yang muncul.');

      const jumlah = Number(form.jumlah.value);
      if (jumlah > stokTerpilih.jumlah) {
        return fail(`Stok batch ${batchOf(stokTerpilih)} tidak cukup. Tersedia: ${stokTerpilih.jumlah}`);
      }

      try {
        await callRpc('rpc_pengeluaran', {
          p_tanggal: form.tanggal.value,
          p_kode_barang: stokTerpilih.kode_barang,
          p_batch_id: stokTerpilih.batch_id,
          p_jumlah: jumlah,
          p_nama_pasien: form.nama_pasien.value.trim(),
          p_no_rm: form.no_rm.value.trim(),
          p_tujuan: form.tujuan.value.trim()
        });
        msg.textContent = '✅ Pengeluaran dicatat.'; msg.className = 'msg show ok';
        setTimeout(() => renderKeluarPanel(), 1000);
      } catch (err) {
        fail(err.message);
      }
    });

    // Hapus
    document.querySelectorAll('.btn-hapus-keluar').forEach(btn => {
      btn.addEventListener('click', async function() {
        if (!confirm('Batalkan pengeluaran ini? Stok akan kembali ke IBS.')) return;
        this.disabled = true; this.textContent = '...';
        try {
          await callRpc('rpc_hapus_pengeluaran', { p_transaksi_id: this.dataset.id });
          renderKeluarPanel();
        } catch (err) { alert(err.message); this.disabled = false; this.textContent = 'Hapus'; }
      });
    });

    // Modal edit
    const modal = document.getElementById('modal-edit-keluar');
    const formEdit = document.getElementById('form-edit-keluar');
    document.querySelectorAll('.btn-edit-keluar').forEach(btn => {
      btn.addEventListener('click', function() {
        formEdit.id.value = this.dataset.id; formEdit.tanggal.value = this.dataset.tgl; formEdit.jumlah.value = this.dataset.jml;
        formEdit.nama_pasien.value = this.dataset.pasien; formEdit.no_rm.value = this.dataset.rm; formEdit.tujuan.value = this.dataset.tujuan;
        modal.style.display = 'flex';
      });
    });

    document.getElementById('btn-batal-edit-keluar').addEventListener('click', () => modal.style.display = 'none');

    formEdit.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-edit-keluar'); btn.disabled = true; btn.textContent = 'Menyimpan...';
      const msg = document.getElementById('msg-edit-keluar'); msg.className = 'msg';
      try {
        await callRpc('rpc_edit_pengeluaran', {
          p_transaksi_id: formEdit.id.value, p_tanggal: formEdit.tanggal.value, p_jumlah: Number(formEdit.jumlah.value),
          p_nama_pasien: formEdit.nama_pasien.value.trim(), p_no_rm: formEdit.no_rm.value.trim(), p_tujuan: formEdit.tujuan.value.trim()
        });
        msg.textContent = '✅ Berhasil diupdate.'; msg.className = 'msg show ok';
        setTimeout(() => { modal.style.display = 'none'; renderKeluarPanel(); }, 1000);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Perubahan';
      }
    });

  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

    // ==========================================
    // PILIH BATCH: simpan baris stok yang dipilih
    // ==========================================
    const form = document.getElementById('form-keluar');
    const inputCari = document.getElementById('keluar-cari-barang');
    const infoStok = document.getElementById('keluar-info-stok');
    let stokTerpilih = null;

    inputCari.addEventListener('input', function() {
      stokTerpilih = stokByLabel.get(this.value) || null;
      if (stokTerpilih) {
        const s = stokTerpilih;
        infoStok.value = `Batch ${batchOf(s)} · sisa ${angka(s.jumlah)} ${s.satuan || ''} · ${s.status_kepemilikan === 'konsinyasi' ? 'Konsinyasi' : 'Milik RS'}`;
        form.jumlah.max = s.jumlah;
      } else {
        infoStok.value = '';
        form.jumlah.removeAttribute('max');
      }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-keluar'); btn.disabled = true; btn.textContent = 'Memproses...';
      const msg = document.getElementById('msg-keluar'); msg.className = 'msg';
      const fail = (t) => { msg.textContent = '❌ ' + t; msg.className = 'msg show err'; btn.disabled = false; btn.textContent = 'Simpan Pengeluaran'; };

      if (!stokTerpilih) return fail('Harap pilih barang/batch dari daftar pencarian yang muncul.');

      const jumlah = Number(form.jumlah.value);
      if (jumlah > stokTerpilih.jumlah) {
        return fail(`Stok batch ${batchOf(stokTerpilih)} tidak cukup. Tersedia: ${stokTerpilih.jumlah}`);
      }

      try {
        await callRpc('rpc_pengeluaran', {
          p_tanggal: form.tanggal.value,
          p_kode_barang: stokTerpilih.kode_barang,
          p_batch_id: stokTerpilih.batch_id,
          p_jumlah: jumlah,
          p_nama_pasien: form.nama_pasien.value.trim(),
          p_no_rm: form.no_rm.value.trim(),
          p_tujuan: form.tujuan.value.trim()
        });
        msg.textContent = '✅ Pengeluaran dicatat.'; msg.className = 'msg show ok';
        setTimeout(() => renderKeluarPanel(), 1000);
      } catch (err) {
        fail(err.message);
      }
    });

    // Hapus
    document.querySelectorAll('.btn-hapus-keluar').forEach(btn => {
      btn.addEventListener('click', async function() {
        if (!confirm('Batalkan pengeluaran ini? Stok akan kembali ke IBS.')) return;
        this.disabled = true; this.textContent = '...';
        try {
          await callRpc('rpc_hapus_pengeluaran', { p_transaksi_id: this.dataset.id });
          renderKeluarPanel();
        } catch (err) { alert(err.message); this.disabled = false; this.textContent = 'Hapus'; }
      });
    });

    // Modal edit
    const modal = document.getElementById('modal-edit-keluar');
    const formEdit = document.getElementById('form-edit-keluar');
    document.querySelectorAll('.btn-edit-keluar').forEach(btn => {
      btn.addEventListener('click', function() {
        formEdit.id.value = this.dataset.id; formEdit.tanggal.value = this.dataset.tgl; formEdit.jumlah.value = this.dataset.jml;
        formEdit.nama_pasien.value = this.dataset.pasien; formEdit.no_rm.value = this.dataset.rm; formEdit.tujuan.value = this.dataset.tujuan;
        modal.style.display = 'flex';
      });
    });

    document.getElementById('btn-batal-edit-keluar').addEventListener('click', () => modal.style.display = 'none');

    formEdit.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-edit-keluar'); btn.disabled = true; btn.textContent = 'Menyimpan...';
      const msg = document.getElementById('msg-edit-keluar'); msg.className = 'msg';
      try {
        await callRpc('rpc_edit_pengeluaran', {
          p_transaksi_id: formEdit.id.value, p_tanggal: formEdit.tanggal.value, p_jumlah: Number(formEdit.jumlah.value),
          p_nama_pasien: formEdit.nama_pasien.value.trim(), p_no_rm: formEdit.no_rm.value.trim(), p_tujuan: formEdit.tujuan.value.trim()
        });
        msg.textContent = '✅ Berhasil diupdate.'; msg.className = 'msg show ok';
        setTimeout(() => { modal.style.display = 'none'; renderKeluarPanel(); }, 1000);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Perubahan';
      }
    });

  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

    // ==========================================
    // LOGIKA SEARCH & AUTO-FILL STOK IBS
    // ==========================================
    const inputCari = document.getElementById('keluar-cari-barang');
    const inputKode = document.getElementById('keluar-kode-barang');
    const infoStok = document.getElementById('keluar-info-stok');

    inputCari.addEventListener('input', function() {
      const val = this.value;
      // Cocokkan teks input dengan data di cache
      const barang = window.stokIBSCache.find(s => `${s.kode_barang} - ${s.nama_barang}` === val);
      
      if (barang) {
        inputKode.value = barang.kode_barang; 
        // Tampilkan info jumlah di kolom readonly
        infoStok.value = `${angka(barang.jumlah)} ${barang.satuan} (${barang.status_kepemilikan === 'konsinyasi' ? 'Konsinyasi' : 'Milik RS'})`; 
      } else {
        inputKode.value = ""; 
        infoStok.value = ""; 
      }
    });

    // Submit Form
    document.getElementById('form-keluar').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-keluar'); btn.disabled = true; btn.textContent = 'Memproses...';
      const msg = document.getElementById('msg-keluar'); msg.className = 'msg';

      if (!inputKode.value) {
        msg.textContent = '❌ Harap pilih barang dari daftar pencarian yang muncul.';
        msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Pengeluaran';
        return;
      }

      const jumlahInput = Number(document.querySelector('[name="jumlah"]').value);
      const barang = window.stokIBSCache.find(s => s.kode_barang === inputKode.value);

      if (barang && jumlahInput > barang.jumlah) {
        msg.textContent = `❌ Stok tidak cukup. Tersedia: ${barang.jumlah}`;
        msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Pengeluaran';
        return;
      }

      try {
        await callRpc('rpc_pengeluaran', {
          p_tanggal: document.getElementById('keluar-tgl').value, 
          p_kode_barang: inputKode.value, 
          p_batch_id: barang.batch_id, 
          p_jumlah: jumlahInput, 
          p_nama_pasien: document.querySelector('[name="nama_pasien"]').value.trim(), 
          p_no_rm: document.querySelector('[name="no_rm"]').value.trim(), 
          p_tujuan: document.querySelector('[name="tujuan"]').value.trim()
        });
        msg.textContent = '✅ Pengeluaran dicatat.'; msg.className = 'msg show ok';
        setTimeout(() => renderKeluarPanel(), 1000);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Pengeluaran';
      }
    });

    // Logika Hapus
    document.querySelectorAll('.btn-hapus-keluar').forEach(btn => {
      btn.addEventListener('click', async function() {
        if (!confirm('Batalkan pengeluaran ini? Stok akan kembali ke IBS.')) return;
        this.disabled = true; this.textContent = '...';
        try {
          await callRpc('rpc_hapus_pengeluaran', { p_transaksi_id: this.dataset.id });
          renderKeluarPanel();
        } catch (err) { alert(err.message); this.disabled = false; this.textContent = 'Hapus'; }
      });
    });

    // Logika Buka Modal Edit
    const modal = document.getElementById('modal-edit-keluar');
    document.querySelectorAll('.btn-edit-keluar').forEach(btn => {
      btn.addEventListener('click', function() {
        const form = document.getElementById('form-edit-keluar');
        form.id.value = this.dataset.id; form.tanggal.value = this.dataset.tgl; form.jumlah.value = this.dataset.jml;
        form.nama_pasien.value = this.dataset.pasien; form.no_rm.value = this.dataset.rm; form.tujuan.value = this.dataset.tujuan;
        modal.style.display = 'flex';
      });
    });

    document.getElementById('btn-batal-edit-keluar').addEventListener('click', () => modal.style.display = 'none');

    // Logika Submit Edit
    document.getElementById('form-edit-keluar').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-edit-keluar'); btn.disabled = true; btn.textContent = 'Menyimpan...';
      const msg = document.getElementById('msg-edit-keluar'); msg.className = 'msg';
      const form = e.target;
      try {
        await callRpc('rpc_edit_pengeluaran', {
          p_transaksi_id: form.id.value, p_tanggal: form.tanggal.value, p_jumlah: Number(form.jumlah.value),
          p_nama_pasien: form.nama_pasien.value.trim(), p_no_rm: form.no_rm.value.trim(), p_tujuan: form.tujuan.value.trim()
        });
        msg.textContent = '✅ Berhasil diupdate.'; msg.className = 'msg show ok';
        setTimeout(() => { modal.style.display = 'none'; renderKeluarPanel(); }, 1000);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Perubahan';
      }
    });

  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

// ============================================================
// 9. FITUR BADGE MERAH (NOTIFIKASI KONSINYASI)
// ============================================================
async function cekBadgeNotifikasi() {
  try {
    const notif = await selectView('v_notifikasi_konsinyasi_open');
    const badge = document.getElementById('badge-notif');
    if (notif.length > 0) {
      badge.textContent = notif.length;
      badge.classList.add('show');
    } else {
      badge.classList.remove('show');
    }
  } catch (err) {
    console.error('Gagal cek notif:', err);
  }
}

setInterval(() => {
  if (currentUser) cekBadgeNotifikasi();
}, 30000);

// ============================================================
// 10. PANEL NOTIFIKASI KONSINYASI
// ============================================================
async function renderNotifikasiPanel() {
  try {
    const notif = await selectView('v_notifikasi_konsinyasi_open');
    
    let html = `<div class="card">
      <h3>🔔 Notifikasi Re-order Konsinyasi</h3>
      <div class="sub">Daftar barang titipan (konsinyasi) yang stoknya menipis dan perlu di-reorder ke distributor.</div>`;

    if (notif.length === 0) {
      html += `<div class="empty">Tidak ada notifikasi. Semua stok konsinyasi aman.</div>`;
    } else {
      html += `<div class="table-wrap"><table>
        <thead><tr><th>Tanggal</th><th>Barang</th><th>Vendor</th><th>Gudang</th><th class="num">Par Level</th><th class="num">Sisa Stok</th><th class="num">Perlu Re-order</th><th>Aksi</th></tr></thead><tbody>`;
      
      notif.forEach(n => {
        html += `<tr>
          <td>${new Date(n.created_at).toLocaleDateString('id-ID')}</td>
          <td><strong>${escapeHtml(n.nama_barang)}</strong></td>
          <td>${escapeHtml(n.vendor)}</td>
          <td>${escapeHtml(n.gudang_stok)}</td>
          <td class="num">${angka(n.par_level)}</td>
          <td class="num">${angka(n.stok_saat_trigger)}</td>
          <td class="num" style="color:var(--danger);font-weight:bold;">+${angka(n.perlu_reorder)}</td>
          <td><button class="btn secondary btn-selesai" data-id="${n.id}">Tandai Selesai</button></td>
        </tr>`;
      });
      html += `</tbody></table></div>`;
    }
    html += `</div>`;
    pageContent.innerHTML = html;

    document.querySelectorAll('.btn-selesai').forEach(btn => {
      btn.addEventListener('click', async function() {
        if(!confirm('Yakin barang sudah di-reorder / notifikasi selesai?')) return;
        this.disabled = true; this.textContent = 'Memproses...';
        try {
          await callRpc('rpc_resolve_notifikasi', { p_id: this.dataset.id, p_status: 'selesai' });
          renderNotifikasiPanel();
          cekBadgeNotifikasi();
        } catch (err) {
          alert(err.message);
          this.disabled = false; this.textContent = 'Tandai Selesai';
        }
      });
    });

  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

// ============================================================
// 11. PANEL LAPORAN PEMAKAIAN
// ============================================================
async function renderPemakaianPanel() {
  try {
    const vendor = await selectView('vendor');
    let optVendor = vendor.map(v => `<option value="${v.nama}">${v.nama}</option>`).join('');

    pageContent.innerHTML = `
      <div class="card">
        <h3>Laporan Pemakaian (Lampiran SP)</h3>
        <div class="sub">Rekap pemakaian pasien untuk diserahkan ke distributor sebagai lampiran SP.</div>
        <div class="field-grid" style="grid-template-columns: 1fr 1fr 1fr auto;">
          <div class="field">
            <label>Dari Tanggal</label>
            <input type="date" id="lap-mulai">
          </div>
          <div class="field">
            <label>Sampai Tanggal</label>
            <input type="date" id="lap-akhir">
          </div>
          <div class="field">
            <label>Vendor (Konsinyasi)</label>
            <select id="lap-vendor"><option value="">Semua Vendor</option>${optVendor}</select>
          </div>
          <button class="btn" id="btn-lap-tampil" style="margin-top:20px;">Tampilkan</button>
        </div>
      </div>
      <div id="lap-hasil"></div>
    `;

    document.getElementById('lap-mulai').value = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0,10);
    document.getElementById('lap-akhir').value = todayISO();

    document.getElementById('btn-lap-tampil').addEventListener('click', async () => {
      const btn = document.getElementById('btn-lap-tampil');
      const mulai = document.getElementById('lap-mulai').value;
      const akhir = document.getElementById('lap-akhir').value;
      const vnd = document.getElementById('lap-vendor').value;

      btn.disabled = true; btn.textContent = 'Memuat...';

      try {
        let q = sb.from('v_laporan_pemakaian_sp').select('*').eq('status_kepemilikan', 'konsinyasi');
        if (mulai) q = q.gte('tanggal', mulai);
        if (akhir) q = q.lte('tanggal', akhir);
        if (vnd) q = q.eq('vendor', vnd);
        
        const { data, error } = await q.order('tanggal', { ascending: true });
        if (error) throw new Error(error.message);

        const container = document.getElementById('lap-hasil');
        if (data.length === 0) {
          container.innerHTML = '<div class="card"><div class="empty">Tidak ada pemakaian konsinyasi pada periode ini.</div></div>';
          return;
        }

        let html = `<div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h3 style="margin:0;">Data Pemakaian Periode ${mulai || 'Awal'} s/d ${akhir || 'Akhir'}</h3>
            <button class="btn secondary" id="btn-export-csv">⬇ Export CSV</button>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>No</th><th>Tanggal</th><th>Nama Pasien</th><th>No. RM</th><th>Nama Barang</th><th>Batch</th><th class="num">Jumlah</th><th>Tujuan</th></tr></thead><tbody>`;
        
        let totalQty = 0;
        data.forEach((r, i) => {
          totalQty += Math.abs(r.jumlah);
          const tglIndo = new Date(r.tanggal).toLocaleDateString('id-ID');
          
          html += `<tr>
            <td>${i + 1}</td>
            <td>${tglIndo}</td>
            <td>${escapeHtml(r.nama_pasien)}</td>
            <td>${escapeHtml(r.no_rekam_medik)}</td>
            <td>${escapeHtml(r.nama_barang)}</td>
            <td>${escapeHtml(r.no_batch || '-')}</td>
            <td class="num">${angka(Math.abs(r.jumlah))}</td>
            <td>${escapeHtml(r.tujuan)}</td>
          </tr>`;
        });
        html += `</tbody></table></div>
          <div class="totals"><div><span class="l">Total Terpakai</span><span class="n">${angka(totalQty)}</span></div></div>
        </div>`;
        
        container.innerHTML = html;

        document.getElementById('btn-export-csv').addEventListener('click', () => {
          let csvContent = "data:text/csv;charset=utf-8,";
          csvContent += "Tanggal,Nama Pasien,No Rekam Medik,Nama Barang,Batch,Jumlah,Tujuan\n";
          data.forEach(r => {
            const tglIndo = new Date(r.tanggal).toLocaleDateString('id-ID');
            csvContent += `"${tglIndo}","${r.nama_pasien}","${r.no_rekam_medik}","${r.nama_barang}","${r.no_batch || '-'}",${Math.abs(r.jumlah)},"${r.tujuan}"\n`;
          });
          const encodedUri = encodeURI(csvContent);
          const link = document.createElement("a");
          link.setAttribute("href", encodedUri);
          link.setAttribute("download", `Lampiran_SP_${mulai || 'All'}_sd_${akhir || 'All'}.csv`);
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        });

      } catch (err) {
        document.getElementById('lap-hasil').innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
      } finally {
        btn.disabled = false; btn.textContent = 'Tampilkan';
      }
    });
  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

// ============================================================
// 12. PANEL KARTU STOK
// ============================================================
async function renderKartuStokPanel() {
  try {
    const master = await selectView('master_barang', { eq: { aktif: true }, order: { column: 'nama_barang' } });
    let optBarang = master.map(m => `<option value="${m.kode_barang}">${m.kode_barang} - ${m.nama_barang}</option>`).join('');

    pageContent.innerHTML = `
      <div class="card">
        <h3>Kartu Stok Barang</h3>
        <div class="sub">Lacak riwayat keluar-masuk barang secara detail (Buku Besar).</div>
        <div class="field-grid" style="grid-template-columns: 1fr auto;">
          <div class="field">
            <label>Pilih Barang *</label>
            <select id="kartu-barang" required><option value="">- Pilih Barang -</option>${optBarang}</select>
          </div>
          <button class="btn" id="btn-kartu-tampil" style="margin-top:20px;">Tampilkan Riwayat</button>
        </div>
      </div>
      <div id="kartu-hasil"></div>
    `;

    document.getElementById('btn-kartu-tampil').addEventListener('click', async () => {
      const kode = document.getElementById('kartu-barang').value;
      if(!kode) return alert('Pilih barang terlebih dahulu.');
      
      const btn = document.getElementById('btn-kartu-tampil'); btn.disabled = true; btn.textContent = 'Memuat...';
      const container = document.getElementById('kartu-hasil');
      container.innerHTML = '<div class="card"><div class="empty">Mengambil data...</div></div>';

      try {
        const data = await selectView('v_kartu_stok', { eq: { kode_barang: kode }, order: { column: 'created_at', ascending: true } });

        if (data.length === 0) {
          container.innerHTML = '<div class="card"><div class="empty">Belum ada transaksi untuk barang ini.</div></div>';
          return;
        }

        let html = `<div class="card"><h3>Riwayat: ${escapeHtml(data[0].nama_barang)}</h3>
          <div class="table-wrap"><table>
            <thead><tr><th>Tanggal</th><th>Jenis</th><th>Gudang (Dari/Ke)</th><th class="num">Masuk</th><th class="num">Keluar</th><th>Keterangan</th></tr></thead><tbody>`;
        
        data.forEach(r => {
          const isMasuk = r.qty > 0;
          html += `<tr>
            <td>${new Date(r.tanggal).toLocaleDateString('id-ID')}</td>
            <td><strong>${r.jenis.toUpperCase()}</strong></td>
            <td>${r.dari_gudang ? 'Dari: ' + r.dari_gudang : ''} ${r.ke_gudang ? 'Ke: ' + r.ke_gudang : ''}</td>
            <td class="num" style="color:var(--success);">${isMasuk ? '+' + angka(r.qty) : ''}</td>
            <td class="num" style="color:var(--danger);">${!isMasuk ? angka(Math.abs(r.qty)) : ''}</td>
            <td>${escapeHtml(r.nama_pasien || r.alasan || r.vendor || '-')}</td>
          </tr>`;
        });
        html += `</tbody></table></div></div>`;
        container.innerHTML = html;

      } catch (err) {
        container.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
      } finally {
        btn.disabled = false; btn.textContent = 'Tampilkan Riwayat';
      }
    });
  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

// ============================================================
// 13. PANEL PENYESUAIAN STOK (REVISI Opsi B)
// - Status & Vendor otomatis dari master_barang (read-only)
// - No. Batch dipilih dari stok yang ada di gudang terpilih
//   (atau "Batch baru" khusus penyesuaian Tambah)
// Ganti seluruh fungsi renderPenyesuaianPanel lama di app.js
// ============================================================
async function renderPenyesuaianPanel() {
  try {
    const gudang = await selectView('gudang');
    const master = await selectView('master_barang', { eq: { aktif: true }, order: { column: 'nama_barang' } });
    const vendor = await selectView('vendor', { order: { column: 'nama' } });
    const stok = await selectView('v_stok_saat_ini');
    const riwayat = await selectView('v_kartu_stok', { eq: { jenis: 'penyesuaian' }, order: { column: 'created_at', ascending: false }, limit: 50 });

    const masterByKode = Object.fromEntries(master.map(m => [m.kode_barang, m]));
    const vendorById = Object.fromEntries(vendor.map(v => [v.id, v.nama]));
    const labelStatus = s => (s === 'konsinyasi' ? 'Konsinyasi' : 'Milik RS');
    const batchOf = s => (s.no_batch && String(s.no_batch).trim()) || '-';

    const optGudang = gudang.map(g => `<option value="${g.id}">${escapeHtml(g.nama)}</option>`).join('');
    const optBarang = master.map(m => `<option value="${escapeHtml(m.kode_barang)}">${escapeHtml(m.kode_barang)} - ${escapeHtml(m.nama_barang)}</option>`).join('');

    pageContent.innerHTML = `
      <div class="card">
        <h3>Catat Penyesuaian Stok</h3>
        <div class="sub">Status, vendor, dan batch mengikuti data barang & stok yang ada.</div>
        <form id="form-penyesuaian">
          <div class="field-grid">
            <div class="field"><label>Tanggal *</label><input type="date" name="tanggal" id="pny-tgl" required></div>
            <div class="field"><label>Pilih Barang *</label><select name="kode_barang" required><option value="">- Pilih -</option>${optBarang}</select></div>
            <div class="field"><label>Gudang *</label><select name="gudang_id" required>${optGudang}</select></div>
            <div class="field">
              <label>Jenis *</label>
              <select name="jenis" required>
                <option value="tambah">Tambah (Fisik > Sistem)</option>
                <option value="kurang">Kurang (Fisik < Sistem / Rusak)</option>
              </select>
            </div>
            <div class="field"><label>Jumlah *</label><input type="number" name="jumlah" min="1" required></div>

            <div class="field"><label>Status Kepemilikan (otomatis)</label><input type="text" id="pny-status" readonly style="background:#eee;" placeholder="-"></div>
            <div class="field"><label>Vendor (otomatis)</label><input type="text" id="pny-vendor" readonly style="background:#eee;" placeholder="-"></div>

            <div class="field">
              <label>No. Batch *</label>
              <select id="pny-batch" required></select>
              <input type="text" id="pny-batch-baru" placeholder="Ketik no. batch baru" style="display:none; margin-top:6px;">
            </div>

            <div class="field full"><label>Alasan *</label><input type="text" name="alasan" required placeholder="Contoh: Barang rusak / Selisih opname"></div>
          </div>
          <button class="btn" type="submit" style="margin-top:16px;" id="btn-pny">Simpan Penyesuaian</button>
          <div class="msg" id="msg-pny"></div>
        </form>
      </div>

      <div class="card">
        <h3>Riwayat Penyesuaian (50 Terakhir)</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>Tanggal</th><th>Barang</th><th>Gudang</th><th>Batch</th><th>Status/Vendor</th><th>Jenis</th><th class="num">Jumlah</th><th>Aksi</th></tr></thead><tbody>
          ${riwayat.length === 0 ? '<tr><td colspan="8" class="empty">Belum ada riwayat penyesuaian.</td></tr>' : ''}
          ${riwayat.map(r => {
            const isTambah = r.qty > 0;
            return `<tr>
              <td>${new Date(r.tanggal).toLocaleDateString('id-ID')}</td>
              <td>${escapeHtml(r.nama_barang)}</td>
              <td>${escapeHtml(r.dari_gudang || r.ke_gudang || '-')}</td>
              <td>${escapeHtml(r.no_batch || '-')}</td>
              <td>
                ${r.status_kepemilikan === 'konsinyasi' ? '<span class="badge warn">Konsinyasi</span>' : 'Milik RS'}<br>
                <small>${escapeHtml(r.vendor || '-')}</small>
              </td>
              <td style="color:${isTambah ? 'var(--success)' : 'var(--danger)'}; font-weight:600;">${isTambah ? 'Tambah' : 'Kurang'}</td>
              <td class="num">${angka(Math.abs(r.qty))}</td>
              <td>
                <button class="btn secondary btn-edit-pny"
                  data-id="${r.id}"
                  data-tgl="${r.tanggal}"
                  data-jenis="${isTambah ? 'tambah' : 'kurang'}"
                  data-jml="${Math.abs(r.qty)}"
                  data-alasan="${escapeHtml(r.alasan || '')}"
                  data-status="${r.status_kepemilikan || 'milik_rs'}"
                  data-vendor="${r.vendor_id || ''}"
                  data-batch="${escapeHtml(r.no_batch || '-')}"
                  style="padding:4px 10px;font-size:11px;margin-right:4px;">Edit</button>
                <button class="btn secondary btn-hapus-pny" data-id="${r.id}" style="padding:4px 10px;font-size:11px;background:#fbeae8;color:var(--danger);">Hapus</button>
              </td>
            </tr>`;
          }).join('')}
        </tbody></table></div>
      </div>

      <!-- MODAL EDIT PENYESUAIAN -->
      <div id="modal-edit-pny" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:9999; align-items:center; justify-content:center;">
        <div style="background:#fff; padding:24px; border-radius:12px; width:100%; max-width:500px;">
          <h3 style="margin-bottom:16px;">Edit Penyesuaian</h3>
          <form id="form-edit-pny">
            <input type="hidden" name="id">
            <input type="hidden" name="status_val">
            <input type="hidden" name="vendor_val">
            <div class="field-grid" style="grid-template-columns: 1fr 1fr;">
              <div class="field full"><label>Tanggal *</label><input type="date" name="tanggal" required></div>
              <div class="field"><label>Jenis *</label><select name="jenis" required><option value="tambah">Tambah</option><option value="kurang">Kurang</option></select></div>
              <div class="field"><label>Jumlah *</label><input type="number" name="jumlah" min="1" required></div>
              <div class="field"><label>Status (otomatis)</label><input type="text" name="status_txt" readonly style="background:#eee;"></div>
              <div class="field"><label>Vendor (otomatis)</label><input type="text" name="vendor_txt" readonly style="background:#eee;"></div>
              <div class="field full"><label>No. Batch</label><input type="text" name="no_batch" placeholder="-"></div>
              <div class="field full"><label>Alasan *</label><input type="text" name="alasan" required></div>
            </div>
            <div style="margin-top:20px; display:flex; gap:10px; justify-content:flex-end;">
              <button type="button" class="btn secondary" id="btn-batal-edit-pny">Batal</button>
              <button type="submit" class="btn" id="btn-submit-edit-pny">Simpan Perubahan</button>
            </div>
            <div class="msg" id="msg-edit-pny" style="margin-top:10px;"></div>
          </form>
        </div>
      </div>
    `;

    document.getElementById('pny-tgl').value = todayISO();

    // ------------------------------------------------------------
    // Form utama: isi status/vendor dari master + daftar batch dari stok
    // ------------------------------------------------------------
    const f = document.getElementById('form-penyesuaian');
    const inpStatus = document.getElementById('pny-status');
    const inpVendor = document.getElementById('pny-vendor');
    const selBatch = document.getElementById('pny-batch');
    const inpBatchBaru = document.getElementById('pny-batch-baru');
    const BATCH_BARU = '__baru__';

    function stokBatchTersedia() {
      return stok.filter(s => s.kode_barang === f.kode_barang.value && s.gudang_id === f.gudang_id.value && s.jumlah > 0);
    }

    function isiBatch() {
      const list = stokBatchTersedia();
      const boleh_baru = f.jenis.value === 'tambah';
      let html = list.map(s => `<option value="${escapeHtml(batchOf(s))}">${escapeHtml(batchOf(s))} (stok ${angka(s.jumlah)})</option>`).join('');
      if (boleh_baru) html += `<option value="${BATCH_BARU}">➕ Batch baru / lainnya</option>`;
      if (!html) html = '<option value="">- Tidak ada stok di gudang ini -</option>';
      selBatch.innerHTML = html;
      toggleBatchBaru();
    }

    function toggleBatchBaru() {
      const baru = selBatch.value === BATCH_BARU;
      inpBatchBaru.style.display = baru ? 'block' : 'none';
      inpBatchBaru.required = baru;
      if (!baru) inpBatchBaru.value = '';
    }

    function isiDariMaster() {
      const b = masterByKode[f.kode_barang.value];
      inpStatus.value = b ? labelStatus(b.status_kepemilikan) : '';
      inpVendor.value = b ? (vendorById[b.vendor_id] || '-') : '';
    }

    f.kode_barang.addEventListener('change', () => { isiDariMaster(); isiBatch(); });
    f.gudang_id.addEventListener('change', isiBatch);
    f.jenis.addEventListener('change', isiBatch);
    selBatch.addEventListener('change', toggleBatchBaru);
    isiBatch();

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-pny'); btn.disabled = true; btn.textContent = 'Menyimpan...';
      const msg = document.getElementById('msg-pny'); msg.className = 'msg';
      const fail = (t) => { msg.textContent = '❌ ' + t; msg.className = 'msg show err'; btn.disabled = false; btn.textContent = 'Simpan Penyesuaian'; };

      const b = masterByKode[f.kode_barang.value];
      if (!b) return fail('Pilih barang terlebih dahulu.');

      const jumlah = Number(f.jumlah.value);
      const noBatch = (selBatch.value === BATCH_BARU ? inpBatchBaru.value.trim() : selBatch.value) || '-';

      if (f.jenis.value === 'kurang') {
        const row = stokBatchTersedia().find(s => batchOf(s) === noBatch);
        if (!row) return fail('Batch tidak ditemukan di gudang ini.');
        if (jumlah > row.jumlah) return fail(`Jumlah melebihi stok batch ini (tersedia ${row.jumlah}).`);
      }

      try {
        await callRpc('rpc_penyesuaian_langsung', {
          p_tanggal: f.tanggal.value,
          p_kode_barang: b.kode_barang,
          p_gudang_id: f.gudang_id.value,
          p_jenis: f.jenis.value,
          p_jumlah: jumlah,
          p_alasan: f.alasan.value.trim(),
          p_status: b.status_kepemilikan || 'milik_rs',
          p_vendor_id: b.vendor_id || null,
          p_no_batch: noBatch
        });
        msg.textContent = '✅ Penyesuaian berhasil disimpan.'; msg.className = 'msg show ok';
        setTimeout(() => renderPenyesuaianPanel(), 1000);
      } catch (err) {
        fail(err.message);
      }
    });

    // ------------------------------------------------------------
    // Hapus
    // ------------------------------------------------------------
    document.querySelectorAll('.btn-hapus-pny').forEach(btn => {
      btn.addEventListener('click', async function() {
        if (!confirm('Yakin hapus penyesuaian ini? Stok akan dikembalikan ke posisi semula.')) return;
        this.disabled = true; this.textContent = '...';
        try {
          await callRpc('rpc_hapus_penyesuaian', { p_transaksi_id: this.dataset.id });
          renderPenyesuaianPanel();
        } catch (err) { alert(err.message); this.disabled = false; this.textContent = 'Hapus'; }
      });
    });

    // ------------------------------------------------------------
    // Modal edit (status & vendor tetap sesuai transaksi/master, tidak diubah)
    // ------------------------------------------------------------
    const modal = document.getElementById('modal-edit-pny');
    const formEdit = document.getElementById('form-edit-pny');

    document.querySelectorAll('.btn-edit-pny').forEach(btn => {
      btn.addEventListener('click', function() {
        formEdit.id.value = this.dataset.id;
        formEdit.tanggal.value = this.dataset.tgl;
        formEdit.jenis.value = this.dataset.jenis;
        formEdit.jumlah.value = this.dataset.jml;
        formEdit.alasan.value = this.dataset.alasan;
        formEdit.no_batch.value = this.dataset.batch;
        formEdit.status_val.value = this.dataset.status;
        formEdit.vendor_val.value = this.dataset.vendor;
        formEdit.status_txt.value = labelStatus(this.dataset.status);
        formEdit.vendor_txt.value = vendorById[this.dataset.vendor] || '-';
        modal.style.display = 'flex';
      });
    });

    document.getElementById('btn-batal-edit-pny').addEventListener('click', () => modal.style.display = 'none');

    formEdit.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-edit-pny'); btn.disabled = true; btn.textContent = 'Menyimpan...';
      const msg = document.getElementById('msg-edit-pny'); msg.className = 'msg';

      try {
        await callRpc('rpc_edit_penyesuaian', {
          p_transaksi_id: formEdit.id.value,
          p_tanggal: formEdit.tanggal.value,
          p_jenis: formEdit.jenis.value,
          p_jumlah: Number(formEdit.jumlah.value),
          p_alasan: formEdit.alasan.value.trim(),
          p_status: formEdit.status_val.value || 'milik_rs',
          p_vendor_id: formEdit.vendor_val.value || null,
          p_no_batch: formEdit.no_batch.value.trim() || '-'
        });
        msg.textContent = '✅ Berhasil diupdate.'; msg.className = 'msg show ok';
        setTimeout(() => { modal.style.display = 'none'; renderPenyesuaianPanel(); }, 1000);
      } catch (err) {
        msg.textContent = '❌ ' + err.message; msg.className = 'msg show err';
        btn.disabled = false; btn.textContent = 'Simpan Perubahan';
      }
    });

  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

// ============================================================
// 14. PANEL APPROVAL (REVISI: tampilkan nama barang, bukan barang_id)
// Ganti seluruh fungsi renderApprovalPanel lama di app.js
// ============================================================
async function renderApprovalPanel() {
  try {
    const pending = await selectView('penyesuaian_request', { eq: { status: 'pending' }, order: { column: 'requested_at', ascending: false } });

    // Master TANPA filter aktif: barang yang sudah diarsipkan tetap harus terbaca namanya
    const master = await selectView('master_barang');
    const gudang = await selectView('gudang');
    const vendor = await selectView('vendor');

    const barangById = Object.fromEntries(master.map(m => [m.id, m]));
    const gudangById = Object.fromEntries(gudang.map(g => [g.id, g.nama]));
    const vendorById = Object.fromEntries(vendor.map(v => [v.id, v.nama]));

    let html = `<div class="card">
      <h3>Daftar Persetujuan (Approval)</h3>
      <div class="sub">Permintaan penyesuaian stok dari petugas yang menunggu persetujuan Admin.</div>`;

    if (pending.length === 0) {
      html += `<div class="empty">Tidak ada permintaan penyesuaian yang menunggu.</div>`;
    } else {
      html += `<div class="table-wrap"><table>
        <thead><tr><th>Tanggal</th><th>Barang</th><th>Gudang</th><th>Status/Vendor</th><th>Batch</th><th>Jenis</th><th class="num">Jumlah</th><th>Alasan</th><th>Aksi</th></tr></thead><tbody>`;

      pending.forEach(p => {
        const brg = barangById[p.barang_id];
        const isTambah = String(p.jenis).toLowerCase() === 'tambah';
        // Kolom berikut dipakai bila ada di tabel penyesuaian_request; kalau tidak, tampil "-"
        const namaGudang = gudangById[p.gudang_id] || '-';
        const namaVendor = vendorById[p.vendor_id] || '-';
        const status = p.status_kepemilikan || brg?.status_kepemilikan;

        html += `<tr id="row-${p.id}">
          <td>${new Date(p.tanggal).toLocaleDateString('id-ID')}</td>
          <td>${brg
            ? `<strong>${escapeHtml(brg.nama_barang)}</strong><br><small>${escapeHtml(brg.kode_barang)}</small>`
            : `<span style="color:var(--danger);">Barang tidak ditemukan</span><br><small>${escapeHtml(p.barang_id)}</small>`}</td>
          <td>${escapeHtml(namaGudang)}</td>
          <td>${status === 'konsinyasi' ? '<span class="badge warn">Konsinyasi</span>' : 'Milik RS'}<br><small>${escapeHtml(namaVendor)}</small></td>
          <td>${escapeHtml(p.no_batch || '-')}</td>
          <td style="color:${isTambah ? 'var(--success)' : 'var(--danger)'}; font-weight:600;">${escapeHtml(String(p.jenis).toUpperCase())}</td>
          <td class="num">${angka(p.jumlah)}</td>
          <td>${escapeHtml(p.alasan)}</td>
          <td style="white-space:nowrap;">
            <button class="btn btn-approve" data-id="${p.id}" style="padding:4px 10px;font-size:11px;margin-right:4px;">Setujui</button>
            <button class="btn secondary btn-reject" data-id="${p.id}" style="padding:4px 10px;font-size:11px;background:#fbeae8;color:var(--danger);">Tolak</button>
          </td>
        </tr>`;
      });
      html += `</tbody></table></div>`;
    }
    html += `</div>`;
    pageContent.innerHTML = html;

    document.querySelectorAll('.btn-approve').forEach(btn => {
      btn.addEventListener('click', async function() {
        if (!confirm('Setujui penyesuaian ini? Stok akan langsung berubah.')) return;
        this.disabled = true; this.textContent = '...';
        try {
          await callRpc('rpc_penyesuaian_approve', { p_request_id: this.dataset.id });
          renderApprovalPanel();
        } catch (err) { alert(err.message); this.disabled = false; this.textContent = 'Setujui'; }
      });
    });

    document.querySelectorAll('.btn-reject').forEach(btn => {
      btn.addEventListener('click', async function() {
        const catatan = prompt('Alasan penolakan (opsional):', '');
        if (catatan === null) return; // dibatalkan
        this.disabled = true; this.textContent = '...';
        try {
          await callRpc('rpc_penyesuaian_reject', { p_request_id: this.dataset.id, p_catatan: catatan.trim() || 'Ditolak Admin' });
          renderApprovalPanel();
        } catch (err) { alert(err.message); this.disabled = false; this.textContent = 'Tolak'; }
      });
    });

  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal: ${err.message}</div></div>`;
  }
}

// ============================================================
// 15. PANEL LAPORAN OPNAME
// ============================================================
async function renderOpnamePanel() {
  try {
    const stok = await selectView('v_stok_saat_ini', { order: { column: 'nama_barang', ascending: true } });
    const gudang = await selectView('gudang');

    let ringkasan = {};
    gudang.forEach(g => { ringkasan[g.id] = { nama: g.nama, item: 0, nilai: 0 }; });
    
    let grandTotalItem = 0;
    let grandTotalNilai = 0;

    stok.forEach(r => {
      if (ringkasan[r.gudang_id]) {
        ringkasan[r.gudang_id].item += 1;
        ringkasan[r.gudang_id].nilai += Number(r.jumlah_harga);
      }
      grandTotalItem += 1;
      grandTotalNilai += Number(r.jumlah_harga);
    });

    let html = `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div>
          <h3>Laporan Stok Opname</h3>
          <div class="sub">Rekapitulasi posisi stok akhir per tanggal hari ini (${new Date().toLocaleDateString('id-ID')}).</div>
        </div>
        <button class="btn secondary" id="btn-export-opname">⬇ Export CSV</button>
      </div>
      
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:16px;margin-bottom:24px;">
        ${Object.values(ringkasan).map(r => `
          <div style="background:#e4f0ee;padding:12px 20px;border-radius:8px;flex:1;min-width:200px;">
            <strong style="color:var(--primary);font-size:14px;">${escapeHtml(r.nama)}</strong><br>
            <span style="font-size:12px;color:var(--text-muted);">${r.item} jenis barang</span><br>
            <span style="font-size:18px;font-weight:600;color:var(--primary);">${rupiah(r.nilai)}</span>
          </div>
        `).join('')}
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Kode</th><th>Nama Barang</th><th>Gudang</th><th>Status</th>
              <th class="num">Sisa Stok</th><th class="num">Harga Satuan</th><th class="num">Total Nilai</th>
            </tr>
          </thead>
          <tbody>
            ${stok.length === 0 ? '<tr><td colspan="7" class="empty">Belum ada stok.</td></tr>' : ''}
            ${stok.map(r => `
              <tr>
                <td><strong>${escapeHtml(r.kode_barang)}</strong></td>
                <td>${escapeHtml(r.nama_barang)}</td>
                <td>${escapeHtml(r.gudang)}</td>
                <td>${r.status_kepemilikan === 'konsinyasi' ? '<span class="badge warn">Konsinyasi</span>' : 'Milik RS'}</td>
                <td class="num">${angka(r.jumlah)}</td>
                <td class="num">${rupiah(r.harga)}</td>
                <td class="num">${rupiah(r.jumlah_harga)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="totals" style="border-top:2px solid var(--primary);padding-top:16px;margin-top:16px;">
        <div><span class="l">Total Item</span><span class="n">${angka(grandTotalItem)}</span></div>
        <div><span class="l">Total Nilai Aset</span><span class="n">${rupiah(grandTotalNilai)}</span></div>
      </div>
    </div>`;

    pageContent.innerHTML = html;

    document.getElementById('btn-export-opname').addEventListener('click', () => {
      let csvContent = "data:text/csv;charset=utf-8,";
      csvContent += "Kode Barang,Nama Barang,Gudang,Status,Sisa Stok,Harga Satuan,Total Nilai\n";
      stok.forEach(r => {
        csvContent += `"${r.kode_barang}","${r.nama_barang}","${r.gudang}","${r.status_kepemilikan}",${r.jumlah},${r.harga},${r.jumlah_harga}\n`;
      });
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `Laporan_Opname_${todayISO()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });

  } catch (err) {
    pageContent.innerHTML = `<div class="card"><div class="msg show err">Gagal memuat opname: ${err.message}</div></div>`;
  }
}
