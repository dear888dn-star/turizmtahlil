// O'qituvchi paneli → «🎫 Bilet konstruktori».
// 1) Bilet shabloni: universitet, kafedra, fan, yo'nalish, semestr, o'quv yili, sarlavha, bayonnoma, tuzuvchi, kafedra mudiri, izoh.
// 2) Bilet o'rinlari: har birining turi (yozma savol, test, masala, keys, masala yoki keys, interaktiv, mustaqil ish),
//    o'z mavzulari (ixtiyoriy) va bali.
// 3) Generatsiya: biletlar soni (avto — takrorsiz), bir biletda mavzular har xil, savollar takrorlanmasin, yangi alifbo.
// 4) Har savolni almashtirish yoki bankdan qo'lda tanlash; bankdan savollarni chiqarib tashlash.
// 5) Saqlash: joriy holat o'qituvchi hisobida avtomatik (boshqa qurilmada ham ochiladi) + nomli to'plamlar.
// 6) Chiqarish: Word (.docx, bir varaqda 1–8 bilet), Excel (.xlsx), chop etish, PDF (yozish chiziqlari bilan; ismli varaqlar).
import { h, mount, toast, modal, confirmDialog, emptyState } from "./ui.js";
import { api } from "./api.js";
import { TOPICS, COURSE } from "../data/topics.js";
import { SLOT_TYPES, MAX_SLOTS, MAX_TICKETS, poolFor, bankFor, autoCount, generateTickets, replaceQuestion, setQuestion, ticketStats, toNewAlphabet } from "../data/ticket-builder.js";
import { downloadExamSheets, downloadTicketsPdf } from "./exam-sheets.js";
import { downloadXlsx } from "./xlsx.js";

