/* =========================================================
   Login Google
   ========================================================= */
function decodeJwt(token) {
  const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  const bytes = atob(b64)
    .split("")
    .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
    .join("");
  return JSON.parse(decodeURIComponent(bytes));
}

function handleGoogleLogin(response) {
  let payload;
  try {
    payload = decodeJwt(response.credential);
  } catch {
    H.toast("Data login tidak terbaca, coba lagi", "error");
    return;
  }
  const user = {
    nama: payload.name,
    email: payload.email,
    avatar: payload.picture,
    sub: payload.sub,
  };
  Storage.saveUser(user);
  App.showApp(user);
}

/* =========================================================
   Transaksi
   ========================================================= */
const Transaksi = {
  nav: null,
  jenis: "",
  kat: "",
  q: "",
  page: 1,
  perPage: 10,
  filtered: [],
  _katTouched: false,
  _noteMap: new Map(),

  get month() {
    return this.nav?.value || H.curMonth();
  },

  fillFilterKat() {
    const fk = $("filterKat");
    const list = Storage.getKat().filter(
      (k) => !this.jenis || k.jenis === this.jenis,
    );
    fk.innerHTML =
      '<option value="">Kategori</option>' +
      list
        .map((k) => `<option value="${H.id(k.id)}">${H.esc(k.nama)}</option>`)
        .join("");
    if (!list.some((k) => k.id === this.kat)) this.kat = "";
    fk.value = this.kat;
    fk.classList.toggle("active", !!this.kat);
  },

  getFiltered() {
    const q = this.q.trim().toLowerCase();
    let data = H.sortedTrx();
    if (!q) data = data.filter((t) => H.inMonth(t.tanggal, this.month));
    if (this.jenis) data = data.filter((t) => t.jenis === this.jenis);
    if (this.kat) data = data.filter((t) => t.kat_id === this.kat);
    if (q) {
      const names = new Map(
        Storage.getKat().map((k) => [k.id, k.nama.toLowerCase()]),
      );
      data = data.filter(
        (t) =>
          (t.catatan || "").toLowerCase().includes(q) ||
          (names.get(t.kat_id) || "").includes(q),
      );
    }
    return data;
  },

  render() {
    this.fillFilterKat();
    const data = (this.filtered = this.getFiltered());
    const searching = !!this.q.trim();

    const inc = H.sum(data.filter((t) => t.jenis === "pemasukan"));
    const exp = H.sum(data.filter((t) => t.jenis === "pengeluaran"));
    const net = inc - exp;
    // bila difilter satu jenis, ringkasan fokus ke jenis itu (tanpa "Rp 0" yang tidak relevan)
    if (this.jenis) {
      const isIn = this.jenis === "pemasukan";
      const tot = isIn ? inc : exp;
      $("trxSummary").innerHTML = `
      <div><span><i class="ft-dot ${isIn ? "in" : "out"}"></i>Total ${isIn ? "pemasukan" : "pengeluaran"}</span><strong class="${isIn ? "ft-amt-in" : "ft-amt-neg"}">${H.fmt(tot)}</strong></div>
      <div><span>Rata-rata per transaksi</span><strong>${H.fmt(data.length ? tot / data.length : 0)}</strong></div>`;
    } else
      $("trxSummary").innerHTML = `
      <div><span><i class="ft-dot in"></i>Pemasukan</span><strong class="ft-amt-in">${H.fmt(inc)}</strong></div>
      <div><span><i class="ft-dot out"></i>Pengeluaran</span><strong class="ft-amt-neg">${H.fmt(exp)}</strong></div>
      <div class="ft-summary-foot"><span>Sisa Saldo</span><strong class="${net > 0 ? "ft-amt-in" : net < 0 ? "ft-amt-neg" : ""}">${net > 0 ? "+" : ""}${H.fmtSigned(net)}</strong></div>`;

    // baris info: jumlah transaksi + tombol reset bila ada filter aktif
    const filtered = searching || this.jenis || this.kat;
    $("trxSearchNote").innerHTML =
      `<span>${
        data.length > this.perPage
          ? `${(this.page - 1) * this.perPage + 1}–${Math.min(this.page * this.perPage, data.length)} dari ${data.length} transaksi`
          : `${data.length} transaksi`
      }${searching ? " · semua bulan" : ""}</span>` +
      (filtered
        ? `<button type="button" id="trxReset"><i class="fas fa-times"></i>Reset filter</button>`
        : "");
    $("trxMonthNav").classList.toggle("is-off", searching);

    const box = $("trxList");
    if (!data.length) {
      const emptyAll = !Storage.getTrx().length;
      box.innerHTML = H.empty(
        searching ? "search" : "receipt",
        searching
          ? "Tidak ada transaksi yang cocok"
          : emptyAll
            ? "Belum ada transaksi. Ketuk + untuk mencatat yang pertama."
            : `Belum ada transaksi di ${H.month(this.month)}`,
        true,
        searching
          ? ""
          : `<button class="ft-btn ft-btn-primary" data-action="add-trx"><i class="fas fa-plus"></i> Tambah transaksi</button>`,
      );
      $("trxPager").hidden = true;
      return;
    }

    // pagination: 10 transaksi per halaman
    const pages = Math.max(1, Math.ceil(data.length / this.perPage));
    this.page = Math.min(Math.max(1, this.page), pages);
    const start = (this.page - 1) * this.perPage;
    const slice = data.slice(start, start + this.perPage);

    // total per hari dihitung dari semua data (bukan hanya halaman ini)
    const dayNet = {};
    for (const t of data)
      dayNet[t.tanggal] =
        (dayNet[t.tanggal] || 0) +
        (t.jenis === "pemasukan" ? 1 : -1) * Number(t.nominal);
    const groups = [];
    let cur = null;
    for (const t of slice) {
      if (!cur || cur.date !== t.tanggal)
        groups.push(
          (cur = { date: t.tanggal, items: [], net: dayNet[t.tanggal] }),
        );
      cur.items.push(t);
    }
    box.innerHTML = groups
      .map(
        (g) => `<div class="ft-day">
          <div class="ft-day-head"><span>${H.dayLabel(g.date)}</span><span class="${g.net < 0 ? "ft-amt-neg" : "ft-amt-in"}">${g.net < 0 ? "−" : "+"}${H.fmt(Math.abs(g.net))}</span></div>
          <div class="ft-day-list">${g.items.map((t) => H.trxItem(t, "", true)).join("")}</div>
        </div>`,
      )
      .join("");
    this._renderPager(pages, start, slice.length, data.length);
  },

  _renderPager(pages, start, shown, total) {
    const el = $("trxPager");
    el.hidden = pages <= 1;
    if (pages <= 1) return (el.innerHTML = "");
    const p = this.page;
    // nomor halaman ringkas: 1 … 4 5 6 … 12
    const nums = [...new Set([1, p - 1, p, p + 1, pages])]
      .filter((n) => n >= 1 && n <= pages)
      .sort((a, b) => a - b);
    let html = `<button type="button" class="ft-pager-btn" data-pg="${p - 1}" ${p === 1 ? "disabled" : ""} aria-label="Sebelumnya"><i class="fas fa-chevron-left"></i></button>`;
    nums.forEach((n, i) => {
      if (i && n - nums[i - 1] > 1)
        html += `<span class="ft-pager-gap">…</span>`;
      html += `<button type="button" class="ft-pager-btn${n === p ? " active" : ""}" data-pg="${n}" ${n === p ? 'aria-current="page"' : ""}>${n}</button>`;
    });
    html += `<button type="button" class="ft-pager-btn" data-pg="${p + 1}" ${p === pages ? "disabled" : ""} aria-label="Berikutnya"><i class="fas fa-chevron-right"></i></button>`;
    el.innerHTML = html;
  },

  goPage(n) {
    this.page = n;
    this.render();
    // kembali ke awal daftar agar halaman baru langsung terlihat
    const top =
      $("trxSearchNote").getBoundingClientRect().top + window.scrollY - 80;
    if (window.scrollY > top) window.scrollTo({ top, behavior: "smooth" });
  },

  askDel(id) {
    const t = Storage.getTrx().find((x) => x.id === id);
    if (!t) return;
    const nama = t.catatan || H.katName(t.kat_id);
    H.confirm(
      "Hapus transaksi?",
      `${nama} · ${t.jenis === "pemasukan" ? "+" : "−"}${H.fmt(t.nominal)} · ${H.date(t.tanggal)}`,
      () => this.del(id),
      "Hapus",
    );
  },

  /* ---------- form ---------- */
  setJenis(jenis, keepKat) {
    $("trxJenis").value = jenis;
    $("trxTypeSeg")
      .querySelectorAll("button")
      .forEach((b) => b.classList.toggle("active", b.dataset.type === jenis));
    $("trxAmountBox").className =
      `ft-amount ${jenis === "pemasukan" ? "is-income" : "is-expense"}`;
    const list = Storage.getKat().filter((k) => k.jenis === jenis);
    let sel = keepKat && list.some((k) => k.id === keepKat) ? keepKat : null;
    if (!sel) {
      // default: kategori yang terakhir dipakai untuk jenis ini
      const last = Storage.getTrx().find(
        (t) => t.jenis === jenis && list.some((k) => k.id === t.kat_id),
      );
      sel = last?.kat_id || list[0]?.id || "";
    }
    this._setKat(sel);
  },
  _setKat(id) {
    $("trxKategori").value = id || "";
    KatPicker.render($("trxKatPick"), $("trxJenis").value, id, (k, byUser) => {
      $("trxKategori").value = k;
      if (byUser) this._katTouched = true;
    });
  },
  setDate(d) {
    $("trxTanggal").value = d;
    const t = H.today(),
      y = H.addDays(-1);
    $("sheetTrx")
      .querySelectorAll("[data-day]")
      .forEach((b) =>
        b.classList.toggle(
          "active",
          (b.dataset.day === "0" && d === t) ||
            (b.dataset.day === "-1" && d === y),
        ),
      );
  },
  _fillNotes() {
    // saran catatan dari transaksi terakhir (+ kategori yang biasa dipakai)
    this._noteMap.clear();
    for (const t of Storage.getTrx()) {
      const c = (t.catatan || "").trim();
      if (c && !this._noteMap.has(c.toLowerCase()))
        this._noteMap.set(c.toLowerCase(), t);
      if (this._noteMap.size >= 40) break;
    }
    $("trxNoteList").innerHTML = [...this._noteMap.values()]
      .map((t) => `<option value="${H.esc(t.catatan.trim())}"></option>`)
      .join("");
  },

  openNew(jenis = "pengeluaran") {
    const tgl = H.today();
    this._fillNotes();
    Money.quick($("trxQuick"), $("trxNominal"));
    H.formFill("formTrx", () => {
      $("trxId").value = "";
      Money.set($("trxNominal"), 0);
      $("trxCatatan").value = "";
      $("sheetTrxTitle").textContent = "Tambah Transaksi";
      this._katTouched = false;
      this.setJenis(jenis);
      this.setDate(tgl);
    });
    Sheet.open("sheetTrx", { focus: "trxNominal" });
  },

  edit(id) {
    const t = Storage.getTrx().find((t) => t.id === id);
    if (!t) return;
    this._fillNotes();
    Money.quick($("trxQuick"), $("trxNominal"));
    H.formFill("formTrx", () => {
      $("trxId").value = t.id;
      Money.set($("trxNominal"), t.nominal);
      $("trxCatatan").value = t.catatan || "";
      $("sheetTrxTitle").textContent = "Edit Transaksi";
      this._katTouched = true;
      this.setJenis(t.jenis, t.kat_id);
      this.setDate(t.tanggal);
    });
    Sheet.open("sheetTrx");
  },

  save() {
    const id = $("trxId").value;
    const jenis = $("trxJenis").value;
    const nominal = Money.get($("trxNominal"));
    const kat_id = $("trxKategori").value;
    const tanggal = $("trxTanggal").value;
    const catatan = $("trxCatatan").value.trim();
    if (!(nominal > 0)) {
      H.toast("Isi nominal dulu", "error");
      $("trxNominal").focus();
      return;
    }
    if (!kat_id) return H.toast("Pilih kategori", "error");
    if (!tanggal) return H.toast("Tanggal wajib diisi", "error");
    const payload = { jenis, nominal, kat_id, tanggal, catatan };
    if (id) Storage.updateTrx(id, payload);
    else Storage.addTrx(payload);
    Sheet.close();
    // pindah ke bulan transaksi agar langsung terlihat
    const m = tanggal.slice(0, 7);
    if (this.nav && m !== this.month && !this.q) this.nav.set(m, true);
    App.refresh();
    H.toast(
      id
        ? "Transaksi diperbarui"
        : `${jenis === "pemasukan" ? "Pemasukan" : "Pengeluaran"} ${H.fmt(nominal)} tersimpan`,
    );
    if (jenis === "pengeluaran")
      setTimeout(() => Budget.checkAlert(kat_id, m), 400);
  },

  del(id) {
    const l = Storage.getTrx();
    const idx = l.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const item = l[idx];
    Storage.deleteTrx(id);
    Sheet.close();
    App.refresh();
    H.toast("Transaksi dihapus", "info", {
      action: "Urungkan",
      onAction: () => {
        Storage.restoreTrx(item, idx);
        App.refresh();
      },
    });
  },

  exportCSV() {
    const data = this.filtered.length ? this.filtered : H.sortedTrx();
    if (!data.length)
      return H.toast("Tidak ada data untuk diekspor", "warning");
    const rows = [
      ["Tanggal", "Jenis", "Kategori", "Nominal", "Catatan"],
      ...data.map((t) => [
        t.tanggal,
        t.jenis,
        H.katName(t.kat_id),
        t.nominal,
        t.catatan || "",
      ]),
    ];
    const cell = (v) => {
      let s = String(v ?? "");
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // cegah formula injection di Excel
      return `"${s.replace(/"/g, '""')}"`;
    };
    const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
    const name = this.q
      ? `fintrack-pencarian.csv`
      : `fintrack-${this.month}.csv`;
    App.saveFile(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      name,
      "Transaksi FinTrack",
    ).then((ok) => ok && H.toast(`${data.length} transaksi diekspor`));
  },

  // dipanggil dari Beranda (drill-down)
  drill({ month, kat = "", jenis = "" }) {
    this.q = "";
    $("trxSearch").value = "";
    this.jenis = jenis;
    this.kat = kat;
    this.page = 1;
    $("trxFilter")
      .querySelectorAll("[data-jenis]")
      .forEach((x) => x.classList.toggle("active", x.dataset.jenis === jenis));
    if (month) this.nav.set(month, true);
    if (App.current === "transaksi") this.render();
    else App.go("transaksi");
  },

  init() {
    this.nav = MonthNav.mount($("trxMonthNav"), H.curMonth(), () => {
      this.page = 1;
      this.render();
    });
    $("trxFilter").addEventListener("click", (e) => {
      const b = e.target.closest("[data-jenis]");
      if (!b) return;
      this.jenis = b.dataset.jenis;
      $("trxFilter")
        .querySelectorAll("[data-jenis]")
        .forEach((x) => x.classList.toggle("active", x === b));
      this.page = 1;
      this.render();
    });
    $("filterKat").addEventListener("change", (e) => {
      this.kat = e.target.value;
      this.page = 1;
      this.render();
    });
    let tmr;
    $("trxSearch").addEventListener("input", (e) => {
      clearTimeout(tmr);
      tmr = setTimeout(() => {
        this.q = e.target.value;
        this.page = 1;
        this.render();
      }, 180);
    });
    $("trxPager").addEventListener("click", (e) => {
      const b = e.target.closest("[data-pg]");
      if (b && !b.disabled) this.goPage(Number(b.dataset.pg));
    });
    $("trxList").addEventListener("click", (e) => {
      const ed = e.target.closest("[data-trx-edit]");
      if (ed) return this.edit(ed.dataset.trxEdit);
      const del = e.target.closest("[data-trx-del]");
      if (del) this.askDel(del.dataset.trxDel);
    });
    $("trxSearchNote").addEventListener("click", (e) => {
      if (e.target.closest("#trxReset")) this.drill({ month: this.month });
    });
    $("btnExportCSV").addEventListener("click", () => this.exportCSV());

    // form
    $("trxTypeSeg").addEventListener("click", (e) => {
      const b = e.target.closest("[data-type]");
      if (b) {
        this._katTouched = false;
        this.setJenis(b.dataset.type);
      }
    });
    $("sheetTrx").addEventListener("click", (e) => {
      const b = e.target.closest("[data-day]");
      if (b) this.setDate(H.addDays(Number(b.dataset.day)));
    });
    $("trxTanggal").addEventListener("change", (e) =>
      this.setDate(e.target.value),
    );
    $("trxCatatan").addEventListener("input", (e) => {
      const hit = this._noteMap.get(e.target.value.trim().toLowerCase());
      if (hit && !this._katTouched && hit.jenis === $("trxJenis").value)
        this._setKat(hit.kat_id);
    });
    $("formTrx").addEventListener("submit", (e) => {
      e.preventDefault();
      this.save();
    });
    // Enter di kolom nominal → langsung simpan bila kategori sudah terisi
    $("trxNominal").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (Money.get(e.target) > 0) e.target.blur();
      }
    });
  },
};

