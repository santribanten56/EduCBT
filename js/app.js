/* EduCBT — klien SPA (vanilla JS). Hanya berbicara ke REST API GAS lewat fetch POST text/plain (tanpa preflight). */
(function () {
  'use strict';
  const CFG = window.CONFIG || {};
  const BACA = new Set(['auth.boot', 'makul.list', 'soal.list', 'ujian.list', 'mahasiswa.list', 'user.list']);
  const TTL = 30000;
  const PERAN = { super_admin: 'Super Admin', admin: 'Staf Akademik', dosen: 'Dosen', mahasiswa: 'Mahasiswa' };
  const IK = {
    dasbor: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
    makul: '<path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/>',
    soal: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    ujian: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    mahasiswa: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    keluar: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    bulan: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    matahari: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    cari: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    tambah: '<path d="M12 5v14M5 12h14"/>',
    jam: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    ubah: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    arsip: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    cek: '<path d="M20 6 9 17l-5-5"/>',
    silang: '<path d="M18 6 6 18M6 6l12 12"/>',
    bendera: '<path d="M4 22V4M4 4h12l-2 4 2 4H4"/>',
    sandi: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    pengguna: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'
  };

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tgl = iso => (iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-');
  const keLokal = iso => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const inisial = n => (String(n || '?').trim().split(/\s+/).map(x => x[0]).slice(0, 2).join('') || '?').toUpperCase();
  const ik = n => '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true">' + (IK[n] || '') + '</svg>';
  const kosong = t => '<div class="kosong">' + esc(t) + '</div>';
  const galatBlok = e => '<div class="pesan-galat" role="alert">' + esc((e && e.message) || 'Terjadi kesalahan.') + '</div>';
  const fmtDurasi = d => { d = Math.max(0, d); const h = Math.floor(d / 3600), m = Math.floor((d % 3600) / 60), s = d % 60; return [h, m, s].map(x => String(x).padStart(2, '0')).join(':'); };

  const S = {
    token: sessionStorage.getItem('educbt_token') || '',
    me: JSON.parse(sessionStorage.getItem('educbt_me') || 'null'),
    menu: [], pengaturan: {}, seq: 0, q: '', soalMakul: '', soalKat: 'Quiz', ujianList: []
  };
  const CACHE = new Map();
  let CBT = null, toastT = null, lastBlur = 0;

  class ApiError extends Error {
    constructor(code, message, fields) { super(message); this.code = code; this.fields = fields || null; }
  }

  /* ---------- Klien API: cache SWR untuk baca, cache dihapus setiap tulis ---------- */
  async function api(action, payload, opt) {
    opt = opt || {};
    const baca = BACA.has(action), kunci = action + JSON.stringify(payload || {});
    if (baca && !opt.segar) {
      const hit = CACHE.get(kunci);
      if (hit && Date.now() - hit.t < TTL) return hit.data;
    }
    const ctrl = new AbortController(), batas = setTimeout(() => ctrl.abort(), 45000);
    let res;
    try {
      const r = await fetch(CFG.GAS_API_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: action, payload: payload || {}, token: S.token }), signal: ctrl.signal
      });
      res = JSON.parse(await r.text());
    } catch (e) {
      if (baca && !opt.ulang) return api(action, payload, Object.assign({}, opt, { ulang: true }));
      throw new ApiError('JARINGAN', 'Tidak dapat terhubung ke server. Periksa koneksi internet, lalu coba lagi.');
    } finally { clearTimeout(batas); }
    if (!res.ok) {
      if (res.error.code === 'AUTH_REQUIRED' && action !== 'auth.login') keluar(res.error.message);
      throw new ApiError(res.error.code, res.error.message, res.error.fields);
    }
    if (baca) CACHE.set(kunci, { t: Date.now(), data: res.data }); else CACHE.clear();
    return res.data;
  }

  function keluar(pesan) {
    hentikanCbt();
    S.token = ''; S.me = null; S.menu = []; CACHE.clear();
    sessionStorage.removeItem('educbt_token'); sessionStorage.removeItem('educbt_me');
    if (pesan) toast(pesan, true);
    location.hash = '#/masuk';
  }

  /* ---------- Komponen umum ---------- */
  function toast(msg, galat) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.toggle('galat', !!galat); t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
  }
  function modal(judul, isi) {
    tutupModal();
    const l = document.createElement('div');
    l.className = 'lapisan'; l.id = 'lapisan';
    l.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mJudul"><div class="baris" style="margin-bottom:14px"><h2 class="judul-kartu" id="mJudul">' + esc(judul) + '</h2><button class="ikon-bulat" type="button" data-aksi="tutup" aria-label="Tutup">' + ik('silang') + '</button></div>' + isi + '</div>';
    l.addEventListener('click', e => { if (e.target === l) tutupModal(); });
    document.body.appendChild(l);
    const first = l.querySelector('input,select,textarea'); if (first) first.focus();
    return l;
  }
  function tutupModal() { const l = $('#lapisan'); if (l) l.remove(); }
  function ambilForm(f) {
    const o = {};
    $$('[name]', f).forEach(el => {
      const n = el.name;
      if (el.type === 'checkbox' && n.endsWith('[]')) { const k = n.slice(0, -2); o[k] = o[k] || []; if (el.checked) o[k].push(el.value); }
      else if (el.type === 'checkbox') o[n] = el.checked;
      else if (n.endsWith('[]')) o[n.slice(0, -2)] = el.value;
      else o[n] = el.value;
    });
    return o;
  }
  function tampilGalat(f, err) {
    const box = $('[data-galat]', f);
    if (box) { box.textContent = err.message; box.hidden = false; }
    $$('[aria-invalid]', f).forEach(el => el.removeAttribute('aria-invalid'));
    (err.fields || []).forEach(n => { const el = f.querySelector('[name="' + n + '"]'); if (el) el.setAttribute('aria-invalid', 'true'); });
    if (!box) toast(err.message, true);
  }
  function gambarHalaman(html) { const h = $('#halaman'); if (h) h.innerHTML = html; }

  /* ---------- Tema & boot ---------- */
  function terapkanTema() {
    const pref = localStorage.getItem('educbt_tema') || (S.pengaturan && S.pengaturan.tema_default) || 'terang';
    document.documentElement.dataset.tema = pref === 'gelap' ? 'gelap' : 'terang';
  }
  function gantiTema() {
    localStorage.setItem('educbt_tema', document.documentElement.dataset.tema === 'gelap' ? 'terang' : 'gelap');
    terapkanTema(); rute();
  }
  async function muatBoot() {
    const b = await api('auth.boot', {});
    S.me = b.me; S.menu = b.menu; S.pengaturan = b.pengaturan;
    sessionStorage.setItem('educbt_me', JSON.stringify(S.me));
    terapkanTema();
  }

  /* ---------- Kerangka (sidebar, topbar) ---------- */
  function kerangka(aktif) {
    const menu = S.menu.map(m => '<a href="#/' + m.id + '" class="' + (m.id === aktif ? 'aktif' : '') + '" title="' + esc(m.label) + '" aria-label="' + esc(m.label) + '"' + (m.id === aktif ? ' aria-current="page"' : '') + '>' + ik(m.id) + '</a>').join('');
    const gelap = document.documentElement.dataset.tema === 'gelap';
    $('#app').innerHTML = '<div class="bingkai"><div class="app">' +
      '<aside class="sidebar"><div class="logo" aria-hidden="true">E</div><nav class="nav" aria-label="Navigasi utama">' + menu + '</nav></aside>' +
      '<div class="konten">' +
      '<header class="topbar"><div class="sapaan">Selamat datang di <b>' + esc(S.pengaturan.nama_institusi || 'EduCBT') + '</b></div>' +
      '<div class="kanan"><label class="cari">' + ik('cari') + '<input id="cari" type="search" placeholder="Cari makul, soal, atau mahasiswa…" value="' + esc(S.q) + '" aria-label="Cari"></label>' +
      '<button class="ikon-bulat" type="button" data-aksi="tema" aria-label="Ganti tema">' + ik(gelap ? 'matahari' : 'bulan') + '</button>' +
      '<button class="ikon-bulat" type="button" data-aksi="keluar" aria-label="Keluar">' + ik('keluar') + '</button>' +
      '<div class="profil"><span class="avatar">' + esc(inisial(S.me.nama)) + '</span><div><b>' + esc(S.me.nama) + '</b><small>' + esc(PERAN[S.me.role] || S.me.role) + '</small></div></div></div></header>' +
      '<main id="halaman" aria-live="polite"></main></div></div></div>';
  }

  /* ---------- Router ---------- */
  async function rute() {
    const my = ++S.seq;
    const bag = (location.hash.replace(/^#\/?/, '') || 'dasbor').split('/');
    const hal = bag[0], arg = bag[1];
    if (!CFG.GAS_API_URL || /GANTI/.test(CFG.GAS_API_URL)) return tampilSetup();
    if (hal === 'masuk') { hentikanCbt(); if (S.token) { location.hash = '#/dasbor'; return; } return tampilMasuk(); }
    if (!S.token) { location.hash = '#/masuk'; return; }
    if (hal === 'cbt') { hentikanCbt(); return halCbt(arg, my); }
    if (!S.me || !S.menu.length) { try { await muatBoot(); } catch (e) { return; } if (my !== S.seq) return; }
    if (!S.menu.some(m => m.id === hal)) { location.hash = '#/dasbor'; return; }
    hentikanCbt();
    kerangka(hal);
    try { await HAL[hal](my, arg); }
    catch (e) { if (my === S.seq) gambarHalaman(galatBlok(e)); }
  }

  function tampilSetup() {
    $('#app').innerHTML = '<div class="bingkai"><div class="login-kartu" style="grid-template-columns:1fr"><div class="login-kanan"><h1>Konfigurasi belum lengkap</h1><p class="teks-sekunder">Isi alamat Web App GAS (berakhiran /exec) pada <code>js/config.js</code>, lalu muat ulang halaman.</p></div></div></div>';
  }
  function tampilMasuk() {
    $('#app').innerHTML = '<div class="bingkai"><div class="login-kartu">' +
      '<div class="login-kiri"><div class="baris" style="justify-content:flex-start"><div class="logo" style="margin:0">E</div><div><b>EduCBT</b><div class="teks-kecil">Portal Akademik Universitas</div></div></div>' +
      '<div><h2 class="judul-kartu" style="font-size:24px;line-height:30px;margin-bottom:10px">Sistem CBT &amp; Manajemen Penilaian Terpadu</h2><p class="teks-sekunder" style="margin:0">Platform evaluasi akademik untuk mahasiswa, dosen, dan administrator program studi.</p></div>' +
      '<div class="chips"><span class="tag" style="background:var(--k-kuning);color:#1A1A1A">Ujian Daring</span><span class="tag" style="background:var(--k-ungu);color:#1A1A1A">Penilaian Otomatis</span></div></div>' +
      '<form class="login-kanan" data-form="masuk" novalidate><h1>Masuk ke EduCBT</h1><p class="teks-sekunder" style="margin:0">Masukkan email (dosen dan admin) atau NIM (mahasiswa).</p>' +
      '<div class="field"><label for="iId">Email atau NIM</label><input id="iId" name="identitas" autocomplete="username" required></div>' +
      '<div class="field"><label for="iSandi">Kata sandi</label><input id="iSandi" name="sandi" type="password" autocomplete="current-password" required></div>' +
      '<div class="pesan-galat" data-galat role="alert" hidden></div>' +
      '<button class="btn utama blok" type="submit">Masuk ' + '→' + '</button></form></div></div>';
    $('#iId').focus();
  }

  /* ---------- Halaman: dasbor ---------- */
  function kartuMakul(m, w) {
    const pct = Math.min(100, Math.round(m.jumlahSoal / 40 * 100));
    return '<article class="kartu-makul ' + w + ' baris-cari" data-cari="' + esc(m.kode + ' ' + m.nama + ' ' + m.dosen) + '">' +
      '<div class="atas"><span class="tag">' + esc(m.kode) + '</span>' + ik('bendera') + '</div>' +
      '<h3>' + esc(m.nama) + '</h3>' +
      '<div class="baris meta"><span>Progres penilaian</span><span>' + m.jumlahSoal + ' soal dibuat</span></div>' +
      '<div class="bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + pct + '%"></i></div>' +
      '<div class="bawah"><span class="meta">' + m.peserta + ' peserta · ' + esc(m.dosen) + '</span><a class="btn utama kecil" href="#/makul">Lanjut</a></div></article>';
  }
  async function halDasbor(my) {
    const [makul, ujian] = await Promise.all([api('makul.list'), api('ujian.list')]);
    if (my !== S.seq) return;
    const kini = Date.now();
    const akan = ujian.filter(x => x.status === 'Aktif' && Date.parse(x.selesai) > kini).sort((a, b) => Date.parse(a.mulai) - Date.parse(b.mulai));
    const w = ['kuning', 'ungu', 'biru'];
    const kartu = makul.slice(0, 3).map((m, i) => kartuMakul(m, w[i % 3])).join('') || kosong('Belum ada makul yang Anda ikuti atau ampu.');
    const baris = akan.slice(0, 5).map(x => '<tr><td><b>' + esc(x.judul) + '</b><div class="teks-kecil">' + esc(x.kategori) + '</div></td><td>' + esc(x.nama_makul) + '</td><td class="angka">' + tgl(x.mulai) + '</td><td class="kanan-teks angka">' + x.durasi_menit + ' menit</td></tr>').join('') ||
      '<tr><td colspan="4" class="kosong">Belum ada ujian yang dijadwalkan.</td></tr>';
    const dekat = akan[0];
    gambarHalaman(
      '<div class="topbar" style="margin-bottom:12px"><h1 class="judul-hal">Makul Saya</h1></div>' +
      '<div class="grid-kartu">' + kartu + '</div>' +
      '<div class="grid-2"><section class="panel"><div class="panel-judul"><h2 class="judul-kartu">Ujian Berikutnya</h2><a href="#/ujian" style="color:var(--aksen);font-weight:600;text-decoration:none">Lihat semua</a></div>' +
      '<div class="tabel-wrap"><table><thead><tr><th>Nama</th><th>Makul</th><th>Waktu</th><th class="kanan-teks">Durasi</th></tr></thead><tbody>' + baris + '</tbody></table></div></section>' +
      '<aside class="kartu-gelap"><span class="label">Ujian Terdekat</span>' +
      (dekat ? '<span class="tag">' + esc(dekat.kategori) + ' • ' + tgl(dekat.mulai) + '</span><h2 class="judul-kartu" style="color:#fff">' + esc(dekat.judul) + '</h2><p class="label" style="margin:0">' + esc(dekat.nama_makul) + ' · ' + dekat.durasi_menit + ' menit</p>' : '<h2 class="judul-kartu" style="color:#fff">Tidak ada ujian aktif</h2>') +
      '<a class="btn utama blok" href="#/ujian" style="margin-top:auto">Detail</a></aside></div>');
  }

  /* ---------- Halaman: makul ---------- */
  async function halMakul(my) {
    const makul = await api('makul.list');
    if (my !== S.seq) return;
    const kelola = ['super_admin', 'admin'].indexOf(S.me.role) >= 0;
    const w = ['kuning', 'ungu', 'biru'];
    const kartu = makul.map((m, i) => {
      const pct = Math.min(100, Math.round(m.jumlahSoal / 40 * 100));
      return '<article class="kartu-makul ' + w[i % 3] + ' baris-cari" data-cari="' + esc(m.kode + ' ' + m.nama + ' ' + m.dosen) + '">' +
        '<div class="atas"><span class="tag">' + esc(m.kode) + '</span>' + ik('bendera') + '</div><h3>' + esc(m.nama) + '</h3>' +
        '<div class="meta">' + esc(m.dosen) + ' · ' + m.sks + ' SKS · Semester ' + m.semester + '</div>' +
        '<div class="meta">' + m.jumlahSoal + ' soal · ' + m.jumlahUjian + ' ujian · ' + m.peserta + ' peserta</div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="bawah">' + (kelola ? '<button class="btn kecil" type="button" data-aksi="peserta" data-id="' + esc(m.id_makul) + '">' + ik('tambah') + ' Peserta</button>' : '<span></span>') +
        '<a class="btn utama kecil" href="#/soal">Lanjut</a></div></article>';
    }).join('');
    gambarHalaman(
      '<div class="baris" style="margin-bottom:20px"><div><h1 class="judul-hal">Makul Saya</h1><p class="teks-sekunder" style="margin:0">Mata kuliah yang Anda ampu atau ikuti</p></div>' +
      (kelola ? '<button class="btn utama" type="button" data-aksi="makul-baru">' + ik('tambah') + ' Tambah makul</button>' : '') + '</div>' +
      '<div class="grid-kartu">' + (kartu || kosong('Belum ada makul.')) + '</div>');
  }
  async function modalMakul(m) {
    m = m || {};
    const user = S.me.role === 'super_admin' || S.me.role === 'admin' ? await api('user.list') : [];
    const dosen = user.filter(u => u.role === 'dosen' && u.status === 'Aktif');
    modal(m.id_makul ? 'Ubah makul' : 'Tambah makul',
      '<form class="form" data-form="makul"><input type="hidden" name="id_makul" value="' + esc(m.id_makul || '') + '">' +
      '<div class="form-2"><div class="field"><label for="mKode">Kode</label><input id="mKode" name="kode" value="' + esc(m.kode || '') + '" required></div>' +
      '<div class="field"><label for="mSks">SKS</label><input id="mSks" name="sks" type="number" min="1" max="6" value="' + esc(m.sks || 2) + '"></div></div>' +
      '<div class="field"><label for="mNama">Nama makul</label><input id="mNama" name="nama" value="' + esc(m.nama || '') + '" required></div>' +
      '<div class="form-2"><div class="field"><label for="mSem">Semester</label><input id="mSem" name="semester" type="number" min="1" max="14" value="' + esc(m.semester || 1) + '"></div>' +
      '<div class="field"><label for="mDsn">Dosen pengampu</label><select id="mDsn" name="dosen_id"><option value="">— Belum ditetapkan —</option>' +
      dosen.map(d => '<option value="' + esc(d.id) + '"' + (d.id === m.dosen_id ? ' selected' : '') + '>' + esc(d.nama) + '</option>').join('') + '</select></div></div>' +
      '<div class="pesan-galat" data-galat hidden></div><button class="btn utama" type="submit">Simpan</button></form>');
  }
  function modalPeserta(idMakul) {
    modal('Tambah peserta', '<form class="form" data-form="peserta"><input type="hidden" name="id_makul" value="' + esc(idMakul) + '">' +
      '<div class="field"><label for="pNim">NIM mahasiswa</label><textarea id="pNim" name="nim_teks" placeholder="Satu NIM per baris, atau dipisah koma" required></textarea><small class="teks-kecil">Mahasiswa harus sudah terdaftar di menu Mahasiswa.</small></div>' +
      '<div class="pesan-galat" data-galat hidden></div><button class="btn utama" type="submit">Tambahkan</button></form>');
  }

  /* ---------- Halaman: bank soal ---------- */
  async function halSoal(my) {
    const makul = await api('makul.list');
    if (my !== S.seq) return;
    if (!makul.length) return gambarHalaman('<h1 class="judul-hal">Bank Soal</h1>' + kosong('Belum ada makul yang dapat dikelola.'));
    if (!makul.some(m => m.id_makul === S.soalMakul)) S.soalMakul = makul[0].id_makul;
    const soal = await api('soal.list', { id_makul: S.soalMakul, kategori: S.soalKat });
    if (my !== S.seq) return;
    const bisaUbah = S.me.role === 'dosen' || S.me.role === 'super_admin';
    const opsiMakul = makul.map(m => '<option value="' + esc(m.id_makul) + '"' + (m.id_makul === S.soalMakul ? ' selected' : '') + '>' + esc(m.kode + ' · ' + m.nama) + '</option>').join('');
    const chip = ['Quiz', 'UTS', 'UAS'].map(k => '<button class="chip ' + (k === S.soalKat ? 'aktif' : '') + '" type="button" data-aksi="kat" data-id="' + k + '">' + k + '</button>').join('');
    const baris = soal.map((s, i) => '<tr class="baris-cari" data-cari="' + esc(s.pertanyaan) + '"><td class="angka">' + (i + 1) + '</td><td>' + esc(String(s.pertanyaan).slice(0, 110)) + '</td><td>' + esc(s.tipe) + '</td><td class="angka">' + esc(s.kunci || '–') + '</td><td class="angka">' + esc(s.bobot) + '</td>' +
      '<td class="kanan-teks">' + (bisaUbah ? '<button class="ikon-bulat" type="button" data-aksi="soal-ubah" data-id="' + esc(s.id_soal) + '" aria-label="Ubah soal">' + ik('ubah') + '</button> <button class="ikon-bulat" type="button" data-aksi="soal-arsip" data-id="' + esc(s.id_soal) + '" aria-label="Arsipkan soal">' + ik('arsip') + '</button>' : '') + '</td></tr>').join('');
    gambarHalaman(
      '<div class="baris" style="margin-bottom:16px"><div><h1 class="judul-hal">Bank Soal</h1><p class="teks-sekunder" style="margin:0">Soal per makul dan kategori</p></div>' +
      (bisaUbah ? '<button class="btn utama" type="button" data-aksi="soal-baru">' + ik('tambah') + ' Tambah soal</button>' : '') + '</div>' +
      '<div class="baris" style="margin-bottom:16px"><select data-ubah="makul-soal" aria-label="Pilih makul" style="border:1px solid var(--garis);border-radius:10px;padding:8px 12px;background:var(--kartu-putih);max-width:100%">' + opsiMakul + '</select><div class="chips">' + chip + '</div></div>' +
      '<section class="panel"><div class="tabel-wrap"><table><thead><tr><th>No</th><th>Pertanyaan</th><th>Tipe</th><th>Kunci</th><th>Bobot</th><th></th></tr></thead><tbody>' +
      (baris || '<tr><td colspan="6" class="kosong">Belum ada soal pada kategori ini.</td></tr>') + '</tbody></table></div></section>');
  }
  function modalSoal(s, idMakul) {
    s = s || {};
    const opt = ['A', 'B', 'C', 'D'].map(k => '<option' + (s.kunci === k ? ' selected' : '') + '>' + k + '</option>').join('');
    const tipe = ['Pilihan Ganda', 'Benar/Salah', 'Esai'].map(t => '<option' + (s.tipe === t ? ' selected' : '') + '>' + t + '</option>').join('');
    const kat = ['Quiz', 'UTS', 'UAS'].map(t => '<option' + ((s.kategori || S.soalKat) === t ? ' selected' : '') + '>' + t + '</option>').join('');
    modal(s.id_soal ? 'Ubah soal' : 'Tambah soal',
      '<form class="form" data-form="soal"><input type="hidden" name="id_makul" value="' + esc(idMakul) + '"><input type="hidden" name="id_soal" value="' + esc(s.id_soal || '') + '">' +
      '<div class="form-2"><div class="field"><label for="sKat">Kategori</label><select id="sKat" name="kategori">' + kat + '</select></div>' +
      '<div class="field"><label for="sTipe">Tipe</label><select id="sTipe" name="tipe">' + tipe + '</select></div></div>' +
      '<div class="field"><label for="sTanya">Pertanyaan</label><textarea id="sTanya" name="pertanyaan" required>' + esc(s.pertanyaan || '') + '</textarea></div>' +
      '<div class="form-2"><div class="field"><label for="oA">Opsi A</label><input id="oA" name="opsi_a" value="' + esc(s.opsi_a || '') + '"></div>' +
      '<div class="field"><label for="oB">Opsi B</label><input id="oB" name="opsi_b" value="' + esc(s.opsi_b || '') + '"></div>' +
      '<div class="field"><label for="oC">Opsi C</label><input id="oC" name="opsi_c" value="' + esc(s.opsi_c || '') + '"></div>' +
      '<div class="field"><label for="oD">Opsi D</label><input id="oD" name="opsi_d" value="' + esc(s.opsi_d || '') + '"></div></div>' +
      '<div class="form-2"><div class="field"><label for="sKunci">Kunci jawaban</label><select id="sKunci" name="kunci">' + opt + '</select><small class="teks-kecil">Benar/Salah: A = Benar, B = Salah. Esai tidak dinilai otomatis.</small></div>' +
      '<div class="field"><label for="sBobot">Bobot</label><input id="sBobot" name="bobot" type="number" min="0.5" step="0.5" value="' + esc(s.bobot || 1) + '"></div></div>' +
      '<div class="pesan-galat" data-galat hidden></div><button class="btn utama" type="submit">Simpan soal</button></form>');
  }

  /* ---------- Halaman: ujian ---------- */
  async function halUjian(my) {
    const [ujian, makul] = await Promise.all([api('ujian.list'), api('makul.list')]);
    if (my !== S.seq) return;
    S.ujianList = ujian;
    const kini = Date.now();
    if (S.me.role === 'mahasiswa') {
      const kartu = ujian.map(x => {
        const h = x.hasilSaya, buka = Date.parse(x.mulai) <= kini && Date.parse(x.selesai) > kini;
        let aksi = '<span class="teks-kecil">Belum dibuka</span>';
        if (h && h.status === 'Selesai') aksi = '<span class="tag">' + (h.skor !== null && h.skor !== undefined ? 'Nilai ' + h.skor : 'Selesai') + '</span>';
        else if (h) aksi = '<button class="btn utama kecil" type="button" data-aksi="ujian-mulai" data-id="' + esc(x.id_ujian) + '">Lanjutkan</button>';
        else if (buka) aksi = '<button class="btn utama kecil" type="button" data-aksi="ujian-mulai" data-id="' + esc(x.id_ujian) + '">Mulai ujian</button>';
        return '<article class="panel baris-cari" data-cari="' + esc(x.judul + ' ' + x.nama_makul) + '"><div class="baris"><div><span class="tag">' + esc(x.kategori) + '</span><h3 class="judul-kartu" style="margin-top:8px">' + esc(x.judul) + '</h3><div class="teks-kecil">' + esc(x.nama_makul) + ' · ' + tgl(x.mulai) + ' · ' + x.durasi_menit + ' menit</div></div>' + aksi + '</div></article>';
      }).join('');
      return gambarHalaman('<h1 class="judul-hal">Ujian</h1><div class="form" style="gap:14px">' + (kartu || kosong('Belum ada ujian yang dijadwalkan untuk Anda.')) + '</div>');
    }
    const baris = ujian.map(x => '<tr class="baris-cari" data-cari="' + esc(x.judul + ' ' + x.nama_makul) + '"><td><b>' + esc(x.judul) + '</b><div class="teks-kecil">' + esc(x.nama_makul) + ' · ' + esc(x.kategori) + '</div></td><td class="angka">' + tgl(x.mulai) + '<div class="teks-kecil">s.d. ' + tgl(x.selesai) + '</div></td><td class="angka">' + x.durasi_menit + ' mnt</td><td><span class="tag" style="' + (x.status === 'Aktif' ? '' : 'background:var(--garis);color:var(--teks-utama)') + '">' + esc(x.status) + '</span>' + (x.perlu_token ? ' <span class="teks-kecil">· token</span>' : '') + '</td>' +
      '<td class="kanan-teks"><button class="btn kecil" type="button" data-aksi="soal-atur" data-id="' + esc(x.id_ujian) + '">Atur soal</button> <button class="ikon-bulat" type="button" data-aksi="ujian-ubah" data-id="' + esc(x.id_ujian) + '" aria-label="Ubah ujian">' + ik('ubah') + '</button></td></tr>').join('');
    gambarHalaman('<div class="baris" style="margin-bottom:16px"><div><h1 class="judul-hal">Ujian</h1><p class="teks-sekunder" style="margin:0">Jadwal, token, dan susunan soal ujian</p></div>' +
      (makul.length ? '<button class="btn utama" type="button" data-aksi="ujian-baru">' + ik('tambah') + ' Buat ujian</button>' : '') + '</div>' +
      '<section class="panel"><div class="tabel-wrap"><table><thead><tr><th>Ujian</th><th>Jadwal</th><th>Durasi</th><th>Status</th><th></th></tr></thead><tbody>' + (baris || '<tr><td colspan="5" class="kosong">Belum ada ujian.</td></tr>') + '</tbody></table></div></section>');
  }
  async function modalUjian(x) {
    x = x || {};
    const makul = await api('makul.list');
    if (!makul.length) return toast('Belum ada makul yang dapat Anda kelola.', true);
    const kat = ['Quiz', 'UTS', 'UAS'].map(t => '<option' + ((x.kategori || 'UTS') === t ? ' selected' : '') + '>' + t + '</option>').join('');
    modal(x.id_ujian ? 'Ubah ujian' : 'Buat ujian',
      '<form class="form" data-form="ujian"><input type="hidden" name="id_ujian" value="' + esc(x.id_ujian || '') + '">' +
      '<div class="form-2"><div class="field"><label for="uMakul">Makul</label><select id="uMakul" name="id_makul">' + makul.map(m => '<option value="' + esc(m.id_makul) + '"' + (m.id_makul === x.id_makul ? ' selected' : '') + '>' + esc(m.kode + ' · ' + m.nama) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="uKat">Kategori</label><select id="uKat" name="kategori">' + kat + '</select></div></div>' +
      '<div class="field"><label for="uJudul">Judul ujian</label><input id="uJudul" name="judul" value="' + esc(x.judul || '') + '" required></div>' +
      '<div class="form-2"><div class="field"><label for="uMulai">Mulai</label><input id="uMulai" name="mulai" type="datetime-local" value="' + keLokal(x.mulai) + '" required></div>' +
      '<div class="field"><label for="uSelesai">Selesai</label><input id="uSelesai" name="selesai" type="datetime-local" value="' + keLokal(x.selesai) + '" required></div></div>' +
      '<div class="form-2"><div class="field"><label for="uDurasi">Durasi (menit)</label><input id="uDurasi" name="durasi_menit" type="number" min="1" max="480" value="' + esc(x.durasi_menit || 60) + '"></div>' +
      '<div class="field"><label for="uToken">Token ujian (opsional)</label><input id="uToken" name="token" placeholder="' + (x.perlu_token ? 'Biarkan kosong untuk tetap memakai token lama' : 'Kosongkan bila tidak perlu') + '" autocomplete="off"></div></div>' +
      '<div class="form-2"><div class="field"><label for="uStatus">Status</label><select id="uStatus" name="status"><option' + (x.status !== 'Aktif' ? ' selected' : '') + '>Draf</option><option' + (x.status === 'Aktif' ? ' selected' : '') + '>Aktif</option></select></div>' +
      '<div class="field" style="align-content:end"><label class="cek"><input type="checkbox" name="acak_soal" ' + (x.acak_soal !== false ? 'checked' : '') + '> Acak urutan soal dan opsi</label><label class="cek"><input type="checkbox" name="tampil_nilai" ' + (x.tampil_nilai ? 'checked' : '') + '> Tampilkan nilai objektif setelah selesai</label></div></div>' +
      '<div class="pesan-galat" data-galat hidden></div><button class="btn utama" type="submit">Simpan ujian</button></form>');
  }
  async function modalAturSoal(idUjian) {
    const x = S.ujianList.find(u => u.id_ujian === idUjian);
    if (!x) return toast('Muat ulang halaman, lalu coba lagi.', true);
    const soal = await api('soal.list', { id_makul: x.id_makul, kategori: x.kategori });
    if (!soal.length) return toast('Belum ada soal ' + x.kategori + ' di bank soal makul ini.', true);
    modal('Atur soal: ' + x.judul,
      '<form class="form" data-form="ujian-soal"><input type="hidden" name="id_ujian" value="' + esc(idUjian) + '">' +
      '<p class="teks-sekunder" style="margin:0">Centang soal yang tampil dalam ujian. Susunan dapat diubah sebelum ada peserta yang mengerjakan.</p>' +
      '<div style="display:grid;gap:8px;max-height:50vh;overflow:auto">' + soal.map((s, i) => '<label class="pilihan" style="margin:0"><input type="checkbox" name="id_soal[]" value="' + esc(s.id_soal) + '"><span class="huruf">' + (i + 1) + '</span><span style="font-size:14px">' + esc(String(s.pertanyaan).slice(0, 120)) + ' <span class="teks-kecil">(' + esc(s.tipe) + ', bobot ' + esc(s.bobot) + ')</span></span></label>').join('') + '</div>' +
      '<div class="pesan-galat" data-galat hidden></div><button class="btn utama" type="submit">Simpan susunan soal</button></form>');
  }
  function modalToken(idUjian) {
    modal('Masukkan token ujian', '<form class="form" data-form="token"><input type="hidden" name="id" value="' + esc(idUjian) + '">' +
      '<div class="field"><label for="tk">Token dari pengawas</label><input id="tk" name="token" autocomplete="off" required></div>' +
      '<div class="pesan-galat" data-galat hidden></div><button class="btn utama" type="submit">Mulai ujian</button></form>');
  }

  /* ---------- Halaman: mahasiswa (Admin & Super Admin) ---------- */
  async function halMahasiswa(my) {
    const data = await api('mahasiswa.list', {});
    if (my !== S.seq) return;
    const baris = data.map(m => '<tr class="baris-cari" data-cari="' + esc(m.nim + ' ' + m.nama_mahasiswa + ' ' + (m.program_studi || '')) + '"><td class="angka">' + esc(m.nim) + '</td><td><b>' + esc(m.nama_mahasiswa) + '</b><div class="teks-kecil">' + esc(m.program_studi || '') + '</div></td><td class="angka">' + esc(m.angkatan || '–') + '</td><td>' + esc(m.email || '–') + '</td>' +
      '<td class="kanan-teks"><button class="btn kecil" type="button" data-aksi="mhs-reset" data-id="' + esc(m.user_id) + '">Reset sandi</button></td></tr>').join('');
    gambarHalaman('<div class="baris" style="margin-bottom:16px"><div><h1 class="judul-hal">Mahasiswa</h1><p class="teks-sekunder" style="margin:0">Data induk dan akun login (NIM sebagai username)</p></div>' +
      '<button class="btn utama" type="button" data-aksi="mhs-baru">' + ik('tambah') + ' Tambah mahasiswa</button></div>' +
      '<section class="panel"><div class="tabel-wrap"><table><thead><tr><th>NIM</th><th>Nama</th><th>Angkatan</th><th>Email</th><th></th></tr></thead><tbody>' + (baris || '<tr><td colspan="5" class="kosong">Belum ada data mahasiswa.</td></tr>') + '</tbody></table></div></section>');
  }
  function modalMahasiswa() {
    modal('Tambah mahasiswa', '<form class="form" data-form="mahasiswa">' +
      '<div class="form-2"><div class="field"><label for="mNim">NIM</label><input id="mNim" name="nim" inputmode="numeric" required></div><div class="field"><label for="mAng">Angkatan</label><input id="mAng" name="angkatan" inputmode="numeric"></div></div>' +
      '<div class="field"><label for="mNm">Nama lengkap</label><input id="mNm" name="nama_mahasiswa" required></div>' +
      '<div class="field"><label for="mPrd">Program studi</label><input id="mPrd" name="program_studi"></div>' +
      '<div class="form-2"><div class="field"><label for="mHp">No. HP (WhatsApp)</label><input id="mHp" name="no_hp" inputmode="tel"></div><div class="field"><label for="mEm">Email</label><input id="mEm" name="email" type="email"></div></div>' +
      '<div class="pesan-galat" data-galat hidden></div><button class="btn utama" type="submit">Simpan</button></form>');
  }
  function tampilSandi(judul, sandi, catatan) {
    modal(judul, '<p class="teks-sekunder" style="margin:0">' + esc(catatan) + '</p>' +
      '<div class="kartu-gelap" style="margin:14px 0"><span class="label">Kata sandi sementara</span><code style="font-size:20px;user-select:all">' + esc(sandi) + '</code></div>' +
      '<button class="btn utama blok" type="button" data-aksi="tutup-segar">Sudah saya catat</button>');
  }

  /* ---------- Halaman: pengguna (Super Admin & Staf Akademik) ---------- */
  const PERAN_AKUN = { super_admin: 'Super Admin', admin: 'Staf Akademik', dosen: 'Dosen' };
  async function halPengguna(my) {
    const semua = await api('user.list');
    if (my !== S.seq) return;
    const data = semua.filter(u => u.role !== 'mahasiswa');
    const baris = data.map(u => '<tr class="baris-cari" data-cari="' + esc(u.nama + ' ' + u.email) + '"><td><b>' + esc(u.nama) + '</b><div class="teks-kecil">' + esc(u.email) + '</div></td><td>' + esc(PERAN_AKUN[u.role] || u.role) + '</td><td><span class="tag" style="' + (u.status === 'Aktif' ? '' : 'background:var(--garis);color:var(--teks-utama)') + '">' + esc(u.status) + '</span></td>' +
      '<td class="kanan-teks">' + (u.role === 'super_admin' ? '' : '<button class="btn kecil" type="button" data-aksi="user-reset" data-id="' + esc(u.id) + '">Reset sandi</button>') + '</td></tr>').join('');
    gambarHalaman('<div class="baris" style="margin-bottom:16px"><div><h1 class="judul-hal">Pengguna</h1><p class="teks-sekunder" style="margin:0">Akun dosen dan staf akademik</p></div>' +
      (S.me.role === 'super_admin' ? '<button class="btn utama" type="button" data-aksi="user-baru">' + ik('tambah') + ' Tambah akun</button>' : '') + '</div>' +
      '<section class="panel"><div class="tabel-wrap"><table><thead><tr><th>Nama</th><th>Peran</th><th>Status</th><th></th></tr></thead><tbody>' + (baris || '<tr><td colspan="4" class="kosong">Belum ada akun dosen atau staf.</td></tr>') + '</tbody></table></div></section>');
  }
  function modalUser() {
    modal('Tambah akun', '<form class="form" data-form="user">' +
      '<div class="field"><label for="uNm">Nama lengkap</label><input id="uNm" name="nama" required></div>' +
      '<div class="form-2"><div class="field"><label for="uEm">Email</label><input id="uEm" name="email" type="email" required></div>' +
      '<div class="field"><label for="uRl">Peran</label><select id="uRl" name="role"><option value="dosen">Dosen</option><option value="admin">Staf Akademik</option></select></div></div>' +
      '<div class="pesan-galat" data-galat hidden></div><button class="btn utama" type="submit">Simpan akun</button></form>');
  }

  /* ---------- Ruang ujian CBT (tanpa sidebar) ---------- */
  async function halCbt(id, my) {
    const kunciTok = 'educbt_tkn_' + id, tkn = sessionStorage.getItem(kunciTok) || '';
    sessionStorage.removeItem(kunciTok);
    $('#app').innerHTML = '<div class="bingkai"><div class="app" style="grid-template-columns:1fr"><main class="konten" id="halaman" style="width:100%;max-width:1120px;margin:0 auto"><div class="kosong">Menyiapkan ujian…</div></main></div></div>';
    let d;
    try { d = await api('ujian.mulai', { id_ujian: id, token: tkn }); }
    catch (e) { if (my === S.seq) gambarHalaman(galatBlok(e) + '<p><a class="btn" href="#/ujian">Kembali ke daftar ujian</a></p>'); return; }
    if (my !== S.seq) return;
    if (d.selesai) return tampilHasil(d.pesan, d.skor);
    CBT = { id: id, judul: d.judul, soal: d.soal, idx: 0, jawab: d.jawaban || {}, pend: {}, sisa: d.sisaDetik, batas: d.batasPelanggaran, pel: d.pelanggaran, sibuk: false, kumpul: false, lastLanggar: 0, tim: null, flushT: null };
    gambarCbt();
    CBT.tim = setInterval(tickCbt, 1000);
    CBT.flushT = setInterval(flushCbt, 20000);
  }
  function jumlahTerjawab(c) { return c.soal.filter(x => c.jawab[x.id_soal] || c.pend[x.id_soal]).length; }
  function gambarCbt() {
    const c = CBT; if (!c) return;
    const s = c.soal[c.idx], val = c.pend[s.id_soal] !== undefined ? c.pend[s.id_soal] : (c.jawab[s.id_soal] || '');
    const nav = c.soal.map((x, i) => '<button class="nomor ' + ((c.jawab[x.id_soal] || c.pend[x.id_soal]) ? 'dijawab ' : '') + (i === c.idx ? 'aktif' : '') + '" type="button" data-aksi="cbt-ke" data-id="' + i + '" aria-label="Soal ' + (i + 1) + '">' + (i + 1) + '</button>').join('');
    const input = s.tipe === 'Esai'
      ? '<div class="field" style="margin-top:16px"><label for="esai">Jawaban Anda</label><textarea id="esai" data-ubah="esai" rows="8">' + esc(val) + '</textarea></div>'
      : '<div class="pilihan" role="radiogroup" aria-label="Pilihan jawaban">' + s.opsi.map(o => '<label class="' + (val === o.k ? 'terpilih' : '') + '"><input type="radio" name="jw" value="' + esc(o.k) + '" ' + (val === o.k ? 'checked' : '') + ' data-ubah="pilih"><span class="huruf">' + esc(o.k) + '</span><span>' + esc(o.t) + '</span></label>').join('') + '</div>';
    gambarHalaman(
      '<header class="cbt-head"><div><div class="teks-kecil">Ruang Ujian CBT · EduCBT</div><h1 class="judul-hal" style="font-size:22px;line-height:28px">' + esc(c.judul) + '</h1></div>' +
      '<div class="kanan"><span class="tag">Pelanggaran ' + c.pel + '/' + c.batas + '</span><div class="timer ' + (c.sisa <= 300 ? 'kritis' : '') + '" id="timer" role="timer" aria-live="off">' + fmtDurasi(c.sisa) + '</div></div></header>' +
      '<div class="cbt"><section class="panel"><div class="baris"><span class="tag">Soal No. ' + s.no + ' dari ' + c.soal.length + '</span><span class="teks-kecil">Bobot: ' + esc(s.bobot) + ' poin</span></div>' +
      '<p style="font-size:16px;line-height:24px;font-weight:600;margin:16px 0 0;white-space:pre-wrap">' + esc(s.pertanyaan) + '</p>' + input +
      '<div class="baris" style="margin-top:20px"><button class="btn" type="button" data-aksi="cbt-prev" ' + (c.idx === 0 ? 'disabled' : '') + '>← Sebelumnya</button>' +
      '<button class="btn utama" type="button" data-aksi="cbt-next" ' + (c.idx >= c.soal.length - 1 ? 'disabled' : '') + '>Berikutnya →</button></div></section>' +
      '<aside class="panel" style="position:sticky;top:16px"><div class="baris"><b>Navigasi Soal</b><span class="teks-kecil">' + jumlahTerjawab(c) + '/' + c.soal.length + ' terjawab</span></div>' +
      '<div class="grid-nomor" style="margin:14px 0">' + nav + '</div><button class="btn utama blok" type="button" data-aksi="cbt-kumpul">Selesai ujian</button></aside></div>');
  }
  function tickCbt() {
    const c = CBT; if (!c) return;
    c.sisa -= 1;
    const el = $('#timer');
    if (el) { el.textContent = fmtDurasi(c.sisa); el.classList.toggle('kritis', c.sisa <= 300); }
    if (c.sisa <= 0) kumpulCbt(true);
  }
  async function flushCbt() {
    const c = CBT; if (!c || c.sibuk) return;
    const keys = Object.keys(c.pend); if (!keys.length) return;
    const kirim = {}; keys.forEach(k => { kirim[k] = c.pend[k]; });
    c.sibuk = true;
    try {
      const r = await api('ujian.simpanJawaban', { id_ujian: c.id, jawaban: kirim });
      keys.forEach(k => { c.jawab[k] = kirim[k]; if (c.pend[k] === kirim[k]) delete c.pend[k]; });
      if (typeof r.sisaDetik === 'number') c.sisa = r.sisaDetik;
      if (r.selesai) { berhentiCbt(); tampilHasil(r.pesan || 'Ujian sudah selesai.', null); }
    } catch (e) { toast('Jawaban belum tersimpan. Akan dicoba lagi otomatis.', true); }
    finally { c.sibuk = false; }
  }
  async function kumpulCbt(otomatis) {
    const c = CBT; if (!c || c.kumpul) return;
    if (!otomatis && !confirm('Selesaikan ujian sekarang? Jawaban tidak dapat diubah setelah ini.')) return;
    c.kumpul = true;
    await flushCbt();
    if (CBT !== c) return;
    try {
      const r = await api('ujian.kumpul', { id_ujian: c.id });
      berhentiCbt();
      tampilHasil(otomatis ? 'Waktu habis. Jawaban Anda sudah dikumpulkan.' : 'Jawaban Anda sudah dikumpulkan.', r.skor);
    } catch (e) { c.kumpul = false; toast(e.message, true); }
  }
  function laporPelanggaran() {
    const c = CBT; if (!c) return;
    const kini = Date.now(); if (kini - lastBlur < 2000) return; lastBlur = kini;
    api('ujian.pelanggaran', { id_ujian: c.id }).then(r => {
      if (CBT !== c) return;
      if (r.terkunci) { berhentiCbt(); return tampilHasil(r.pesan, null); }
      if (r.selesai) { berhentiCbt(); return tampilHasil(r.pesan || 'Ujian sudah selesai.', null); }
      c.pel = r.jumlah; gambarCbt(); toast(r.pesan, true);
    }).catch(() => {});
  }
  function berhentiCbt() {
    if (!CBT) return;
    clearInterval(CBT.tim); clearInterval(CBT.flushT); CBT = null;
  }
  function hentikanCbt() { berhentiCbt(); }
  function tampilHasil(pesan, skor) {
    const punya = skor !== null && skor !== undefined;
    gambarHalaman('<div class="panel" style="margin:40px auto;max-width:520px;text-align:center;display:grid;gap:12px;justify-items:center">' +
      '<span class="ikon-bulat" style="width:64px;height:64px;background:var(--k-kuning)">' + ik('cek') + '</span>' +
      '<h1 class="judul-hal" style="margin:0">Ujian selesai</h1><p class="teks-sekunder" style="margin:0">' + esc(pesan) + '</p>' +
      (punya ? '<div class="angka" style="font-size:44px;font-weight:800">' + esc(skor) + '</div><div class="teks-kecil">Skor objektif</div>' : '<p class="teks-kecil" style="margin:0">Nilai akan tampil setelah dosen mengaktifkannya.</p>') +
      '<a class="btn utama" href="#/ujian">Kembali ke daftar ujian</a></div>');
  }

  const HAL = {
    dasbor: halDasbor, makul: halMakul, soal: halSoal, ujian: halUjian, mahasiswa: halMahasiswa, pengguna: halPengguna
  };

  /* ---------- Delegasi peristiwa ---------- */
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-aksi]');
    if (!b) return;
    const a = b.getAttribute('data-aksi'), id = b.getAttribute('data-id');
    try {
      if (a === 'keluar') return keluar('');
      if (a === 'tema') return gantiTema();
      if (a === 'tutup') return tutupModal();
      if (a === 'tutup-segar') { tutupModal(); return rute(); }
      if (a === 'makul-baru') return modalMakul();
      if (a === 'peserta') return modalPeserta(id);
      if (a === 'kat') { S.soalKat = id; return rute(); }
      if (a === 'soal-baru') return modalSoal(null, S.soalMakul);
      if (a === 'soal-ubah') { const s = (await api('soal.list', { id_makul: S.soalMakul, kategori: S.soalKat })).find(x => x.id_soal === id); return modalSoal(s, S.soalMakul); }
      if (a === 'soal-arsip') { if (!confirm('Arsipkan soal ini? Soal yang sudah dipakai ujian tetap tersimpan.')) return; await api('soal.arsip', { id_soal: id }); toast('Soal diarsipkan.'); return rute(); }
      if (a === 'ujian-baru') return modalUjian(null);
      if (a === 'ujian-ubah') return modalUjian(S.ujianList.find(x => x.id_ujian === id));
      if (a === 'soal-atur') return modalAturSoal(id);
      if (a === 'ujian-mulai') {
        const x = S.ujianList.find(u => u.id_ujian === id);
        if (x && x.perlu_token && !(x.hasilSaya)) return modalToken(id);
        location.hash = '#/cbt/' + id; return;
      }
      if (a === 'cbt-ke') { flushCbt(); CBT.idx = Number(id); return gambarCbt(); }
      if (a === 'cbt-prev' && CBT) { flushCbt(); CBT.idx = Math.max(0, CBT.idx - 1); return gambarCbt(); }
      if (a === 'cbt-next' && CBT) { flushCbt(); CBT.idx = Math.min(CBT.soal.length - 1, CBT.idx + 1); return gambarCbt(); }
      if (a === 'cbt-kumpul') return kumpulCbt(false);
      if (a === 'mhs-baru') return modalMahasiswa();
      if (a === 'user-baru') return modalUser();
      if (a === 'user-reset') {
        if (!confirm('Reset kata sandi akun ini? Sandi lama tidak berlaku lagi.')) return;
        const r = await api('user.reset', { id: id });
        return tampilSandi('Sandi baru', r.sandi, r.catatan);
      }
      if (a === 'mhs-reset') {
        if (!confirm('Reset kata sandi mahasiswa ini? Sandi lama tidak berlaku lagi.')) return;
        const r = await api('user.reset', { id: id });
        return tampilSandi('Sandi baru', r.sandi, r.catatan);
      }
    } catch (err) { toast(err.message, true); }
  });

  document.addEventListener('submit', async e => {
    const f = e.target;
    if (!f.dataset || !f.dataset.form) return;
    e.preventDefault();
    const v = ambilForm(f), btn = $('button[type="submit"]', f);
    if (btn) btn.disabled = true;
    try {
      if (f.dataset.form === 'masuk') {
        const r = await api('auth.login', { identitas: v.identitas, sandi: v.sandi });
        S.token = r.token; sessionStorage.setItem('educbt_token', r.token);
        S.me = r.me; sessionStorage.setItem('educbt_me', JSON.stringify(r.me));
        await muatBoot();
        location.hash = '#/dasbor'; return;
      }
      if (f.dataset.form === 'makul') {
        await api('makul.simpan', v); tutupModal(); toast('Makul disimpan.'); return rute();
      }
      if (f.dataset.form === 'peserta') {
        const nim = v.nim_teks.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
        const r = await api('kelas.tambah', { id_makul: v.id_makul, nim: nim });
        tutupModal(); toast(r.ditambah + ' peserta ditambahkan' + (r.tidakDitemukan.length ? '. Tidak ditemukan: ' + r.tidakDitemukan.join(', ') : '.'), r.tidakDitemukan.length > 0);
        return rute();
      }
      if (f.dataset.form === 'soal') {
        await api('soal.simpan', v); tutupModal(); toast('Soal disimpan.'); return rute();
      }
      if (f.dataset.form === 'ujian') {
        const pay = Object.assign({}, v, { mulai: new Date(v.mulai).toISOString(), selesai: new Date(v.selesai).toISOString(), acak_soal: !!v.acak_soal, tampil_nilai: !!v.tampil_nilai });
        const r = await api('ujian.simpan', pay);
        tutupModal(); toast('Ujian disimpan. Atur soal sekarang.');
        if (!v.id_ujian) { await rute(); return modalAturSoal(r.id_ujian); }
        return rute();
      }
      if (f.dataset.form === 'ujian-soal') {
        const r = await api('ujian.soalSet', { id_ujian: v.id_ujian, id_soal: v.id_soal || [] });
        tutupModal(); toast(r.jumlah + ' soal dipasang pada ujian.'); return rute();
      }
      if (f.dataset.form === 'token') {
        // Verifikasi token di server dulu; galat tampil di dalam modal. Peserta yang sudah berjalan tidak diperiksa lagi.
        await api('ujian.mulai', { id_ujian: v.id, token: v.token.trim() });
        tutupModal(); location.hash = '#/cbt/' + v.id; return;
      }
      if (f.dataset.form === 'user') {
        const r = await api('user.simpan', v);
        tutupModal(); return tampilSandi('Akun dibuat', r.sandi, r.catatan);
      }
      if (f.dataset.form === 'mahasiswa') {
        const r = await api('mahasiswa.simpan', v);
        tutupModal(); return tampilSandi('Mahasiswa ditambahkan', r.sandi, r.catatan);
      }
    } catch (err) {
      if (f.dataset.form === 'masuk' || f.closest('.modal') || f.dataset.form === 'token') tampilGalat(f, err);
      else toast(err.message, true);
    } finally { if (btn) btn.disabled = false; }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-ubah="makul-soal"]')) { S.soalMakul = t.value; return rute(); }
    if (t.matches('[data-ubah="pilih"]') && CBT) {
      CBT.pend[CBT.soal[CBT.idx].id_soal] = t.value;
      gambarCbt();
      if (Object.keys(CBT.pend).length >= 5) flushCbt();
    }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'cari') {
      S.q = t.value.trim().toLowerCase();
      $$('.baris-cari').forEach(el => { el.hidden = !!S.q && el.getAttribute('data-cari').toLowerCase().indexOf(S.q) < 0; });
      return;
    }
    if (t.matches('[data-ubah="esai"]') && CBT) {
      CBT.pend[CBT.soal[CBT.idx].id_soal] = t.value;
      if (Object.keys(CBT.pend).length >= 5) flushCbt();
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') tutupModal(); });

  /* Kendali ujian: klik kanan, salin, dan tempel dinonaktifkan di ruang ujian; pindah tab dicatat di server */
  ['contextmenu', 'copy', 'cut', 'paste'].forEach(ev => document.addEventListener(ev, e => { if (CBT) e.preventDefault(); }));
  document.addEventListener('visibilitychange', () => { if (document.hidden && CBT) laporPelanggaran(); });
  window.addEventListener('blur', () => { if (CBT) laporPelanggaran(); });
  window.addEventListener('hashchange', rute);

  terapkanTema();
  rute();
})();