const DRAFT_KEY = "tt.ticket-builder.v2";
const yr = new Date().getFullYear();
const typeOf = (k) => SLOT_TYPES.find((t) => t.key === k) || { label: k, icon: "•" };
const LABEL = { amaliy: "Masala", case: "Keys", test: "Test", interaktiv: "Interaktiv topshiriq", mustaqil: "Mustaqil ish" };
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const clean = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const newId = () => `ts-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9ʻ'‘’ -]/gi, "").trim().replace(/[\s'‘’ʻ]+/g, "-").slice(0, 60) || "biletlar";
const SLOT = (type = "nazorat", points = 10) => ({ type, topics: [], points });

const defaults = () => ({
  id: null,
  name: "",
  kind: "Yakuniy nazorat",
  header: {
    university: "O'zbekiston Milliy universitetining Jizzax filiali",
    dept: "«Iqtisodiyot va turizm» kafedrasi",
    subject: COURSE.title,
    direction: "",
    semester: "VII semestr",
    year: `${yr}–${yr + 1}`,
    title: "YAKUNIY NAZORAT BILETI",
    protocol: "",
    author: COURSE.teacher,
    head: "",
    note: "Har bir savolga yozma javob bering.",
  },
  topics: range(1, 18),
  slots: [SLOT(), SLOT(), SLOT(), SLOT(), SLOT("any")],
  count: 0,
  distinct: true,
  noRepeat: true,
  newAlpha: true,
  perPage: 2,
  excluded: [],
  seed: "1",
  tickets: [],
  savedAt: "",
});

// Eski (v1) qoralama: slots — satrlar ro'yxati edi
function normalize(d) {
  const base = defaults();
  if (!d || typeof d !== "object") return base;
  const out = { ...base, ...d, header: { ...base.header, ...(d.header || {}) } };
  out.slots = (Array.isArray(d.slots) && d.slots.length ? d.slots : base.slots).map((s) => (typeof s === "string" ? SLOT(s) : { ...SLOT(), ...s, topics: Array.isArray(s.topics) ? s.topics : [] }));
  out.excluded = Array.isArray(d.excluded) ? d.excluded : [];
  out.tickets = Array.isArray(d.tickets) ? d.tickets : [];
  return out;
}
const readLocal = () => {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) || localStorage.getItem("tt.ticket-builder.draft") || "null");
  } catch {
    return null;
  }
};

const totalPoints = (st) => st.slots.reduce((n, s) => n + (Number(s.points) || 0), 0);
const fxOf = (st) => (st.newAlpha ? toNewAlphabet : (s) => String(s ?? ""));
const metaLine = (st) => [st.header.direction && `Yo'nalish: ${st.header.direction}`, st.header.semester, st.header.year && `${st.header.year} o'quv yili`].filter(Boolean).join("  •  ");
const qText = (q) => `${LABEL[q.type] ? `${LABEL[q.type]}. ` : ""}${q.q}`;

/** Javoblar kaliti (test — harf, masala — javob) — o'qituvchi uchun. */
const keyRows = (st) => st.tickets.flatMap((t) => t.questions.map((q, i) => (q?.options && Number.isInteger(q.correct) ? [t.no, i + 1, "ABCDEF"[q.correct]] : q?.answer ? [t.no, i + 1, q.answer] : null)).filter(Boolean));

// ---------- Word (.docx) ----------
let docxLoading = null;
function loadDocx() {
  if (window.docx) return Promise.resolve(window.docx);
  docxLoading ||= new Promise((resolve, reject) => {
    const sc = document.createElement("script");
    sc.src = "/vendor/docx/docx.js";
    sc.onload = () => resolve(window.docx);
    sc.onerror = () => ((docxLoading = null), reject(new Error("Word kutubxonasi yuklanmadi. Internetni tekshirib, qayta urinib ko'ring.")));
    document.head.append(sc);
  });
  return docxLoading;
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function buildDocx(st, withKey) {
  const D = await loadDocx();
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, PageBreak, BorderStyle } = D;
  const F = "Times New Roman";
  const W = 10750; // A4, 1 sm maydon
  const fx = fxOf(st);
  const H = st.header;
  const r = (x, o = {}) => new TextRun({ text: fx(clean(x)), font: F, size: o.size ?? 26, bold: o.bold, italics: o.italics });
  const p = (x, o = {}) => new Paragraph({ alignment: o.align ?? AlignmentType.LEFT, spacing: { after: o.after ?? 40, before: o.before ?? 0 }, indent: o.indent, children: Array.isArray(x) ? x : [r(x, o)] });
  const b = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
  const box = (t) => {
    const qs = t.questions.filter(Boolean);
    const kids = [
      p([r(H.university, { bold: true }), r(H.dept ? ` — ${H.dept}` : "")], { align: AlignmentType.CENTER, after: 20 }),
      p(`${H.title} № ${t.no}`, { align: AlignmentType.CENTER, bold: true, after: 20 }),
      p([`Fan: ${H.subject}`, metaLine(st)].filter(Boolean).join("  •  "), { align: AlignmentType.CENTER, after: 60 }),
      ...qs.flatMap((q, i) => [
        p([r(`${i + 1}. `, { bold: true }), ...(LABEL[q.type] ? [r(`${LABEL[q.type]}. `, { bold: true, italics: true })] : []), r(q.q), r(`  (${st.slots[i]?.points ?? 0} ball)`, { italics: true })], { before: i === 0 ? 120 : 0, after: 30, indent: { left: 300, hanging: 300 }, align: AlignmentType.JUSTIFIED }),
        ...(q.details || []).map((d) => p(`• ${d}`, { indent: { left: 600 }, after: 10, size: 24 })),
        ...(q.options || []).map((o, j) => p(`${"ABCDEF"[j]}) ${o}`, { indent: { left: 600 }, after: 10, size: 24 })),
      ]),
      ...(H.note ? [p(H.note, { italics: true, before: 80, after: 40, size: 24 })] : []),
      p(`Tuzuvchi: ${H.author || "__________"}`, { bold: true, before: 60, after: 20 }),
      p(`Kafedra mudiri: ${H.head || "__________"}`, { bold: true, after: H.protocol ? 20 : 0 }),
      ...(H.protocol ? [p(`Bayonnoma: ${H.protocol}`, { bold: true, after: 0 })] : []),
    ];
    return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [W], rows: [new TableRow({ cantSplit: true, children: [new TableCell({ width: { size: W, type: WidthType.DXA }, borders: { top: b, bottom: b, left: b, right: b }, margins: { top: 60, bottom: 60, left: 140, right: 140 }, children: kids })] })] });
  };
  const kids = [];
  st.tickets.forEach((t, i) => {
    kids.push(box(t));
    const last = i === st.tickets.length - 1;
    if (!last) kids.push((i + 1) % st.perPage === 0 ? new Paragraph({ children: [new PageBreak()] }) : p("", { after: 90 }));
  });
  if (withKey) {
    const rows = keyRows(st);
    if (rows.length) {
      kids.push(new Paragraph({ children: [new PageBreak()] }), p("Javoblar kaliti (o'qituvchi uchun)", { bold: true, align: AlignmentType.CENTER, after: 120 }));
      for (const [no, k, ans] of rows) kids.push(p([r(`${no}-bilet, ${k}-savol: `, { bold: true }), r(ans)], { after: 20, size: 24 }));
    }
  }
  const doc = new Document({
    creator: H.author || "O'qituvchi",
    title: `${H.title} — ${H.subject}`,
    styles: { default: { document: { run: { font: F, size: 26 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 567, bottom: 567, left: 567, right: 567 } } }, children: kids }],
  });
  return Packer.toBlob(doc);
}

function exportXlsx(st) {
  const fx = fxOf(st);
  downloadXlsx(slug(st.name || st.header.title), [
    { name: "Biletlar", rows: [["Bilet №", ...st.slots.map((s, i) => `${i + 1}-savol (${s.points} ball)`)], ...st.tickets.map((t) => [t.no, ...t.questions.map((q) => (q ? `${fx(qText(q))}${q.options ? `\n${q.options.map((o, j) => `${"ABCDEF"[j]}) ${fx(o)}`).join("\n")}` : ""} [${q.topic}-mavzu]` : ""))])], widths: [9, ...st.slots.map(() => 80)] },
    { name: "Javoblar kaliti", rows: [["Bilet №", "Savol", "Javob"], ...keyRows(st)], widths: [9, 9, 90] },
  ]);
}

function printTickets(st) {
  const w = window.open("", "_blank");
  if (!w) return toast("Chop etish oynasi bloklandi — brauzerda ruxsat bering", "error");
  const fx = fxOf(st);
  const e = (s) => esc(fx(s));
  const H = st.header;
  const body = st.tickets.map((t, n) => `<div class="t"><div class="c b">${e(H.university)}${H.dept ? " — " + e(H.dept) : ""}</div><div class="c b">${e(H.title)} № ${t.no}</div><div class="c m">${e([`Fan: ${H.subject}`, metaLine(st)].filter(Boolean).join(" • "))}</div><ol>${t.questions.filter(Boolean).map((q, k) => `<li>${LABEL[q.type] ? `<b><i>${e(LABEL[q.type])}.</i></b> ` : ""}${e(q.q)} <i>(${st.slots[k]?.points ?? 0} ball)</i>${(q.details || []).map((d) => `<div class="o">• ${e(d)}</div>`).join("")}${(q.options || []).map((o, j) => `<div class="o">${"ABCDEF"[j]}) ${e(o)}</div>`).join("")}</li>`).join("")}</ol>${H.note ? `<div class="n">${e(H.note)}</div>` : ""}<div class="s">Tuzuvchi: ${e(H.author || "__________")}</div><div class="s">Kafedra mudiri: ${e(H.head || "__________")}</div>${H.protocol ? `<div class="s">Bayonnoma: ${e(H.protocol)}</div>` : ""}</div>${(n + 1) % st.perPage === 0 ? '<div class="pb"></div>' : ""}`).join("");
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Biletlar</title><style>@page{size:A4;margin:10mm}body{font:13pt/1.25 "Times New Roman",serif;margin:0}.t{border:1px solid #000;padding:5px 9px;margin:0 0 6px;page-break-inside:avoid}.c{text-align:center}.b{font-weight:bold}.m{font-size:12pt}ol{margin:8pt 0;padding-left:20px}li{margin:3px 0}.o{font-size:12pt;margin-left:10px}.n{font-style:italic;font-size:12pt}.s{font-weight:bold}.pb{page-break-after:always}</style>${body}<script>onload=()=>setTimeout(()=>print(),300)<\/script>`);
  w.document.close();
}

