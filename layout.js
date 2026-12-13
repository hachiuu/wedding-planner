/* Layout Venue (tahap 2)
   Butuh Konva dan variabel dari index.html: sb, R, page, render, toast, esc, num.
   Data: tabel planner_rows, sheet = 'layouts', cells = [nama, JSON objek, lebar venue, panjang venue, ukuran tulisan]. */
(function () {
  const S0 = 40, GRID = 0.5, SNAP = 0.25, RW = 22; // 1 meter = 40 px (zoom 100%)
  const DEF = {
    tsq: { n: 'Meja Kotak', s: 'rect', w: 1.2, h: 1.2, c: '#bcd5b8', p: 'Table' },
    trc: { n: 'Meja Panjang', s: 'rect', w: 2.4, h: 0.8, c: '#bcd5b8', p: 'Long Table' },
    trd: { n: 'Meja Bundar', s: 'circle', w: 1.5, h: 1.5, c: '#e9c4c4', p: 'Round Table' },
    chr: { n: 'Kursi', s: 'circle', w: 0.45, h: 0.45, c: '#b5c8dc', p: 'Chair' },
    stg: { n: 'Stage', s: 'rect', w: 6, h: 3, c: '#d7c9ea', p: 'Stage' },
    buf: { n: 'Buffet', s: 'rect', w: 4, h: 0.9, c: '#cfe0c9', p: 'Buffet' },
    ent: { n: 'Entrance', s: 'rect', w: 2, h: 0.4, c: '#f1d9a8', p: 'Entrance' },
    dec: { n: 'Dekorasi', s: 'circle', w: 1, h: 1, c: '#f3c9d9', p: 'Decoration' },
    lbl: { n: 'Label Teks', s: 'rect', w: 3, h: 0.8, c: '#ffffff', p: 'Label' },
    crc: { n: 'Persegi (custom)', s: 'rect', w: 1, h: 1, c: '#cfd8dc', p: 'Rect' },
    ccl: { n: 'Lingkaran (custom)', s: 'circle', w: 1, h: 1, c: '#cfd8dc', p: 'Circle' }
  };
  // Warna kanvas dibaca dari blok PENGATURAN TEMA di index.html (bagian "KANVAS DENAH"). Angka di belakang = warna cadangan.
  let K = {};
  function colors() {
    const s = getComputedStyle(document.documentElement), v = (n, f) => s.getPropertyValue(n).trim() || f;
    K = { venue: v('--denah-venue', '#FFFDF8'), venueGaris: v('--denah-venue-garis', '#7E9A82'), grid1: v('--denah-grid-1', '#E6ECE3'), grid2: v('--denah-grid-2', '#D3DDD0'),
      tengah: v('--denah-garis-tengah', '#0A84FF'), tengahAktif: v('--denah-garis-tengah-aktif', '#FF3B30'), pegangan: v('--denah-pegangan', '#6F9170'),
      objekGaris: v('--denah-objek-garis', '#5F7A63'), objekLuar: v('--denah-objek-luar', '#DD3333'), label: v('--denah-label', '#16202A'), halo: v('--denah-label-halo', '#FFFFFF'),
      rulerLatar: v('--denah-ruler-latar', '#FFFFFF99'), rulerGaris: v('--denah-ruler-garis', '#6B7A6E'), rulerTeks: v('--denah-ruler-teks', '#35443A') };
  }
  let L = null, loadedId = null, objs = [], sel = null, stage = null, layer, labL, gridL, gl, cl, cvx, cvy, tr;
  let saved = '', hist = [], hi = 0, clip = null, pc = 0, pan = null, wired = false;
  let showGrid = true, snapOn = true, showCenter = true, showRuler = true, labelsOn = true, vw = 20, vh = 15, LFS = 12;
  const q = id => document.getElementById(id);
  const rd = (v, s) => Math.round(v / s) * s;
  const f2 = v => Math.round(v * 100) / 100;
  const cur = () => objs.find(o => o.id === sel);
  const clean = o => { const { _g, _t, ...r } = o; return r; };
  const snap = () => JSON.stringify({ o: objs.map(clean), w: vw, h: vh, f: LFS });
  const dirty = () => !!L && snap() !== saved;
  const guard = () => !dirty() || confirm('Ada perubahan yang belum disimpan dan akan hilang. Lanjutkan?');
  const dims = o => o.type === 'lbl' ? '' : (o.shape === 'circle' ? f2(o.w) + ' m' : f2(o.w) + ' × ' + f2(o.h) + ' m');

  const st = document.createElement('style');
  st.textContent = `
  .lv-bar{padding:10px 14px;margin-bottom:12px}
  .lv-r{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.lv-r+.lv-r{margin-top:8px}.lv-sp{flex:1}
  .lv-bar span,.lv-bar label{font-size:13px;display:flex;align-items:center;gap:4px}
  .lv-bar input[type=number],.lv-bar select,.lv-pp input,.lv-pp select{border:1px solid var(--k90);background:var(--isian-70);border-radius:8px;padding:6px 8px;font:inherit;color:var(--teks-panel)}
  .lv-modal input{border:1px solid color-mix(in srgb,var(--teks-modal) 25%,transparent);background:transparent;border-radius:8px;padding:6px 8px;font:inherit;color:var(--teks-modal)}
  .lv-bar input[type=number]{width:66px}.lv-bar button:disabled{opacity:.4;cursor:not-allowed}
  .lv-dirty{color:var(--warna-peringatan);font-weight:600}.lv-ok{color:var(--warna-sukses)}
  .lv-main{display:grid;grid-template-columns:150px 1fr 230px;gap:12px;align-items:start}
  .lv-tools,.lv-pp{padding:12px;display:flex;flex-direction:column;gap:6px}
  .lv-tools .btn{text-align:left;padding:7px 10px;font-size:13px;border-radius:12px}
  .lv-cv{position:relative;height:calc(100vh - 270px);min-height:420px;border-radius:22px;overflow:hidden;background:var(--isian-35);border:1px solid var(--k90)}
  .lv-cv canvas{position:absolute;pointer-events:none}#rt{left:${RW}px;top:0}#rl{left:0;top:${RW}px}
  #lvs{position:absolute;left:${RW}px;top:${RW}px;right:0;bottom:0}
  .lv-pp label,.lv-modal label{display:flex;flex-direction:column;font-size:12px;gap:3px}
  .lv-pp label{color:var(--muted)}.lv-modal label{color:color-mix(in srgb,var(--teks-modal) 70%,transparent)}
  .lv-pp label.lv-ck,.lv-modal label.lv-ck{flex-direction:row;align-items:center;gap:6px}
  .lv-pp input[type=color]{padding:2px;height:32px}.lv-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
  .lv-modal{position:fixed;inset:0;background:var(--lapisan);display:grid;place-items:center;z-index:50}
  .lv-modal>div{background:var(--warna-modal);color:var(--teks-modal);border-radius:22px;padding:20px;width:min(340px,92vw);display:flex;flex-direction:column;gap:10px;box-shadow:0 20px 50px var(--bayangan-16)}
  .lv-modal h3{margin:0;font:700 20px var(--serif)}
  @media(max-width:1000px){.lv-main{grid-template-columns:1fr}.lv-tools{flex-direction:row;flex-wrap:wrap}}`;
  document.head.appendChild(st);

  function modal(h) {
    close();
    const m = document.createElement('div');
    m.className = 'lv-modal'; m.id = 'lvm';
    m.innerHTML = '<div>' + h + '</div>';
    m.onclick = e => { if (e.target === m) close(); };
    document.body.appendChild(m);
    const i = m.querySelector('input'); if (i) i.select();
  }
  function close() { const m = q('lvm'); if (m) m.remove(); }

  /* ---------- simpan, batal, undo, redo ---------- */
  function bar() {
    const u = q('lvu'); if (!u) return;
    const d = dirty();
    u.disabled = hi <= 0; q('lvr').disabled = hi >= hist.length - 1;
    q('lvsv').disabled = !d; q('lvcn').disabled = !d;
    const t = q('lvst'); t.textContent = d ? '● Belum disimpan' : (L ? 'Tersimpan ✓' : ''); t.className = d ? 'lv-dirty' : 'lv-ok';
  }
  function commit() {
    const s = snap();
    if (s !== hist[hi]) { hist = hist.slice(0, hi + 1); hist.push(s); if (hist.length > 100) hist.shift(); hi = hist.length - 1; }
    bar();
  }
  function restore(s) {
    const d = JSON.parse(s);
    objs.forEach(o => { if (o._g) o._g.destroy(); if (o._t) o._t.destroy(); });
    objs = d.o; vw = d.w; vh = d.h; LFS = d.f || 12;
    if (stage) {
      drawVenue(); objs.forEach(mk);
      if (!objs.some(o => o.id === sel)) sel = null;
      select(sel); inputs(); rulers();
    }
    bar();
  }
  function undo() { if (hi > 0) { hi--; restore(hist[hi]); } }
  function redo() { if (hi < hist.length - 1) { hi++; restore(hist[hi]); } }
  async function save() {
    if (!L) return;
    const s = snap();
    L.cells[1] = JSON.stringify(objs.map(clean)); L.cells[2] = vw; L.cells[3] = vh; L.cells[4] = LFS;
    const { error } = await sb.from('planner_rows').update({ cells: L.cells }).eq('id', L.id);
    if (error) return toast('Gagal simpan: ' + error.message);
    saved = s; bar(); toast('Layout tersimpan ✓');
  }
  function cancel() {
    if (!dirty() || !confirm('Buang semua perubahan sejak penyimpanan terakhir?')) return;
    hist = [saved]; hi = 0; restore(saved);
  }
  function loadL() {
    objs = []; vw = 20; vh = 15; LFS = 12; sel = null;
    if (L) {
      try { objs = JSON.parse(L.cells[1] || '[]'); } catch (e) { objs = []; }
      vw = num(L.cells[2]) || 20; vh = num(L.cells[3]) || 15; LFS = num(L.cells[4]) || 12;
    }
    saved = snap(); hist = [saved]; hi = 0; loadedId = L ? L.id : null;
  }
  async function addL(name, w, h, json) {
    const ls = R.layouts = R.layouts || [];
    const pos = Math.max(0, ...ls.map(r => r.pos)) + 1;
    const cells = Array(9).fill(null);
    cells[0] = name; cells[1] = json || '[]'; cells[2] = w; cells[3] = h; cells[4] = 12;
    const { data, error } = await sb.from('planner_rows').insert({ sheet: 'layouts', pos, cells }).select().single();
    if (error) return toast('Gagal: ' + error.message);
    ls.push(data); L = data; render();
  }

  /* ---------- gambar kanvas ---------- */
  function drawVenue() {
    gridL.destroyChildren();
    const pw = vw * S0, ph = vh * S0;
    gridL.add(new Konva.Rect({ x: 0, y: 0, width: pw, height: ph, fill: K.venue, stroke: K.venueGaris, strokeWidth: 2, strokeScaleEnabled: false, name: 'bg' }));
    gl = new Konva.Group({ listening: false, visible: showGrid });
    for (let i = 1; i < vw / GRID; i++) { const x = i * GRID * S0; gl.add(new Konva.Line({ points: [x, 0, x, ph], stroke: i % 2 ? K.grid1 : K.grid2, strokeWidth: 1, strokeScaleEnabled: false })); }
    for (let j = 1; j < vh / GRID; j++) { const y = j * GRID * S0; gl.add(new Konva.Line({ points: [0, y, pw, y], stroke: j % 2 ? K.grid1 : K.grid2, strokeWidth: 1, strokeScaleEnabled: false })); }
    gridL.add(gl);
    cl = new Konva.Group({ listening: false, visible: showCenter });
    cvx = new Konva.Line({ points: [pw / 2, 0, pw / 2, ph], stroke: K.tengah, dash: [8, 6], strokeWidth: 1.5, strokeScaleEnabled: false });
    cvy = new Konva.Line({ points: [0, ph / 2, pw, ph / 2], stroke: K.tengah, dash: [8, 6], strokeWidth: 1.5, strokeScaleEnabled: false });
    cl.add(cvx, cvy); gridL.add(cl);
    gridL.batchDraw();
  }

  function rulers() {
    const a = q('rt'), b = q('rl'); if (!stage || !a || !b) return;
    a.style.display = b.style.display = showRuler ? '' : 'none';
    if (!showRuler) return;
    const W = stage.width(), H = stage.height(), s = stage.scaleX() * S0, d = window.devicePixelRatio || 1;
    a.width = W * d; a.height = RW * d; a.style.width = W + 'px'; a.style.height = RW + 'px';
    b.width = RW * d; b.height = H * d; b.style.width = RW + 'px'; b.style.height = H + 'px';
    const st2 = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50].find(v => v * s >= 60) || 50, minor = st2 / 5;
    const run = (cv, horiz, len, off) => {
      const c = cv.getContext('2d'); c.scale(d, d);
      c.fillStyle = K.rulerLatar; c.fillRect(0, 0, horiz ? W : RW, horiz ? RW : H);
      c.strokeStyle = K.rulerGaris; c.fillStyle = K.rulerTeks; c.font = '10px Inter, sans-serif'; c.lineWidth = 1;
      for (let i = 0; i * minor <= len + 1e-9; i++) {
        const m = i * minor, p = off + m * s, max = horiz ? W : H;
        if (p < 0 || p > max) continue;
        const major = Math.abs(m / st2 - Math.round(m / st2)) < 1e-6, t = major ? 12 : 5;
        c.beginPath();
        if (horiz) { c.moveTo(p, RW); c.lineTo(p, RW - t); } else { c.moveTo(RW, p); c.lineTo(RW - t, p); }
        c.stroke();
        if (major) {
          const lb = String(f2(m));
          if (horiz) c.fillText(lb, p + 2, 10);
          else { c.save(); c.translate(10, p - 2); c.rotate(-Math.PI / 2); c.fillText(lb, 0, 0); c.restore(); }
        }
      }
    };
    run(a, true, vw, stage.x()); run(b, false, vh, stage.y());
  }

  /* ---------- objek dan label ---------- */
  function lab(o) {
    const g = o._g; if (!g) return;
    if (!(labelsOn && o.showLabel !== false)) { if (o._t) { o._t.destroy(); o._t = null; } return; }
    if (!o._t) {
      o._t = new Konva.Text({ fontSize: LFS, fontFamily: 'Inter, sans-serif', fill: K.label, align: 'center', listening: false, shadowColor: K.halo, shadowBlur: 4, shadowOpacity: 1, shadowOffset: { x: 0, y: 0 } });
      labL.add(o._t);
    }
    const t = o._t, w = o.w * S0, h = o.h * S0, d = dims(o), circ = o.shape === 'circle';
    const iw = (circ ? w * 0.72 : w) - 6, ih = (circ ? h * 0.72 : h) - 4; // area tulisan yang aman di dalam objek
    t.fontSize(LFS); t.width('auto'); t.offset({ x: 0, y: 0 });
    t.text(d ? o.name + '\n' + d : o.name);
    if (t.width() <= iw && t.height() <= ih) { // 1) nama + ukuran muat di dalam
      t.offset({ x: t.width() / 2, y: t.height() / 2 }); t.position(g.position()); return;
    }
    t.text(o.name); t.width(iw);
    if (iw > 20 && t.height() <= ih) { // 2) nama saja (boleh turun baris) muat di dalam
      t.offset({ x: iw / 2, y: t.height() / 2 }); t.position(g.position()); return;
    }
    t.width('auto'); t.text(d ? o.name + ' · ' + d : o.name); // 3) objek kecil/tipis: tulisan di atas objek
    const r = g.getClientRect({ relativeTo: layer });
    t.offset({ x: t.width() / 2, y: t.height() + 3 }); t.position({ x: r.x + r.width / 2, y: r.y });
  }
  function dragFix(g) {
    const pw = vw * S0, ph = vh * S0, th = 8 / stage.scaleX();
    let x = snapOn ? rd(g.x() / S0, SNAP) * S0 : g.x(), y = snapOn ? rd(g.y() / S0, SNAP) * S0 : g.y(), sx = false, sy = false;
    if (showCenter) {
      if (Math.abs(x - pw / 2) < th) { x = pw / 2; sx = true; }
      if (Math.abs(y - ph / 2) < th) { y = ph / 2; sy = true; }
    }
    g.position({ x, y }); cvx.stroke(sx ? K.tengahAktif : K.tengah); cvy.stroke(sy ? K.tengahAktif : K.tengah);
  }
  function mk(o) {
    const w = o.w * S0, h = o.h * S0, lbl = o.type === 'lbl';
    const out = o.x < 0 || o.y < 0 || o.x > vw || o.y > vh; // pusat objek keluar dari venue
    const g = new Konva.Group({ x: o.x * S0, y: o.y * S0, offsetX: w / 2, offsetY: h / 2, rotation: o.rot || 0, draggable: true });
    const c = { fill: lbl ? 'rgba(255,255,255,0.01)' : o.color, stroke: out ? K.objekLuar : K.objekGaris, strokeWidth: out ? 2 : 1, strokeScaleEnabled: false, dash: lbl ? [6, 4] : undefined };
    g.add(o.shape === 'circle'
      ? new Konva.Ellipse({ x: w / 2, y: h / 2, radiusX: w / 2, radiusY: h / 2, ...c })
      : new Konva.Rect({ width: w, height: h, cornerRadius: 3, ...c }));
    g.on('dragstart', () => select(o.id));
    g.on('dragmove', () => { dragFix(g); lab(o); labL.batchDraw(); });
    g.on('dragend', () => { cvx.stroke(K.tengah); cvy.stroke(K.tengah); o.x = f2(g.x() / S0); o.y = f2(g.y() / S0); panel(); commit(); });
    g.on('click tap', e => { e.cancelBubble = true; select(o.id); });
    g.on('transformend', () => {
      o.w = Math.max(0.1, f2(rd(o.w * g.scaleX(), 0.05)));
      o.h = o.shape === 'circle' ? o.w : Math.max(0.1, f2(rd(o.h * g.scaleY(), 0.05)));
      o.x = f2(g.x() / S0); o.y = f2(g.y() / S0); o.rot = Math.round(g.rotation() * 10) / 10;
      rebuild(o); panel(); commit();
    });
    layer.add(g); o._g = g; o._t = null; lab(o); return g;
  }
  function rebuild(o) {
    const was = sel === o.id;
    if (o._g) o._g.destroy();
    if (o._t) { o._t.destroy(); o._t = null; }
    mk(o);
    if (was) { tr.nodes([o._g]); tr.moveToTop(); }
    layer.batchDraw(); labL.batchDraw();
  }
  function select(id) {
    sel = id;
    const o = cur();
    tr.nodes(o ? [o._g] : []);
    const circ = !!o && o.shape === 'circle';
    tr.keepRatio(circ);
    tr.enabledAnchors(circ ? ['top-left', 'top-right', 'bottom-left', 'bottom-right'] : ['top-left', 'top-center', 'top-right', 'middle-left', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right']);
    tr.moveToTop(); layer.batchDraw(); panel();
  }

  /* ---------- zoom, geser tampilan ---------- */
  function zoomAt(k, p) {
    const o = stage.scaleX(), n = Math.min(6, Math.max(0.1, o * k));
    const m = { x: (p.x - stage.x()) / o, y: (p.y - stage.y()) / o };
    stage.scale({ x: n, y: n }); stage.position({ x: p.x - m.x * n, y: p.y - m.y * n }); rulers();
  }
  function fit() {
    const W = stage.width(), H = stage.height(), pw = vw * S0, ph = vh * S0;
    const s = Math.min((W - 60) / pw, (H - 60) / ph);
    stage.scale({ x: s, y: s }); stage.position({ x: (W - pw * s) / 2, y: (H - ph * s) / 2 }); rulers();
  }
  function inputs() {
    if (q('lvw')) q('lvw').value = vw;
    if (q('lvh')) q('lvh').value = vh;
    if (q('lvf')) q('lvf').value = LFS;
  }

  function init() {
    const el = q('lvs');
    if (stage) { stage.destroy(); stage = null; }
    if (!L) { el.innerHTML = '<p class="muted" style="padding:30px">Belum ada layout. Klik “+ Layout baru” untuk mulai.</p>'; return; }
    stage = new Konva.Stage({ container: el, width: el.clientWidth, height: el.clientHeight });
    gridL = new Konva.Layer(); layer = new Konva.Layer(); labL = new Konva.Layer({ listening: false });
    stage.add(gridL, layer, labL);
    tr = new Konva.Transformer({
      rotationSnaps: [0, 45, 90, 135, 180, 225, 270, 315], ignoreStroke: true,
      borderStroke: K.pegangan, anchorStroke: K.pegangan, anchorFill: K.venue, anchorSize: 9,
      boundBoxFunc: (a, b) => (Math.abs(b.width) < 8 || Math.abs(b.height) < 8) ? a : b
    });
    layer.add(tr);
    drawVenue(); objs.forEach(mk); fit();
    stage.on('mousedown touchstart', e => {
      if (e.target === stage || e.target.name() === 'bg') { select(null); pan = { p: stage.getPointerPosition(), s: stage.position() }; }
    });
    stage.on('mousemove touchmove', () => {
      if (!pan || !pan.p) return;
      const p = stage.getPointerPosition();
      if (p) { stage.position({ x: pan.s.x + p.x - pan.p.x, y: pan.s.y + p.y - pan.p.y }); rulers(); }
    });
    stage.on('mouseup touchend mouseleave', () => { pan = null; });
    stage.on('wheel', e => { e.evt.preventDefault(); const p = stage.getPointerPosition(); if (p) zoomAt(e.evt.deltaY < 0 ? 1.1 : 1 / 1.1, p); });
    rulers();
  }

  function panel() {
    const p = q('lvp'); if (!p) return;
    const o = cur();
    if (!o) {
      p.innerHTML = '<b>Pengaturan objek</b><p class="muted">Klik objek di kanvas untuk mengedit, atau tambahkan dari toolbox.</p><p class="muted">Roda mouse untuk zoom. Geser area kosong untuk memindahkan tampilan.</p><p class="muted">Ctrl+Z undo, Ctrl+Y redo, Ctrl+C / Ctrl+V salin, Delete hapus.</p>';
      return;
    }
    const F = (l, k, t, ex = '') => `<label>${l}<input type="${t}" value="${esc(o[k])}" ${ex} onchange="LV.set('${k}',this.value)"></label>`;
    const circ = o.shape === 'circle';
    p.innerHTML = `<b>Pengaturan objek</b>${F('Nama', 'name', 'text')}
      <label>Bentuk<select onchange="LV.set('shape',this.value)"><option value="rect" ${circ ? '' : 'selected'}>Persegi panjang</option><option value="circle" ${circ ? 'selected' : ''}>Lingkaran</option></select></label>
      ${F(circ ? 'Diameter (m)' : 'Lebar (m)', 'w', 'number', 'step="0.05" min="0.1"')}${circ ? '' : F('Tinggi (m)', 'h', 'number', 'step="0.05" min="0.1"')}
      ${F('Warna', 'color', 'color')}${F('Rotasi (°)', 'rot', 'number', 'step="5"')}${F('Posisi X (m)', 'x', 'number', 'step="0.25"')}${F('Posisi Y (m)', 'y', 'number', 'step="0.25"')}
      <label class="lv-ck"><input type="checkbox" ${o.showLabel !== false ? 'checked' : ''} onchange="LV.set('showLabel',this.checked)"> Tampilkan label</label>
      <div class="lv-btns"><button class="btn" onclick="LV.dupO()">Duplikat</button><button class="btn" onclick="LV.multi()">Salin banyak…</button><button class="btn" onclick="LV.delO()">Hapus</button></div>`;
  }

  window.layoutPage = function (T, D, C) {
    colors();
    T.textContent = 'Layout Venue';
    D.textContent = 'Susun denah venue dengan bentuk sederhana. Klik Simpan kalau sudah fix.';
    const ls = R.layouts = R.layouts || [];
    if (!L || !ls.includes(L)) L = ls[0] || null;
    if ((L ? L.id : null) !== loadedId) loadL();
    C.innerHTML = `<div class="card lv-bar">
      <div class="lv-r">
        <select onchange="LV.open(+this.value)">${ls.length ? ls.map(l => `<option value="${l.id}" ${l === L ? 'selected' : ''}>${esc(l.cells[0])}</option>`).join('') : '<option>(belum ada layout)</option>'}</select>
        <button class="btn p" onclick="LV.newDlg()">+ Layout baru</button><button class="btn" onclick="LV.dup()">Duplikat</button><button class="btn" onclick="LV.ren()">Ganti nama</button><button class="btn" onclick="LV.delL()">Hapus</button>
        <span class="lv-sp"></span><span id="lvst"></span>
        <button class="btn" id="lvu" onclick="LV.undo()" title="Ctrl+Z">↶ Undo</button><button class="btn" id="lvr" onclick="LV.redo()" title="Ctrl+Y">↷ Redo</button>
        <button class="btn" id="lvcn" onclick="LV.cancel()">Batal</button><button class="btn p" id="lvsv" onclick="LV.save()">Simpan</button>
      </div>
      <div class="lv-r">
        <span>Venue <input id="lvw" type="number" step="0.5" min="1" value="${vw}"> × <input id="lvh" type="number" step="0.5" min="1" value="${vh}"> m</span><button class="btn" onclick="LV.size()">Terapkan</button>
        <button class="btn" onclick="LV.zoom(1.2)">＋</button><button class="btn" onclick="LV.zoom(1/1.2)">－</button><button class="btn" onclick="LV.fit()">Fit</button>
        <label><input type="checkbox" ${showGrid ? 'checked' : ''} onchange="LV.grid(this.checked)"> Grid</label>
        <label><input type="checkbox" ${snapOn ? 'checked' : ''} onchange="LV.snap(this.checked)"> Snap</label>
        <label><input type="checkbox" ${showRuler ? 'checked' : ''} onchange="LV.ruler(this.checked)"> Ruler</label>
        <label><input type="checkbox" ${showCenter ? 'checked' : ''} onchange="LV.center(this.checked)"> Garis tengah</label>
        <label><input type="checkbox" ${labelsOn ? 'checked' : ''} onchange="LV.labels(this.checked)"> Label</label>
        <span>Ukuran tulisan <input id="lvf" type="number" min="6" max="60" step="1" value="${LFS}" onchange="LV.fs(this.value)"></span>
      </div></div>
      <div class="lv-main"><div class="card lv-tools"><b>Toolbox</b>${Object.entries(DEF).map(([k, d]) => `<button class="btn" onclick="LV.add('${k}')">${d.n}</button>`).join('')}</div>
      <div class="lv-cv" id="lvc"><canvas id="rt"></canvas><canvas id="rl"></canvas><div id="lvs"></div></div><div class="card lv-pp" id="lvp"></div></div>`;
    init(); panel(); bar();
    if (!wired) {
      wired = true;
      document.addEventListener('keydown', e => {
        if (page !== 'layout') return;
        const t = e.target.tagName; if (t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA') return;
        const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
        if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
        if (ctrl && k === 'y') { e.preventDefault(); redo(); return; }
        if (ctrl && k === 'c' && sel) { clip = clean(cur()); pc = 0; return; }
        if (ctrl && k === 'v' && clip && stage) { e.preventDefault(); pc++; const n = { ...clip, id: Date.now(), name: clip.name + ' copy', x: f2(clip.x + 0.5 * pc), y: f2(clip.y + 0.5 * pc) }; objs.push(n); mk(n); select(n.id); commit(); return; }
        if (ctrl && k === 'd' && sel) { e.preventDefault(); LV.dupO(); return; }
        if (!sel) return;
        if (k === 'delete' || k === 'backspace') { e.preventDefault(); LV.delO(); }
        if (k === 'escape') select(null);
      });
      window.addEventListener('resize', () => { const el = q('lvs'); if (stage && el) { stage.size({ width: el.clientWidth, height: el.clientHeight }); rulers(); } });
      window.addEventListener('beforeunload', e => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });
    }
  };

  window.LV = {
    close, undo, redo, save, cancel,
    open(id) { if (!guard()) { render(); return; } L = (R.layouts || []).find(r => r.id === id) || L; render(); },
    newDlg() {
      modal(`<h3>Layout baru</h3><label>Nama layout<input id="ln" value="Layout ${(R.layouts || []).length + 1}"></label>
        <label>Lebar venue (m)<input id="lw" type="number" step="0.5" value="20"></label><label>Panjang venue (m)<input id="lh" type="number" step="0.5" value="15"></label>
        <div class="lv-btns"><button class="btn p" onclick="LV.create()">Buat</button><button class="btn" onclick="LV.close()">Batal</button></div>`);
    },
    create() {
      const n = q('ln').value.trim() || 'Layout baru', w = parseFloat(q('lw').value), h = parseFloat(q('lh').value);
      if (!(w >= 1) || !(h >= 1)) return toast('Ukuran venue minimal 1 m');
      if (!guard()) return;
      close(); addL(n, w, h, '[]');
    },
    dup() { if (!L || !guard()) return; addL(L.cells[0] + ' (salinan)', num(L.cells[2]) || 20, num(L.cells[3]) || 15, L.cells[1]); },
    async ren() {
      if (!L) return; const n = prompt('Nama layout', L.cells[0]); if (!n) return;
      L.cells[0] = n.trim();
      const { error } = await sb.from('planner_rows').update({ cells: L.cells }).eq('id', L.id);
      if (error) toast('Gagal: ' + error.message);
      render();
    },
    async delL() {
      if (!L || !confirm('Hapus layout "' + L.cells[0] + '" beserta semua objeknya?')) return;
      const { error } = await sb.from('planner_rows').delete().eq('id', L.id);
      if (error) return toast('Gagal: ' + error.message);
      R.layouts = R.layouts.filter(r => r !== L); L = null; loadedId = null; render();
    },
    size() {
      const w = parseFloat(q('lvw').value), h = parseFloat(q('lvh').value);
      if (!(w >= 1) || !(h >= 1)) return toast('Ukuran venue minimal 1 m');
      vw = w; vh = h; drawVenue(); objs.slice().forEach(rebuild); fit(); commit();
    },
    zoom(k) { if (stage) zoomAt(k, { x: stage.width() / 2, y: stage.height() / 2 }); },
    fit() { if (stage) fit(); },
    grid(b) { showGrid = b; if (gl) gl.visible(b); },
    snap(b) { snapOn = b; },
    ruler(b) { showRuler = b; rulers(); },
    center(b) { showCenter = b; if (cl) cl.visible(b); },
    labels(b) { labelsOn = b; objs.forEach(lab); if (labL) labL.batchDraw(); },
    fs(v) {
      v = parseFloat(v); if (!(v >= 6 && v <= 60) || !stage) return;
      LFS = v; objs.forEach(lab); labL.batchDraw(); commit();
    },
    add(t) {
      if (!L || !stage) return toast('Buat layout dulu dengan tombol + Layout baru');
      const d = DEF[t], n = objs.filter(o => o.type === t).length + 1, circ = d.s === 'circle';
      modal(`<h3>Tambah ${d.n}</h3><label>Nama<input id="mn" value="${d.p} ${String(n).padStart(2, '0')}"></label>
        <label>${circ ? 'Diameter (m)' : 'Lebar (m)'}<input id="mw" type="number" step="0.05" value="${d.w}"></label>
        ${circ ? '' : `<label>Tinggi (m)<input id="mh" type="number" step="0.05" value="${d.h}"></label>`}
        <label>Warna<input id="mc" type="color" value="${d.c}"></label>
        <div class="lv-btns"><button class="btn p" id="mok">Tambahkan</button><button class="btn" onclick="LV.close()">Batal</button></div>`);
      q('mok').onclick = () => {
        const w = parseFloat(q('mw').value), h = circ ? w : parseFloat(q('mh').value);
        if (!(w >= 0.1) || !(h >= 0.1)) return toast('Ukuran minimal 0,1 m');
        const s = stage.scaleX(), cx = (stage.width() / 2 - stage.x()) / s / S0, cy = (stage.height() / 2 - stage.y()) / s / S0, k = (objs.length % 6) * 0.5;
        const o = { id: Date.now(), type: t, name: q('mn').value.trim() || d.p, shape: d.s, w, h, x: f2(rd(cx + k, SNAP)), y: f2(rd(cy + k, SNAP)), rot: 0, color: q('mc').value, showLabel: true };
        close(); objs.push(o); mk(o); select(o.id); commit();
      };
    },
    set(k, v) {
      const o = cur(); if (!o) return;
      if (['w', 'h', 'x', 'y', 'rot'].includes(k)) { v = parseFloat(v); if (isNaN(v)) return; if (k === 'w' || k === 'h') v = Math.max(0.1, v); }
      o[k] = v;
      if (k === 'shape' && v === 'circle') o.h = o.w;
      if (o.shape === 'circle' && k === 'w') o.h = o.w;
      rebuild(o); select(o.id); commit();
    },
    dupO() {
      const o = cur(); if (!o) return;
      const n = { ...clean(o), id: Date.now(), name: o.name + ' copy', x: f2(o.x + 0.5), y: f2(o.y + 0.5) };
      objs.push(n); mk(n); select(n.id); commit();
    },
    multi() {
      const o = cur(); if (!o) return;
      modal(`<h3>Salin banyak</h3><p style="margin:0;font-size:12px;opacity:.7">Menyalin “${esc(o.name)}” ke kanan dan ke bawah, mulai dari objek ini. Penomoran nama otomatis lanjut.</p>
        <label>Jumlah kolom (ke kanan)<input id="mc1" type="number" min="1" value="5"></label><label>Jumlah baris (ke bawah)<input id="mr1" type="number" min="1" value="5"></label>
        <label>Jarak antar objek kiri-kanan (m)<input id="mgx" type="number" step="0.05" value="0.1"></label><label>Jarak antar objek atas-bawah (m)<input id="mgy" type="number" step="0.05" value="0.1"></label>
        <label class="lv-ck"><input id="mlb" type="checkbox"> Tampilkan label di salinan</label>
        <div class="lv-btns"><button class="btn p" id="mok">Salin</button><button class="btn" onclick="LV.close()">Batal</button></div>`);
      q('mok').onclick = () => {
        const C = parseInt(q('mc1').value), Rw = parseInt(q('mr1').value), gx = parseFloat(q('mgx').value), gy = parseFloat(q('mgy').value), lb = q('mlb').checked;
        if (!(C >= 1) || !(Rw >= 1) || isNaN(gx) || isNaN(gy)) return toast('Isi jumlah dan jarak dengan benar');
        if (C * Rw > 1000) return toast('Maksimal 1000 objek sekali salin');
        const m = o.name.match(/(\d+)\s*$/), base = o.name.replace(/\s*\d+\s*$/, ''), start = m ? parseInt(m[1]) + 1 : 2, pad = m ? m[1].length : 2;
        const a = (o.rot || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), b = clean(o);
        let n = 0;
        for (let r = 0; r < Rw; r++) for (let c = 0; c < C; c++) {
          if (!r && !c) continue;
          const dx = c * (o.w + gx), dy = r * (o.h + gy); n++;
          const k = { ...b, id: Date.now() + n, name: base + ' ' + String(start + n - 1).padStart(pad, '0'), x: f2(o.x + dx * co - dy * si), y: f2(o.y + dx * si + dy * co), showLabel: lb };
          objs.push(k); mk(k);
        }
        close(); commit(); layer.batchDraw(); labL.batchDraw(); toast(n + ' objek ditambahkan');
      };
    },
    delO() {
      const o = cur(); if (!o || !confirm('Hapus "' + o.name + '"?')) return;
      o._g.destroy(); if (o._t) o._t.destroy(); objs = objs.filter(x => x !== o); select(null); commit(); labL.batchDraw();
    }
  };
})();
