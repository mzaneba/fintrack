/* =========================================================
   Non Tunai
   Halaman sederhana untuk saldo non tunai (rekening, e-wallet, kartu):
   saldo, riwayat transaksi, dan laporan ringkas.
   Data terpisah dari transaksi tunai (kunci ft_nt_trx); kategori dipakai bersama.
   ========================================================= */
const NonTunai = {
  nav: null,
  view: "riwayat",
  jenis: "",
  kat: "",
  q: "",
  repJenis: "pengeluaran",
  page: 1,
  perPage: 10,
  _noteMap: new Map(),
  _katTouched: false,
  _chart: null,

  get month() {
    return this.nav?.value || H.curMonth();
  },
  all() {
    return [...Storage.getNt()].sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0));
  },
  monthData() {
    return this.all().filter((t) => H.inMonth(t.tanggal, this.month));
  },

  render() {
    const all = this.all();
    const P = Dashboard.periods.call({ month: this.month });
    const cur = Dashboard.stats(...P.cur, all);
    const prev = Dashboard.stats(...P.prev, all);
    const data = all.filter((t) => H.inMonth(t.tanggal, this.month));

    // saldo = seluruh pemasukan − pengeluaran sampai akhir bulan yang dipilih
    const end = this.month + "-31";
    const upto = all.filter((t) => t.tanggal <= end);
    const saldo = H.sum(upto.filter((t) => t.jenis === "pemasukan")) - H.sum(upto.filter((t) => t.jenis === "pengeluaran"));
    $("ntHeroLabel").textContent = P.isNow ? "Saldo saat ini" : `Saldo akhir ${H.month(P.m)}`;
    $("ntSaldo").textContent = H.fmtSigned(saldo);
    $("ntCompare").textContent = P.label;
    // pembanding: logika sama dengan Beranda (periode yang adil vs bulan lalu)
    Dashboard.delta($("nt-saldo-d"), cur.bal, prev.inc || prev.exp ? prev.bal : null, { unit: "rp" });
    const todayExp = H.sum(cur.list.filter((t) => t.jenis === "pengeluaran" && t.tanggal === H.today()));
    $("ntToday").textContent = !P.isNow ? "" : todayExp ? `Pengeluaran hari ini ${H.fmt(todayExp)}` : "Hari ini belum ada pengeluaran";
    $("ntInc").textContent = H.fmt(cur.inc);
    $("ntExp").textContent = H.fmt(cur.exp);
    $("ntAvg").textContent = H.fmt(cur.exp / P.days);
    Dashboard.delta($("nt-inc-d"), cur.inc, prev.inc, { goodUp: true });
    Dashboard.delta($("nt-exp-d"), cur.exp, prev.exp, { goodUp: false });
    const base = Dashboard.baseline(P.m, all);
    const avgEl = $("nt-avg-d");
    Dashboard.delta(avgEl, cur.exp / P.days, base, { goodUp: false });
    if (base) avgEl.insertAdjacentHTML("beforeend", " <small>vs 3 bulan</small>");
    avgEl.title = base ? `Dibanding rata-rata ${H.fmt(base)}/hari selama 3 bulan sebelumnya` : "";
    const inc = cur.inc,
      exp = cur.exp;

    $("ntView")
      .querySelectorAll("[data-view]")
      .forEach((b) => b.classList.toggle("active", b.dataset.view === this.view));
    $("ntRiwayat").hidden = this.view !== "riwayat";
    $("ntLaporan").hidden = this.view !== "laporan";
    if (this.view === "riwayat") this._renderList(data, all.length);
    else this._renderReport(data, inc, exp, all);
  },

  /* ---------- riwayat ---------- */
  fillFilterKat() {
    const fk = $("ntFilterKat");
    const list = Storage.getKat().filter((k) => !this.jenis || k.jenis === this.jenis);
    fk.innerHTML = '<option value="">Kategori</option>' + list.map((k) => `<option value="${H.id(k.id)}">${H.esc(k.nama)}</option>`).join("");
    if (!list.some((k) => k.id === this.kat)) this.kat = "";
    fk.value = this.kat;
    fk.classList.toggle("active", !!this.kat);
  },

  _renderList(_m, totalAll) {
    this.fillFilterKat();
    const q = this.q.trim().toLowerCase();
    let data = this.all();
    if (!q) data = data.filter((t) => H.inMonth(t.tanggal, this.month));
    if (this.jenis) data = data.filter((t) => t.jenis === this.jenis);
    if (this.kat) data = data.filter((t) => t.kat_id === this.kat);
    if (q) {
      const names = new Map(Storage.getKat().map((k) => [k.id, k.nama.toLowerCase()]));
      data = data.filter((t) => (t.catatan || "").toLowerCase().includes(q) || (names.get(t.kat_id) || "").includes(q));
    }
    const filtered = !!q || this.jenis || this.kat;
    $("ntNote").innerHTML =
      `<span>${
        data.length > this.perPage
          ? `${(this.page - 1) * this.perPage + 1}–${Math.min(this.page * this.perPage, data.length)} dari ${data.length} transaksi`
          : `${data.length} transaksi`
      }${q ? " · semua bulan" : ""}</span>` + (filtered ? `<button type="button" id="ntReset"><i class="fas fa-times"></i>Reset filter</button>` : "");
    $("ntMonthNav").classList.toggle("is-off", !!q);
    const box = $("ntList");
    if (!data.length) {
      box.innerHTML = H.empty(
        "credit-card",
        q ? "Tidak ada transaksi yang cocok" : !totalAll ? "Belum ada transaksi non tunai. Ketuk Tambah untuk mencatat yang pertama." : `Belum ada transaksi di ${H.month(this.month)}`,
        true,
        q ? "" : `<button class="ft-btn ft-btn-primary" data-action="add-nt"><i class="fas fa-plus"></i> Tambah transaksi</button>`,
      );
      $("ntPager").hidden = true;
      return;
    }
    const pages = Math.max(1, Math.ceil(data.length / this.perPage));
    this.page = Math.min(Math.max(1, this.page), pages);
    const start = (this.page - 1) * this.perPage;
    const slice = data.slice(start, start + this.perPage);
    const dayNet = {};
    for (const t of data) dayNet[t.tanggal] = (dayNet[t.tanggal] || 0) + (t.jenis === "pemasukan" ? 1 : -1) * Number(t.nominal);
    const groups = [];
    let cur = null;
    for (const t of slice) {
      if (!cur || cur.date !== t.tanggal) groups.push((cur = { date: t.tanggal, items: [], net: dayNet[t.tanggal] }));
      cur.items.push(t);
    }
    box.innerHTML = groups
      .map(
        (g) => `<div class="ft-day">
          <div class="ft-day-head"><span>${H.dayLabel(g.date)}</span><span class="${g.net < 0 ? "ft-amt-neg" : "ft-amt-in"}">${g.net < 0 ? "−" : "+"}${H.fmt(Math.abs(g.net))}</span></div>
          <div class="ft-day-list">${g.items.map((t) => H.trxItem(t, "", true).replace("data-trx-edit", "data-nt-edit").replace("data-trx-del", "data-nt-del")).join("")}</div>
        </div>`,
      )
      .join("");
    this._renderPager(pages);
  },

  _renderPager(pages) {
    const el = $("ntPager");
    el.hidden = pages <= 1;
    if (pages <= 1) return (el.innerHTML = "");
    const p = this.page;
    const nums = [...new Set([1, p - 1, p, p + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
    let html = `<button type="button" class="ft-pager-btn" data-pg="${p - 1}" ${p === 1 ? "disabled" : ""} aria-label="Sebelumnya"><i class="fas fa-chevron-left"></i></button>`;
    nums.forEach((n, i) => {
      if (i && n - nums[i - 1] > 1) html += `<span class="ft-pager-gap">…</span>`;
      html += `<button type="button" class="ft-pager-btn${n === p ? " active" : ""}" data-pg="${n}" ${n === p ? 'aria-current="page"' : ""}>${n}</button>`;
    });
    html += `<button type="button" class="ft-pager-btn" data-pg="${p + 1}" ${p === pages ? "disabled" : ""} aria-label="Berikutnya"><i class="fas fa-chevron-right"></i></button>`;
    el.innerHTML = html;
  },

  /* ---------- laporan ---------- */
  _renderReport(data, inc, exp, all) {
    const net = inc - exp;
    const rows = [["Jumlah transaksi", H.numFmt(data.length), ""]];
    rows.push(["Selisih bulan ini", `${net > 0 ? "+" : ""}${H.fmtSigned(net)}`, net > 0 ? "in" : net < 0 ? "out" : ""]);
    const top = (jenis) => {
      const m = {};
      data.filter((t) => t.jenis === jenis).forEach((t) => (m[t.kat_id] = (m[t.kat_id] || 0) + Number(t.nominal)));
      return Object.entries(m)
        .map(([id, total]) => ({ id, total, n: data.filter((t) => t.jenis === jenis && t.kat_id === id).length }))
        .sort((a, b) => b.total - a.total);
    };
    const byOut = top("pengeluaran");
    const byIn = top("pemasukan");
    if (byOut.length) rows.push(["Kategori pengeluaran terbesar", H.esc(H.katName(byOut[0].id)), ""]);
    if (byIn.length) rows.push(["Sumber pemasukan terbesar", H.esc(H.katName(byIn[0].id)), ""]);
    $("ntStats").innerHTML = rows.map(([k, v, c]) => `<div><dt>${k}</dt><dd class="${c}">${v}</dd></div>`).join("");

    $("ntJenis")
      .querySelectorAll("[data-jenis]")
      .forEach((b) => b.classList.toggle("active", b.dataset.jenis === this.repJenis));
    const list = this.repJenis === "pengeluaran" ? byOut : byIn;
    const total = list.reduce((s, r) => s + r.total, 0);
    $("ntBreakdown").innerHTML = list.length
      ? list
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
          .join("")
      : H.empty("chart-pie", `Belum ada ${this.repJenis} di ${H.month(this.month)}`);
    this._renderChart(all);
  },

  async _renderChart(all) {
    let Chart;
    try {
      Chart = await H.chart();
    } catch {
      return;
    }
    if (this.view !== "laporan") return;
    const months = [];
    for (let i = 5; i >= 0; i--) months.push(H.monthAdd(this.month, -i));
    const agg = Object.fromEntries(months.map((m) => [m, { inc: 0, exp: 0 }]));
    all.forEach((t) => {
      const a = agg[t.tanggal.slice(0, 7)];
      if (a) a[t.jenis === "pemasukan" ? "inc" : "exp"] += Number(t.nominal);
    });
    const ds = (label, key, c) => ({
      label,
      data: months.map((m) => agg[m][key]),
      borderColor: c,
      backgroundColor: H.rgba(c, 0.1),
      borderWidth: 2,
      fill: true,
      tension: 0.35,
      pointRadius: 2,
      pointHoverRadius: 4,
      pointBackgroundColor: c,
    });
    if (this._chart) this._chart.destroy();
    this._chart = new Chart($("ntChart"), {
      type: "line",
      data: {
        labels: months.map((m) => H.monthShort(m)),
        datasets: [ds("Pemasukan", "inc", H.css("--chart-in")), ds("Pengeluaran", "exp", H.css("--chart-out"))],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 300 },
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0 } },
          y: { beginAtZero: true, border: { display: false }, ticks: { callback: H.tickFmt, maxTicksLimit: 5 } },
        },
      },
    });
  },

  /* ---------- form ---------- */
  setJenis(jenis, keepKat) {
    $("ntJenis2").value = jenis;
    $("ntTypeSeg")
      .querySelectorAll("button")
      .forEach((b) => b.classList.toggle("active", b.dataset.type === jenis));
    $("ntAmountBox").className = `ft-amount ${jenis === "pemasukan" ? "is-income" : "is-expense"}`;
    const list = Storage.getKat().filter((k) => k.jenis === jenis);
    let sel = keepKat && list.some((k) => k.id === keepKat) ? keepKat : null;
    if (!sel) {
      const last = Storage.getNt().find((t) => t.jenis === jenis && list.some((k) => k.id === t.kat_id));
      sel = last?.kat_id || list[0]?.id || "";
    }
    this._setKat(sel);
  },
  _setKat(id) {
    $("ntKategori").value = id || "";
    KatPicker.render($("ntKatPick"), $("ntJenis2").value, id, (k, byUser) => {
      $("ntKategori").value = k;
      if (byUser) this._katTouched = true;
    });
  },
  setDate(d) {
    $("ntTanggal").value = d;
    const t = H.today(),
      y = H.addDays(-1);
    $("sheetNt")
      .querySelectorAll("[data-day]")
      .forEach((b) => b.classList.toggle("active", (b.dataset.day === "0" && d === t) || (b.dataset.day === "-1" && d === y)));
  },
  _fillNotes() {
    this._noteMap.clear();
    for (const t of Storage.getNt()) {
      const c = (t.catatan || "").trim();
      if (c && !this._noteMap.has(c.toLowerCase())) this._noteMap.set(c.toLowerCase(), t);
      if (this._noteMap.size >= 40) break;
    }
    $("ntNoteList").innerHTML = [...this._noteMap.values()].map((t) => `<option value="${H.esc(t.catatan.trim())}"></option>`).join("");
  },

  openNew(jenis = "pengeluaran") {
    const tgl = H.today();
    this._fillNotes();
    Money.quick($("ntQuick"), $("ntNominal"));
    H.formFill("formNt", () => {
      $("ntId").value = "";
      Money.set($("ntNominal"), 0);
      $("ntCatatan").value = "";
      $("sheetNtTitle").textContent = "Tambah Non Tunai";
      this._katTouched = false;
      this.setJenis(jenis);
      this.setDate(tgl);
    });
    Sheet.open("sheetNt", { focus: "ntNominal" });
    SaldoLine.refresh();
  },
  edit(id) {
    const t = Storage.getNt().find((x) => x.id === id);
    if (!t) return;
    this._fillNotes();
    Money.quick($("ntQuick"), $("ntNominal"));
    H.formFill("formNt", () => {
      $("ntId").value = t.id;
      Money.set($("ntNominal"), t.nominal);
      $("ntCatatan").value = t.catatan || "";
      $("sheetNtTitle").textContent = "Edit Non Tunai";
      this._katTouched = true;
      this.setJenis(t.jenis, t.kat_id);
      this.setDate(t.tanggal);
    });
    Sheet.open("sheetNt");
    SaldoLine.refresh();
  },
  save() {
    const id = $("ntId").value;
    const jenis = $("ntJenis2").value;
    const nominal = Money.get($("ntNominal"));
    const kat_id = $("ntKategori").value;
    const tanggal = $("ntTanggal").value;
    const catatan = $("ntCatatan").value.trim();
    if (!(nominal > 0)) {
      H.toast("Isi nominal dulu", "error");
      $("ntNominal").focus();
      return;
    }
    if (!kat_id) return H.toast("Pilih kategori", "error");
    if (!tanggal) return H.toast("Tanggal wajib diisi", "error");
    const payload = { jenis, nominal, kat_id, tanggal, catatan };
    if (id) Storage.updateNt(id, payload);
    else Storage.addNt(payload);
    Sheet.close();
    const m = tanggal.slice(0, 7);
    if (this.nav && m !== this.month) this.nav.set(m, true);
    this.page = 1;
    App.refresh();
    H.toast(id ? "Transaksi diperbarui" : `${jenis === "pemasukan" ? "Pemasukan" : "Pengeluaran"} ${H.fmt(nominal)} tersimpan`);
  },
  askDel(id) {
    const t = Storage.getNt().find((x) => x.id === id);
    if (!t) return;
    H.confirm(
      "Hapus transaksi?",
      `${t.catatan || H.katName(t.kat_id)} · ${t.jenis === "pemasukan" ? "+" : "−"}${H.fmt(t.nominal)} · ${H.date(t.tanggal)}`,
      () => this.del(id),
      "Hapus",
    );
  },
  del(id) {
    const l = Storage.getNt();
    const idx = l.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const item = l[idx];
    Storage.deleteNt(id);
    App.refresh();
    H.toast("Transaksi dihapus", "info", {
      action: "Urungkan",
      onAction: () => {
        Storage.restoreNt(item, idx);
        App.refresh();
      },
    });
  },

  init() {
    this.nav = MonthNav.mount($("ntMonthNav"), H.curMonth(), () => {
      this.page = 1;
      this.render();
    });
    $("ntView").addEventListener("click", (e) => {
      const b = e.target.closest("[data-view]");
      if (!b) return;
      this.view = b.dataset.view;
      this.render();
    });
    $("ntFilter").addEventListener("click", (e) => {
      const b = e.target.closest("[data-jenis]");
      if (!b) return;
      this.jenis = b.dataset.jenis;
      $("ntFilter")
        .querySelectorAll("[data-jenis]")
        .forEach((x) => x.classList.toggle("active", x === b));
      this.page = 1;
      this.render();
    });
    $("ntJenis").addEventListener("click", (e) => {
      const b = e.target.closest("[data-jenis]");
      if (!b) return;
      this.repJenis = b.dataset.jenis;
      this.render();
    });
    $("ntFilterKat").addEventListener("change", (e) => {
      this.kat = e.target.value;
      this.page = 1;
      this.render();
    });
    let tmr;
    $("ntSearch").addEventListener("input", (e) => {
      clearTimeout(tmr);
      tmr = setTimeout(() => {
        this.q = e.target.value;
        this.page = 1;
        this.render();
      }, 180);
    });
    $("ntNote").addEventListener("click", (e) => {
      if (!e.target.closest("#ntReset")) return;
      this.q = this.kat = this.jenis = "";
      $("ntSearch").value = "";
      $("ntFilter")
        .querySelectorAll("[data-jenis]")
        .forEach((x) => x.classList.toggle("active", x.dataset.jenis === ""));
      this.page = 1;
      this.render();
    });
    $("ntPager").addEventListener("click", (e) => {
      const b = e.target.closest("[data-pg]");
      if (b && !b.disabled) {
        this.page = Number(b.dataset.pg);
        this.render();
        const top = $("ntNote").getBoundingClientRect().top + window.scrollY - 80;
        if (window.scrollY > top) window.scrollTo({ top, behavior: "smooth" });
      }
    });
    $("ntList").addEventListener("click", (e) => {
      const ed = e.target.closest("[data-nt-edit]");
      if (ed) return this.edit(ed.dataset.ntEdit);
      const del = e.target.closest("[data-nt-del]");
      if (del) this.askDel(del.dataset.ntDel);
    });

    // form
    $("ntTypeSeg").addEventListener("click", (e) => {
      const b = e.target.closest("[data-type]");
      if (b) {
        this._katTouched = false;
        this.setJenis(b.dataset.type);
      }
    });
    $("sheetNt").addEventListener("click", (e) => {
      const b = e.target.closest("[data-day]");
      if (b) this.setDate(H.addDays(Number(b.dataset.day)));
    });
    $("ntTanggal").addEventListener("change", (e) => this.setDate(e.target.value));
    $("ntCatatan").addEventListener("input", (e) => {
      const hit = this._noteMap.get(e.target.value.trim().toLowerCase());
      if (hit && !this._katTouched && hit.jenis === $("ntJenis2").value) this._setKat(hit.kat_id);
    });
    $("formNt").addEventListener("submit", (e) => {
      e.preventDefault();
      this.save();
    });
    $("ntNominal").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (Money.get(e.target) > 0) e.target.blur();
      }
    });
  },
};