/** Bankdan qo'lda tanlash oynasi. */
function pickFromBank(st, ti, si, onPick) {
  const slot = st.slots[si];
  const pool = poolFor(slot.type, slot.topics.length ? slot.topics : st.topics, st.excluded);
  const inTicket = new Set(st.tickets[ti].questions.filter(Boolean).map((x) => x.id));
  const used = new Map();
  for (const t of st.tickets) for (const x of t.questions) if (x) used.set(x.id, (used.get(x.id) || 0) + 1);
  const f = { topic: 0, q: "" };
  const list = h("div", { class: "stack tb-pick-list" });
  let close;
  const draw = () => {
    const q = f.q.trim().toLowerCase();
    const xs = pool.filter((x) => (!f.topic || x.topic === f.topic) && (!q || x.q.toLowerCase().includes(q)));
    list.replaceChildren(...(xs.length ? xs.slice(0, 200).map((x) => h("button", { type: "button", class: `card tb-pick ${inTicket.has(x.id) ? "tb-pick-in" : ""}`, disabled: inTicket.has(x.id), onclick: () => (close(), onPick(x)) },
      h("div", { class: "row wrap bank-meta" }, h("span", { class: "chip chip-soft" }, `${x.topic}-mavzu`), LABEL[x.type] ? h("span", { class: "chip chip-soft" }, LABEL[x.type]) : null, used.get(x.id) ? h("span", { class: "chip chip-soft" }, `${used.get(x.id)} ta biletda`) : h("span", { class: "chip" }, "ishlatilmagan"), inTicket.has(x.id) ? h("span", { class: "chip chip-soft" }, "shu biletda bor") : null),
      h("span", { class: "tb-pick-q" }, x.q))) : [h("p", { class: "muted" }, "Hech narsa topilmadi.")]));
  };
  draw();
  const topicNums = [...new Set(pool.map((x) => x.topic))].sort((a, b) => a - b);
  close = modal(`${typeOf(slot.type).icon} ${ti + 1}-bilet, ${si + 1}-savol: bankdan tanlash`, h("div", { class: "stack" },
    h("div", { class: "row wrap" },
      h("label", { class: "field" }, h("span", {}, "Mavzu"), h("select", { onchange: (e) => ((f.topic = Number(e.target.value)), draw()) }, h("option", { value: "0" }, "O'rindagi barcha mavzular"), topicNums.map((n) => h("option", { value: String(n) }, `${n}-mavzu`)))),
      h("label", { class: "field grow" }, h("span", {}, "Qidirish"), h("input", { type: "search", oninput: (e) => ((f.q = e.target.value), draw()) }))),
    list), { wide: true });
}

