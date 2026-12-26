// O'qituvchi paneli → «🎫 Bilet konstruktori»: mavzular, biletdagi savollar soni va turi, biletlar sonini tanlab
// bilet to'plami tuzish; har bir savolni almashtirish yoki bankdan qo'lda tanlash; to'plamni serverda saqlash;
// PDF (ism uchun bo'sh joy bilan yoki talabalar ismi bilan) va Word ko'rinishida chiqarish.
import { h, mount, toast, modal, confirmDialog, downloadFile, emptyState } from "./ui.js";
import { api } from "./api.js";
import { TOPICS, COURSE } from "../data/topics.js";
import { SLOT_TYPES, MAX_SLOTS, MAX_TICKETS, poolFor, autoCount, generateTickets, replaceQuestion, ticketStats } from "../data/ticket-builder.js";
import { downloadExamSheets, downloadTicketsPdf } from "./exam-sheets.js";

const DRAFT_KEY = "tt.ticket-builder.draft";
const typeOf = (k) => SLOT_TYPES.find((t) => t.key === k) || { label: k, icon: "•" };
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const newId = () => `ts-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9ʻ'‘’ -]/gi, "").trim().replace(/[\s'‘’ʻ]+/g, "-").slice(0, 60) || "biletlar";

const readDraft = () => {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
  } catch {
    return null;
  }
};
const writeDraft = (s) => {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(s));
  } catch {}
};

function exportWord(st) {
  const one = (t) => `<div style="page-break-after:always">
<p style="text-align:center;margin:0"><b>O'zbekiston Milliy universitetining Jizzax filiali</b><br>«Iqtisodiyot va turizm» kafedrasi</p>
<p style="text-align:center;margin:8pt 0 0">«${esc(COURSE.title)}» fanidan<br>${esc(st.kind.toLowerCase())}</p>
<h2 style="text-align:center;margin:14pt 0">${t.no}-BILET</h2>
${t.questions.filter(Boolean).map((q, i) => `<p style="text-align:justify"><b>${i + 1}.</b> ${esc(q.q)} <span style="color:#666">(${q.topic}-mavzu)</span></p>${(q.details || []).map((d) => `<p style="margin:0 0 0 18pt">• ${esc(d)}</p>`).join("")}${(q.options || []).map((o, j) => `<p style="margin:0 0 0 18pt">${"ABCDEF"[j]}) ${esc(o)}</p>`).join("")}`).join("")}
<p style="margin-top:28pt">Kafedra mudiri: ____________________</p>
<p>Fan o'qituvchisi: ____________________ ${esc(COURSE.teacher)}</p></div>`;
  // Test savollari bo'lsa — oxirida o'qituvchi uchun javoblar kaliti
  const keyRows = st.tickets.flatMap((t) => t.questions.map((q, i) => (q?.options && Number.isInteger(q.correct) ? `<tr><td>${t.no}-bilet</td><td>${i + 1}-savol</td><td><b>${"ABCDEF"[q.correct]}</b></td></tr>` : ""))).join("");
  const key = keyRows ? `<h2 style="text-align:center">Test savollari javoblar kaliti (o'qituvchi uchun)</h2><table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;margin:auto">${keyRows}</table>` : "";
  const html = `<html><head><meta charset="utf-8"><style>body{font-family:'Times New Roman',serif;font-size:14pt}p{margin:8pt 0}</style></head><body>${st.tickets.map(one).join("\n")}${key}</body></html>`;
  downloadFile(`${slug(st.name || st.kind)}.doc`, "\ufeff" + html, "application/msword;charset=utf-8");
}