/* =========================================================
   Beranda (dashboard)
   Mengikuti pedoman: KPI selalu diberi pembanding, insight
   berbentuk Apa → Kenapa → Saran, grafik garis untuk tren,
   batang untuk perbandingan kategori, dan bisa di-drill-down.
   ========================================================= */
const Dashboard = {
  nav: null,
  _trend: null,

  get month() {
    return this.nav?.value || H.curMonth();
  },

  // ringkasan satu periode [dari, sampai] (format YYYY-MM-DD)
  stats(dari, sampai, trx) {
    const list = trx.filter((t) => t.tanggal >= dari && t.tanggal <= sampai);
    const inc = H.sum(list.filter((t) => t.jenis === "pemasukan"));
    const exp = H.sum(list.filter((t) => t.jenis === "pengeluaran"));
    const byKat = {};
    list.forEach((t) => {
      if (t.jenis === "pengeluaran")
        byKat[t.kat_id] = (byKat[t.kat_id] || 0) + Number(t.nominal);
    });
    return {
      list,
      inc,
      exp,
      bal: inc - exp,
      byKat,
      rate: inc > 0 ? ((inc - exp) / inc) * 100 : null,
    };
  },

  // periode aktif + periode pembanding yang adil:
  // bulan berjalan dibandingkan dengan tanggal yang sama di bulan lalu
  periods() {
    const m = this.month;
    const isNow = m === H.curMonth();
    const prev = H.monthAdd(m, -1);
    const dim = H.daysInMonth(m);
    const day = isNow ? new Date().getDate() : dim;
    // bulan lampau: bandingkan dengan bulan lalu PENUH (jangan terpotong di tanggal 30 saat bulan lalu punya 31 hari)
    const pDay = isNow
      ? Math.min(day, H.daysInMonth(prev))
      : H.daysInMonth(prev);
    const pad = (n) => String(n).padStart(2, "0");
    return {
      m,
      isNow,
      days: day,
      dim,
      cur: [`${m}-01`, `${m}-${pad(day)}`],
      prev: [`${prev}-01`, `${prev}-${pad(pDay)}`],
      label: isNow ? `vs 1–${pDay} ${H.month(prev)}` : `vs ${H.month(prev)}`,
    };
  },

  // chip perubahan: ↑ 12%  (warna sesuai arti: naik pengeluaran = buruk)
  delta(el, cur, prev, { goodUp = true, unit = "%" } = {}) {
    if (prev === null || prev === undefined || (unit === "%" && !prev)) {
      el.removeAttribute("aria-label");
      el.className = "ft-delta neutral";
      // tanpa data pembanding: chip disembunyikan (:empty) agar tidak ramai tanda "–"
      el.textContent = prev === 0 && cur > 0 ? "Baru bulan ini" : "";
      return;
    }
    const d = unit === "%" ? ((cur - prev) / Math.abs(prev)) * 100 : cur - prev;
    if (unit === "rp" ? Math.abs(d) < 1 : Math.abs(d) < 0.5) {
      el.className = "ft-delta neutral";
      el.innerHTML = `<i class="fas fa-equals"></i> Stabil`;
      return;
    }
    const up = d > 0;
    const good = up === goodUp;
    const txt =
      unit === "%"
        ? `${Math.round(Math.abs(d))}%`
        : unit === "rp"
          ? H.fmtShort(Math.abs(d))
          : `${Math.abs(d).toFixed(0)} poin`;
    el.className = `ft-delta ${good ? "good" : "bad"}`;
    el.setAttribute("aria-label", `${up ? "Naik" : "Turun"} ${txt}`);
    el.innerHTML = `<i class="fas fa-arrow-${up ? "up" : "down"}" aria-hidden="true"></i> ${txt}`;
  },

  // rata-rata pengeluaran per hari pada 3 bulan penuh sebelum bulan m
  baseline(m, trx) {
    const from = H.monthAdd(m, -3),
      to = H.monthAdd(m, -1);
    let total = 0,
      days = 0;
    for (let i = -3; i <= -1; i++) days += H.daysInMonth(H.monthAdd(m, i));
    let any = false;
    for (const t of trx) {
      const tm = t.tanggal.slice(0, 7);
      if (t.jenis === "pengeluaran" && tm >= from && tm <= to)
        ((total += Number(t.nominal)), (any = true));
    }
    return any ? total / days : null;
  },

  perDay(n) {
    return H.perDay(n);
  },

  render() {
    const P = this.periods();
    const trx = Storage.getTrx();
    const cur = this.stats(...P.cur, trx);
    const prev = this.stats(...P.prev, trx);
    const full = P.isNow
      ? cur
      : this.stats(`${P.m}-01`, `${P.m}-${P.dim}`, trx);

    $("dashCompare").textContent = P.label;
    $("dashHeroLabel").textContent = P.isNow
      ? "Saldo bulan ini"
      : `Saldo ${H.month(P.m)}`;

    // LAPIS 1 — KPI
    $("dash-balance").textContent = H.fmtSigned(cur.bal);
    this.delta(
      $("dash-balance-d"),
      cur.bal,
      prev.inc || prev.exp ? prev.bal : null,
      { unit: "rp" },
    );
    const today = H.today();
    const todayExp = H.sum(
      cur.list.filter((t) => t.jenis === "pengeluaran" && t.tanggal === today),
    );
    $("dash-today").textContent = !P.isNow
      ? ""
      : todayExp
        ? `Pengeluaran hari ini ${H.fmt(todayExp)}`
        : "Hari ini belum ada pengeluaran";

    const fit = (n) => H.fmt(n);
    $("kpi-inc").textContent = fit(cur.inc);
    $("kpi-exp").textContent = fit(cur.exp);
    $("kpi-avg").textContent = fit(cur.exp / P.days);
    $("kpi-rate").textContent =
      cur.rate === null ? "–" : `${Math.round(cur.rate)}%`;
    this.delta($("kpi-inc-d"), cur.inc, prev.inc, { goodUp: true });
    this.delta($("kpi-exp-d"), cur.exp, prev.exp, { goodUp: false });
    // rata-rata harian dibanding kebiasaan 3 bulan sebelumnya (bukan duplikat KPI pengeluaran)
    const base = this.baseline(P.m, trx);
    const avgEl = $("kpi-avg-d");
    this.delta(avgEl, cur.exp / P.days, base, { goodUp: false });
    if (base)
      avgEl.insertAdjacentHTML("beforeend", " <small>vs 3 bulan</small>");
    avgEl.title = base
      ? `Dibanding rata-rata ${H.fmt(base)}/hari selama 3 bulan sebelumnya`
      : "";
    if (cur.rate === null || prev.rate === null)
      this.delta($("kpi-rate-d"), 0, null);
    else
      this.delta($("kpi-rate-d"), cur.rate, prev.rate, {
        goodUp: true,
        unit: "pt",
      });

    // LAPIS 2 — insight & analitis
    this._renderInsight(P, cur, prev, full, trx);
    this._renderCat(P, cur, prev);
    this._renderTrend(trx);

    // LAPIS 3 — detail
    this._renderRecent(full);
    this._renderBudget(P, trx);
  },

  /* ---------- insight: Apa → Kenapa → Saran ---------- */
  insights(P, cur, prev, full, trx) {
    const out = [];
    const nama = (id) => H.katName(id);

    if (!full.list.length) {
      out.push({
        lv: "info",
        ico: "receipt",
        apa: `Belum ada transaksi di ${H.month(P.m)}`,
        saran: "Catat pemasukan & pengeluaran agar insight bisa dihitung.",
        btn: ["Catat transaksi", "add-trx"],
      });
      return out;
    }

    // 1) anggaran terlampaui / hampir habis
    const budgets = Storage.getBudget().filter((b) => b.bulan === P.m);
    const over = [],
      near = [];
    budgets.forEach((b) => {
      const used = H.spent(b.kat_id, P.m, trx);
      const p = (used / b.limit) * 100;
      if (p >= 100) over.push({ b, used, p });
      else if (p >= 80) near.push({ b, used, p });
    });
    over.sort((x, y) => y.p - x.p);
    near.sort((x, y) => y.p - x.p);
    if (over.length) {
      const w = over[0];
      out.push({
        lv: "bad",
        ico: "exclamation-circle",
        score: 100,
        apa:
          over.length > 1
            ? `${over.length} anggaran terlampaui`
            : `Anggaran ${nama(w.b.kat_id)} terlampaui`,
        kenapa: `${nama(w.b.kat_id)} sudah ${Math.round(w.p)}% dari batas (lebih ${H.fmt(w.used - w.b.limit)}).`,
        saran: P.isNow
          ? `Tahan pengeluaran ${nama(w.b.kat_id)} sampai akhir bulan, atau sesuaikan batasnya.`
          : `Naikkan batas ${nama(w.b.kat_id)} bulan depan agar lebih realistis.`,
        btn: ["Lihat transaksinya", "drill", w.b.kat_id],
      });
    } else if (near.length && P.isNow) {
      const w = near[0];
      const sisa = w.b.limit - w.used;
      const left = P.dim - P.days + 1;
      out.push({
        lv: "warn",
        ico: "hourglass-half",
        score: 80,
        apa: `Anggaran ${nama(w.b.kat_id)} hampir habis`,
        kenapa: `Sudah terpakai ${Math.round(w.p)}%, sisa ${H.fmt(sisa)} untuk ${left} hari.`,
        saran: `Batasi ${nama(w.b.kat_id)} maksimal ${this.perDay(sisa / left)}/hari.`,
        btn: ["Lihat anggaran", "go", "anggaran"],
      });
    }

    if (!over.length && !near.length && P.isNow) {
      const timePct = (P.days / P.dim) * 100;
      const fast = budgets
        .map((b) => ({ b, p: (H.spent(b.kat_id, P.m, trx) / b.limit) * 100 }))
        .filter((x) => x.p > timePct + 20)
        .sort((x, y) => y.p - x.p)[0];
      if (fast)
        out.push({
          lv: "warn",
          ico: "tachometer-alt",
          score: 60,
          apa: `Anggaran ${nama(fast.b.kat_id)} terpakai terlalu cepat`,
          kenapa: `Sudah ${Math.round(fast.p)}% padahal bulan baru berjalan ${Math.round(timePct)}%.`,
          saran: `Jaga ${nama(fast.b.kat_id)} maksimal ${this.perDay((fast.b.limit * (1 - fast.p / 100)) / (P.dim - P.days + 1))}/hari agar cukup.`,
          btn: ["Lihat transaksinya", "drill", fast.b.kat_id],
        });
    }

    // 2) perubahan pengeluaran vs periode pembanding + penyebab utamanya
    if (prev.exp > 0 && cur.exp > 0 && (!P.isNow || P.days >= 7)) {
      const d = ((cur.exp - prev.exp) / prev.exp) * 100;
      if (Math.abs(d) >= 10) {
        const ids = new Set([
          ...Object.keys(cur.byKat),
          ...Object.keys(prev.byKat),
        ]);
        let top = null;
        ids.forEach((id) => {
          const diff = (cur.byKat[id] || 0) - (prev.byKat[id] || 0);
          if (!top || (d > 0 ? diff > top.diff : diff < top.diff))
            top = { id, diff };
        });
        const hasBudget = budgets.some((b) => b.kat_id === top.id);
        out.push(
          d > 0
            ? {
                lv: "bad",
                ico: "arrow-trend-up",
                fa: "fa-chart-line",
                score: 70,
                apa: `Pengeluaran naik ${Math.round(d)}%`,
                kenapa: `Kenaikan terbesar dari ${nama(top.id)} (+${H.fmt(top.diff)}) dibanding periode yang sama bulan lalu.`,
                saran: hasBudget
                  ? `Kurangi ${nama(top.id)} di sisa bulan ini.`
                  : `Buat anggaran untuk ${nama(top.id)} agar lebih terkendali.`,
                btn: hasBudget
                  ? ["Lihat transaksinya", "drill", top.id]
                  : ["Buat anggaran", "add-budget"],
              }
            : {
                lv: "good",
                ico: "thumbs-up",
                score: 40,
                apa: `Pengeluaran turun ${Math.round(-d)}%`,
                kenapa: `Penghematan terbesar di ${nama(top.id)} (${H.fmtSigned(top.diff)}).`,
                saran:
                  "Pertahankan, dan sisihkan selisihnya ke tujuan tabungan.",
                btn: Storage.getGoals().length
                  ? ["Tambah ke tujuan", "go", "goals"]
                  : null,
              },
        );
      }
    }

    // 3) proyeksi akhir bulan (hanya bulan berjalan)
    if (P.isNow && P.days >= 5 && cur.exp > 0) {
      const proj = (cur.exp / P.days) * P.dim;
      const left = P.dim - P.days;
      if (full.inc > 0 && proj > full.inc) {
        const allow = (full.inc - cur.exp) / Math.max(left, 1);
        out.push({
          lv: "bad",
          ico: "chart-line",
          score: 90,
          apa: "Proyeksi pengeluaran melebihi pemasukan",
          kenapa: `Dengan laju ${H.fmt(cur.exp / P.days)}/hari, total akhir bulan ± ${H.fmt(proj)} dari pemasukan ${H.fmt(full.inc)}.`,
          saran:
            allow > 0
              ? `Usahakan pengeluaran maksimal ${this.perDay(allow)}/hari sampai akhir bulan.`
              : "Pengeluaran sudah melebihi pemasukan — tunda belanja yang tidak mendesak.",
          btn: null,
        });
      }
    }

    // 4) rasio tabungan sehat
    if (
      full.inc > 0 &&
      full.rate !== null &&
      full.rate >= 20 &&
      !out.some((x) => x.lv === "bad")
    ) {
      out.push({
        lv: "good",
        ico: "piggy-bank",
        score: 30,
        apa: `Rasio tabungan ${Math.round(full.rate)}%`,
        kenapa: `Kamu menyisihkan ${H.fmt(full.bal)} dari pemasukan ${H.fmt(full.inc)}.`,
        saran: "Pindahkan sebagian ke tujuan tabungan supaya tidak terpakai.",
        btn: ["Buka tujuan", "go", "goals"],
      });
    }

    // 5) pengingat backup (data hanya ada di perangkat ini)
    const last = Storage.getLastBackup();
    const days = last ? Math.floor((Date.now() - last) / 864e5) : Infinity;
    const snooze = Number(sessionStorage.getItem("ft_tip_snooze")) || 0;
    if (trx.length >= 15 && days >= 30 && Date.now() - snooze > 864e5) {
      out.push({
        lv: "info",
        ico: "shield-alt",
        score: 20,
        apa: last
          ? `Backup terakhir ${days} hari lalu`
          : "Data belum pernah di-backup",
        kenapa: "Data hanya tersimpan di browser perangkat ini.",
        saran:
          "Simpan salinan agar data tetap aman jika perangkat hilang, rusak, atau data browser terhapus.",
        btn: ["Backup sekarang", "backup"],
      });
    }

    if (!out.length)
      out.push({
        lv: "good",
        ico: "check-circle",
        score: 0,
        apa: "Keuangan bulan ini stabil",
        kenapa:
          "Tidak ada lonjakan pengeluaran maupun anggaran yang terlampaui.",
        saran: "Terus catat transaksi harian agar pantauan tetap akurat.",
      });
    return out.sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 3);
  },

  _renderInsight(P, cur, prev, full, trx) {
    const list = this.insights(P, cur, prev, full, trx);
    $("dashInsight").innerHTML = list
      .map((x) => {
        const btn = x.btn
          ? `<button type="button" class="ft-insight-btn" data-insight="${x.btn[1]}" data-arg="${H.esc(x.btn[2] || "")}">${H.esc(x.btn[0])} <i class="fas fa-arrow-right"></i></button>`
          : "";
        return `<div class="ft-insight ${x.lv}">
          <span class="ft-insight-ico"><i class="fas fa-${x.ico === "arrow-trend-up" ? "chart-line" : x.ico}"></i></span>
          <div class="ft-insight-body">
            <p class="ft-insight-apa">${H.esc(x.apa)}</p>
            ${x.kenapa ? `<p class="ft-insight-kenapa">${H.esc(x.kenapa)}</p>` : ""}
            <p class="ft-insight-saran"><i class="fas fa-arrow-right"></i><span>${H.esc(x.saran)}</span></p>
            ${btn}
          </div>
        </div>`;
      })
      .join("");
  },

  /* ---------- perbandingan kategori (bar) + drill-down ---------- */
  _renderCat(P, cur, prev) {
    const el = $("dash-cat");
    const rows = Object.entries(cur.byKat).sort((a, b) => b[1] - a[1]);
    if (!rows.length) {
      el.innerHTML = H.empty(
        "chart-bar",
        "Belum ada pengeluaran di periode ini",
      );
      return;
    }
    const max = rows[0][1];
    const total = cur.exp;
    el.innerHTML =
      rows
        .slice(0, 5)
        .map(([id, v]) => {
          const p = prev.byKat[id] || 0;
          let d = "";
          if (p > 0) {
            const ch = ((v - p) / p) * 100;
            if (Math.abs(ch) >= 1)
              d = `<span class="ft-cat-d ${ch > 0 ? "bad" : "good"}"><i class="fas fa-arrow-${ch > 0 ? "up" : "down"}"></i>${Math.round(Math.abs(ch))}%</span>`;
          } else d = `<span class="ft-cat-d neutral">baru</span>`;
          return `<button type="button" class="ft-cat-row" data-drill="${H.id(id)}" title="Lihat transaksi ${H.esc(H.katName(id))}">
            ${H.katIcon(H.kat(id), 34)}
            <span class="ft-cat-main">
              <span class="ft-cat-top"><span class="ft-cat-name">${H.esc(H.katName(id))}</span><span class="ft-cat-val">${H.fmt(v)}</span></span>
              <span class="ft-cat-bar"><span style="width:${(v / max) * 100}%;background:${H.katColor(id)}"></span></span>
              <span class="ft-cat-meta"><span>${Math.round((v / total) * 100)}% dari total</span>${d}</span>
            </span>
          </button>`;
        })
        .join("") +
      (rows.length > 5
        ? `<p class="ft-cat-more">+ ${rows.length - 5} kategori lain · ketuk kategori untuk melihat transaksinya</p>`
        : `<p class="ft-cat-more">Ketuk kategori untuk melihat transaksinya</p>`);
  },

  /* ---------- tren (line) ---------- */
  async _renderTrend(trx) {
    let Chart;
    try {
      Chart = await H.chart();
    } catch {
      return;
    }
    const ctx = $("chartTrend");
    if (!ctx) return;
    const end = this.month;
    const months = Array.from({ length: 6 }, (_, i) => H.monthAdd(end, i - 5));
    const agg = Object.fromEntries(months.map((m) => [m, { inc: 0, exp: 0 }]));
    for (const t of trx) {
      const a = agg[t.tanggal.slice(0, 7)];
      if (a) a[t.jenis === "pemasukan" ? "inc" : "exp"] += Number(t.nominal);
    }
    const ci = H.css("--chart-in"),
      co = H.css("--chart-out");
    const partial = end === H.curMonth(); // bulan berjalan belum lengkap
    const dash = {
      borderDash: (c) => (partial && c.p1DataIndex === 5 ? [5, 5] : undefined),
    };
    const ds = (label, key, c) => ({
      label,
      data: months.map((m) => agg[m][key]),
      borderColor: c,
      backgroundColor: H.rgba(c, 0.08),
      fill: key === "inc",
      borderWidth: 2.5,
      tension: 0.35,
      pointRadius: months.map((_, i) => (i === 5 ? 4 : 0)),
      pointHoverRadius: 5,
      pointBackgroundColor: c,
      segment: dash,
    });
    // tidak ada data sama sekali: tampilkan pesan, bukan grafik kosong
    const box = ctx.parentElement;
    let empty = box.querySelector(".ft-empty");
    const none = months.every((m) => !agg[m].inc && !agg[m].exp);
    if (none && !empty) {
      box.insertAdjacentHTML(
        "beforeend",
        H.empty("chart-line", "Tren muncul setelah ada transaksi"),
      );
      empty = box.querySelector(".ft-empty");
    }
    if (empty) empty.hidden = !none;
    ctx.hidden = none;
    if (none) {
      this._trend?.destroy();
      this._trend = null;
      return;
    }
    const data = {
      labels: months.map(H.monthShort),
      datasets: [ds("Pemasukan", "inc", ci), ds("Pengeluaran", "exp", co)],
    };
    if (this._trend) this._trend.destroy();
    this._trend = new Chart(ctx, {
      type: "line",
      data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 350 },
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (c) =>
                H.month(months[c[0].dataIndex]) +
                (partial && c[0].dataIndex === 5 ? " (berjalan)" : ""),
              label: (c) => ` ${c.dataset.label}: ${H.fmt(c.raw)}`,
            },
          },
        },
        scales: {
          x: { grid: { display: false }, border: { display: false } },
          y: {
            beginAtZero: true,
            border: { display: false },
            ticks: { callback: H.tickFmt, maxTicksLimit: 4 },
          },
        },
      },
    });
  },

  /* ---------- detail ---------- */
  _renderRecent(full) {
    const el = $("dash-recent-list");
    const recent = [...full.list]
      .sort((a, b) =>
        a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0,
      )
      .slice(0, 5);
    el.innerHTML = recent.length
      ? recent.map((t) => H.trxItem(t, H.dayLabel(t.tanggal))).join("")
      : H.empty(
          "receipt",
          "Belum ada transaksi",
          false,
          `<button class="ft-btn ft-btn-primary ft-btn-sm" data-action="add-trx"><i class="fas fa-plus"></i> Catat sekarang</button>`,
        );
  },

  _renderBudget(P, trx) {
    const el = $("dash-budget-list");
    const list = Storage.getBudget().filter((b) => b.bulan === P.m);
    if (!list.length) {
      el.innerHTML = H.empty(
        "wallet",
        "Belum ada anggaran di periode ini.",
        false,
        `<button class="ft-btn ft-btn-outline ft-btn-sm" data-action="add-budget"><i class="fas fa-plus"></i> Buat anggaran</button>`,
      );
      return;
    }
    const rows = list
      .map((b) => ({ b, used: H.spent(b.kat_id, P.m, trx) }))
      .sort((x, y) => y.used / y.b.limit - x.used / x.b.limit)
      .slice(0, 4);
    // garis tipis = posisi waktu bulan ini; bila bar melewatinya, pemakaian terlalu cepat
    const timePct = P.isNow ? (P.days / P.dim) * 100 : null;
    el.innerHTML =
      rows
        .map(({ b, used }) => {
          const k = H.kat(b.kat_id);
          const p = (used / b.limit) * 100;
          const fast = timePct !== null && p < 100 && p > timePct + 10;
          const info =
            p >= 100
              ? "lebih " + H.fmtShort(used - b.limit)
              : "sisa " + H.fmtShort(b.limit - used);
          return `<div class="ft-budget-mini">
          <div class="ft-budget-mini-row">${H.katIcon(k, 28)}<span class="ft-budget-name">${k ? H.esc(k.nama) : "-"}</span>
          <small${fast ? ' class="fast"' : ""}><strong>${Math.round(p)}%</strong> · ${fast ? "terlalu cepat" : info}</small></div>
          <div class="ft-pace${fast ? " fast" : ""}">${H.progress(used, b.limit)}${timePct !== null ? `<i style="left:${timePct}%"></i>` : ""}</div></div>`;
        })
        .join("") +
      (timePct !== null
        ? `<p class="ft-cat-more"><span class="ft-pace-key"></span>Garis = hari ke-${P.days} dari ${P.dim}</p>`
        : "");
  },

  // drill-down: buka halaman Transaksi dengan filter yang sama
  drill(katId) {
    Transaksi.drill({ month: this.month, kat: katId, jenis: "pengeluaran" });
  },

  init() {
    this.nav = MonthNav.mount(
      $("dashMonthNav"),
      H.curMonth(),
      () => this.render(),
      { max: H.curMonth },
    );
    $("dash-cat").addEventListener("click", (e) => {
      const r = e.target.closest("[data-drill]");
      if (r) this.drill(r.dataset.drill);
    });
    $("dashInsight").addEventListener("click", (e) => {
      const b = e.target.closest("[data-insight]");
      if (!b) return;
      const a = b.dataset.insight,
        arg = b.dataset.arg;
      if (a === "drill") this.drill(arg);
      else if (a === "go") App.go(arg);
      else if (a === "add-trx") Transaksi.openNew();
      else if (a === "add-budget") (App.go("anggaran"), Budget.openNew());
      else if (a === "backup") {
        sessionStorage.setItem("ft_tip_snooze", Date.now());
        Pengaturan.exportData();
      }
    });
  },
};