export async function ticketBuilderView(el) {
  const me = await api.get("me").catch(() => null);
  if (me?.role !== "teacher") return mount(el, emptyState("🔒", "Bu bo'lim faqat o'qituvchi uchun"));
  const students = (await api.get("admin/students").catch(() => [])).filter((u) => u.role === "student").sort((a, b) => (a.group || "").localeCompare(b.group || "") || a.name.localeCompare(b.name));
  const groups = [...new Set(students.map((u) => u.group).filter(Boolean))].sort();

  let st = normalize(readLocal());
  // Hisobdagi (boshqa qurilmada saqlangan) holat yangiroq bo'lsa — o'sha olinadi
  const remote = await api.get("admin/ticket-draft").catch(() => null);
  if (remote?.data && (remote.savedAt || "") > (st.savedAt || "")) {
    st = normalize({ ...remote.data, savedAt: remote.savedAt });
    toast("Hisobingizda saqlangan bilet shabloni yuklandi");
  }
  const out = { pages: 2, date: "", group: "", key: true };
  let cloudTimer = null;
  const save = () => {
    st.savedAt = new Date().toISOString();
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(st));
    } catch {}
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(() => api.put("admin/ticket-draft", { data: st }).catch(() => {}), 2500);
  };
  const cfg = () => ({ topics: st.topics, slots: st.slots, distinct: st.distinct, noRepeat: st.noRepeat, excluded: st.excluded, seed: st.seed });

  const headerCard = h("div", { class: "card stack" });
  const settings = h("div", { class: "card stack" });
  const ticketsBox = h("div", { class: "stack" });
  const statsLine = h("p", { class: "muted small" });
  const setsBox = h("div", { class: "stack" });
  const bankBox = h("div", { class: "stack" });

  const regenerate = (newSeed = false) => {
    if (!st.topics.length && st.slots.some((s) => !s.topics.length)) return toast("Kamida bitta mavzu tanlang", "error");
    if (newSeed) st.seed = Math.random().toString(36).slice(2, 8);
    const n = Math.min(MAX_TICKETS, st.count || autoCount(cfg()) || 1);
    st.tickets = generateTickets(cfg(), n);
    save();
    drawTickets();
    toast(`${st.tickets.length} ta bilet tuzildi`);
  };

  const field = (label, key, ph = "") => h("label", { class: "field" }, h("span", {}, label), h("input", { value: st.header[key] ?? "", placeholder: ph, oninput: (e) => ((st.header[key] = e.target.value), save()) }));
  const drawHeader = () => mount(headerCard,
    h("h3", {}, "1. Bilet shabloni — sarlavha"),
    h("div", { class: "tb-grid" },
      field("Universitet / tashkilot", "university"), field("Kafedra", "dept"), field("Fan nomi", "subject"), field("Ta'lim yo'nalishi", "direction", "Masalan: 60410100 — Turizm"),
      field("Semestr", "semester"), field("O'quv yili", "year"), field("Bilet sarlavhasi", "title"), field("Bayonnoma (kafedra yig'ilishi)", "protocol", "Masalan: 5-sonli, 12.12.2026"),
      field("Tuzuvchi o'qituvchi", "author"), field("Kafedra mudiri", "head"), field("Izoh (bilet pastida)", "note")),
    h("div", { class: "row wrap" },
      h("label", { class: "field grow" }, h("span", {}, "To'plam nomi (saqlash uchun)"), h("input", { value: st.name, placeholder: "Masalan: 2026-yil qishki yakuniy nazorat, TUR-21", oninput: (e) => ((st.name = e.target.value), save()) })),
      h("label", { class: "field" }, h("span", {}, "Nazorat turi"), h("select", { onchange: (e) => {
        st.kind = e.target.value;
        st.header.title = `${st.kind.toUpperCase()} BILETI`;
        save();
        drawHeader();
      } }, ["Yakuniy nazorat", "Oraliq nazorat", "Joriy nazorat"].map((k) => h("option", { value: k, selected: k === st.kind }, k))))));

  const topicChips = (selected, onToggle) => h("div", { class: "chips" }, TOPICS.map((t) => h("button", { type: "button", class: `chip ${selected.includes(t.num) ? "chip-active" : "chip-soft"}`, title: t.title, onclick: () => onToggle(t.num) }, String(t.num))));
  const toggle = (arr, n) => (arr.includes(n) ? arr.filter((x) => x !== n) : [...arr, n].sort((a, b) => a - b));

  const drawSettings = () => {
    const auto = autoCount(cfg());
    const pts = totalPoints(st);
    const quick = (label, nums) => h("button", { type: "button", class: "btn ghost small", onclick: () => ((st.topics = nums), save(), drawSettings()) }, label);
    mount(settings,
      h("h3", {}, "2. Mavzular va bilet tarkibi"),
      h("div", { class: "stack" },
        h("b", {}, `Umumiy mavzular (${st.topics.length} ta)`),
        topicChips(st.topics, (n) => ((st.topics = toggle(st.topics, n)), save(), drawSettings())),
        h("div", { class: "row wrap" }, quick("1–9", range(1, 9)), quick("1–14", range(1, 14)), quick("10–18", range(10, 18)), quick("Hammasi", range(1, 18)), quick("Tozalash", []))),
      h("p", { class: "muted small" }, "Har bir o'rin — biletdagi bitta topshiriq. O'ringa alohida mavzu biriktirsangiz, savol faqat shu mavzulardan tushadi; biriktirmasangiz — umumiy mavzulardan. Masala har biletga boshqa raqamli variantda tushadi."),
      ...st.slots.map((s, i) => {
        const pool = poolFor(s.type, s.topics.length ? s.topics : st.topics, st.excluded).length;
        return h("div", { class: "card stack tb-slot-card" },
          h("div", { class: "row wrap tb-slot" },
            h("b", { class: "bank-num" }, `${i + 1}-o'rin`),
            h("select", { onchange: (e) => ((s.type = e.target.value), save(), drawSettings()) }, SLOT_TYPES.map((t) => h("option", { value: t.key, selected: t.key === s.type }, `${t.icon} ${t.label}`))),
            h("label", { class: "row small" }, "Ball ", h("input", { type: "number", min: 0, max: 100, value: s.points, style: "width:5em", oninput: (e) => ((s.points = Math.max(0, Number(e.target.value) || 0)), save(), (ptsLine.textContent = ptsText())) })),
            h("span", { class: "muted small grow" }, `${pool} ta savol mavjud`),
            h("button", { type: "button", class: "btn ghost small", disabled: st.slots.length <= 1, onclick: () => (st.slots.splice(i, 1), save(), drawSettings()) }, "✕")),
          h("div", { class: "small muted" }, s.topics.length ? `Faqat ${s.topics.length} ta tanlangan mavzudan:` : "Umumiy mavzulardan (o'ringa alohida mavzu biriktirish uchun bosing):"),
          topicChips(s.topics, (n) => ((s.topics = toggle(s.topics, n)), save(), drawSettings())));
      }),
      h("div", { class: "row wrap" },
        h("button", { type: "button", class: "btn ghost small", disabled: st.slots.length >= MAX_SLOTS, onclick: () => (st.slots.push(SLOT()), save(), drawSettings()) }, "+ Savol o'rni"),
        h("button", { type: "button", class: "btn ghost small", disabled: st.slots.length >= MAX_SLOTS, onclick: () => (st.slots.push(SLOT("any")), save(), drawSettings()) }, "+ Masala/keys o'rni"),
        h("button", { type: "button", class: "btn ghost small", title: "Umumiy mavzular o'rinlar orasida teng bo'linadi: 1-o'rin — birinchi qism, 2-o'rin — ikkinchi qism…", onclick: () => {
          const ts = st.topics.length ? st.topics : range(1, 18);
          const k = st.slots.length;
          st.slots.forEach((s, i) => (s.topics = ts.slice(Math.floor((i * ts.length) / k), Math.floor(((i + 1) * ts.length) / k))));
          save();
          drawSettings();
        } }, "Mavzular bo'yicha taqsimlash"),
        h("button", { type: "button", class: "btn ghost small", onclick: () => (st.slots.forEach((s) => (s.topics = [])), save(), drawSettings()) }, "Hammasi — umumiy mavzulardan")),
      (ptsLine.textContent = ptsText(), ptsLine),
      h("h3", {}, "3. Generatsiya sozlamalari"),
      h("div", { class: "row wrap" },
        h("label", { class: "field" }, h("span", {}, "Biletlar soni"), h("input", { type: "number", min: 1, max: MAX_TICKETS, value: st.count || "", placeholder: `avto: ${auto}`, style: "width:9em", oninput: (e) => ((st.count = Math.max(0, Math.min(MAX_TICKETS, Number(e.target.value) || 0))), save()) })),
        h("label", { class: "field" }, h("span", {}, "Bir varaqda biletlar (Word, chop etish)"), h("select", { onchange: (e) => ((st.perPage = Number(e.target.value)), save()) }, [[1, "1 ta"], [2, "2 ta (tavsiya)"], [3, "3 ta"], [4, "4 ta"], [5, "5 ta"], [6, "6 ta"], [8, "8 ta"]].map(([v, l]) => h("option", { value: String(v), selected: st.perPage === v }, l))))),
      h("label", { class: "row" }, h("input", { type: "checkbox", checked: st.distinct, onchange: (e) => ((st.distinct = e.target.checked), save()) }), "Bir biletdagi savollar turli mavzulardan bo'lsin (imkon bo'lsa)"),
      h("label", { class: "row" }, h("input", { type: "checkbox", checked: st.noRepeat, onchange: (e) => ((st.noRepeat = e.target.checked), save()) }), "Savollar biletlar o'rtasida takrorlanmasin (bank yetguncha)"),
      h("label", { class: "row" }, h("input", { type: "checkbox", checked: st.newAlpha, onchange: (e) => ((st.newAlpha = e.target.checked), save()) }), "Yangi o'zbek alifbosi (oʻ, gʻ, tutuq belgisi ʼ) bilan chiqarish"),
      h("p", { class: "muted small" }, auto ? `Biletlar soni bo'sh qoldirilsa — ${auto} ta: shuncha biletda birorta savol takrorlanmaydi.` : "⚠️ Ba'zi o'rinlar uchun savol yetarli emas — mavzu qo'shing yoki turini o'zgartiring."),
      h("div", { class: "row wrap" },
        h("button", { class: "btn lg", onclick: () => regenerate(false) }, st.tickets.length ? "🎲 Qayta generatsiya" : "🎲 Generatsiya"),
        st.tickets.length ? h("button", { class: "btn ghost", onclick: () => regenerate(true) }, "🔀 Boshqacha aralashtirish") : null,
        h("button", { class: "btn ghost", onclick: async () => {
          if (!(await confirmDialog("Shablon va biletlar standart holatga qaytarilsinmi? Saqlanmagan o'zgarishlar yo'qoladi."))) return;
          st = defaults();
          save();
          drawAll();
        } }, "↺ Standart holat")));
  };
  const ptsText = () => `Ballar yig'indisi: ${totalPoints(st)}${totalPoints(st) === 50 ? " ✓" : " (yakuniy nazorat odatda 50 ball)"}`;
  const ptsLine = h("p", { class: "muted small" });

  const drawTickets = () => {
    if (!st.tickets.length) {
      statsLine.textContent = "";
      return mount(ticketsBox, h("p", { class: "muted" }, "Shablon va o'rinlarni sozlab, «Generatsiya» tugmasini bosing."));
    }
    const s = ticketStats(st.tickets);
    statsLine.textContent = `${st.tickets.length} ta bilet · ${s.unique} ta turli savol · ${s.repeated ? `${s.repeated} ta savol bir necha biletda takrorlangan` : "savollar takrorlanmaydi"}${s.sameTopic ? ` · ⚠️ ${s.sameTopic} ta biletda mavzu takrorlangan` : ""}${s.empty ? ` · ⚠️ ${s.empty} ta o'rin bo'sh (savol yetmadi)` : ""}`;
    const fx = fxOf(st);
    mount(ticketsBox, st.tickets.map((t, ti) => h("article", { class: "card stack tb-ticket" },
      h("b", { class: "bank-num" }, `Bilet № ${t.no}`),
      ...t.questions.map((q, si) => h("div", { class: "tb-q" },
        h("div", { class: "row wrap bank-meta" },
          h("span", { class: "chip" }, `${si + 1}. ${typeOf(st.slots[si]?.type).icon} ${q && LABEL[q.type] ? LABEL[q.type] : typeOf(st.slots[si]?.type).label} · ${st.slots[si]?.points ?? 0} ball`),
          q ? h("span", { class: "chip chip-soft" }, `${q.topic}-mavzu${q.variant ? ` · variant ${q.variant}` : ""}`) : null,
          h("button", { type: "button", class: "btn ghost small", title: "Shu o'rindagi boshqa savolga almashtirish", onclick: () => {
            st.tickets = replaceQuestion(st.tickets, ti, si, cfg(), Math.random().toString(36).slice(2, 7));
            save();
            drawTickets();
          } }, "🔄 Almashtirish"),
          h("button", { type: "button", class: "btn ghost small", onclick: () => pickFromBank(st, ti, si, (x) => {
            st.tickets = setQuestion(st.tickets, ti, si, x, cfg(), Math.random().toString(36).slice(2, 7));
            save();
            drawTickets();
          }) }, "✏️ Bankdan tanlash")),
        q ? h("p", { class: "bank-q" }, fx(q.q)) : h("p", { class: "muted" }, "— savol yetmadi: «Bankdan tanlash» yoki mavzu qo'shing —"),
        q?.details?.length ? h("ul", { class: "bank-details" }, q.details.map((d) => h("li", {}, fx(d)))) : null,
        q?.options ? h("ol", { class: "bank-options", type: "A" }, q.options.map((o, j) => h("li", { class: j === q.correct ? "bank-correct" : "" }, fx(o)))) : null,
        q?.answer ? h("div", { class: "bank-answer" }, h("b", {}, "Javob: "), q.answer) : null)))));
  };

  const drawSets = async () => {
    const sets = await api.get("admin/ticket-sets").catch(() => []);
    mount(setsBox, sets.length ? sets.map((x) => h("div", { class: "row wrap tb-set" },
      h("div", { class: "grow" }, h("b", {}, x.name), h("div", { class: "muted small" }, `${x.kind} · ${x.count} ta bilet · ${new Date(x.updatedAt).toLocaleString("uz-UZ")}${x.id === st.id ? " · hozir ochiq" : ""}`)),
      h("button", { class: "btn ghost small", onclick: async () => {
        const full = await api.get(`admin/ticket-sets/${x.id}`);
        st = normalize({ ...st, id: full.id, name: full.name, kind: full.kind, topics: full.topics, slots: full.slots, distinct: full.distinct, seed: full.seed || "1", count: full.tickets.length, tickets: full.tickets, header: full.header || st.header, excluded: full.excluded || [], ...(full.options || {}) });
        save();
        drawAll();
        toast(`«${full.name}» ochildi`);
      } }, "Ochish"),
      h("button", { class: "btn ghost small", onclick: async () => {
        if (!(await confirmDialog(`«${x.name}» to'plami o'chirilsinmi?`))) return;
        await api.del(`admin/ticket-sets/${x.id}`);
        if (st.id === x.id) (st.id = null), save();
        drawSets();
      } }, "O'chirish"))) : h("p", { class: "muted small" }, "Hali saqlangan to'plam yo'q."));
  };
  const saveSet = async (asNew) => {
    if (!st.tickets.length) throw new Error("Avval biletlarni tuzing");
    if (!st.name.trim()) st.name = `${st.kind} — ${new Date().toLocaleDateString("uz-UZ")}`;
    if (asNew || !st.id) st.id = newId();
    await api.put(`admin/ticket-sets/${st.id}`, { ...st, options: { perPage: st.perPage, noRepeat: st.noRepeat, newAlpha: st.newAlpha } });
    save();
    drawHeader();
    drawSets();
    toast("To'plam saqlandi", "success");
  };

  const drawBank = (filter = "") => {
    const ex = new Set(st.excluded);
    const all = bankFor(st.slots.map((s) => s.type));
    const fl = filter.toLowerCase();
    const rows = all.filter((x) => !fl || x.q.toLowerCase().includes(fl) || String(x.topic) === fl);
    mount(bankBox,
      h("p", { class: "muted small" }, `Bilet o'rinlaridagi turlar bo'yicha ${all.length} ta savol; chiqarib tashlangan: ${st.excluded.length} ta. ${rows.length > 300 ? "Birinchi 300 tasi ko'rsatilmoqda — qidiruvdan foydalaning." : ""}`),
      h("div", { class: "stack tb-bank" }, rows.slice(0, 300).map((x) => h("label", { class: "row tb-bank-q" },
        h("input", { type: "checkbox", checked: !ex.has(x.id), onchange: (e) => {
          st.excluded = e.target.checked ? st.excluded.filter((k) => k !== x.id) : [...st.excluded, x.id];
          save();
          drawSettings();
        } }),
        h("span", {}, h("b", {}, `${x.topic}-mavzu${LABEL[x.type] ? ` · ${LABEL[x.type]}` : ""}: `), x.q)))));
  };
  const bankDetails = h("details", { class: "card", ontoggle: (e) => e.target.open && drawBank() },
    h("summary", {}, h("b", {}, "Bankdan savollarni chiqarib tashlash (ixtiyoriy)")),
    h("p", { class: "muted small" }, "Belgisi olib tashlangan savol biletlarga tushmaydi."),
    h("div", { class: "row wrap" },
      h("input", { type: "search", class: "grow", placeholder: "Qidirish (matn yoki mavzu raqami)…", oninput: (e) => drawBank(e.target.value.trim()) }),
      h("button", { class: "btn ghost small", onclick: () => ((st.excluded = []), save(), drawBank(), drawSettings()) }, "Hammasini qaytarish")),
    bankBox);

  const busy = async (btn, fn) => {
    btn.disabled = true;
    const lbl = btn.textContent;
    btn.textContent = "⏳ Tayyorlanmoqda…";
    try {
      await fn();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = lbl;
    }
  };
  const need = () => {
    if (!st.tickets.length) throw new Error("Avval biletlarni tuzing");
    return st.tickets;
  };
  // PDF uchun: yangi alifbo va ballar savol matniga qo'shiladi
  const pdfTickets = () => {
    const fx = fxOf(st);
    return need().map((t) => ({ ...t, questions: t.questions.map((q, i) => (q ? { ...q, q: `${fx(qText(q))} (${st.slots[i]?.points ?? 0} ball)`, details: q.details?.map(fx), options: q.options?.map(fx) } : null)) }));
  };
  const pdfHeader = () => {
    const fx = fxOf(st);
    return { university: fx(st.header.university), dept: fx(st.header.dept), subject: fx(st.header.subject), title: fx(st.header.title), meta: fx(metaLine(st)), author: fx(st.header.author) };
  };
  const namesArea = h("textarea", { rows: 6, placeholder: "Har qatorda bitta talaba: F.I.Sh. ; guruh (guruh ixtiyoriy)" });
  const fillNames = () => (namesArea.value = students.filter((u) => !out.group || u.group === out.group).map((u) => `${u.name}${u.group ? ` ; ${u.group}` : ""}`).join("\n"));
  fillNames();
  const readNames = () => namesArea.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, group = ""] = l.split(";").map((x) => x.trim());
    return { name, group };
  });

  const outputCard = h("div", { class: "card stack" },
    h("h3", {}, "4. Yuklab olish va chop etish"),
    h("label", { class: "row" }, h("input", { type: "checkbox", checked: out.key, onchange: (e) => (out.key = e.target.checked) }), "Word faylga javoblar kalitini qo'shish (test va masalalar — o'qituvchi uchun)"),
    h("div", { class: "row wrap" },
      h("button", { class: "btn", onclick: (e) => busy(e.currentTarget, async () => (need(), downloadBlob(await buildDocx(st, out.key), `${slug(st.name || st.header.title)}.docx`))) }, "📄 Word (.docx)"),
      h("button", { class: "btn ghost", onclick: (e) => busy(e.currentTarget, async () => (need(), exportXlsx(st))) }, "📊 Excel"),
      h("button", { class: "btn ghost", onclick: (e) => busy(e.currentTarget, async () => (need(), printTickets(st))) }, "🖨 Chop etish")),
    h("hr"),
    h("b", {}, "📝 Yozma ish varaqlari (PDF): bilet savollari va yozish uchun chiziqlar"),
    h("div", { class: "row wrap" },
      h("label", { class: "field" }, h("span", {}, "Har bilet / talabaga"), h("select", { onchange: (e) => (out.pages = Number(e.target.value)) }, [[2, "2 bet (old va orqa)"], [1, "1 bet"], [3, "3 bet"]].map(([v, t]) => h("option", { value: String(v) }, t)))),
      h("label", { class: "field" }, h("span", {}, "Sana (ixtiyoriy)"), h("input", { placeholder: "kk.oo.yyyy", oninput: (e) => (out.date = e.target.value.trim()) }))),
    h("div", {}, h("button", { class: "btn ghost", onclick: (e) => busy(e.currentTarget, () => downloadTicketsPdf({ tickets: pdfTickets(), header: pdfHeader(), pages: out.pages, kind: st.kind, date: out.date, fileName: `${slug(st.name || st.header.title)}.pdf` })) }, "⬇ PDF: biletlar (ism uchun bo'sh joy bilan)")),
    h("p", { class: "muted small" }, "Talabalar ismi yozilgan varaqlar: har talabaga alohida A4 varaq, biletlar ro'yxat tartibida navbat bilan beriladi."),
    h("label", { class: "field" }, h("span", {}, "Guruh"), h("select", { onchange: (e) => ((out.group = e.target.value), fillNames()) }, h("option", { value: "" }, `Barcha talabalar (${students.length})`), groups.map((g) => h("option", { value: g }, `${g} (${students.filter((u) => u.group === g).length})`)))),
    h("label", { class: "field" }, h("span", {}, "Talabalar ro'yxati (tahrirlash mumkin)"), namesArea),
    h("div", {}, h("button", { class: "btn ghost", onclick: (e) => busy(e.currentTarget, () => {
      const list = readNames();
      if (!list.length) throw new Error("Talabalar ro'yxati bo'sh");
      return downloadExamSheets({ students: list, tickets: pdfTickets(), header: pdfHeader(), pages: out.pages, kind: st.kind, date: out.date, fileName: `${slug(st.name || st.header.title)}-varaqlar.pdf` });
    }) }, "⬇ PDF: talabalar varaqlari")));

  const drawAll = () => {
    drawHeader();
    drawSettings();
    drawTickets();
    drawSets();
  };
  drawAll();
  mount(el,
    h("div", { class: "alert alert-info" }, "Bilet konstruktori: shablonni (sarlavha), bilet o'rinlari (tur, mavzu, ball) va generatsiya sozlamalarini tanlang, so'ng «Generatsiya»ni bosing. Savollar «Savollar banki»dan, masalalar amaliy mashg'ulotlardan (har biletga boshqa raqamlar bilan) olinadi. Har bir savolni almashtirish yoki bankdan o'zingiz tanlashingiz mumkin. Ish hisobingizda avtomatik saqlanadi — boshqa qurilmada ham ochiladi."),
    headerCard,
    settings,
    bankDetails,
    outputCard,
    h("div", { class: "card stack" },
      h("h3", {}, "💾 Saqlangan to'plamlar"),
      h("div", { class: "row wrap" },
        h("button", { class: "btn", onclick: (e) => busy(e.currentTarget, () => saveSet(false)) }, "💾 Saqlash"),
        h("button", { class: "btn ghost", onclick: (e) => busy(e.currentTarget, () => saveSet(true)) }, "Yangi to'plam sifatida saqlash")),
      setsBox),
    h("h3", {}, "🎫 Biletlar"),
    statsLine,
    ticketsBox);
}