/** Bankdan qo'lda tanlash oynasi (shu turdagi savollar, mavzu bo'yicha filtr). */
function pickFromBank(st, ti, si, onPick) {
  const type = st.slots[si];
  const pool = poolFor(type, st.topics);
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
      h("div", { class: "row wrap bank-meta" }, h("span", { class: "chip chip-soft" }, `${x.topic}-mavzu`), used.get(x.id) ? h("span", { class: "chip chip-soft" }, `${used.get(x.id)} ta biletda`) : h("span", { class: "chip" }, "ishlatilmagan"), inTicket.has(x.id) ? h("span", { class: "chip chip-soft" }, "shu biletda bor") : null),
      h("span", { class: "tb-pick-q" }, x.q))) : [h("p", { class: "muted" }, "Hech narsa topilmadi.")]));
  };
  draw();
  close = modal(`${typeOf(type).icon} ${ti + 1}-bilet, ${si + 1}-savol: bankdan tanlash`, h("div", { class: "stack" },
    h("div", { class: "row wrap" },
      h("label", { class: "field" }, h("span", {}, "Mavzu"), h("select", { onchange: (e) => ((f.topic = Number(e.target.value)), draw()) }, h("option", { value: "0" }, "Tanlangan barcha mavzular"), st.topics.map((n) => h("option", { value: String(n) }, `${n}-mavzu`)))),
      h("label", { class: "field grow" }, h("span", {}, "Qidirish"), h("input", { type: "search", oninput: (e) => ((f.q = e.target.value), draw()) }))),
    list), { wide: true });
}

