const Storage = (() => {
  const K = {
    USER: "ft_user",
    TRX: "ft_trx",
    NT: "ft_nt_trx",
    BUDGET: "ft_budget",
    GOALS: "ft_goals",
    KAT: "ft_kat",
    SET: "ft_settings",
    VER: "ft_ver",
    BACKUP: "ft_last_backup",
  };
  const SCHEMA = 2; // naikkan tiap struktur data berubah, lalu tambah langkah di migrate()
  const APP_VER = "2.2.0";

  const uid = () =>
    Math.floor(Date.now()).toString(36) + Math.random().toString(36).slice(2, 7);
  // cache di memori: localStorage hanya di-parse sekali per kunci (jauh lebih cepat
  // saat data banyak). Dikosongkan otomatis jika data diubah dari tab lain.
  const mem = new Map();
  const get = (k) => {
    if (mem.has(k)) return mem.get(k);
    let v = null;
    try {
      v = JSON.parse(localStorage.getItem(k));
    } catch {
      v = null;
    }
    mem.set(k, v);
    return v;
  };
  const set = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      mem.set(k, v);
      return true;
    } catch {
      mem.delete(k); // muat ulang dari localStorage agar tetap konsisten
      if (typeof H !== "undefined")
        H.toast("Gagal menyimpan data (penyimpanan browser penuh?)", "error");
      return false;
    }
  };
  const del = (k) => {
    localStorage.removeItem(k);
    mem.delete(k);
  };
  window.addEventListener("storage", (e) => {
    if (e.key === null) mem.clear();
    else mem.delete(e.key);
  });

  // ikon: pemetaan nama Font Awesome 6 -> 5.15.3 (versi lokal)
  const ICON_MAP = {
    "arrow-right-arrow-left": "exchange-alt",
    "bag-shopping": "shopping-bag",
    "calendar-days": "calendar-alt",
    "circle-check": "check-circle",
    "circle-info": "info-circle",
    "circle-minus": "minus-circle",
    "circle-plus": "plus-circle",
    "circle-xmark": "times-circle",
    "floppy-disk": "save",
    gear: "cog",
    "heart-pulse": "heartbeat",
    house: "home",
    "right-from-bracket": "sign-out-alt",
    "scale-balanced": "balance-scale",
    "triangle-exclamation": "exclamation-triangle",
    xmark: "times",
  };
  const normalizeIcon = (s) => {
    let style = "fas";
    let name = "";
    String(s || "")
      .trim()
      .split(/\s+/)
      .forEach((p) => {
        if (p === "fa-solid" || p === "fas") style = "fas";
        else if (p === "fa-regular" || p === "far") style = "far";
        else if (p === "fa-brands" || p === "fab") style = "fab";
        else if (p === "fa") return;
        else if (!name) name = p.startsWith("fa-") ? p.slice(3) : p;
      });
    name = name.toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (!name) return "fas fa-circle";
    return `${style} fa-${ICON_MAP[name] || name}`;
  };

  const getUser = () => get(K.USER) || {};
  const saveUser = (d) => set(K.USER, d);

  const getSettings = () => get(K.SET) || { tema: "auto", mata_uang: "IDR" };
  const saveSettings = (d) => set(K.SET, d);

  // transaksi
  const getTrx = () => get(K.TRX) || [];
  const addTrx = (d) => {
    const l = getTrx();
    d.id = uid();
    l.unshift(d);
    set(K.TRX, l);
    return d;
  };
  const updateTrx = (id, d) => {
    const l = getTrx();
    const i = l.findIndex((t) => t.id === id);
    if (i < 0) return false;
    l[i] = { ...l[i], ...d };
    return set(K.TRX, l);
  };
  const deleteTrx = (id) =>
    set(
      K.TRX,
      getTrx().filter((t) => t.id !== id),
    );

  // transaksi non tunai (data terpisah dari tunai)
  const getNt = () => get(K.NT) || [];
  const addNt = (d) => {
    const l = getNt();
    d.id = uid();
    l.unshift(d);
    set(K.NT, l);
    return d;
  };
  const updateNt = (id, d) => {
    const l = getNt();
    const i = l.findIndex((t) => t.id === id);
    if (i < 0) return false;
    l[i] = { ...l[i], ...d };
    return set(K.NT, l);
  };
  const deleteNt = (id) =>
    set(
      K.NT,
      getNt().filter((t) => t.id !== id),
    );

  // kembalikan item yang baru dihapus (fitur "Urungkan")
  const restore = (key, item, idx) => {
    const l = (get(key) || []).filter((x) => x.id !== item.id);
    l.splice(Math.max(0, Math.min(idx ?? l.length, l.length)), 0, item);
    return set(key, l);
  };
  const restoreTrx = (item, idx) => restore(K.TRX, item, idx);
  const restoreNt = (item, idx) => restore(K.NT, item, idx);
  const restoreBudget = (item, idx) => restore(K.BUDGET, item, idx);
  const restoreGoal = (item, idx) => restore(K.GOALS, item, idx);

  // anggaran
  const getBudget = () => get(K.BUDGET) || [];
  const addBudget = (d) => {
    const l = getBudget();
    const ex = l.find((b) => b.kat_id === d.kat_id && b.bulan === d.bulan);
    if (ex) return { err: "Budget kategori ini sudah ada di bulan tersebut" };
    d.id = uid();
    l.push(d);
    set(K.BUDGET, l);
    return d;
  };
  const updateBudget = (id, d) => {
    const l = getBudget();
    const i = l.findIndex((b) => b.id === id);
    if (i < 0) return false;
    l[i] = { ...l[i], ...d };
    return set(K.BUDGET, l);
  };
  const deleteBudget = (id) =>
    set(
      K.BUDGET,
      getBudget().filter((b) => b.id !== id),
    );

  // tujuan keuangan
  const getGoals = () => get(K.GOALS) || [];
  const addGoal = (d) => {
    const l = getGoals();
    d.id = uid();
    d.terkumpul = Number(d.terkumpul) || 0;
    l.push(d);
    set(K.GOALS, l);
    return d;
  };
  const updateGoal = (id, d) => {
    const l = getGoals();
    const i = l.findIndex((g) => g.id === id);
    if (i < 0) return false;
    l[i] = { ...l[i], ...d };
    return set(K.GOALS, l);
  };
  const deleteGoal = (id) =>
    set(
      K.GOALS,
      getGoals().filter((g) => g.id !== id),
    );
  const addDana = (id, jml) => {
    const l = getGoals();
    const i = l.findIndex((g) => g.id === id);
    if (i < 0) return false;
    l[i].terkumpul = (Number(l[i].terkumpul) || 0) + Number(jml);
    return set(K.GOALS, l);
  };

  // kategori
  const defaultKat = [
    {
      id: "k1",
      nama: "Gaji",
      jenis: "pemasukan",
      ikon: "fas fa-briefcase",
      warna: "#10b981",
    },
    {
      id: "k2",
      nama: "Bisnis",
      jenis: "pemasukan",
      ikon: "fas fa-store",
      warna: "#3b82f6",
    },
    {
      id: "k3",
      nama: "Investasi",
      jenis: "pemasukan",
      ikon: "fas fa-chart-line",
      warna: "#8b5cf6",
    },
    {
      id: "k4",
      nama: "Bonus",
      jenis: "pemasukan",
      ikon: "fas fa-gift",
      warna: "#f59e0b",
    },
    {
      id: "k5",
      nama: "Lainnya",
      jenis: "pemasukan",
      ikon: "fas fa-plus-circle",
      warna: "#64748b",
    },
    {
      id: "k6",
      nama: "Makan",
      jenis: "pengeluaran",
      ikon: "fas fa-utensils",
      warna: "#ef4444",
    },
    {
      id: "k7",
      nama: "Transport",
      jenis: "pengeluaran",
      ikon: "fas fa-car",
      warna: "#f97316",
    },
    {
      id: "k8",
      nama: "Belanja",
      jenis: "pengeluaran",
      ikon: "fas fa-shopping-bag",
      warna: "#ec4899",
    },
    {
      id: "k9",
      nama: "Kesehatan",
      jenis: "pengeluaran",
      ikon: "fas fa-heartbeat",
      warna: "#14b8a6",
    },
    {
      id: "k10",
      nama: "Hiburan",
      jenis: "pengeluaran",
      ikon: "fas fa-film",
      warna: "#8b5cf6",
    },
    {
      id: "k11",
      nama: "Pendidikan",
      jenis: "pengeluaran",
      ikon: "fas fa-graduation-cap",
      warna: "#3b82f6",
    },
    {
      id: "k12",
      nama: "Tagihan",
      jenis: "pengeluaran",
      ikon: "fas fa-file-invoice",
      warna: "#f59e0b",
    },
    {
      id: "k13",
      nama: "Lainnya",
      jenis: "pengeluaran",
      ikon: "fas fa-minus-circle",
      warna: "#64748b",
    },
  ];

  const getKat = () => {
    const s = get(K.KAT);
    if (!s || !s.length) {
      const d = defaultKat.map((k) => ({ ...k }));
      set(K.KAT, d);
      return d;
    }
    return s;
  };
  const addKat = (d) => {
    const l = getKat();
    d.id = uid();
    l.push(d);
    set(K.KAT, l);
    return d;
  };
  const updateKat = (id, d) => {
    const l = getKat();
    const i = l.findIndex((k) => k.id === id);
    if (i < 0) return false;
    l[i] = { ...l[i], ...d };
    return set(K.KAT, l);
  };
  const deleteKat = (id) =>
    set(
      K.KAT,
      getKat().filter((k) => k.id !== id),
    );

  // pemakaian kategori (dipakai untuk mencegah hapus/ubah yang merusak data)
  const katUsage = (id) => ({
    trx: getTrx().filter((t) => t.kat_id === id).length,
    budget: getBudget().filter((b) => b.kat_id === id).length,
  });

  // validasi & pembersihan data import
  const RE_ID = /^[A-Za-z0-9_-]{1,40}$/;
  const RE_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
  const RE_COLOR = /^#[0-9a-fA-F]{6}$/;
  const str = (v, max) =>
    String(v ?? "")
      .trim()
      .slice(0, max);
  const validDate = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return false;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return (
      d.getFullYear() === +m[1] &&
      d.getMonth() === +m[2] - 1 &&
      d.getDate() === +m[3]
    );
  };
  const JENIS = ["pemasukan", "pengeluaran"];
  const CLEANERS = {
    ft_kat: (k) => {
      const nama = str(k.nama, 40);
      if (!RE_ID.test(k.id) || !nama || !JENIS.includes(k.jenis)) return null;
      return {
        id: k.id,
        nama,
        jenis: k.jenis,
        ikon: normalizeIcon(k.ikon),
        warna: RE_COLOR.test(k.warna) ? k.warna : "#64748b",
      };
    },
    ft_trx: (t) => {
      const nominal = Number(t.nominal);
      if (
        !RE_ID.test(t.id) ||
        !RE_ID.test(t.kat_id) ||
        !JENIS.includes(t.jenis) ||
        !(nominal > 0) ||
        !Number.isFinite(nominal) ||
        !validDate(t.tanggal)
      )
        return null;
      return {
        id: t.id,
        jenis: t.jenis,
        nominal,
        kat_id: t.kat_id,
        tanggal: t.tanggal,
        catatan: str(t.catatan, 200),
      };
    },
    ft_budget: (b) => {
      const limit = Number(b.limit);
      if (
        !RE_ID.test(b.id) ||
        !RE_ID.test(b.kat_id) ||
        !RE_MONTH.test(b.bulan) ||
        !(limit > 0) ||
        !Number.isFinite(limit)
      )
        return null;
      return { id: b.id, kat_id: b.kat_id, bulan: b.bulan, limit };
    },
    ft_goals: (g) => {
      const target = Number(g.target);
      const terkumpul = Number(g.terkumpul) || 0;
      const nama = str(g.nama, 60);
      if (
        !RE_ID.test(g.id) ||
        !nama ||
        !(target > 0) ||
        !Number.isFinite(target) ||
        !Number.isFinite(terkumpul) ||
        terkumpul < 0
      )
        return null;
      return {
        id: g.id,
        nama,
        target,
        terkumpul,
        deadline: validDate(g.deadline) ? g.deadline : "",
      };
    },
  };
  CLEANERS.ft_nt_trx = CLEANERS.ft_trx;
  const COUNT_KEY = {
    ft_trx: "trx",
    ft_nt_trx: "nt",
    ft_budget: "budget",
    ft_goals: "goals",
    ft_kat: "kat",
  };

  const parseImport = (d) => {
    if (!d || typeof d !== "object" || Array.isArray(d))
      return { ok: false, err: "Format file tidak dikenali" };
    const keys = [...Object.keys(CLEANERS), "ft_settings"];
    if (!keys.some((k) => k in d))
      return { ok: false, err: "File ini bukan backup FinTrack" };
    if (Number(d.schema) > SCHEMA)
      return {
        ok: false,
        err: "Backup berasal dari versi aplikasi yang lebih baru",
      };

    const data = {};
    const counts = {};
    let skipped = 0;
    for (const [key, clean] of Object.entries(CLEANERS)) {
      if (!(key in d)) continue;
      if (!Array.isArray(d[key]))
        return { ok: false, err: "Data pada file rusak (" + key + ")" };
      const seen = new Set();
      const out = [];
      for (const item of d[key]) {
        const c = item && typeof item === "object" ? clean(item) : null;
        if (c && !seen.has(c.id)) {
          seen.add(c.id);
          out.push(c);
        }
      }
      skipped += d[key].length - out.length;
      if (key === "ft_kat" && !out.length) continue; // jangan kosongkan kategori
      data[key] = out;
      counts[COUNT_KEY[key]] = out.length;
    }
    if (d.ft_settings && typeof d.ft_settings === "object") {
      data.ft_settings = {
        tema: ["light", "dark", "auto"].includes(d.ft_settings.tema)
          ? d.ft_settings.tema
          : "auto",
        mata_uang: ["IDR", "USD", "MYR", "SGD"].includes(d.ft_settings.mata_uang)
          ? d.ft_settings.mata_uang
          : "IDR",
      };
    }
    if (!Object.keys(data).length)
      return { ok: false, err: "Tidak ada data valid di dalam file" };
    return { ok: true, data, counts, skipped };
  };

  // export import reset
  const exportAll = () => ({
    ft_trx: getTrx(),
    ft_nt_trx: getNt(),
    ft_budget: getBudget(),
    ft_goals: getGoals(),
    ft_kat: getKat(),
    ft_settings: getSettings(),
    v: APP_VER,
    schema: SCHEMA,
    at: new Date().toISOString(),
  });
  // d = hasil parseImport().data; akun login sengaja tidak ikut ditimpa
  const importAll = (d) => {
    const map = {
      ft_trx: K.TRX,
      ft_nt_trx: K.NT,
      ft_budget: K.BUDGET,
      ft_goals: K.GOALS,
      ft_kat: K.KAT,
      ft_settings: K.SET,
    };
    let ok = true;
    for (const [key, storeKey] of Object.entries(map))
      if (d[key]) ok = set(storeKey, d[key]) && ok;
    return set(K.VER, SCHEMA) && ok;
  };
  // reset data keuangan; akun login & preferensi tampilan tetap dipertahankan
  const resetAll = () => {
    [K.TRX, K.NT, K.BUDGET, K.GOALS, K.KAT, K.BACKUP].forEach(del);
    set(K.KAT, defaultKat.map((k) => ({ ...k })));
    set(K.VER, SCHEMA);
  };
  const getLastBackup = () => Number(get(K.BACKUP)) || 0;
  const markBackup = () => set(K.BACKUP, Date.now());

  // migrasi data lama: ubah ikon kategori FA 6 -> FA 5 (aman dijalankan berulang)
  const migrateKat = () => {
    const s = get(K.KAT);
    if (!Array.isArray(s)) return;
    let changed = false;
    const n = s.map((k) => {
      const ik = normalizeIcon(k.ikon);
      if (ik === k.ikon) return k;
      changed = true;
      return { ...k, ikon: ik };
    });
    if (changed) set(K.KAT, n);
  };

  // migrasi berversi: tiap perubahan struktur data = satu langkah baru di sini
  const migrate = () => {
    const v = Number(get(K.VER)) || 1;
    if (v < 2) migrateKat(); // v2: ikon kategori FA6 -> FA5
    if (v !== SCHEMA) set(K.VER, SCHEMA);
  };
  migrate();

  return {
    APP_VER,
    normalizeIcon,
    restoreTrx,
    restoreNt,
    getNt,
    addNt,
    updateNt,
    deleteNt,
    restoreBudget,
    restoreGoal,
    getLastBackup,
    markBackup,
    katUsage,
    parseImport,
    getUser,
    saveUser,
    getSettings,
    saveSettings,
    getTrx,
    addTrx,
    updateTrx,
    deleteTrx,
    getBudget,
    addBudget,
    updateBudget,
    deleteBudget,
    getGoals,
    addGoal,
    updateGoal,
    deleteGoal,
    addDana,
    getKat,
    addKat,
    updateKat,
    deleteKat,
    exportAll,
    importAll,
    resetAll,
  };
})();
