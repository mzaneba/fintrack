/* =========================================================
   Helper umum
   ========================================================= */
const $ = (id) => document.getElementById(id);

const H = {
  fmt: (n, cur = H.cur()) =>
    new Intl.NumberFormat(cur === "IDR" ? "id-ID" : "en-US", {
      style: "currency",
      currency: cur,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Number(n) || 0),
  // tanda minus yang jelas untuk nilai negatif
  fmtSigned: (n, cur) => (n < 0 ? "−" : "") + H.fmt(Math.abs(n), cur),
  // format singkat untuk ruang sempit: 1,2 jt / 350 rb
  // dulu menyingkat (rb/jt); kini selalu nominal lengkap agar konsisten di semua halaman
  fmtShort: (n, cur = H.cur()) => H.fmtSigned(n, cur),
  numFmt: (n) => (Number(n) || 0).toLocaleString(H.cur() === "IDR" ? "id-ID" : "en-US"),

  // ---- tanggal (selalu waktu lokal, bukan UTC) ----
  ymd: (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
  today: () => H.ymd(new Date()),
  addDays: (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return H.ymd(d);
  },
  parseDate: (s) => {
    const [y, m, d] = String(s).split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  },
  curMonth: () => H.today().slice(0, 7),
  monthAdd(ym, n) {
    const [y, m] = ym.split("-").map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  },
  daysInMonth: (ym) => {
    const [y, m] = ym.split("-").map(Number);
    return new Date(y, m, 0).getDate();
  },
  date: (s) =>
    s
      ? H.parseDate(s).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
      : "-",
  month: (s) => {
    if (!s) return "-";
    const [y, m] = s.split("-").map(Number);
    return new Date(y, m - 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  },
  monthShort: (s) => {
    const [y, m] = s.split("-").map(Number);
    return new Date(y, m - 1).toLocaleDateString("id-ID", { month: "short" });
  },
  dayLabel(s) {
    if (s === H.today()) return "Hari ini";
    if (s === H.addDays(-1)) return "Kemarin";
    const d = H.parseDate(s);
    const opt = { weekday: "long", day: "numeric", month: "short" };
    if (d.getFullYear() !== new Date().getFullYear()) opt.year = "numeric";
    return d.toLocaleDateString("id-ID", opt);
  },
  inMonth: (d, m) => !!d && d.startsWith(m),

  // ---- data ----
  cur: () => Storage.getSettings().mata_uang || "IDR",
  sym: (c = H.cur()) => ({ IDR: "Rp", USD: "$", MYR: "RM", SGD: "S$" })[c] || "Rp",
  kat: (id) => Storage.getKat().find((k) => k.id === id) || null,
  katName: (id) => H.kat(id)?.nama || "Tanpa kategori",
  katColor: (id) => {
    const k = H.kat(id);
    return k ? H.color(k.warna) : "#94a3b8";
  },
  sum: (list) => list.reduce((s, t) => s + (Number(t.nominal) || 0), 0),
  // transaksi diurutkan dari tanggal terbaru (stabil: yang baru dicatat tetap di atas)
  sortedTrx: () => [...Storage.getTrx()].sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0)),
  spent(katId, bulan, trx = Storage.getTrx()) {
    let s = 0;
    for (const t of trx)
      if (t.kat_id === katId && t.jenis === "pengeluaran" && H.inMonth(t.tanggal, bulan)) s += Number(t.nominal);
    return s;
  },

  // ---- keamanan: data pengguna selalu lewat sini sebelum masuk innerHTML ----
  esc: (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    ),
  id: (s) => (/^[\w-]{1,40}$/.test(s) ? s : ""),
  color: (c) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : "#94a3b8"),
  ico: (k) => Storage.normalizeIcon(k && k.ikon),
  rgba(hex, a = 1) {
    const h = H.color(hex);
    return `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
  },

  // ---- potongan UI ----
  // nominal per hari dibulatkan ke bawah (ribuan) agar mudah diingat
  perDay(n) {
    return H.fmt(H.cur() === "IDR" && n >= 1e4 ? Math.floor(n / 1e3) * 1e3 : Math.floor(n));
  },
  pctClass: (p) => (p >= 100 ? "danger" : p >= 80 ? "warning" : "safe"),
  progress(used, limit) {
    const p = limit > 0 ? Math.min((used / limit) * 100, 100) : 0;
    return `<div class="ft-progress"><div class="ft-progress-bar ${H.pctClass((used / limit) * 100)}" style="width:${p}%"></div></div>`;
  },
  empty: (ico, txt, lg = false, extra = "") =>
    `<div class="ft-empty${lg ? " lg" : ""}"><i class="fas fa-${ico}"></i><p>${H.esc(txt)}</p>${extra}</div>`,
  // isi form sekarang & simpan cara mengisinya untuk tombol Reset
  formFill(formId, fill) {
    fill();
    $(formId)._reset = fill;
  },
  katIcon(k, sz = 40) {
    const c = k ? H.color(k.warna) : "#94a3b8";
    return `<span class="ft-kat-icon" style="width:${sz}px;height:${sz}px;font-size:${Math.round(sz * 0.38)}px;background:${H.rgba(c, 0.15)};color:${c}"><i class="${k ? H.ico(k) : "fas fa-question"}"></i></span>`;
  },
  // extra: teks tambahan di baris kedua (mis. tanggal di Beranda)
  // actions=true: tampilkan ikon edit & hapus (halaman Transaksi)
  trxItem(t, extra = "", actions = false) {
    const k = H.kat(t.kat_id);
    const isIn = t.jenis === "pemasukan";
    const katNama = k ? k.nama : "Tanpa kategori";
    // warna & tanda +/− sudah menjelaskan jenisnya, jadi tidak perlu label "Pengeluaran"
    const name = t.catatan || katNama;
    const sub = [extra, t.catatan ? katNama : ""].filter(Boolean).join(" · ");
    const id = H.id(t.id);
    return `<div class="ft-trx-item${actions ? " has-actions" : ""}">
      ${H.katIcon(k, 40)}
      <span class="ft-trx-info"><span class="ft-trx-name">${H.esc(name)}</span>${sub ? `<span class="ft-trx-sub">${H.esc(sub)}</span>` : ""}</span>
      <span class="ft-trx-amt ${isIn ? "ft-amt-in" : "ft-amt-out"}">${isIn ? "+" : "−"}${H.fmt(t.nominal)}</span>
      ${
        actions
          ? `<span class="ft-trx-actions">
        <button type="button" class="ft-trx-act" data-trx-edit="${id}" aria-label="Edit transaksi" title="Edit"><i class="fas fa-pen"></i></button>
        <button type="button" class="ft-trx-act del" data-trx-del="${id}" aria-label="Hapus transaksi" title="Hapus"><i class="fas fa-trash-alt"></i></button>
      </span>`
          : ""
      }
    </div>`;
  },

  // ---- notifikasi ----
  toast(msg, type = "success", opt = {}) {
    const icons = {
      success: "fa-check-circle",
      error: "fa-times-circle",
      warning: "fa-exclamation-triangle",
      info: "fa-info-circle",
    };
    const box = $("toastContainer");
    // batasi agar layar HP tidak penuh notifikasi
    while (box.children.length >= 2) box.firstElementChild.remove();
    const el = document.createElement("div");
    el.className = `ft-toast ${type}`;
    el.setAttribute("role", type === "error" ? "alert" : "status");
    const i = document.createElement("i");
    i.className = `fas ${opt.icon || icons[type] || icons.info}`;
    const s = document.createElement("span");
    s.textContent = msg;
    el.append(i, s);
    const kill = () => {
      el.classList.add("out");
      setTimeout(() => el.remove(), 230);
    };
    if (opt.action) {
      const b = document.createElement("button");
      b.className = "ft-toast-action";
      b.type = "button";
      b.textContent = opt.action;
      b.onclick = () => {
        kill();
        opt.onAction?.();
      };
      el.append(b);
    }
    box.appendChild(el);
    setTimeout(kill, opt.duration || (opt.action ? 6000 : type === "error" || type === "warning" ? 4500 : 2600));
  },

  _confirmCb: null,
  confirm(title, msg, cb, btnLabel = "Hapus", { danger = true } = {}) {
    $("confirmTitle").textContent = title;
    $("confirmMsg").textContent = msg;
    const btn = $("btnConfirmOk");
    btn.textContent = btnLabel;
    btn.className = `ft-btn ft-grow ${danger ? "ft-btn-danger" : "ft-btn-primary"}`;
    $("confirmIcon").className = `ft-confirm-icon${danger ? "" : " info"}`;
    $("confirmIcon").innerHTML = `<i class="fas ${danger ? "fa-exclamation-triangle" : "fa-question"}"></i>`;
    H._confirmCb = cb;
    Sheet.open("sheetConfirm");
  },

  // ---- grafik (Chart.js dimuat hanya saat dibutuhkan) ----
  _chartP: null,
  chart() {
    if (window.Chart) return Promise.resolve(window.Chart);
    H._chartP ||= new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "js/chart.min.js";
      s.onload = () => {
        H.chartTheme();
        res(window.Chart);
      };
      s.onerror = () => {
        H._chartP = null;
        rej(new Error("chart"));
      };
      document.head.appendChild(s);
    });
    return H._chartP;
  },
  css: (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim(),
  chartTheme() {
    if (!window.Chart) return;
    Chart.defaults.font.family = H.css("--font");
    Chart.defaults.font.size = 11;
    Chart.defaults.color = H.css("--text-3");
    Chart.defaults.borderColor = H.css("--border-soft");
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 10;
    Chart.defaults.plugins.tooltip.callbacks.label = (c) =>
      ` ${c.dataset.label || c.label}: ${H.fmt(c.parsed.y ?? c.parsed)}`;
  },
  tickFmt(v) {
    const a = Math.abs(v);
    if (H.cur() !== "IDR") return a >= 1e3 ? v / 1e3 + "k" : v;
    return a >= 1e9 ? v / 1e9 + "M" : a >= 1e6 ? v / 1e6 + "jt" : a >= 1e3 ? v / 1e3 + "rb" : v;
  },
};

/* =========================================================
   Sheet (pengganti modal): bottom sheet di HP, dialog di desktop.
   Terhubung ke riwayat browser → tombol "kembali" di Android
   menutup sheet, bukan keluar dari aplikasi.
   ========================================================= */
const Sheet = {
  stack: [],
  _onClose: {},

  isOpen: (id) => Sheet.stack.includes(id),

  open(id, { focus, onClose } = {}) {
    const el = $(id);
    if (!el || this.isOpen(id)) return;
    el.hidden = false;
    el.offsetHeight; // paksa reflow agar transisi berjalan
    el.classList.add("open");
    this.stack.push(id);
    if (onClose) this._onClose[id] = onClose;
    document.documentElement.classList.add("ft-lock");
    history.pushState({ ...(history.state || {}), sheets: this.stack.length }, "");
    const body = el.querySelector(".ft-sheet-body");
    if (body) body.scrollTop = 0;
    if (focus) {
      const f = typeof focus === "string" ? $(focus) : focus;
      // fokus langsung (masih dalam gestur tap) agar keyboard HP ikut terbuka
      f?.focus({ preventScroll: true });
    }
  },

  // Tutup n sheet teratas. Sheet langsung disembunyikan; riwayat browser
  // dimundurkan sekali (digabung) agar tetap sinkron dengan tombol kembali.
  // `then` dijalankan setelah riwayat selesai mundur (aman untuk pindah halaman).
  _pendingBack: 0,
  _then: [],
  _timer: null,
  _awaitPop: false,
  close(n = 1, then) {
    n = Math.min(n, this.stack.length);
    for (let i = 0; i < n; i++) this._hide(this.stack[this.stack.length - 1]);
    this._pendingBack += n;
    if (then) this._then.push(then);
    if (!this._timer) this._timer = setTimeout(() => this._flush(), 0);
  },
  closeAll(then) {
    this.close(this.stack.length, then);
  },
  _flush() {
    this._timer = null;
    const steps = Math.min(this._pendingBack, (history.state?.sheets || 0) - this.stack.length);
    this._pendingBack = 0;
    if (steps > 0) {
      this._awaitPop = true;
      history.go(-steps);
    } else this._runThen();
  },
  _runThen() {
    const t = this._then;
    this._then = [];
    t.forEach((f) => f());
  },

  _hide(id) {
    const el = $(id);
    const i = this.stack.lastIndexOf(id);
    if (i < 0) return;
    this.stack.splice(i, 1);
    el.classList.remove("open");
    if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur();
    setTimeout(() => {
      if (!el.classList.contains("open")) el.hidden = true;
    }, 300);
    if (!this.stack.length) document.documentElement.classList.remove("ft-lock");
    const cb = this._onClose[id];
    delete this._onClose[id];
    cb?.();
  },

  // dipanggil saat tombol kembali ditekan
  _onPop() {
    const depth = history.state?.sheets || 0;
    while (this.stack.length > depth) this._hide(this.stack[this.stack.length - 1]);
    if (this._awaitPop) {
      this._awaitPop = false;
      this._runThen();
    }
  },

  init() {
    // muat ulang saat sheet terbuka: buang status sheet lama di riwayat
    if (history.state?.sheets) history.replaceState(null, "");
    window.addEventListener("popstate", () => this._onPop());
    document.addEventListener("click", (e) => {
      const c = e.target.closest("[data-close]");
      if (c && c.closest(".ft-sheet")) {
        e.preventDefault();
        this.close();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.stack.length) this.close();
    });
    // geser ke bawah pada handle/header untuk menutup (HP)
    document.querySelectorAll(".ft-sheet:not(.ft-sheet-dialog) .ft-sheet-panel").forEach((panel) => {
      let y0 = null,
        dy = 0;
      const start = (e) => {
        if (innerWidth >= 640) return;
        if (!e.target.closest(".ft-sheet-handle, .ft-sheet-header")) return;
        if (e.target.closest("button")) return;
        y0 = e.touches[0].clientY;
        dy = 0;
        panel.style.transition = "none";
      };
      const move = (e) => {
        if (y0 === null) return;
        dy = Math.max(0, e.touches[0].clientY - y0);
        panel.style.transform = `translateY(${dy}px)`;
      };
      const end = () => {
        if (y0 === null) return;
        y0 = null;
        panel.style.transition = "";
        panel.style.transform = "";
        if (dy > 90) this.close();
      };
      panel.addEventListener("touchstart", start, { passive: true });
      panel.addEventListener("touchmove", move, { passive: true });
      panel.addEventListener("touchend", end);
      panel.addEventListener("touchcancel", end);
    });
  },
};

/* =========================================================
   Input uang: tampil "1.250.000" saat diketik, nilai tetap angka
   ========================================================= */
const Money = {
  get: (el) => Number(String(el.value).replace(/\D/g, "")) || 0,
  set(el, n) {
    n = Math.round(Number(n) || 0);
    el.value = n ? H.numFmt(n) : "";
  },
  init() {
    document.addEventListener("input", (e) => {
      const el = e.target;
      if (!el.classList?.contains("ft-money")) return;
      const digits = el.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 15);
      const fromEnd = el.value.length - (el.selectionEnd ?? el.value.length);
      el.value = digits ? H.numFmt(Number(digits)) : "";
      const pos = Math.max(0, el.value.length - fromEnd);
      try {
        el.setSelectionRange(pos, pos);
      } catch {}
    });
  },
  // tombol nominal cepat (+10rb, +50rb, …)
  quick(box, input, onChange) {
    const idr = H.cur() === "IDR";
    const vals = idr ? [10000, 20000, 50000, 100000, 500000] : [1, 5, 10, 50, 100];
    box.innerHTML =
      vals.map((v) => `<button type="button" data-q="${v}">+${idr ? H.numFmt(v) : H.sym() + v}</button>`).join("");
    box.onclick = (e) => {
      const b = e.target.closest("[data-q]");
      if (!b) return;
      const q = Number(b.dataset.q);
      Money.set(input, q ? Money.get(input) + q : 0);
      onChange?.();
    };
  },
};

/* =========================================================
   Pemilih kategori (chip berikon)
   ========================================================= */
const KatPicker = {
  render(box, jenis, selected, onPick, { allowAdd = true } = {}) {
    const list = Storage.getKat().filter((k) => k.jenis === jenis);
    box.innerHTML =
      list
        .map((k) => {
          const c = H.color(k.warna);
          return `<button type="button" class="ft-katopt${k.id === selected ? " active" : ""}" data-kat="${H.id(k.id)}" style="--c:${c}" aria-pressed="${k.id === selected}">
            <span class="ft-katopt-ico"><i class="${H.ico(k)}"></i></span><span>${H.esc(k.nama)}</span></button>`;
        })
        .join("") +
      (allowAdd
        ? `<button type="button" class="ft-katopt add" data-kat-add><span class="ft-katopt-ico"><i class="fas fa-plus"></i></span><span>Baru</span></button>`
        : "");
    box.onclick = (e) => {
      const b = e.target.closest("[data-kat]");
      if (b) {
        box.querySelectorAll(".ft-katopt").forEach((x) => {
          x.classList.toggle("active", x === b);
          x.setAttribute("aria-pressed", x === b);
        });
        onPick(b.dataset.kat, true);
        return;
      }
      if (e.target.closest("[data-kat-add]"))
        Kategori.openNew(jenis, (k) => {
          KatPicker.render(box, jenis, k.id, onPick, { allowAdd });
          onPick(k.id, true);
        });
    };
  },
};

/* =========================================================
   Navigasi bulan  ‹ Desember 2026 ›
   ========================================================= */
const MonthNav = {
  mount(box, value, onChange, { max } = {}) {
    box.innerHTML = `<button type="button" data-step="-1" aria-label="Bulan sebelumnya"><i class="fas fa-chevron-left"></i></button>
      <label class="ft-monthnav-label"><span></span><input type="month" aria-label="Pilih bulan"></label>
      <button type="button" data-step="1" aria-label="Bulan berikutnya"><i class="fas fa-chevron-right"></i></button>`;
    const label = box.querySelector("span");
    const input = box.querySelector("input");
    const next = box.querySelector('[data-step="1"]');
    const api = {
      value,
      set(v, silent) {
        api.value = v;
        label.textContent = H.month(v);
        input.value = v;
        next.disabled = !!max && v >= max();
        if (!silent) onChange(v);
      },
    };
    box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-step]");
      if (b && !b.disabled) api.set(H.monthAdd(api.value, Number(b.dataset.step)));
    });
    input.addEventListener("click", (e) => {
      try {
        input.showPicker?.();
        e.preventDefault();
      } catch {}
    });
    input.addEventListener("change", () => input.value && api.set(input.value));
    api.set(value, true);
    return api;
  },
};

/* =========================================================
   Anggaran
   ========================================================= */
const Budget = {
  nav: null,
  get month() {
    return this.nav?.value || H.curMonth();
  },

  // status anggaran: dinilai dari persen terpakai dan laju terhadap waktu
  status(p, timePct) {
    if (p >= 100) return ["danger", "Terlampaui"];
    if (p >= 80) return ["warning", "Hampir habis"];
    if (timePct !== null && p > timePct + 10) return ["warning", "Terlalu cepat"];
    return ["safe", "Aman"];
  },

  // bar progres + garis penanda hari ini (tanpa ikon)
  bar(p, cls, timePct) {
    return `<div class="ft-bgt-bar"><span class="${cls}" style="width:${Math.min(p, 100)}%"></span>${
      timePct !== null ? `<i style="left:${timePct}%" aria-hidden="true"></i>` : ""
    }</div>`;
  },

  render() {
    const bulan = this.month;
    const list = Storage.getBudget().filter((b) => b.bulan === bulan);
    const trx = Storage.getTrx();
    const grid = $("anggaranGrid");
    const sumEl = $("budgetSummary");

    if (!list.length) {
      sumEl.innerHTML = "";
      const prev = H.monthAdd(bulan, -1);
      const prevList = Storage.getBudget().filter((b) => b.bulan === prev);
      const btn = prevList.length
        ? `<button class="ft-btn ft-btn-primary" data-copy-budget>Salin ${prevList.length} anggaran dari ${H.month(prev)}</button>
           <button class="ft-btn ft-btn-ghost" data-action="add-budget">Buat baru</button>`
        : `<button class="ft-btn ft-btn-primary" data-action="add-budget">Buat anggaran</button>`;
      grid.innerHTML = `<div class="ft-bgt-empty">
        <strong>Belum ada anggaran untuk ${H.month(bulan)}</strong>
        <p>Tetapkan batas pengeluaran per kategori agar pengeluaran lebih terkendali.</p>
        <div class="ft-bgt-empty-act">${btn}</div>
      </div>`;
      return;
    }

    const isNow = bulan === H.curMonth();
    const dim = H.daysInMonth(bulan);
    const day = isNow ? new Date().getDate() : null;
    const timePct = isNow ? (day / dim) * 100 : null;
    const daysLeft = isNow ? dim - day + 1 : 0;

    const rows = list.map((b) => ({ b, k: H.kat(b.kat_id), used: H.spent(b.kat_id, bulan, trx) }));
    rows.sort((x, y) => y.used / y.b.limit - x.used / x.b.limit);

    // ringkasan
    const totLimit = rows.reduce((s, r) => s + r.b.limit, 0);
    const totUsed = rows.reduce((s, r) => s + r.used, 0);
    const sisa = totLimit - totUsed;
    const pTot = totLimit > 0 ? (totUsed / totLimit) * 100 : 0;
    const [sCls] = this.status(pTot, timePct);
    const third =
      isNow && sisa > 0
        ? `<div><span>Aman per hari</span><strong>${H.perDay(sisa / daysLeft)}</strong></div>`
        : `<div><span>Kategori</span><strong>${rows.length}</strong></div>`;
    sumEl.innerHTML = `<div class="ft-bgt-sum">
      <span class="ft-bgt-label">${sisa >= 0 ? "Sisa anggaran" : "Melebihi anggaran"}</span>
      <strong class="ft-bgt-big ${sisa < 0 ? "bad" : "good"}">${H.fmt(Math.abs(sisa))}</strong>
      ${this.bar(pTot, sCls, timePct)}
      <div class="ft-bgt-barmeta"><span>${Math.round(pTot)}% terpakai</span>${
        isNow ? `<span><i class="ft-bgt-key"></i>Hari ke-${day} dari ${dim}</span>` : ""
      }</div>
      <div class="ft-bgt-stats">
        <div><span>Terpakai</span><strong>${H.fmt(totUsed)}</strong></div>
        <div><span>Total batas</span><strong>${H.fmt(totLimit)}</strong></div>
        ${third}
      </div>
    </div>
    <div class="ft-bgt-head"><span>Per kategori</span><span>${rows.length} anggaran</span></div>`;

    grid.innerHTML = rows
      .map(({ b, k, used }) => {
        const p = b.limit > 0 ? (used / b.limit) * 100 : 0;
        const [cls, label] = this.status(p, timePct);
        const s = b.limit - used;
        const perDay = isNow && s > 0 ? ` · ${H.perDay(s / daysLeft)}/hari` : "";
        return `<article class="ft-bgt-card">
          <div class="ft-bgt-top">
            <span class="ft-bgt-name">${k ? H.esc(k.nama) : "Kategori terhapus"}</span>
            <span class="ft-bgt-status ${cls}">${label}</span>
          </div>
          <div class="ft-bgt-amt">
            <span><strong>${H.fmt(used)}</strong> dari ${H.fmt(b.limit)}</span>
            <span class="ft-bgt-pct ${cls}">${Math.round(p)}%</span>
          </div>
          ${this.bar(p, cls, timePct)}
          <div class="ft-bgt-foot">
            <span>${s >= 0 ? `Sisa <b class="good">${H.fmt(s)}</b>${perDay}` : `Lebih <b class="bad">${H.fmt(-s)}</b>`}</span>
            <span class="ft-bgt-actions">
              <button type="button" class="ft-trx-act" data-budget-edit="${H.id(b.id)}" aria-label="Edit anggaran" title="Edit"><i class="fas fa-pen"></i></button>
              <button type="button" class="ft-trx-act del" data-budget-del="${H.id(b.id)}" aria-label="Hapus anggaran" title="Hapus"><i class="fas fa-trash-alt"></i></button>
            </span>
          </div>
        </article>`;
      })
      .join("");
  },

  // peringatan setelah mencatat pengeluaran
  checkAlert(katId, bulan) {
    const b = Storage.getBudget().find((x) => x.kat_id === katId && x.bulan === bulan);
    if (!b) return;
    const used = H.spent(katId, bulan);
    const p = (used / b.limit) * 100;
    const nama = H.katName(katId);
    if (p >= 100) H.toast(`Anggaran ${nama} terlampaui ${H.fmt(used - b.limit)}`, "warning");
    else if (p >= 80) H.toast(`Anggaran ${nama} sudah ${p.toFixed(0)}% terpakai`, "warning");
  },

  copyPrev() {
    const bulan = this.month;
    const prev = Storage.getBudget().filter((b) => b.bulan === H.monthAdd(bulan, -1));
    let n = 0;
    prev.forEach((b) => {
      const r = Storage.addBudget({ kat_id: b.kat_id, limit: b.limit, bulan });
      if (r && !r.err) n++;
    });
    H.toast(`${n} anggaran disalin ke ${H.month(bulan)}`);
    App.refresh();
  },

  /* ---------- form tambah / edit ---------- */
  // riwayat pengeluaran kategori: bulan lalu & rata-rata 3 bulan sebelum bulan target
  history(katId, bulan) {
    const trx = Storage.getTrx();
    const m1 = H.monthAdd(bulan, -1);
    const last = H.spent(katId, m1, trx);
    let tot = 0, n = 0;
    for (let i = 1; i <= 3; i++) {
      const v = H.spent(katId, H.monthAdd(bulan, -i), trx);
      if (v > 0) (tot += v), n++;
    }
    return { last, avg: n ? tot / n : 0, used: H.spent(katId, bulan, trx) };
  },

  // bulatkan saran ke atas agar rapi (ribuan / puluh ribuan)
  _round(v) {
    if (H.cur() !== "IDR") return Math.ceil(v);
    const step = v >= 1e6 ? 5e4 : v >= 1e5 ? 1e4 : 1e3;
    return Math.ceil(v / step) * step;
  },

  // pilihan kategori tanpa ikon; yang sudah punya anggaran di bulan itu ditandai & dinonaktifkan
  _katPick(sel) {
    const box = $("budgetKatPick");
    const bulan = $("anggaranBulan").value;
    const editId = $("anggaranId").value;
    const taken = new Set(
      Storage.getBudget()
        .filter((b) => b.bulan === bulan && b.id !== editId)
        .map((b) => b.kat_id),
    );
    const kats = Storage.getKat().filter((k) => k.jenis === "pengeluaran");
    if (sel && taken.has(sel)) sel = "";
    if (!sel) sel = kats.find((k) => !taken.has(k.id))?.id || "";
    kats.sort((a, b) => taken.has(a.id) - taken.has(b.id));
    box.innerHTML =
      kats
        .map((k) => {
          const t = taken.has(k.id);
          return `<button type="button" class="ft-bf-kat${k.id === sel ? " active" : ""}" data-kat="${H.id(k.id)}" ${t ? 'disabled title="Sudah punya anggaran di bulan ini"' : ""} aria-pressed="${k.id === sel}">${H.esc(k.nama)}</button>`;
        })
        .join("") + `<button type="button" class="ft-bf-kat add" data-kat-add>+ Kategori baru</button>`;
    $("anggaranKat").value = sel;
    this._info();
  },

  // saran batas + keterangan per hari
  _info() {
    const kat = $("anggaranKat").value;
    const bulan = $("anggaranBulan").value;
    const sug = $("budgetSuggest");
    const hint = $("budgetHint");
    if (!kat) {
      sug.innerHTML = "";
      hint.textContent = "Semua kategori sudah punya anggaran di bulan ini.";
      return;
    }
    const h = this.history(kat, bulan);
    const opts = [];
    if (h.last > 0) opts.push(["Bulan lalu", this._round(h.last)]);
    if (h.avg > 0 && Math.abs(h.avg - h.last) > 1) opts.push(["Rata-rata", this._round(h.avg)]);
    if (h.avg > 0) opts.push(["Hemat 10%", this._round(h.avg * 0.9)]);
    sug.innerHTML = opts.length
      ? `<span>Saran batas</span>` + opts.map(([l, v]) => `<button type="button" data-sug="${v}">${l}<b>${H.fmt(v)}</b></button>`).join("")
      : "";
    const limit = Money.get($("anggaranLimit"));
    const parts = [];
    if (h.used > 0) parts.push(`Sudah terpakai ${H.fmt(h.used)} di ${H.month(bulan)}`);
    if (limit > 0) parts.push(`± ${H.perDay(limit / H.daysInMonth(bulan))} per hari`);
    if (!opts.length && !h.used) parts.push("Belum ada riwayat pengeluaran untuk kategori ini");
    hint.textContent = parts.join(" · ");
  },

  _setMonth(v) {
    $("anggaranBulan").value = v;
    this._formMonth.set(v, true);
  },

  openNew() {
    const bulan = this.month;
    H.formFill("formBudget", () => {
      $("anggaranId").value = "";
      Money.set($("anggaranLimit"), 0);
      this._setMonth(bulan);
      $("sheetBudgetTitle").textContent = "Tambah Anggaran";
      this._katPick();
    });
    Sheet.open("sheetBudget");
  },

  edit(id) {
    const b = Storage.getBudget().find((b) => b.id === id);
    if (!b) return;
    H.formFill("formBudget", () => {
      $("anggaranId").value = b.id;
      Money.set($("anggaranLimit"), b.limit);
      this._setMonth(b.bulan);
      $("sheetBudgetTitle").textContent = "Edit Anggaran";
      this._katPick(b.kat_id);
    });
    Sheet.open("sheetBudget");
  },

  save() {
    const id = $("anggaranId").value;
    const kat_id = $("anggaranKat").value;
    const limit = Money.get($("anggaranLimit"));
    const bulan = $("anggaranBulan").value;
    if (!kat_id) return H.toast("Pilih kategori dulu", "error");
    if (!(limit > 0)) return H.toast("Isi batas anggaran", "error"), $("anggaranLimit").focus();
    if (!bulan) return H.toast("Pilih bulan", "error");
    const dup = Storage.getBudget().some((b) => b.id !== id && b.kat_id === kat_id && b.bulan === bulan);
    if (dup) return H.toast("Kategori ini sudah punya anggaran di bulan tersebut", "error");
    if (id) {
      Storage.updateBudget(id, { kat_id, limit, bulan });
      H.toast("Anggaran diperbarui");
    } else {
      Storage.addBudget({ kat_id, limit, bulan });
      H.toast("Anggaran ditambahkan");
    }
    if (this.nav && bulan !== this.month) this.nav.set(bulan, true);
    Sheet.close();
    App.refresh();
  },

  // hapus dari kartu: minta konfirmasi dulu (tetap bisa diurungkan)
  askDel(id) {
    const b = Storage.getBudget().find((x) => x.id === id);
    if (!b) return;
    H.confirm(
      "Hapus anggaran?",
      `${H.katName(b.kat_id)} · batas ${H.fmt(b.limit)} · ${H.month(b.bulan)}`,
      () => this.del(id),
      "Hapus",
    );
  },

  del(id) {
    const l = Storage.getBudget();
    const idx = l.findIndex((b) => b.id === id);
    if (idx < 0) return;
    const item = l[idx];
    Storage.deleteBudget(id);
    Sheet.close();
    App.refresh();
    H.toast("Anggaran dihapus", "info", {
      action: "Urungkan",
      onAction: () => {
        Storage.restoreBudget(item, idx);
        App.refresh();
      },
    });
  },

  init() {
    this.nav = MonthNav.mount($("budgetMonthNav"), H.curMonth(), () => this.render());
    $("formBudget").addEventListener("submit", (e) => {
      e.preventDefault();
      this.save();
    });
    // form: bulan, kategori, saran & keterangan
    this._formMonth = MonthNav.mount($("budgetFormMonth"), H.curMonth(), (v) => {
      $("anggaranBulan").value = v;
      this._katPick($("anggaranKat").value);
    });
    $("budgetKatPick").addEventListener("click", (e) => {
      const b = e.target.closest("[data-kat]");
      if (b && !b.disabled) {
        $("budgetKatPick").querySelectorAll(".ft-bf-kat").forEach((x) => {
          x.classList.toggle("active", x === b);
          x.setAttribute("aria-pressed", x === b);
        });
        $("anggaranKat").value = b.dataset.kat;
        return this._info();
      }
      if (e.target.closest("[data-kat-add]"))
        Kategori.openNew("pengeluaran", (k) => this._katPick(k.id));
    });
    $("budgetSuggest").addEventListener("click", (e) => {
      const b = e.target.closest("[data-sug]");
      if (!b) return;
      Money.set($("anggaranLimit"), Number(b.dataset.sug));
      this._info();
    });
    $("anggaranLimit").addEventListener("input", () => this._info());
    $("anggaranGrid").addEventListener("click", (e) => {
      const ed = e.target.closest("[data-budget-edit]");
      if (ed) return this.edit(ed.dataset.budgetEdit);
      const del = e.target.closest("[data-budget-del]");
      if (del) return this.askDel(del.dataset.budgetDel);
      if (e.target.closest("[data-copy-budget]")) this.copyPrev();
    });
  },
};

/* =========================================================
   Tujuan keuangan
   ========================================================= */
const Goals = {
  // nominal per bulan dibulatkan ke atas (ribuan) supaya target pasti tercapai
  _perMonth(n) {
    return H.cur() === "IDR" ? Math.ceil(n / 1e3) * 1e3 : Math.ceil(n);
  },

  // status, label & kebutuhan per bulan sebuah tujuan
  info(g, now = H.parseDate(H.today())) {
    const target = Number(g.target) || 0;
    const tkp = Number(g.terkumpul) || 0;
    const pct = target > 0 ? (tkp / target) * 100 : 0;
    const done = tkp >= target;
    const kurang = Math.max(0, target - tkp);
    let cls = "neutral", label = "Tanpa tenggat", meta = "Tanpa tenggat waktu", need = 0, days = null;
    if (g.deadline) {
      days = Math.round((H.parseDate(g.deadline) - now) / 864e5);
      meta = `Target ${H.date(g.deadline)} · ${days > 0 ? days + " hari lagi" : days === 0 ? "hari ini" : "lewat " + -days + " hari"}`;
      if (!done) {
        if (days < 0) (cls = "danger"), (label = "Terlambat");
        else if (days < 30) (cls = "warning"), (label = "Hampir jatuh tempo");
        else (cls = "safe"), (label = "Berjalan");
        if (days >= 0) need = this._perMonth(kurang / Math.max(1, Math.ceil(days / 30.44)));
      }
    }
    if (done) (cls = "safe"), (label = "Tercapai"), (meta = g.deadline ? `Target ${H.date(g.deadline)}` : "Target tercapai");
    return { target, tkp, pct, done, kurang, cls, label, meta, need, days };
  },

  render() {
    const now = H.parseDate(H.today());
    const list = Storage.getGoals().map((g) => ({ g, i: this.info(g, now) }));
    const grid = $("goalsGrid");
    const sumEl = $("goalsSummary");
    const nDone = list.filter((x) => x.i.done).length;
    $("goalsCount").textContent = list.length ? `${list.length - nDone} aktif · ${nDone} tercapai` : "";

    if (!list.length) {
      sumEl.innerHTML = "";
      grid.innerHTML = `<div class="ft-bgt-empty">
        <strong>Belum ada tujuan</strong>
        <p>Mulai dengan dana darurat atau barang impian, lalu sisihkan dana sedikit demi sedikit.</p>
        <div class="ft-bgt-empty-act"><button class="ft-btn ft-btn-primary" data-action="add-goal"><i class="fas fa-plus"></i> Buat tujuan</button></div>
      </div>`;
      return;
    }

    // ringkasan semua tujuan
    const totT = list.reduce((s, x) => s + x.i.target, 0);
    const totK = list.reduce((s, x) => s + Math.min(x.i.tkp, x.i.target), 0);
    const kurang = list.reduce((s, x) => s + x.i.kurang, 0);
    const needAll = list.reduce((s, x) => s + x.i.need, 0);
    const pTot = totT ? (totK / totT) * 100 : 0;
    sumEl.innerHTML = `<div class="ft-bgt-sum">
      <span class="ft-bgt-label">Total terkumpul</span>
      <strong class="ft-bgt-big good">${H.fmt(list.reduce((s, x) => s + x.i.tkp, 0))}</strong>
      ${Budget.bar(pTot, "safe", null)}
      <div class="ft-bgt-barmeta"><span>${Math.round(pTot)}% dari total target</span></div>
      <div class="ft-bgt-stats">
        <div><span>Total target</span><strong>${H.fmt(totT)}</strong></div>
        <div><span>Kekurangan</span><strong>${H.fmt(kurang)}</strong></div>
        ${needAll ? `<div><span>Perlu ditabung per bulan</span><strong>${H.fmt(needAll)}</strong></div>` : ""}
      </div>
    </div>
    <div class="ft-bgt-head"><span>Daftar tujuan</span><span>${list.length} tujuan</span></div>`;

    // aktif dulu (tenggat terdekat), yang tercapai di akhir
    list.sort((a, b) => a.i.done - b.i.done || (a.i.days ?? 1e9) - (b.i.days ?? 1e9));
    grid.innerHTML = list
      .map(({ g, i }) => {
        const id = H.id(g.id);
        return `<article class="ft-bgt-card ft-goal2">
          <div class="ft-bgt-top">
            <span class="ft-bgt-name">${H.esc(g.nama)}</span>
            <span class="ft-bgt-status ${i.cls}">${i.label}</span>
          </div>
          <div class="ft-bgt-amt">
            <span><strong>${H.fmt(i.tkp)}</strong> dari ${H.fmt(i.target)}</span>
            <span class="ft-bgt-pct ${i.cls === "neutral" ? "safe" : i.cls}">${Math.floor(Math.min(i.pct, 100))}%</span>
          </div>
          ${Budget.bar(i.pct, i.cls === "neutral" ? "safe" : i.cls, null)}
          <p class="ft-goal2-meta">${i.meta}</p>
          ${
            i.done
              ? ""
              : `<dl class="ft-goal2-need">
                  <div><dt>Kekurangan</dt><dd>${H.fmt(i.kurang)}</dd></div>
                  ${i.need ? `<div><dt>Perlu ditabung</dt><dd class="in">${H.fmt(i.need)}<small>/bulan</small></dd></div>` : ""}
                </dl>`
          }
          <div class="ft-bgt-foot ft-goal2-foot">
            <span class="ft-goal2-btns">
              ${i.done ? "" : `<button type="button" class="ft-btn ft-btn-primary ft-btn-sm" data-goal-dana="${id}">Tambah dana</button>`}
              <button type="button" class="ft-btn ft-btn-outline ft-btn-sm" data-goal-dana="${id}" data-mode="-1">Tarik</button>
            </span>
            <span class="ft-bgt-actions">
              <button type="button" class="ft-trx-act" data-goal-edit="${id}" aria-label="Edit tujuan" title="Edit"><i class="fas fa-pen"></i></button>
              <button type="button" class="ft-trx-act del" data-goal-del="${id}" aria-label="Hapus tujuan" title="Hapus"><i class="fas fa-trash-alt"></i></button>
            </span>
          </div>
        </article>`;
      })
      .join("");
  },

  askDel(id) {
    const g = Storage.getGoals().find((x) => x.id === id);
    if (!g) return;
    H.confirm("Hapus tujuan?", `${g.nama} · terkumpul ${H.fmt(g.terkumpul)} dari ${H.fmt(g.target)}`, () => this.del(id), "Hapus");
  },

  // keterangan langsung di form tujuan
  _formHint() {
    const target = Money.get($("goalTarget"));
    const tkp = Money.get($("goalTerkumpul"));
    const dl = $("goalDeadline").value;
    const el = $("goalHint");
    const row = (k, v, cls = "") => `<div class="ft-gf-row"><span>${k}</span><b class="${cls}">${v}</b></div>`;
    el.className = "ft-gf-plan";
    if (!(target > 0)) return (el.innerHTML = "");
    const kurang = target - tkp;
    if (kurang <= 0) {
      el.classList.add("is-done");
      return (el.innerHTML = row("Status", "Target sudah tercapai", "ft-amt-in"));
    }
    const pct = Math.min(100, Math.floor((tkp / target) * 100));
    let html = row("Kekurangan", H.fmt(kurang)) + `<div class="ft-gf-bar"><i style="width:${pct}%"></i></div>`;
    if (!dl) html += `<p class="ft-gf-note">Isi tenggat untuk melihat berapa yang perlu ditabung per bulan.</p>`;
    else {
      const days = Math.round((H.parseDate(dl) - H.parseDate(H.today())) / 864e5);
      if (days < 0) {
        el.classList.add("is-late");
        html += `<p class="ft-gf-note">Tanggal tenggat sudah lewat.</p>`;
      } else {
        const m = Math.max(1, Math.ceil(days / 30.44));
        html += row(`Perlu ditabung · ${m} bulan`, `${H.fmt(this._perMonth(kurang / m))}<small>/bulan</small>`, "ft-amt-in");
      }
    }
    el.innerHTML = html;
  },

  // pratinjau saldo tujuan setelah tambah / tarik dana
  _danaPreview() {
    const g = Storage.getGoals().find((x) => x.id === $("danaGoalId").value);
    if (!g) return;
    const jml = Money.get($("danaJumlah"));
    const el = $("danaPreview");
    if (!jml) return (el.textContent = "");
    const after = Number(g.terkumpul) + this._danaMode * jml;
    if (after < 0) return (el.textContent = `Maksimal bisa ditarik ${H.fmt(g.terkumpul)}.`);
    const p = Math.floor((after / g.target) * 100);
    el.textContent = `Setelah ini: ${H.fmt(after)} (${p}% dari target)${after >= g.target && this._danaMode > 0 ? " · tujuan tercapai" : ""}`;
  },

  openNew() {
    H.formFill("formGoal", () => {
      ["goalId", "goalNama", "goalDeadline"].forEach((i) => ($(i).value = ""));
      Money.set($("goalTarget"), 0);
      Money.set($("goalTerkumpul"), 0);
      $("sheetGoalTitle").textContent = "Tambah Tujuan";
      this._formHint();
    });
    Sheet.open("sheetGoal", { focus: innerWidth >= 640 ? "goalNama" : null });
  },

  edit(id) {
    const g = Storage.getGoals().find((g) => g.id === id);
    if (!g) return;
    H.formFill("formGoal", () => {
      $("goalId").value = g.id;
      $("goalNama").value = g.nama;
      Money.set($("goalTarget"), g.target);
      Money.set($("goalTerkumpul"), g.terkumpul);
      $("goalDeadline").value = g.deadline || "";
      $("sheetGoalTitle").textContent = "Edit Tujuan";
      this._formHint();
    });
    Sheet.open("sheetGoal");
  },

  save() {
    const id = $("goalId").value;
    const nama = $("goalNama").value.trim();
    const target = Money.get($("goalTarget"));
    const terkumpul = Money.get($("goalTerkumpul"));
    const deadline = $("goalDeadline").value;
    if (!nama) return H.toast("Nama tujuan wajib diisi", "error"), $("goalNama").focus();
    if (!(target > 0)) return H.toast("Isi target dana", "error"), $("goalTarget").focus();
    const payload = { nama, target, terkumpul, deadline };
    if (id) {
      Storage.updateGoal(id, payload);
      H.toast("Tujuan diperbarui");
    } else {
      Storage.addGoal(payload);
      H.toast("Tujuan ditambahkan");
    }
    Sheet.close();
    App.refresh();
  },

  _danaMode: 1,
  setDanaMode(m) {
    this._danaMode = m;
    $("danaMode")
      .querySelectorAll("button")
      .forEach((b) => b.classList.toggle("active", Number(b.dataset.mode) === m));
    this._danaQuick();
    this._danaPreview();
  },

  // tombol cepat + "sisa target" untuk langsung melunasi
  _danaQuick() {
    const g = Storage.getGoals().find((x) => x.id === $("danaGoalId").value);
    if (!g) return;
    Money.quick($("danaQuick"), $("danaJumlah"), () => this._danaPreview());
    const sisa = this._danaMode > 0 ? g.target - g.terkumpul : g.terkumpul;
    if (sisa > 0)
      $("danaQuick").insertAdjacentHTML(
        "afterbegin",
        `<button type="button" class="ft-quick-fill" data-fill="${sisa}">${this._danaMode > 0 ? "Sisa target" : "Semua"} ${H.fmt(sisa)}</button>`,
      );
  },
  openDana(id, mode = 1) {
    const g = Storage.getGoals().find((g) => g.id === id);
    if (!g) return;
    H.formFill("formDana", () => {
      $("danaGoalId").value = id;
      Money.set($("danaJumlah"), 0);
      $("sheetDanaTitle").textContent = g.nama;
      $("danaInfo").innerHTML = `Terkumpul <strong>${H.fmt(g.terkumpul)}</strong> dari ${H.fmt(g.target)}`;
      this.setDanaMode(mode);
    });
    Sheet.open("sheetDana", { focus: "danaJumlah" });
  },

  saveDana() {
    const id = $("danaGoalId").value;
    const jml = Money.get($("danaJumlah"));
    const g = Storage.getGoals().find((g) => g.id === id);
    if (!g) return;
    if (!(jml > 0)) return H.toast("Masukkan jumlah dana", "error"), $("danaJumlah").focus();
    const before = Number(g.terkumpul) || 0;
    if (this._danaMode < 0 && jml > before)
      return H.toast(`Maksimal bisa ditarik ${H.fmt(before)}`, "error");
    const after = before + this._danaMode * jml;
    Storage.updateGoal(id, { terkumpul: after });
    Sheet.close();
    App.refresh();
    const reached = before < g.target && after >= g.target;
    H.toast(
      reached
        ? `Selamat! Tujuan "${g.nama}" tercapai`
        : `${H.fmt(jml)} ${this._danaMode > 0 ? "ditambahkan" : "ditarik"}`,
      "success",
      {
        icon: reached ? "fa-trophy" : null,
        action: "Urungkan",
        onAction: () => {
          Storage.updateGoal(id, { terkumpul: before });
          App.refresh();
        },
      },
    );
  },

  del(id) {
    const l = Storage.getGoals();
    const idx = l.findIndex((g) => g.id === id);
    if (idx < 0) return;
    const item = l[idx];
    Storage.deleteGoal(id);
    Sheet.close();
    App.refresh();
    H.toast("Tujuan dihapus", "info", {
      action: "Urungkan",
      onAction: () => {
        Storage.restoreGoal(item, idx);
        App.refresh();
      },
    });
  },

  init() {
    $("formGoal").addEventListener("submit", (e) => {
      e.preventDefault();
      this.save();
    });
    $("formDana").addEventListener("submit", (e) => {
      e.preventDefault();
      this.saveDana();
    });
    $("danaMode").addEventListener("click", (e) => {
      const b = e.target.closest("[data-mode]");
      if (b) this.setDanaMode(Number(b.dataset.mode));
    });
    $("goalsGrid").addEventListener("click", (e) => {
      const d = e.target.closest("[data-goal-dana]");
      if (d) return this.openDana(d.dataset.goalDana, Number(d.dataset.mode || 1));
      const ed = e.target.closest("[data-goal-edit]");
      if (ed) return this.edit(ed.dataset.goalEdit);
      const del = e.target.closest("[data-goal-del]");
      if (del) this.askDel(del.dataset.goalDel);
    });
    ["goalTarget", "goalTerkumpul", "goalDeadline"].forEach((i) =>
      $(i).addEventListener(i === "goalDeadline" ? "change" : "input", () => this._formHint()),
    );
    $("danaJumlah").addEventListener("input", () => this._danaPreview());
    $("danaQuick").addEventListener("click", (e) => {
      const f = e.target.closest("[data-fill]");
      if (!f) return;
      Money.set($("danaJumlah"), Number(f.dataset.fill));
      this._danaPreview();
    });
  },
};

/* =========================================================
   Laporan
   ========================================================= */
const Laporan = {
  range: "m1",
  jenis: "pengeluaran",
  _chart: null,

  period() {
    const now = H.curMonth();
    switch (this.range) {
      case "m3":
        return [H.monthAdd(now, -2), now];
      case "m6":
        return [H.monthAdd(now, -5), now];
      case "y":
        return [now.slice(0, 4) + "-01", now];
      case "custom": {
        let a = $("lapDari").value || now;
        let b = $("lapSampai").value || now;
        if (a > b) [a, b] = [b, a];
        return [a, b];
      }
      default:
        return [now, now];
    }
  },

  label(dari, sampai) {
    return dari === sampai ? H.month(dari) : `${H.month(dari)} – ${H.month(sampai)}`;
  },

  // hitung semua angka laporan untuk satu periode (dipakai layar & PDF)
  calc(dari, sampai) {
    const end = `${sampai}-${String(H.daysInMonth(sampai)).padStart(2, "0")}`;
    const data = H.sortedTrx().filter((t) => t.tanggal >= dari + "-01" && t.tanggal <= end);
    const inc = H.sum(data.filter((t) => t.jenis === "pemasukan"));
    const exp = H.sum(data.filter((t) => t.jenis === "pengeluaran"));
    // jumlah hari yang sudah berjalan (bulan berjalan dihitung sampai hari ini)
    const now = H.curMonth();
    let days = 0;
    for (let m = dari; m <= sampai; m = H.monthAdd(m, 1)) {
      if (m < now) days += H.daysInMonth(m);
      else if (m === now) days += Number(H.today().slice(8, 10));
    }
    const by = (jenis) => {
      const map = {};
      data.filter((t) => t.jenis === jenis).forEach((t) => {
        const o = (map[t.kat_id] ||= { id: t.kat_id, total: 0, n: 0 });
        o.total += Number(t.nominal);
        o.n++;
      });
      return Object.values(map).sort((a, b) => b.total - a.total);
    };
    return { dari, sampai, data, inc, exp, bal: inc - exp, n: data.length, days, avg: days ? exp / days : 0, byOut: by("pengeluaran"), byIn: by("pemasukan") };
  },

  // periode pembanding: rentang bulan yang sama panjangnya tepat sebelum periode ini
  prevPeriod(dari, sampai) {
    let n = 0;
    for (let m = dari; m <= sampai; m = H.monthAdd(m, 1)) n++;
    return [H.monthAdd(dari, -n), H.monthAdd(dari, -1)];
  },

  render() {
    const [dari, sampai] = this.period();
    const c = this.calc(dari, sampai);
    $("lapRangeLabel").textContent = this.label(dari, sampai);

    $("lap-income").textContent = H.fmt(c.inc);
    $("lap-expense").textContent = H.fmt(c.exp);
    const balEl = $("lap-balance");
    balEl.textContent = H.fmtSigned(c.bal);
    balEl.className = "ft-rep-big" + (c.bal > 0 ? " good" : c.bal < 0 ? " bad" : "");
    $("lap-rate").textContent = c.inc > 0 ? `${c.bal >= 0 ? "Menabung" : "Defisit"} ${Math.abs(Math.round((c.bal / c.inc) * 100))}% dari pemasukan` : "";

    this._renderStats(c);
    this._renderBreakdown(c);
    this._renderTop(c);
    this._renderChart(c.data, dari, sampai);
  },

  _renderStats(c) {
    const rows = [["Jumlah transaksi", H.numFmt(c.n), ""]];
    if (c.exp > 0 && c.days) rows.push(["Rata-rata pengeluaran per hari", H.fmt(Math.round(c.avg)), ""]);
    const [pd, ps] = this.prevPeriod(c.dari, c.sampai);
    const prev = this.calc(pd, ps);
    if (prev.avg > 0 && c.avg > 0) {
      const pct = Math.round((c.avg / prev.avg - 1) * 100);
      if (pct === 0) rows.push(["Dibanding periode lalu", "Sama", ""]);
      else rows.push(["Dibanding periode lalu", `${pct > 0 ? "Naik" : "Turun"} ${Math.abs(pct)}%`, pct > 0 ? "out" : "in"]);
    }
    if (c.byOut.length) rows.push(["Kategori pengeluaran terbesar", H.esc(H.katName(c.byOut[0].id)), ""]);
    if (c.byIn.length) rows.push(["Sumber pemasukan terbesar", H.esc(H.katName(c.byIn[0].id)), ""]);
    $("lapStats").innerHTML = rows.map(([k, v, cls]) => `<div><dt>${k}</dt><dd class="${cls}">${v}</dd></div>`).join("");
  },

  _renderBreakdown(c) {
    const el = $("lapBreakdown");
    const rows = this.jenis === "pengeluaran" ? c.byOut : c.byIn;
    const total = rows.reduce((s, r) => s + r.total, 0);
    if (!rows.length) {
      el.innerHTML = H.empty("chart-pie", `Belum ada ${this.jenis} di periode ini`);
      return;
    }
    el.innerHTML = rows
      .map((r) => {
        const k = H.kat(r.id);
        const p = (r.total / total) * 100;
        return `<div class="ft-breakdown-row">${H.katIcon(k, 36)}
          <div class="ft-breakdown-main">
            <div class="ft-breakdown-top"><span>${H.esc(H.katName(r.id))}</span><span>${H.fmt(r.total)}</span></div>
            <div class="ft-breakdown-bar"><div style="width:${p}%;background:${H.katColor(r.id)}"></div></div>
            <div class="ft-breakdown-meta"><span>${r.n} transaksi</span><span>${p.toFixed(0)}%</span></div>
          </div></div>`;
      })
      .join("");
  },

  _renderTop(c) {
    $("lapTopTitle").textContent = this.jenis === "pengeluaran" ? "Pengeluaran terbesar" : "Pemasukan terbesar";
    const top = c.data
      .filter((t) => t.jenis === this.jenis)
      .sort((a, b) => Number(b.nominal) - Number(a.nominal))
      .slice(0, 5);
    $("lapTop").innerHTML = top.length ? top.map((t) => H.trxItem(t, H.date(t.tanggal))).join("") : H.empty("receipt", "Belum ada transaksi");
  },

  async _renderChart(data, dari, sampai) {
    const single = dari === sampai;
    $("lapChartTitle").textContent = single ? "Pengeluaran harian" : "Tren bulanan";
    let Chart;
    try {
      Chart = await H.chart();
    } catch {
      return;
    }
    const ctx = $("chartLine");
    if (this._chart) this._chart.destroy();
    let cfg;
    if (single) {
      const n = H.daysInMonth(dari);
      const days = Array.from({ length: n }, (_, i) => i + 1);
      const exp = new Array(n).fill(0);
      data.forEach((t) => {
        if (t.jenis === "pengeluaran") exp[Number(t.tanggal.slice(8, 10)) - 1] += Number(t.nominal);
      });
      cfg = {
        type: "bar",
        data: {
          labels: days,
          datasets: [{ label: "Pengeluaran", data: exp, backgroundColor: H.css("--chart-out"), borderRadius: 4, maxBarThickness: 14 }],
        },
        options: { plugins: { legend: { display: false }, tooltip: { callbacks: { title: (c) => `${c[0].label} ${H.month(dari)}` } } } },
      };
    } else {
      const months = [];
      for (let m = dari; m <= sampai; m = H.monthAdd(m, 1)) months.push(m);
      const agg = Object.fromEntries(months.map((m) => [m, { inc: 0, exp: 0 }]));
      data.forEach((t) => {
        const a = agg[t.tanggal.slice(0, 7)];
        if (a) a[t.jenis === "pemasukan" ? "inc" : "exp"] += Number(t.nominal);
      });
      const ds = (label, key, c) => ({
        label,
        data: months.map((m) => agg[m][key]),
        borderColor: c,
        backgroundColor: H.rgba(c, 0.1),
        borderWidth: 2.5,
        fill: true,
        tension: 0.35,
        pointRadius: months.length > 8 ? 0 : 3,
        pointBackgroundColor: c,
      });
      cfg = {
        type: "line",
        data: {
          labels: months.map((m) => H.monthShort(m)),
          datasets: [ds("Pemasukan", "inc", H.css("--chart-in")), ds("Pengeluaran", "exp", H.css("--chart-out"))],
        },
        options: {
          interaction: { mode: "index", intersect: false },
          plugins: { legend: { position: "top", align: "end", labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true } } },
        },
      };
    }
    cfg.options = {
      ...cfg.options,
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 300 },
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 8 } },
        y: { beginAtZero: true, border: { display: false }, ticks: { callback: H.tickFmt, maxTicksLimit: 5 } },
      },
    };
    this._chart = new Chart(ctx, cfg);
  },

  /* ---------- PDF (dibuat langsung di perangkat, tanpa internet) ---------- */
  _loadPdfLib() {
    if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
    this._pdfP ||= new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "js/jspdf.umd.min.js";
      s.onload = () => res(window.jspdf.jsPDF);
      s.onerror = () => {
        this._pdfP = null;
        rej(new Error("jspdf"));
      };
      document.head.appendChild(s);
    });
    return this._pdfP;
  },

  async pdf() {
    const [dari, sampai] = this.period();
    const c = this.calc(dari, sampai);
    if (!c.n) return H.toast("Belum ada transaksi di periode ini", "info");
    const btn = $("btnLapPdf");
    const old = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = "Membuat PDF…";
    try {
      const jsPDF = await this._loadPdfLib();
      const blob = this._buildPdf(jsPDF, c);
      const name = `Laporan FinTrack ${this.label(dari, sampai).replace(/–/g, "-")}.pdf`.replace(/[^\p{L}\p{N} ._-]/gu, "");
      const ok = await App.saveFile(blob, name, "Laporan FinTrack");
      if (ok) H.toast("Laporan PDF siap", "success");
    } catch (e) {
      console.error(e);
      H.toast("Gagal membuat PDF. Coba lagi.", "error");
    } finally {
      btn.disabled = false;
      btn.innerHTML = old;
    }
  },

  _buildPdf(jsPDF, c) {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const W = 210, M = 15, R = W - M, BOTTOM = 280;
    const C = { text: [17, 24, 39], gray: [107, 114, 128], line: [229, 231, 235], soft: [243, 244, 246], inc: [22, 163, 74], exp: [220, 59, 66] };
    // font standar PDF hanya mendukung Latin-1: rapikan tanda minus/spasi khusus
    const t = (s) =>
      String(s ?? "")
        .replace(/[−–—]/g, "-")
        .replace(/[  ]/g, " ")
        .replace(/[^\x20-\x7e\xa1-\xff]/g, "")
        .trim();
    const f = (n) => t(H.fmt(n));
    const fs = (n) => (n < 0 ? "-" : n > 0 ? "+" : "") + f(Math.abs(n));
    const hex = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16) || 0);
    const label = this.label(c.dari, c.sampai);
    let y = 0;

    const txt = (s, x, yy, { size = 9.5, bold = false, color = C.text, align = "left" } = {}) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      doc.setTextColor(...color);
      doc.text(t(s), x, yy, { align });
    };
    const fit = (s, w, size = 9.5, bold = false) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      s = t(s);
      if (doc.getTextWidth(s) <= w) return s;
      while (s.length && doc.getTextWidth(s + "...") > w) s = s.slice(0, -1);
      return s + "...";
    };
    const hline = (yy, color = C.line) => {
      doc.setDrawColor(...color);
      doc.setLineWidth(0.2);
      doc.line(M, yy, R, yy);
    };
    const ensure = (h, redraw) => {
      if (y + h <= BOTTOM) return;
      doc.addPage();
      y = 20;
      redraw?.();
    };
    const section = (title) => {
      ensure(24);
      y += 6;
      txt(title, M, y, { size: 11.5, bold: true });
      y += 3;
      hline(y, C.text);
      y += 6;
    };

    // ---- kop ----
    txt("Laporan Keuangan", M, 20, { size: 19, bold: true });
    txt(label, M, 27, { size: 11, color: C.gray });
    txt("FinTrack", R, 20, { size: 14, bold: true, color: C.inc, align: "right" });
    const user = Storage.getUser();
    txt(`Dibuat ${H.date(H.today())}${user.nama ? " · " + user.nama : ""}`, R, 26, { size: 8.5, color: C.gray, align: "right" });
    hline(32);

    // ---- tiga kotak ringkasan ----
    const bw = (R - M - 8) / 3;
    [
      ["Pemasukan", f(c.inc), C.inc],
      ["Pengeluaran", f(c.exp), C.exp],
      ["Selisih", fs(c.bal), c.bal > 0 ? C.inc : c.bal < 0 ? C.exp : C.text],
    ].forEach(([k, v, col], i) => {
      const x = M + i * (bw + 4);
      doc.setFillColor(...C.soft);
      doc.roundedRect(x, 38, bw, 22, 2.5, 2.5, "F");
      txt(k, x + 4, 45, { size: 8.5, color: C.gray });
      txt(v, x + 4, 54, { size: 12.5, bold: true, color: col });
    });
    y = 67;
    const meta = [`${c.n} transaksi`];
    if (c.inc > 0) meta.push(`${c.bal >= 0 ? "Menabung" : "Defisit"} ${Math.abs(Math.round((c.bal / c.inc) * 100))}% dari pemasukan`);
    if (c.exp > 0 && c.days) meta.push(`Rata-rata pengeluaran ${f(Math.round(c.avg))} per hari`);
    txt(meta.join("   ·   "), M, y, { size: 8.8, color: C.gray });

    // ---- per bulan ----
    const months = [];
    for (let m = c.dari; m <= c.sampai; m = H.monthAdd(m, 1)) months.push(m);
    if (months.length > 1) {
      section("Per bulan");
      const head = () => {
        txt("Bulan", M, y, { size: 8.5, color: C.gray });
        txt("Pemasukan", M + 100, y, { size: 8.5, color: C.gray, align: "right" });
        txt("Pengeluaran", M + 142, y, { size: 8.5, color: C.gray, align: "right" });
        txt("Selisih", R, y, { size: 8.5, color: C.gray, align: "right" });
        y += 2.5;
        hline(y);
        y += 5.5;
      };
      head();
      months.forEach((m) => {
        ensure(8, head);
        const rows = c.data.filter((x) => x.tanggal.startsWith(m));
        const i = H.sum(rows.filter((x) => x.jenis === "pemasukan"));
        const o = H.sum(rows.filter((x) => x.jenis === "pengeluaran"));
        txt(H.month(m), M, y);
        txt(i ? f(i) : "-", M + 100, y, { align: "right", color: i ? C.inc : C.gray });
        txt(o ? f(o) : "-", M + 142, y, { align: "right", color: o ? C.exp : C.gray });
        txt(i || o ? fs(i - o) : "-", R, y, { align: "right", bold: true, color: i - o > 0 ? C.inc : i - o < 0 ? C.exp : C.gray });
        y += 2.5;
        hline(y);
        y += 5.5;
      });
    }

    // ---- rincian kategori ----
    const breakdown = (title, rows, col) => {
      if (!rows.length) return;
      const total = rows.reduce((s, r) => s + r.total, 0);
      const top = rows[0].total;
      section(title);
      const head = () => {
        txt("Kategori", M, y, { size: 8.5, color: C.gray });
        txt("Transaksi", M + 112, y, { size: 8.5, color: C.gray, align: "right" });
        txt("Jumlah", M + 152, y, { size: 8.5, color: C.gray, align: "right" });
        txt("%", R, y, { size: 8.5, color: C.gray, align: "right" });
        y += 5;
      };
      head();
      rows.forEach((r) => {
        ensure(11, head);
        const p = (r.total / total) * 100;
        doc.setFillColor(...hex(H.katColor(r.id)));
        doc.circle(M + 1.6, y - 1.1, 1.3, "F");
        txt(fit(H.katName(r.id), 85), M + 6, y);
        txt(String(r.n), M + 112, y, { align: "right", color: C.gray });
        txt(f(r.total), M + 152, y, { align: "right", bold: true, color: col });
        txt(p.toFixed(0) + "%", R, y, { align: "right", color: C.gray });
        doc.setFillColor(...C.soft);
        doc.roundedRect(M + 6, y + 1.6, 80, 1.4, 0.7, 0.7, "F");
        doc.setFillColor(...hex(H.katColor(r.id)));
        doc.roundedRect(M + 6, y + 1.6, Math.max(1.4, (80 * r.total) / top), 1.4, 0.7, 0.7, "F");
        y += 9;
      });
    };
    breakdown("Rincian pengeluaran", c.byOut, C.exp);
    breakdown("Rincian pemasukan", c.byIn, C.inc);

    // ---- daftar transaksi ----
    section("Daftar transaksi");
    const thead = () => {
      txt("Tanggal", M, y, { size: 8.5, color: C.gray });
      txt("Kategori", M + 27, y, { size: 8.5, color: C.gray });
      txt("Catatan", M + 65, y, { size: 8.5, color: C.gray });
      txt("Jumlah", R, y, { size: 8.5, color: C.gray, align: "right" });
      y += 2.5;
      hline(y);
      y += 5.5;
    };
    thead();
    c.data.forEach((x) => {
      ensure(7, thead);
      const isIn = x.jenis === "pemasukan";
      txt(H.date(x.tanggal), M, y, { size: 8.8 });
      txt(fit(H.katName(x.kat_id), 35, 8.8), M + 27, y, { size: 8.8 });
      txt(fit(x.catatan || "-", 62, 8.8), M + 65, y, { size: 8.8, color: x.catatan ? C.text : C.gray });
      txt((isIn ? "+" : "-") + f(x.nominal), R, y, { size: 8.8, bold: true, color: isIn ? C.inc : C.exp, align: "right" });
      y += 2.2;
      hline(y);
      y += 5;
    });

    // ---- footer tiap halaman ----
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      txt(`FinTrack · ${label}`, M, 289, { size: 8, color: C.gray });
      txt(`Halaman ${i} dari ${n}`, R, 289, { size: 8, color: C.gray, align: "right" });
    }
    return doc.output("blob");
  },

  init() {
    const now = H.curMonth();
    $("lapDari").value = H.monthAdd(now, -5);
    $("lapSampai").value = now;
    $("lapRange").addEventListener("click", (e) => {
      const b = e.target.closest("[data-range]");
      if (!b) return;
      this.range = b.dataset.range;
      $("lapRange")
        .querySelectorAll(".ft-chip")
        .forEach((c) => c.classList.toggle("active", c === b));
      $("lapCustom").hidden = this.range !== "custom";
      this.render();
    });
    ["lapDari", "lapSampai"].forEach((i) => $(i).addEventListener("change", () => this.render()));
    $("btnLapPdf").addEventListener("click", () => this.pdf());
    $("lapJenis").addEventListener("click", (e) => {
      const b = e.target.closest("[data-jenis]");
      if (!b) return;
      this.jenis = b.dataset.jenis;
      $("lapJenis")
        .querySelectorAll("button")
        .forEach((x) => x.classList.toggle("active", x === b));
      this.render();
    });
  },
};

/* =========================================================
   Kategori
   ========================================================= */
const Kategori = {
  tab: "pengeluaran",
  _afterSave: null,
  ICONS:
    "utensils coffee hamburger bread-slice cookie-bite shopping-cart shopping-bag tshirt car motorcycle bus gas-pump plane home bolt tint wifi mobile-alt file-invoice file-invoice-dollar heartbeat pills hospital graduation-cap book film gamepad music dumbbell paw baby gift hands-helping praying-hands mosque cut gem laptop tools wrench umbrella landmark percent receipt tags briefcase store chart-line coins money-bill-wave wallet piggy-bank credit-card hand-holding-usd plus-circle minus-circle ellipsis-h".split(
      " ",
    ),
  COLORS: ["#ef4444", "#f97316", "#f59e0b", "#84cc16", "#10b981", "#14b8a6", "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899", "#64748b"],

  render() {
    const all = Storage.getKat();
    const list = all.filter((k) => k.jenis === this.tab);
    const bln = H.curMonth();
    const count = {}, sum = {};
    Storage.getTrx().forEach((t) => {
      count[t.kat_id] = (count[t.kat_id] || 0) + 1;
      if (t.tanggal.slice(0, 7) === bln) sum[t.kat_id] = (sum[t.kat_id] || 0) + Number(t.nominal);
    });
    const nOut = all.filter((k) => k.jenis === "pengeluaran").length;
    $("katCount").textContent = `${all.length} kategori`;
    const isIn = this.tab === "pemasukan";
    $("katList").innerHTML = list.length
      ? `<div class="ft-kat-headrow"><span>${list.length} kategori ${this.tab}</span><span>Bulan ini</span></div>` +
        list
          .map((k) => {
            const id = H.id(k.id);
            const n = count[k.id] || 0;
            const s = sum[k.id] || 0;
            return `<div class="ft-kat-item">
            ${H.katIcon(k, 40)}
            <span class="ft-trx-info"><span class="ft-trx-name">${H.esc(k.nama)}</span><span class="ft-trx-sub">${n ? n + " transaksi" : "Belum dipakai"}</span></span>
            <span class="ft-kat-amt ${s ? (isIn ? "ft-amt-in" : "ft-amt-out") : "zero"}">${s ? H.fmt(s) : "–"}</span>
            <span class="ft-trx-actions">
              <button type="button" class="ft-trx-act" data-kat-edit="${id}" aria-label="Edit kategori" title="Edit"><i class="fas fa-pen"></i></button>
              <button type="button" class="ft-trx-act del" data-kat-del="${id}" aria-label="Hapus kategori" title="Hapus"><i class="fas fa-trash-alt"></i></button>
            </span>
          </div>`;
          })
          .join("")
      : H.empty("tags", "Belum ada kategori");
  },

  _setJenis(j) {
    $("katJenis").value = j;
    $("katJenisSeg")
      .querySelectorAll("button")
      .forEach((b) => b.classList.toggle("active", b.dataset.jenis === j));
  },
  // ---- pemilih warna sendiri (slider; berfungsi di semua HP, tanpa pemilih bawaan browser) ----
  _hexToHsl(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, sat = 0;
    if (d) {
      sat = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return [Math.round(h), Math.round(sat * 100), Math.round(l * 100)];
  },
  _hslToHex(h, sat, l) {
    sat /= 100;
    l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = sat * Math.min(l, 1 - l);
    const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
    return "#" + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("");
  },
  _syncCustom(c) {
    const [h, sat, l] = this._hexToHsl(c);
    $("kcH").value = h;
    $("kcS").value = Math.max(10, sat);
    $("kcL").value = Math.min(75, Math.max(25, l));
    $("kcHex").value = c.toUpperCase();
    this._paintSliders();
  },
  _paintSliders() {
    const h = $("kcH").value, sat = $("kcS").value, l = $("kcL").value;
    $("kcS").style.setProperty("--kc-track", `linear-gradient(90deg, hsl(${h} 10% ${l}%), hsl(${h} 100% ${l}%))`);
    $("kcL").style.setProperty("--kc-track", `linear-gradient(90deg, hsl(${h} ${sat}% 25%), hsl(${h} ${sat}% 50%), hsl(${h} ${sat}% 75%))`);
  },

  _setColor(c, fromCustom = false) {
    if (!fromCustom) this._syncCustom(c);
    $("katWarna").value = c;
    const preset = this.COLORS.includes(c.toLowerCase());
    $("katSwatches")
      .querySelectorAll(".ft-swatch")
      .forEach((s) => {
        const on = s.dataset.color ? s.dataset.color === c.toLowerCase() : !preset;
        s.classList.toggle("active", on);
        if (!s.dataset.color && !preset) s.style.background = c;
        if (!s.dataset.color && preset) s.style.background = "";
      });
    this.updatePreview();
  },
  updatePreview() {
    const ikon = Storage.normalizeIcon($("katIkon").value);
    const warna = H.color($("katWarna").value);
    const pv = $("katIkonPreview");
    pv.style.background = H.rgba(warna, 0.15);
    pv.style.color = warna;
    pv.innerHTML = `<i class="${ikon}"></i>`;
    $("katIkonGrid").style.setProperty("--kat-c", warna);
    $("katIkonGrid")
      .querySelectorAll(".ft-icon-opt")
      .forEach((b) => b.classList.toggle("active", b.dataset.ikon === ikon));
  },

  _fill(k, jenis, warna) {
    $("katCustom").hidden = true;
    $("katId").value = k?.id || "";
    $("katNama").value = k?.nama || "";
    $("katIkon").value = k ? Storage.normalizeIcon(k.ikon) : "fas fa-tags";
    this._setJenis(k?.jenis || jenis || this.tab);
    this._setColor(k ? H.color(k.warna) : warna);
    $("sheetKatTitle").textContent = k ? "Edit Kategori" : "Kategori Baru";
  },

  openNew(jenis, afterSave) {
    this._afterSave = afterSave || null;
    const warna = this.COLORS[Math.floor(Math.random() * 11)];
    H.formFill("formKat", () => this._fill(null, jenis, warna));
    Sheet.open("sheetKat", { focus: "katNama" });
  },

  edit(id) {
    const k = Storage.getKat().find((k) => k.id === id);
    if (!k) return;
    this._afterSave = null;
    H.formFill("formKat", () => this._fill(k));
    Sheet.open("sheetKat");
  },

  save() {
    const id = $("katId").value;
    const nama = $("katNama").value.trim();
    const jenis = $("katJenis").value;
    const ikon = Storage.normalizeIcon($("katIkon").value);
    const warna = H.color($("katWarna").value);
    if (!nama) return H.toast("Nama kategori wajib diisi", "error"), $("katNama").focus();
    const dup = Storage.getKat().some(
      (k) => k.id !== id && k.jenis === jenis && k.nama.trim().toLowerCase() === nama.toLowerCase(),
    );
    if (dup) return H.toast("Kategori dengan nama itu sudah ada", "error");
    let saved;
    if (id) {
      const lama = Storage.getKat().find((k) => k.id === id);
      const u = Storage.katUsage(id);
      if (lama && lama.jenis !== jenis && (u.trx || u.budget))
        return H.toast("Jenis tidak bisa diubah karena kategori sudah dipakai", "error");
      Storage.updateKat(id, { nama, jenis, ikon, warna });
      saved = { id, nama, jenis, ikon, warna };
      H.toast("Kategori diperbarui");
    } else {
      saved = Storage.addKat({ nama, jenis, ikon, warna });
      H.toast("Kategori ditambahkan");
    }
    const cb = this._afterSave;
    this._afterSave = null;
    Sheet.close();
    if (cb && saved.jenis === jenis) cb(saved);
    App.refresh();
  },

  del(id) {
    const u = Storage.katUsage(id);
    if (u.trx || u.budget) {
      const bag = [];
      if (u.trx) bag.push(`${u.trx} transaksi`);
      if (u.budget) bag.push(`${u.budget} anggaran`);
      return H.toast(`Kategori masih dipakai ${bag.join(" dan ")}. Pindahkan atau hapus dulu.`, "warning");
    }
    const k = Storage.getKat().find((x) => x.id === id);
    if (!k) return;
    H.confirm("Hapus kategori?", `${k.nama} akan dihapus permanen.`, () => {
      Storage.deleteKat(id);
      H.toast("Kategori dihapus", "info");
      App.refresh();
    });
  },

  init() {
    $("katIkonGrid").innerHTML = this.ICONS.map(
      (n) => `<button type="button" class="ft-icon-opt" data-ikon="fas fa-${n}" aria-label="${n}"><i class="fas fa-${n}"></i></button>`,
    ).join("");
    $("katIkonGrid").addEventListener("click", (e) => {
      const b = e.target.closest(".ft-icon-opt");
      if (!b) return;
      $("katIkon").value = b.dataset.ikon;
      this.updatePreview();
    });
    $("katSwatches").innerHTML =
      this.COLORS.map((c) => `<button type="button" class="ft-swatch" data-color="${c}" style="background:${c}" aria-label="Warna ${c}"></button>`).join("") +
      `<button type="button" class="ft-swatch custom" aria-label="Warna lain"></button>`;
    $("katSwatches").addEventListener("click", (e) => {
      const s = e.target.closest(".ft-swatch");
      if (!s) return;
      if (s.dataset.color) {
        $("katCustom").hidden = true;
        return this._setColor(s.dataset.color);
      }
      $("katCustom").hidden = !$("katCustom").hidden;
    });
    const fromSliders = () => {
      this._paintSliders();
      const hex = this._hslToHex(+$("kcH").value, +$("kcS").value, +$("kcL").value);
      $("kcHex").value = hex.toUpperCase();
      this._setColor(hex, true);
    };
    ["kcH", "kcS", "kcL"].forEach((i) => $(i).addEventListener("input", fromSliders));
    $("kcHex").addEventListener("input", () => {
      let v = $("kcHex").value.trim();
      if (v && v[0] !== "#") v = "#" + v;
      if (/^#[0-9a-fA-F]{6}$/.test(v)) {
        this._setColor(v.toLowerCase());
        $("kcHex").value = v.toUpperCase();
      }
    });
    $("katJenisSeg").addEventListener("click", (e) => {
      const b = e.target.closest("[data-jenis]");
      if (b) this._setJenis(b.dataset.jenis);
    });
    $("katTab").addEventListener("click", (e) => {
      const b = e.target.closest("[data-jenis]");
      if (!b) return;
      this.tab = b.dataset.jenis;
      $("katTab")
        .querySelectorAll("button")
        .forEach((x) => x.classList.toggle("active", x === b));
      this.render();
    });
    $("katList").addEventListener("click", (e) => {
      const ed = e.target.closest("[data-kat-edit]");
      if (ed) return this.edit(ed.dataset.katEdit);
      const del = e.target.closest("[data-kat-del]");
      if (del) this.del(del.dataset.katDel);
    });
    $("formKat").addEventListener("submit", (e) => {
      e.preventDefault();
      this.save();
    });
  },
};

// Tombol "Reset" di form: kembalikan SEMUA isian ke kondisi saat form dibuka
// (form edit -> data asli; form tambah -> isian awal/kosong), termasuk
// jenis, kategori, bulan, tanggal, catatan, warna & ikon.
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-reset]");
  if (!btn) return;
  const form = btn.closest("form");
  form?._reset?.();
});
