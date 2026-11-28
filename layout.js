/* Layout Venue (tahap 1)
   Butuh Konva dan variabel dari index.html: sb, R, page, render, toast, esc, num.
   Data disimpan di tabel planner_rows dengan sheet = 'layouts' (cells: [nama, JSON objek, lebar venue, panjang venue]). */
(function () {
  const S0 = 40, GRID = 0.5, SNAP = 0.25; // 1 meter = 40 px (zoom 100%)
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
  let L = null, objs = [], sel = null, stage = null, layer, gridL, gl, tr, saveT = null;
  let showGrid = true, snapOn = true, vw = 20, vh = 15, pan = null, wired = false;
  const q = id => document.getElementById(id);
  const rd = (v, s) => Math.round(v / s) * s;
  const f2 = v => Math.round(v * 100) / 100;
  const cur = () => objs.find(o => o.id === sel);
  const strip = () => JSON.stringify(objs.map(({ _g, ...r }) => r));

  const st = document.createElement('style');
  st.textContent = `
  .lv-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 14px;margin-bottom:12px}
  .lv-bar span,.lv-bar label{font-size:13px;display:flex;align-items:center;gap:4px}
  .lv-bar input[type=number],.lv-bar select,.lv-modal input,.lv-pp input,.lv-pp select{border:1px solid rgba(255,255,255,.85);background:rgba(255,255,255,.7);border-radius:8px;padding:6px 8px;font:inherit;color:var(--ink)}
  .lv-bar input[type=number]{width:66px}
  .lv-main{display:grid;grid-template-columns:150px 1fr 230px;gap:12px;align-items:start}
  .lv-tools,.lv-pp{padding:12px;display:flex;flex-direction:column;gap:6px}
  .lv-tools .btn{text-align:left;padding:7px 10px;font-size:13px;border-radius:12px}
  .lv-cv{height:calc(100vh - 240px);min-height:420px;border-radius:22px;overflow:hidden;background:rgba(255,255,255,.35);border:1px solid rgba(255,255,255,.85)}
  .lv-pp label,.lv-modal label{display:flex;flex-direction:column;font-size:12px;color:var(--muted);gap:3px}
  .lv-pp input[type=color]{padding:2px;height:32px}.lv-btns{display:flex;gap:6px;margin-top:6px}
  .lv-modal{position:fixed;inset:0;background:rgba(30,50,35,.35);display:grid;place-items:center;z-index:50}
  .lv-modal>div{background:rgba(255,255,255,.92);border-radius:22px;padding:20px;width:min(340px,92vw);display:flex;flex-direction:column;gap:10px;box-shadow:0 20px 50px rgba(0,0,0,.2)}
  .lv-modal h3{margin:0;font:600 22px var(--serif)}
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

  async function save() {
    saveT = null;
    if (!L) return;
    L.cells[1] = strip(); L.cells[2] = vw; L.cells[3] = vh;
    const { error } = await sb.from('planner_rows').update({ cells: L.cells }).eq('id', L.id);
    toast(error ? 'Gagal simpan: ' + error.message : 'Layout tersimpan ✓');
  }
  function changed() { clearTimeout(saveT); saveT = setTimeout(save, 700); }
  function flush() { if (saveT) { clearTimeout(saveT); save(); } }

  async function addL(name, w, h, json) {
    const ls = R.layouts = R.layouts || [];
    const pos = Math.max(0, ...ls.map(r => r.pos)) + 1;
    const cells = Array(9).fill(null);
    cells[0] = name; cells[1] = json || '[]'; cells[2] = w; cells[3] = h;
    const { data, error } = await sb.from('planner_rows').insert({ sheet: 'layouts', pos, cells }).select().single();
    if (error) return toast('Gagal: ' + error.message);
    ls.push(data); L = data; render();
  }

  function drawVenue() {
    gridL.destroyChildren();
    const pw = vw * S0, ph = vh * S0;
    gridL.add(new Konva.Rect({ x: 0, y: 0, width: pw, height: ph, fill: '#fffdf8', stroke: '#7e9a82', strokeWidth: 2, strokeScaleEnabled: false, name: 'bg' }));
    gl = new Konva.Group({ listening: false, visible: showGrid });
    for (let i = 1; i < vw / GRID; i++) { const x = i * GRID * S0; gl.add(new Konva.Line({ points: [x, 0, x, ph], stroke: i % 2 ? '#e6ece3' : '#d3ddd0', strokeWidth: 1, strokeScaleEnabled: false })); }
    for (let j = 1; j < vh / GRID; j++) { const y = j * GRID * S0; gl.add(new Konva.Line({ points: [0, y, pw, y], stroke: j % 2 ? '#e6ece3' : '#d3ddd0', strokeWidth: 1, strokeScaleEnabled: false })); }
    gridL.add(gl);
    gridL.add(new Konva.Text({ text: f2(vw) + ' m', x: pw / 2 - 30, y: -24, width: 60, align: 'center', fontSize: 14, fill: '#4a5d4e', listening: false }));
    gridL.add(new Konva.Text({ text: f2(vh) + ' m', x: -24, y: ph / 2 + 30, width: 60, align: 'center', rotation: -90, fontSize: 14, fill: '#4a5d4e', listening: false }));
    gridL.batchDraw();
  }

  function mk(o) {
    const w = o.w * S0, h = o.h * S0, lbl = o.type === 'lbl';
    const out = o.x < 0 || o.y < 0 || o.x > vw || o.y > vh; // pusat objek keluar dari venue
    const g = new Konva.Group({ x: o.x * S0, y: o.y * S0, offsetX: w / 2, offsetY: h / 2, rotation: o.rot || 0, draggable: true });
    const c = { fill: lbl ? 'rgba(255,255,255,0.01)' : o.color, stroke: out ? '#d33' : '#5f7a63', strokeWidth: out ? 2 : 1, strokeScaleEnabled: false, dash: lbl ? [6, 4] : undefined };
    g.add(o.shape === 'circle'
      ? new Konva.Ellipse({ x: w / 2, y: h / 2, radiusX: w / 2, radiusY: h / 2, ...c })
      : new Konva.Rect({ width: w, height: h, cornerRadius: 3, ...c }));
    g.add(new Konva.Text({
      text: o.name + '\n' + (o.shape === 'circle' ? f2(o.w) + ' m' : f2(o.w) + ' × ' + f2(o.h) + ' m'),
      width: w, height: h, align: 'center', verticalAlign: 'middle',
      fontSize: Math.max(8, Math.min(13, Math.min(w, h) / 3.2)), fill: '#203b2c', listening: false, visible: Math.min(w, h) >= 26
    }));
    g.on('dragstart', () => select(o.id));
    g.on('dragmove', () => { if (snapOn) g.position({ x: rd(g.x() / S0, SNAP) * S0, y: rd(g.y() / S0, SNAP) * S0 }); });
    g.on('dragend', () => { o.x = f2(g.x() / S0); o.y = f2(g.y() / S0); panel(); changed(); });
    g.on('click tap', e => { e.cancelBubble = true; select(o.id); });
    g.on('transformend', () => {
      o.w = Math.max(0.1, f2(rd(o.w * g.scaleX(), 0.05)));
      o.h = o.shape === 'circle' ? o.w : Math.max(0.1, f2(rd(o.h * g.scaleY(), 0.05)));
      o.x = f2(g.x() / S0); o.y = f2(g.y() / S0); o.rot = Math.round(g.rotation() * 10) / 10;
      rebuild(o); panel(); changed();
    });
    layer.add(g); o._g = g; return g;
  }
  function rebuild(o) {
    const was = sel === o.id;
    if (o._g) o._g.destroy();
    mk(o);
    if (was) { tr.nodes([o._g]); tr.moveToTop(); }
    layer.batchDraw();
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

  function zoomAt(k, p) {
    const o = stage.scaleX(), n = Math.min(6, Math.max(0.1, o * k));
    const m = { x: (p.x - stage.x()) / o, y: (p.y - stage.y()) / o };
    stage.scale({ x: n, y: n }); stage.position({ x: p.x - m.x * n, y: p.y - m.y * n });
  }
  function fit() {
    const W = stage.width(), H = stage.height(), pw = vw * S0, ph = vh * S0;
    const s = Math.min((W - 70) / pw, (H - 70) / ph);
    stage.scale({ x: s, y: s }); stage.position({ x: (W - pw * s) / 2, y: (H - ph * s) / 2 });
  }

  function init() {
    const el = q('lvc');
    if (stage) { stage.destroy(); stage = null; }
    if (!L) { el.innerHTML = '<p class="muted" style="padding:30px">Belum ada layout. Klik “+ Layout baru” untuk mulai.</p>'; return; }
    stage = new Konva.Stage({ container: el, width: el.clientWidth, height: el.clientHeight });
    gridL = new Konva.Layer(); layer = new Konva.Layer();
    stage.add(gridL, layer);
    tr = new Konva.Transformer({
      rotationSnaps: [0, 45, 90, 135, 180, 225, 270, 315], ignoreStroke: true,
      borderStroke: '#6f9170', anchorStroke: '#6f9170', anchorFill: '#fff', anchorSize: 9,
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
      if (p) stage.position({ x: pan.s.x + p.x - pan.p.x, y: pan.s.y + p.y - pan.p.y });
    });
    stage.on('mouseup touchend mouseleave', () => { pan = null; });
    stage.on('wheel', e => { e.evt.preventDefault(); const p = stage.getPointerPosition(); if (p) zoomAt(e.evt.deltaY < 0 ? 1.1 : 1 / 1.1, p); });
  }

  function panel() {
    const p = q('lvp'); if (!p) return;
    const o = cur();
    if (!o) {
      p.innerHTML = '<b>Pengaturan objek</b><p class="muted">Klik objek di kanvas untuk mengedit, atau tambahkan dari toolbox.</p><p class="muted">Roda mouse untuk zoom. Geser area kosong untuk memindahkan tampilan.</p>';
      return;
    }
    const F = (l, k, t, ex = '') => `<label>${l}<input type="${t}" value="${esc(o[k])}" ${ex} onchange="LV.set('${k}',this.value)"></label>`;
    const circ = o.shape === 'circle';
    p.innerHTML = `<b>Pengaturan objek</b>${F('Nama', 'name', 'text')}
      <label>Bentuk<select onchange="LV.set('shape',this.value)"><option value="rect" ${circ ? '' : 'selected'}>Persegi panjang</option><option value="circle" ${circ ? 'selected' : ''}>Lingkaran</option></select></label>
      ${F(circ ? 'Diameter (m)' : 'Lebar (m)', 'w', 'number', 'step="0.05" min="0.1"')}${circ ? '' : F('Tinggi (m)', 'h', 'number', 'step="0.05" min="0.1"')}
      ${F('Warna', 'color', 'color')}${F('Rotasi (°)', 'rot', 'number', 'step="5"')}${F('Posisi X (m)', 'x', 'number', 'step="0.25"')}${F('Posisi Y (m)', 'y', 'number', 'step="0.25"')}
      <div class="lv-btns"><button class="btn" onclick="LV.dupO()">Duplikat</button><button class="btn" onclick="LV.delO()">Hapus</button></div>`;
  }

  window.layoutPage = function (T, D, C) {
    flush();
    T.textContent = 'Layout Venue';
    D.textContent = 'Susun denah venue dengan bentuk sederhana. Perubahan tersimpan otomatis.';
    const ls = R.layouts = R.layouts || [];
    if (!L || !ls.includes(L)) L = ls[0] || null;
    objs = []; sel = null;
    if (L) {
      try { objs = JSON.parse(L.cells[1] || '[]'); } catch (e) { objs = []; }
      vw = num(L.cells[2]) || 20; vh = num(L.cells[3]) || 15;
    }
    C.innerHTML = `<div class="card lv-bar">
      <select onchange="LV.open(+this.value)">${ls.length ? ls.map(l => `<option value="${l.id}" ${l === L ? 'selected' : ''}>${esc(l.cells[0])}</option>`).join('') : '<option>(belum ada layout)</option>'}</select>
      <button class="btn p" onclick="LV.newDlg()">+ Layout baru</button><button class="btn" onclick="LV.dup()">Duplikat</button><button class="btn" onclick="LV.ren()">Ganti nama</button><button class="btn" onclick="LV.delL()">Hapus</button>
      <span>Venue <input id="lvw" type="number" step="0.5" min="1" value="${vw}"> × <input id="lvh" type="number" step="0.5" min="1" value="${vh}"> m</span><button class="btn" onclick="LV.size()">Terapkan</button>
      <button class="btn" onclick="LV.zoom(1.2)">＋</button><button class="btn" onclick="LV.zoom(1/1.2)">－</button><button class="btn" onclick="LV.fit()">Fit</button>
      <label><input type="checkbox" ${showGrid ? 'checked' : ''} onchange="LV.grid(this.checked)"> Grid</label><label><input type="checkbox" ${snapOn ? 'checked' : ''} onchange="LV.snap(this.checked)"> Snap</label></div>
      <div class="lv-main"><div class="card lv-tools"><b>Toolbox</b>${Object.entries(DEF).map(([k, d]) => `<button class="btn" onclick="LV.add('${k}')">${d.n}</button>`).join('')}</div>
      <div class="lv-cv" id="lvc"></div><div class="card lv-pp" id="lvp"></div></div>`;
    init(); panel();
    if (!wired) {
      wired = true;
      document.addEventListener('keydown', e => {
        if (page !== 'layout' || !sel) return;
        const t = e.target.tagName; if (t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA') return;
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); LV.delO(); }
        if (e.key === 'Escape') select(null);
      });
      window.addEventListener('resize', () => { const el = q('lvc'); if (stage && el) stage.size({ width: el.clientWidth, height: el.clientHeight }); });
    }
  };

  window.LV = {
    close,
    open(id) { flush(); L = (R.layouts || []).find(r => r.id === id) || L; render(); },
    newDlg() {
      modal(`<h3>Layout baru</h3><label>Nama layout<input id="ln" value="Layout ${(R.layouts || []).length + 1}"></label>
        <label>Lebar venue (m)<input id="lw" type="number" step="0.5" value="20"></label><label>Panjang venue (m)<input id="lh" type="number" step="0.5" value="15"></label>
        <div class="lv-btns"><button class="btn p" onclick="LV.create()">Buat</button><button class="btn" onclick="LV.close()">Batal</button></div>`);
    },
    create() {
      const n = q('ln').value.trim() || 'Layout baru', w = parseFloat(q('lw').value), h = parseFloat(q('lh').value);
      if (!(w >= 1) || !(h >= 1)) return toast('Ukuran venue minimal 1 m');
      close(); flush(); addL(n, w, h, '[]');
    },
    dup() { if (!L) return; flush(); addL(L.cells[0] + ' (salinan)', vw, vh, strip()); },
    ren() { if (!L) return; const n = prompt('Nama layout', L.cells[0]); if (!n) return; L.cells[0] = n.trim(); save(); render(); },
    async delL() {
      if (!L || !confirm('Hapus layout "' + L.cells[0] + '" beserta semua objeknya?')) return;
      clearTimeout(saveT); saveT = null;
      const { error } = await sb.from('planner_rows').delete().eq('id', L.id);
      if (error) return toast('Gagal: ' + error.message);
      R.layouts = R.layouts.filter(r => r !== L); L = null; render();
    },
    size() {
      const w = parseFloat(q('lvw').value), h = parseFloat(q('lvh').value);
      if (!(w >= 1) || !(h >= 1)) return toast('Ukuran venue minimal 1 m');
      vw = w; vh = h; drawVenue(); objs.slice().forEach(rebuild); fit(); changed();
    },
    zoom(k) { if (stage) zoomAt(k, { x: stage.width() / 2, y: stage.height() / 2 }); },
    fit() { if (stage) fit(); },
    grid(b) { showGrid = b; if (gl) gl.visible(b); },
    snap(b) { snapOn = b; },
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
        const o = { id: Date.now(), type: t, name: q('mn').value.trim() || d.p, shape: d.s, w, h, x: f2(rd(cx + k, SNAP)), y: f2(rd(cy + k, SNAP)), rot: 0, color: q('mc').value };
        close(); objs.push(o); mk(o); select(o.id); changed();
      };
    },
    set(k, v) {
      const o = cur(); if (!o) return;
      if (['w', 'h', 'x', 'y', 'rot'].includes(k)) { v = parseFloat(v); if (isNaN(v)) return; if (k === 'w' || k === 'h') v = Math.max(0.1, v); }
      o[k] = v;
      if (k === 'shape' && v === 'circle') o.h = o.w;
      if (o.shape === 'circle' && k === 'w') o.h = o.w;
      rebuild(o); select(o.id); changed();
    },
    dupO() {
      const o = cur(); if (!o) return;
      const { _g, ...r } = o;
      const n = { ...r, id: Date.now(), name: o.name + ' copy', x: f2(o.x + 0.5), y: f2(o.y + 0.5) };
      objs.push(n); mk(n); select(n.id); changed();
    },
    delO() {
      const o = cur(); if (!o || !confirm('Hapus "' + o.name + '"?')) return;
      o._g.destroy(); objs = objs.filter(x => x !== o); select(null); changed();
    }
  };
})();