export async function ticketBuilderView(el) {
  // Rol server orqali tekshiriladi
  const me = await api.get("me").catch(() => null);
  if (me?.role !== "teacher") return mount(el, emptyState("🔒", "Bu bo'lim faqat o'qituvchi uchun"));
  const students = (await api.get("admin/students").catch(() => [])).filter((u) => u.role === "student").sort((a, b) => (a.group || "").localeCompare(b.group || "") || a.name.localeCompare(b.name));
  const groups = [...new Set(students.map((u) => u.group).filter(Boolean))].sort();

  const draft = readDraft();
  const st = draft?.tickets ? draft : { id: null, name: "", kind: "Oraliq nazorat", topics: range(1, 14), slots: ["nazorat", "nazorat", "nazorat"], count: 0, distinct: true, seed: "1", tickets: [] };
  const out = { pages: 2, date: "", group: "" };
  const save = () => writeDraft(st);

  const settings = h("div", { class: "card stack" });
  const ticketsBox = h("div", { class: "stack" });
  const statsLine = h("p", { class: "muted small" });
  const setsBox = h("div", { class: "stack" });

  const regenerate = (newSeed = false) => {
    if (!st.topics.length) return toast("Kamida bitta mavzu tanlang", "error");
    if (!st.slots.length) return toast("Kamida bitta savol qo'shing", "error");
    if (newSeed) st.seed = Math.random().toString(36).slice(2, 8);
    const n = st.count || autoCount(st.slots, st.topics) || 1;
    st.tickets = generateTickets({ topics: st.topics, slots: st.slots, count: Math.min(MAX_TICKETS, n), distinct: st.distinct, seed: st.seed });
    save();
    drawTickets();
  };

  const drawSettings = () => {
    const auto = autoCount(st.slots, st.topics);
    const pools = SLOT_TYPES.map((t) => [t, poolFor(t.key, st.topics).length]);
    const topicChip = (t) => h("button", { type: "button", class: `chip ${st.topics.includes(t.num) ? "chip-active" : ""}`, title: t.title, onclick: () => {
      st.topics = st.topics.includes(t.num) ? st.topics.filter((n) => n !== t.num) : [...st.topics, t.num].sort((a, b) => a - b);
      save();
      drawSettings();
    } }, String(t.num));
    const quick = (label, nums) => h("button", { type: "button", class: "btn ghost small", onclick: () => ((st.topics = nums), save(), drawSettings()) }, label);
    mount(settings,
      h("h3", {}, "⚙️ Sozlamalar"),
      h("div", { class: "row wrap" },
        h("label", { class: "field grow" }, h("span", {}, "To'plam nomi"), h("input", { value: st.name, placeholder: "Masalan: 2026-yil kuzgi oraliq nazorat, TUR-21", oninput: (e) => ((st.name = e.target.value), save()) })),
        h("label", { class: "field" }, h("span", {}, "Nazorat turi"), h("select", { onchange: (e) => ((st.kind = e.target.value), save()) }, ["Oraliq nazorat", "Yakuniy nazorat", "Joriy nazorat"].map((k) => h("option", { value: k, selected: k === st.kind }, k))))),
      h("div", { class: "stack" },
        h("b", {}, `Mavzular (${st.topics.length} ta tanlangan)`),
        h("div", { class: "chips" }, TOPICS.map(topicChip)),
        h("div", { class: "row wrap" }, quick("1–9", range(1, 9)), quick("1–14", range(1, 14)), quick("10–18", range(10, 18)), quick("Hammasi", range(1, 18)), quick("Tozalash", []))),
      h("div", { class: "stack" },
        h("b", {}, `Har biletdagi savollar (${st.slots.length} ta)`),
        ...st.slots.map((type, i) => h("div", { class: "row wrap tb-slot" },
          h("span", { class: "bank-num" }, `${i + 1}.`),
          h("select", { onchange: (e) => ((st.slots[i] = e.target.value), save(), drawSettings()) }, SLOT_TYPES.map((t) => h("option", { value: t.key, selected: t.key === type }, `${t.icon} ${t.label}`))),
          h("button", { type: "button", class: "btn ghost small", disabled: st.slots.length <= 1, onclick: () => ((st.slots.splice(i, 1)), save(), drawSettings()) }, "✕ olib tashlash"))),
        h("div", {}, h("button", { type: "button", class: "btn ghost small", disabled: st.slots.length >= MAX_SLOTS, onclick: () => (st.slots.push("nazorat"), save(), drawSettings()) }, "+ Savol qo'shish"))),
      h("p", { class: "muted small" }, "Tanlangan mavzulardagi savollar: ", pools.map(([t, n], i) => [i ? " · " : "", `${t.icon} ${t.label.split(" (")[0].toLowerCase()} — ${n}`])),
      h("div", { class: "row wrap" },
        h("label", { class: "field" }, h("span", {}, "Biletlar soni"), h("input", { type: "number", min: 1, max: MAX_TICKETS, value: st.count || "", placeholder: `avto: ${auto}`, style: "width:9em", oninput: (e) => ((st.count = Math.max(0, Math.min(MAX_TICKETS, Number(e.target.value) || 0))), save()) })),
        h("label", { class: "row" }, h("input", { type: "checkbox", checked: st.distinct, onchange: (e) => ((st.distinct = e.target.checked), save()) }), "Bir biletdagi savollar har xil mavzudan")),
      h("p", { class: "muted small" }, auto
        ? `Bo'sh qoldirilsa — ${auto} ta bilet: shuncha biletda birorta savol takrorlanmaydi. Ko'proq bilet so'ralsa, savollar teng takrorlanadi.`
        : "⚠️ Tanlangan mavzularda bu turdagi savollar yetarli emas — mavzu qo'shing yoki savol turini o'zgartiring."),
      h("div", { class: "row wrap" },
        h("button", { class: "btn", onclick: () => regenerate(false) }, st.tickets.length ? "🎲 Biletlarni qayta tuzish" : "🎲 Biletlarni tuzish"),
        st.tickets.length ? h("button", { class: "btn ghost", onclick: () => regenerate(true) }, "🔀 Boshqacha aralashtirish") : null,
        st.tickets.length ? h("button", { class: "btn ghost", onclick: async () => {
          if (!(await confirmDialog("Yangi to'plam boshlansinmi? Saqlanmagan o'zgarishlar yo'qoladi."))) return;
          Object.assign(st, { id: null, name: "", seed: "1", tickets: [], count: 0 });
          save();
          drawSettings();
          drawTickets();
        } }, "📄 Yangi to'plam") : null));
  };

  const drawTickets = () => {
    if (!st.tickets.length) {
      statsLine.textContent = "";
      return mount(ticketsBox, h("p", { class: "muted" }, "Sozlamalarni tanlab, «Biletlarni tuzish» tugmasini bosing."));
    }
    const s = ticketStats(st.tickets);
    statsLine.textContent = `${st.tickets.length} ta bilet · ${s.unique} ta turli savol · ${s.repeated ? `${s.repeated} ta savol bir necha biletda takrorlangan` : "savollar takrorlanmaydi"}${s.sameTopic ? ` · ⚠️ ${s.sameTopic} ta biletda mavzu takrorlangan` : ""}${s.empty ? ` · ⚠️ ${s.empty} ta o'rin bo'sh (savol yetmadi)` : ""}`;
    mount(ticketsBox, st.tickets.map((t, ti) => h("article", { class: "card stack tb-ticket" },
      h("b", { class: "bank-num" }, `${t.no}-bilet`),
      ...t.questions.map((q, si) => h("div", { class: "tb-q" },
        h("div", { class: "row wrap bank-meta" },
          h("span", { class: "chip" }, `${si + 1}. ${typeOf(st.slots[si]).icon} ${typeOf(st.slots[si]).label}`),
          q ? h("span", { class: "chip chip-soft" }, `${q.topic}-mavzu`) : null,
          h("button", { type: "button", class: "btn ghost small", title: "Shu turdagi boshqa savolga almashtirish", onclick: () => {
            st.tickets = replaceQuestion(st.tickets, ti, si, { topics: st.topics, slots: st.slots, distinct: st.distinct, seed: Math.random().toString(36).slice(2, 7) });
            save();
            drawTickets();
          } }, "🔄 Almashtirish"),
          h("button", { type: "button", class: "btn ghost small", title: "Bankdan o'zim tanlayman", onclick: () => pickFromBank(st, ti, si, (x) => {
            st.tickets = st.tickets.map((tk, i) => (i !== ti ? tk : { ...tk, questions: tk.questions.map((qq, j) => (j === si ? x : qq)) }));
            save();
            drawTickets();
          }) }, "✏️ Bankdan tanlash")),
        q ? h("p", { class: "bank-q" }, q.q) : h("p", { class: "muted" }, "— savol yetmadi: «Bankdan tanlash» yoki mavzu qo'shing —"),
        q?.details?.length ? h("ul", { class: "bank-details" }, q.details.map((d) => h("li", {}, d))) : null,
        q?.options ? h("ol", { class: "bank-options", type: "A" }, q.options.map((o) => h("li", {}, o))) : null)))));
  };

  const drawSets = async () => {
    const sets = await api.get("admin/ticket-sets").catch(() => []);
    mount(setsBox, sets.length ? sets.map((x) => h("div", { class: "row wrap tb-set" },
      h("div", { class: "grow" }, h("b", {}, x.name), h("div", { class: "muted small" }, `${x.kind} · ${x.count} ta bilet · ${(x.topics || []).length} ta mavzu · ${new Date(x.updatedAt).toLocaleString("uz-UZ")}${x.id === st.id ? " · hozir ochiq" : ""}`)),
      h("button", { class: "btn ghost small", onclick: async () => {
        const full = await api.get(`admin/ticket-sets/${x.id}`);
        Object.assign(st, { id: full.id, name: full.name, kind: full.kind, topics: full.topics, slots: full.slots, distinct: full.distinct, seed: full.seed || "1", count: full.tickets.length, tickets: full.tickets });
        save();
        drawSettings();
        drawTickets();
        drawSets();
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
    if (!st.tickets.length) return toast("Avval biletlarni tuzing", "error");
    if (!st.name.trim()) st.name = `${st.kind} — ${new Date().toLocaleDateString("uz-UZ")}`;
    if (asNew || !st.id) st.id = newId();
    await api.put(`admin/ticket-sets/${st.id}`, st);
    save();
    drawSettings();
    drawSets();
    toast("To'plam saqlandi", "success");
  };

  const busy = async (btn, fn) => {
    btn.disabled = true;
    try {
      await fn();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      btn.disabled = false;
    }
  };
  const namesArea = h("textarea", { rows: 7, placeholder: "Har qatorda bitta talaba: F.I.Sh. ; guruh (guruh ixtiyoriy)" });
  const fillNames = () => (namesArea.value = students.filter((u) => !out.group || u.group === out.group).map((u) => `${u.name}${u.group ? ` ; ${u.group}` : ""}`).join("\n"));
  fillNames();
  const readNames = () => namesArea.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, group = ""] = l.split(";").map((x) => x.trim());
    return { name, group };
  });
  const need = () => {
    if (!st.tickets.length) throw new Error("Avval biletlarni tuzing");
    return st.tickets;
  };

  const outputCard = h("div", { class: "card stack" },
    h("h3", {}, "🖨️ Chop etish"),
    h("div", { class: "row wrap" },
      h("label", { class: "field" }, h("span", {}, "Har bilet / talabaga"), h("select", { onchange: (e) => (out.pages = Number(e.target.value)) }, [[2, "2 bet (old va orqa)"], [1, "1 bet"], [3, "3 bet"]].map(([v, t]) => h("option", { value: String(v) }, t)))),
      h("label", { class: "field" }, h("span", {}, "Sana (ixtiyoriy)"), h("input", { placeholder: "kk.oo.yyyy", oninput: (e) => (out.date = e.target.value.trim()) }))),
    h("div", { class: "row wrap" },
      h("button", { class: "btn", onclick: (e) => busy(e.currentTarget, () => downloadTicketsPdf({ tickets: need(), pages: out.pages, kind: st.kind, date: out.date, fileName: `${slug(st.name || st.kind)}.pdf` })) }, "⬇ PDF: biletlar (ism uchun bo'sh joy bilan)"),
      h("button", { class: "btn ghost", onclick: (e) => busy(e.currentTarget, async () => exportWord({ ...st, tickets: need() })) }, "⬇ Word: biletlar ro'yxati")),
    h("hr"),
    h("b", {}, "📝 Talabalar ismi yozilgan varaqlar"),
    h("p", { class: "muted small" }, "Har talabaga alohida A4 varaq: tepada F.I.Sh. va guruh, bilet savollari, qolgan joyi yozish uchun chiziqlar. Biletlar ro'yxat tartibida navbat bilan beriladi."),
    h("label", { class: "field" }, h("span", {}, "Guruh"), h("select", { onchange: (e) => ((out.group = e.target.value), fillNames()) }, h("option", { value: "" }, `Barcha talabalar (${students.length})`), groups.map((g) => h("option", { value: g }, `${g} (${students.filter((u) => u.group === g).length})`)))),
    h("label", { class: "field" }, h("span", {}, "Talabalar ro'yxati (tahrirlash mumkin)"), namesArea),
    h("div", {}, h("button", { class: "btn", onclick: (e) => busy(e.currentTarget, () => {
      const list = readNames();
      if (!list.length) throw new Error("Talabalar ro'yxati bo'sh");
      return downloadExamSheets({ students: list, tickets: need(), pages: out.pages, kind: st.kind, date: out.date, fileName: `${slug(st.name || st.kind)}-varaqlar.pdf` });
    }) }, "⬇ PDF: talabalar varaqlari")));

  drawSettings();
  drawTickets();
  drawSets();
  mount(el,
    h("p", { class: "muted" }, "Savollar «Savollar banki»dan olinadi. Mavzular, har biletdagi savollar soni va turini tanlang — konstruktor savollarni takrorlamasdan, mavzularni teng taqsimlab biletlar tuzadi. Har bir savolni almashtirish yoki bankdan o'zingiz tanlashingiz mumkin. Ishingiz shu brauzerda avtomatik eslab qolinadi; boshqa joydan ochish uchun «Saqlash»ni bosing."),
    settings,
    h("div", { class: "card stack" },
      h("h3", {}, "💾 Saqlangan to'plamlar"),
      h("div", { class: "row wrap" },
        h("button", { class: "btn", onclick: (e) => busy(e.currentTarget, () => saveSet(false)) }, "💾 Saqlash"),
        h("button", { class: "btn ghost", onclick: (e) => busy(e.currentTarget, () => saveSet(true)) }, "Yangi to'plam sifatida saqlash")),
      setsBox),
    outputCard,
    h("h3", {}, "🎫 Biletlar"),
    statsLine,
    ticketsBox);
}