/* =========================================================
   Pengaturan
   ========================================================= */
const Pengaturan = {
  load() {
    const s = Storage.getSettings();
    $("settingMataUang").value = s.mata_uang || "IDR";
    $("settingTema")
      .querySelectorAll("[data-tema]")
      .forEach((b) =>
        b.classList.toggle("active", b.dataset.tema === (s.tema || "auto")),
      );
    const last = Storage.getLastBackup();
    const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
    const info = $("backupInfo");
    info.className =
      "ft-backup-info" + (days === null || days >= 30 ? " warn" : " ok");
    info.innerHTML =
      days === null
        ? `<strong>Belum pernah backup</strong><span>Data hanya tersimpan di browser perangkat ini. Jika data browser dihapus atau perangkat hilang/rusak, data ikut hilang.</span>`
        : `<strong>Backup terakhir ${days === 0 ? "hari ini" : days + " hari lalu"}</strong><span>${new Date(last).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}${days >= 30 ? " · sebaiknya backup lagi" : ""}</span>`;
    const st = [
      [Storage.getTrx().length, "transaksi"],
      [Storage.getBudget().length, "anggaran"],
      [Storage.getGoals().length, "tujuan"],
      [Storage.getKat().length, "kategori"],
    ];
    $("dataStats").innerHTML = st
      .map(([n, l]) => `<span><b>${H.numFmt(n)}</b>${l}</span>`)
      .join("");
    $("appVersion").textContent = `FinTrack ${Storage.APP_VER}`;
  },

  exportData() {
    const blob = new Blob([JSON.stringify(Storage.exportAll(), null, 2)], {
      type: "application/json",
    });
    App.saveFile(
      blob,
      `fintrack-backup-${H.today()}.json`,
      "Backup FinTrack",
    ).then((ok) => {
      if (!ok) return;
      Storage.markBackup();
      H.toast("Backup berhasil dibuat");
      App.refresh();
    });
  },

  importData(file) {
    if (file.size > 5 * 1024 * 1024)
      return H.toast("File terlalu besar (maksimal 5 MB)", "error");
    const r = new FileReader();
    r.onerror = () => H.toast("File tidak bisa dibaca", "error");
    r.onload = (e) => {
      let raw;
      try {
        raw = JSON.parse(e.target.result);
      } catch {
        return H.toast("File bukan JSON yang valid", "error");
      }
      const res = Storage.parseImport(raw);
      if (!res.ok) return H.toast(res.err, "error");
      const label = {
        trx: "transaksi",
        budget: "anggaran",
        goals: "tujuan",
        kat: "kategori",
      };
      const ringkas = Object.entries(res.counts)
        .map(([k, n]) => `${n} ${label[k]}`)
        .join(", ");
      const lewat = res.skipped
        ? ` ${res.skipped} data tidak valid dilewati.`
        : "";
      H.confirm(
        "Pulihkan data?",
        `Data saat ini akan diganti dengan: ${ringkas}.${lewat}`,
        () => {
          if (Storage.importAll(res.data)) {
            H.toast("Data dipulihkan, memuat ulang…");
            setTimeout(() => location.reload(), 1200);
          } else H.toast("Gagal memulihkan data", "error");
        },
        "Pulihkan",
        { danger: false },
      );
    };
    r.readAsText(file);
  },

  init() {
    $("settingMataUang").addEventListener("change", (e) => {
      Storage.saveSettings({
        ...Storage.getSettings(),
        mata_uang: e.target.value,
      });
      App.applyCurrency();
      H.toast("Mata uang diganti ke " + e.target.value);
    });
    $("settingTema").addEventListener("click", (e) => {
      const b = e.target.closest("[data-tema]");
      if (!b) return;
      App.setTheme(b.dataset.tema);
      this.load();
    });
    $("btnExportData").addEventListener("click", () => this.exportData());
    $("btnResetData").addEventListener("click", () =>
      H.confirm(
        "Reset semua data?",
        "Semua transaksi, anggaran, tujuan dan kategori akan dihapus permanen. Sebaiknya backup dulu.",
        () => {
          Storage.resetAll();
          H.toast("Data direset", "info");
          setTimeout(() => location.reload(), 1000);
        },
        "Reset",
      ),
    );
    $("inputImport").addEventListener("change", (e) => {
      if (e.target.files[0]) this.importData(e.target.files[0]);
      e.target.value = ""; // supaya file yang sama bisa dipilih lagi
    });
  },
};