/* Baris "Saldo" di form tambah/edit (tunai dan non tunai):
   menampilkan saldo saat ini dan ikut berubah saat nominal diisi. */
const SaldoLine = {
  attach(formId, pre, baseFn) {
    const form = $(formId);
    const update = () => {
      const jenis = form.querySelector("[data-type].active")?.dataset.type || "pengeluaran";
      const nominal = Money.get($(pre + "Nominal")) || 0;
      const tgl = $(pre + "Tanggal").value || H.today();
      const { base, label } = baseFn($(pre + "Id").value, tgl.slice(0, 7));
      const total = base + (jenis === "pemasukan" ? nominal : -nominal);
      $(pre + "FormSaldoLabel").textContent = label;
      const el = $(pre + "FormSaldo");
      el.textContent = H.fmtSigned(total);
      el.classList.toggle("neg", total < 0);
    };
    const later = () => setTimeout(update, 0);
    ["input", "change", "click"].forEach((ev) => form.addEventListener(ev, later));
    this[pre] = update;
  },
  init() {
    this.attach("formTrx", "trx", (id, month) => {
      const l = Storage.getTrx().filter((t) => t.id !== id && H.inMonth(t.tanggal, month));
      const inc = H.sum(l.filter((t) => t.jenis === "pemasukan"));
      const exp = H.sum(l.filter((t) => t.jenis === "pengeluaran"));
      return { base: inc - exp, label: month === H.curMonth() ? "Saldo bulan ini" : `Saldo ${H.month(month)}` };
    });
    this.attach("formNt", "nt", (id, month) => {
      const l = Storage.getNt().filter((t) => t.id !== id && t.tanggal <= month + "-31");
      const inc = H.sum(l.filter((t) => t.jenis === "pemasukan"));
      const exp = H.sum(l.filter((t) => t.jenis === "pengeluaran"));
      return { base: inc - exp, label: month === H.curMonth() ? "Saldo saat ini" : `Saldo akhir ${H.month(month)}` };
    });
  },
  refresh() {
    this.trx?.();
    this.nt?.();
  },
};