/* =========================================================
   Aplikasi & router
   ========================================================= */
const App = {
  pages: {
    dashboard: "Beranda",
    transaksi: "Transaksi",
    anggaran: "Anggaran",
    goals: "Tujuan Keuangan",
    laporan: "Laporan",
    kategori: "Kategori",
    pengaturan: "Pengaturan",
  },
  renderers: {
    dashboard: () => Dashboard.render(),
    transaksi: () => Transaksi.render(),
    anggaran: () => Budget.render(),
    goals: () => Goals.render(),
    laporan: () => Laporan.render(),
    kategori: () => Kategori.render(),
    pengaturan: () => Pengaturan.load(),
  },
  current: null,
  _fromRoot: false,
  _installEvt: null,

  pageFromHash() {
    const p = location.hash.replace(/^#\/?/, "");
    return this.pages[p] ? p : "dashboard";
  },

  // pindah halaman. Beranda = akar; tombol kembali dari halaman lain → Beranda
  go(page) {
    if (!this.pages[page]) return;
    if (page === this.current) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const url = "#/" + page;
    if (this.current === "dashboard") {
      history.pushState(null, "", url);
      this._fromRoot = true;
    } else if (page === "dashboard" && this._fromRoot) {
      history.back();
      return;
    } else history.replaceState(null, "", url);
    this.route();
  },

  route() {
    const page = this.pageFromHash();
    if (page === "dashboard") this._fromRoot = false;
    if (page === this.current) return;
    this.current = page;
    document
      .querySelectorAll(".ft-page")
      .forEach((p) => p.classList.toggle("active", p.id === `page-${page}`));
    document.querySelectorAll("[data-page]").forEach((a) => {
      const on = a.dataset.page === page;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    // tombol "Lainnya" ikut aktif untuk halaman di dalam menunya
    document
      .querySelectorAll("[data-page-group]")
      .forEach((b) =>
        b.classList.toggle(
          "active",
          b.dataset.pageGroup.split(" ").includes(page),
        ),
      );
    $("pageTitle").textContent = this.pages[page];
    document.documentElement.classList.toggle("ft-home", page === "dashboard");
    document.title =
      page === "dashboard" ? "FinTrack" : `${this.pages[page]} · FinTrack`;
    window.scrollTo(0, 0);
    this.renderers[page]?.();
  },

  // render ulang halaman yang sedang tampil saja (lebih hemat)
  refresh() {
    if (this.current) this.renderers[this.current]?.();
  },

  showApp(user) {
    document.documentElement.classList.add("ft-authed");
    $("loginPage").hidden = true;
    $("appPage").hidden = false;
    document
      .querySelectorAll("[data-user-name]")
      .forEach((e) => (e.textContent = user.nama || "Pengguna"));
    document
      .querySelectorAll("[data-user-email]")
      .forEach((e) => (e.textContent = user.email || ""));
    if (user.avatar)
      document.querySelectorAll("[data-user-avatar]").forEach((img) => {
        img.onerror = () => {
          img.onerror = null;
          img.src = "img/avatar.svg";
        };
        img.src = user.avatar;
      });
    this.applyCurrency();
    this.current = null;
    this.route();
    // pintasan dari ikon aplikasi: ?add=1 → langsung buka form transaksi
    const qs = new URLSearchParams(location.search);
    if (qs.has("add")) {
      history.replaceState(null, "", location.pathname + location.hash);
      setTimeout(
        () =>
          Transaksi.openNew(
            qs.get("add") === "in" ? "pemasukan" : "pengeluaran",
          ),
        150,
      );
    }
  },

  showLogin() {
    document.documentElement.classList.remove("ft-authed");
    $("appPage").hidden = true;
    $("loginPage").hidden = false;
  },

  logout() {
    H.confirm(
      "Keluar dari FinTrack?",
      "Datamu tetap tersimpan di perangkat ini dan akan muncul lagi saat kamu masuk.",
      () => {
        const email = Storage.getUser().email;
        Storage.saveUser({});
        Sheet.closeAll();
        this.showLogin();
        try {
          google.accounts.id.disableAutoSelect();
          if (email) google.accounts.id.revoke(email, () => {});
        } catch {
          /* Google belum dimuat (offline) — tetap keluar */
        }
      },
      "Keluar",
    );
  },

  applyCurrency() {
    document
      .querySelectorAll("[data-cur-sym]")
      .forEach((e) => (e.textContent = H.sym()));
    this.refresh();
  },

  /* ---------- tema ---------- */
  _mq: matchMedia("(prefers-color-scheme: dark)"),
  resolvedTheme(t = Storage.getSettings().tema || "auto") {
    return t === "auto" ? (this._mq.matches ? "dark" : "light") : t;
  },
  applyTheme() {
    const t = this.resolvedTheme();
    document.documentElement.setAttribute("data-theme", t);
    $("metaTheme").content = t === "dark" ? "#0f1217" : "#f6f7f9";
    document
      .querySelectorAll("[data-theme-icon]")
      .forEach(
        (i) => (i.className = t === "dark" ? "fas fa-sun" : "fas fa-moon"),
      );
    document
      .querySelectorAll("[data-theme-label]")
      .forEach(
        (s) => (s.textContent = t === "dark" ? "Mode terang" : "Mode gelap"),
      );
    H.chartTheme();
    if (this.current === "dashboard" || this.current === "laporan")
      this.refresh();
  },
  setTheme(tema) {
    Storage.saveSettings({ ...Storage.getSettings(), tema });
    this.applyTheme();
  },
  toggleTheme() {
    this.setTheme(this.resolvedTheme() === "dark" ? "light" : "dark");
  },

  /* ---------- simpan/bagikan file (HP: lembar bagikan; desktop: unduh) ---------- */
  async saveFile(blob, name, title) {
    const file = new File([blob], name, { type: blob.type });
    const mobile = matchMedia("(pointer: coarse)").matches;
    if (mobile && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
        return true;
      } catch (e) {
        if (e.name === "AbortError") return false;
      }
    }
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(blob),
      download: name,
    });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    return true;
  },

  /* ---------- Google ---------- */
  googleReady() {
    $("loginError").hidden = true;
  },
  googleFailed() {
    $("loginError").hidden = false;
  },

  /* ---------- PWA ---------- */
  initPWA() {
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker
        .register("sw.js")
        .then((reg) => {
          reg.addEventListener("updatefound", () => {
            const w = reg.installing;
            w?.addEventListener("statechange", () => {
              if (w.state === "installed" && navigator.serviceWorker.controller)
                H.toast("Versi baru tersedia", "info", {
                  action: "Muat ulang",
                  onAction: () => location.reload(),
                  duration: 10000,
                });
            });
          });
        })
        .catch(() => {});
    }
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      this._installEvt = e;
      $("installRow").hidden = false;
      $("menuInstall").hidden = false;
    });
    window.addEventListener("appinstalled", () => {
      this._installEvt = null;
      $("installRow").hidden = true;
      $("menuInstall").hidden = true;
      H.toast("FinTrack terpasang di layar utama");
    });
  },
  async install() {
    if (!this._installEvt) return;
    this._installEvt.prompt();
    await this._installEvt.userChoice;
    this._installEvt = null;
  },

  init() {
    this.applyTheme();
    this._mq.addEventListener?.("change", () => this.applyTheme());

    Sheet.init();
    Money.init();
    Storage.getKat();
    Transaksi.init();
    Dashboard.init();
    Budget.init();
    Goals.init();
    Laporan.init();
    Kategori.init();
    Pengaturan.init();

    // aksi global lewat atribut data-action / data-page
    document.addEventListener("click", (e) => {
      const nav = e.target.closest("[data-page]");
      if (nav && nav.closest("#appPage, #sheetMenu")) {
        e.preventDefault();
        const p = nav.dataset.page;
        if (Sheet.isOpen("sheetMenu")) Sheet.close(1, () => this.go(p));
        else this.go(p);
        return;
      }
      const act = e.target.closest("[data-action]");
      if (!act) return;
      const a = act.dataset.action;
      const inMenu = Sheet.isOpen("sheetMenu") && act.closest("#sheetMenu");
      const run = {
        "add-trx": () => Transaksi.openNew(),
        "add-budget": () =>
          this.current === "anggaran"
            ? Budget.openNew()
            : (this.go("anggaran"), Budget.openNew()),
        "add-goal": () => Goals.openNew(),
        "add-kat": () => Kategori.openNew(Kategori.tab),
        menu: () => Sheet.open("sheetMenu"),
        theme: () => this.toggleTheme(),
        logout: () => this.logout(),
        install: () => this.install(),
        backup: () => Pengaturan.exportData(),
        "dash-all-trx": () => Transaksi.drill({ month: Dashboard.month }),
      }[a];
      if (!run) return;
      if (inMenu && a !== "theme") Sheet.close(1, run);
      else run();
    });

    $("btnConfirmOk").addEventListener("click", () => {
      const cb = H._confirmCb;
      H._confirmCb = null;
      Sheet.close();
      cb?.();
    });

    window.addEventListener("popstate", () => this.route());
    window.addEventListener("hashchange", () => this.route());

    // bayangan topbar saat konten digulir
    const tb = document.querySelector(".ft-topbar");
    window.addEventListener(
      "scroll",
      () => tb.classList.toggle("scrolled", scrollY > 4),
      { passive: true },
    );

    // hari & tanggal di header, ikut berganti saat lewat tengah malam
    const setDate = () => {
      const d = new Date();
      const el = $("todayDate");
      el.dateTime = H.today();
      el.querySelector("span").textContent = d.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    };
    setDate();
    const tick = () => {
      const n = new Date();
      setTimeout(
        () => {
          setDate();
          lastDay = H.today();
          if (Storage.getUser()) this.refresh();
          tick();
        },
        new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 2) - n,
      );
    };
    tick();

    // segarkan data saat aplikasi dibuka lagi (mis. ganti hari)
    let lastDay = H.today();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && H.today() !== lastDay) {
        lastDay = H.today();
        setDate();
        this.refresh();
      }
    });

    if (window.__gsiFailed) this.googleFailed();
    this.initPWA();

    const user = Storage.getUser();
    if (user && user.sub) this.showApp(user);
    else this.showLogin();
  },
};

document.addEventListener("DOMContentLoaded", () => App.init());
