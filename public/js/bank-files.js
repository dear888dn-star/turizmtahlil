// O'qituvchi paneli → «🗂️ Savollar banki fayllari»: 500 talik yakuniy test va butun bankni javoblar bilan
// ko'rish hamda Word, Excel (CSV) va HEMIS formatida yuklab olish. Talabaga ko'rinmaydi (panel faqat o'qituvchiga).
import { h, mount, downloadFile, emptyState, toast } from "./ui.js";
import { api } from "./api.js";
import { TOPICS, COURSE } from "../data/topics.js";
import { FINAL_BANK, BANK_TYPES, FINAL_TEST, isTest } from "../data/final-bank.js";
import { toCSV } from "./stats.js";
import { buildTickets } from "../data/tickets.js";
import { downloadExamSheets, downloadTicketsPdf } from "./exam-sheets.js";

const L = "ABCD";
const PAGE = 50;
const typeOf = (k) => BANK_TYPES.find((t) => t.key === k);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function itemCard(x, n, showAnswers) {
  const t = typeOf(x.type);
  return h("article", { class: "card bank-item" },
    h("div", { class: "row wrap bank-meta" },
      h("b", { class: "bank-num" }, `${n}.`),
      h("span", { class: "chip" }, `${t.icon} ${t.label}`),
      h("span", { class: "chip chip-soft" }, `${x.topic}-mavzu`),
      x.sub ? h("span", { class: "chip chip-soft" }, x.sub) : null),
    h("p", { class: "bank-q" }, x.q),
    x.details?.length ? h("ul", { class: "bank-details" }, x.details.map((d) => h("li", {}, d))) : null,
    isTest(x) ? h("ol", { class: "bank-options", type: "A" }, x.options.map((o, i) => h("li", { class: showAnswers && i === x.correct ? "bank-correct" : "" }, o, showAnswers && i === x.correct ? " ✓" : ""))) : null,
    showAnswers && x.answer ? h("div", { class: "bank-answer" }, h("b", {}, "Javob / namuna: "), x.answer) : null);
}

export function exportWord(items, showAnswers, title) {
  const body = items.map((x, i) => {
    const t = typeOf(x.type);
    const opts = isTest(x) ? `<ol type="A">${x.options.map((o, j) => `<li>${esc(o)}${showAnswers && j === x.correct ? " <b>(to'g'ri)</b>" : ""}</li>`).join("")}</ol>` : "";
    const det = x.details?.length ? `<ul>${x.details.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : "";
    const ans = showAnswers && x.answer ? `<p><i>Javob / namuna:</i> ${esc(x.answer)}</p>` : "";
    return `<p><b>${i + 1}.</b> <span style="color:#555">[${x.topic}-mavzu · ${esc(t.label)}${x.sub ? ` · ${esc(x.sub)}` : ""}]</span><br>${esc(x.q)}</p>${det}${opts}${ans}`;
  }).join("\n");
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:'Times New Roman',serif;font-size:14pt}p{margin:10pt 0 4pt}ol,ul{margin-top:0}</style></head><body>
<h2 style="text-align:center">${esc(title)}</h2><p style="text-align:center">Jami: ${items.length} ta savol va topshiriq</p>${body}</body></html>`;
  downloadFile("savollar-banki.doc", "﻿" + html, "application/msword;charset=utf-8");
}

function exportCSV(items, showAnswers) {
  downloadFile("savollar-banki.csv", toCSV([
    ["№", "Mavzu", "Mavzu nomi", "Turi", "Kichik turi", "Savol / topshiriq", "Qo'shimcha", "A", "B", "C", "D", ...(showAnswers ? ["To'g'ri javob", "Javob / namuna"] : []), "ID"],
    ...items.map((x, i) => [i + 1, x.topic, x.topicTitle, typeOf(x.type).label, x.sub || "", x.q, (x.details || []).join(" | "),
      ...(isTest(x) ? x.options : ["", "", "", ""]),
      ...(showAnswers ? [isTest(x) ? L[x.correct] : "", x.answer || ""] : []), x.id]),
  ]));
}

const COURSE_TITLE = "Turistik korxonalar faoliyati tahlili";

/** 500 talik yakuniy test: savollar (javobsiz) + alohida javoblar kaliti. */
function exportFinalWord(withKey) {
  const body = FINAL_TEST.map((x) => `<p><b>${x.n}.</b> ${esc(x.q)}</p><ol type="A">${x.options.map((o) => `<li>${esc(o)}</li>`).join("")}</ol>`).join("\n");
  const key = `<br style="page-break-before:always"><h2 style="text-align:center">Javoblar kaliti</h2><table border="1" cellspacing="0" cellpadding="3" style="border-collapse:collapse;font-size:11pt">${Array.from({ length: Math.ceil(FINAL_TEST.length / 10) }, (_, r) => `<tr>${FINAL_TEST.slice(r * 10, r * 10 + 10).map((x) => `<td>${x.n} — <b>${L[x.correct]}</b></td>`).join("")}</tr>`).join("")}</table>`;
  const html = `<html><head><meta charset="utf-8"><style>body{font-family:'Times New Roman',serif;font-size:13pt}p{margin:9pt 0 3pt}ol{margin-top:0}</style></head><body>
<h2 style="text-align:center">${COURSE_TITLE}<br>Yakuniy nazorat — ${FINAL_TEST.length} ta test</h2>${body}${withKey ? key : ""}</body></html>`;
  downloadFile(withKey ? "yakuniy-test-500-javoblar-bilan.doc" : "yakuniy-test-500.doc", "\ufeff" + html, "application/msword;charset=utf-8");
}
function exportFinalCSV() {
  downloadFile("yakuniy-test-500.csv", toCSV([
    ["№", "Mavzu", "Manba", "Savol", "A", "B", "C", "D", "To'g'ri javob"],
    ...FINAL_TEST.map((x) => [x.n, x.topic, x.sub || "Ma'ruza testi", x.q, ...x.options, L[x.correct]]),
  ]));
}
/** HEMIS va boshqa test tizimlariga import uchun keng tarqalgan matn formati: ++++ savollar, ==== variantlar, # to'g'ri javob. */
function exportFinalHemis() {
  const txt = FINAL_TEST.map((x) => [x.q, ...x.options.map((o, i) => `${i === x.correct ? "#" : ""}${o}`)].join("\n====\n")).join("\n++++\n");
  downloadFile("yakuniy-test-500-hemis.txt", "\ufeff" + txt, "text/plain;charset=utf-8");
}

/** Biletlar (yozma ish): har biri alohida sahifada, rekvizitlar va imzo joylari bilan. */
function exportTicketsWord(maxTopic, kind = "Oraliq nazorat") {
  const { tickets } = buildTickets(maxTopic);
  const one = (t) => `<div style="page-break-after:always">
<p style="text-align:center;margin:0"><b>O'zbekiston Milliy universitetining Jizzax filiali</b><br>«Iqtisodiyot va turizm» kafedrasi</p>
<p style="text-align:center;margin:8pt 0 0">«${esc(COURSE.title)}» fanidan<br>${esc(kind.toLowerCase())} (yozma ish)</p>
<h2 style="text-align:center;margin:14pt 0">${t.no}-BILET</h2>
${t.questions.map((q, i) => `<p style="text-align:justify"><b>${i + 1}.</b> ${esc(q.q)} <span style="color:#666">(${q.topic}-mavzu)</span></p>`).join("")}
<p style="margin-top:28pt">Kafedra mudiri: ____________________</p>
<p>Fan o'qituvchisi: ____________________ ${esc(COURSE.teacher)}</p></div>`;
  const html = `<html><head><meta charset="utf-8"><style>body{font-family:'Times New Roman',serif;font-size:14pt}p{margin:8pt 0}</style></head><body>${tickets.map(one).join("\n")}</body></html>`;
  downloadFile(`${kind.toLowerCase().replace(/\s+/g, "-")}-biletlar-1-${maxTopic}-mavzu.doc`, "\ufeff" + html, "application/msword;charset=utf-8");
}

/** Panel bo'limi: yakuniy test (500) va butun bank fayllari. */
export async function bankFilesView(el) {
  // Brauzerdagi rolga emas, serverga ishoniladi: talaba localStorage'ni o'zgartirsa ham fayllar ochilmaydi
  const me = await api.get("me").catch(() => null);
  if (me?.role !== "teacher") return mount(el, emptyState("🔒", "Bu bo'lim faqat o'qituvchi uchun"));
  const f = { topic: 0, types: new Set(BANK_TYPES.map((t) => t.key)), answers: true, mode: "final", shown: PAGE, maxTopic: 14, kind: "Oraliq nazorat", pages: 2, group: "", date: "" };
  const list = h("div", { class: "stack" });
  const more = h("button", { class: "btn ghost", onclick: () => ((f.shown += PAGE), draw(false)) });
  const chips = h("div", { class: "chips" });
  const items = () => (f.mode === "final" ? FINAL_TEST : FINAL_BANK).filter((x) => (!f.topic || x.topic === f.topic) && (f.mode === "final" || f.types.has(x.type)));
  const tabs = h("div", { class: "chips" });
  const draw = (reset = true) => {
    if (reset) f.shown = PAGE;
    tabs.replaceChildren(
      h("button", { class: `chip ${f.mode === "final" ? "chip-active" : ""}`, onclick: () => ((f.mode = "final"), draw()) }, `🎯 Yakuniy test (${FINAL_TEST.length})`),
      h("button", { class: `chip ${f.mode === "bank" ? "chip-active" : ""}`, onclick: () => ((f.mode = "bank"), draw()) }, `🗂️ Butun bank (${FINAL_BANK.length})`),
      h("button", { class: `chip ${f.mode === "tickets" ? "chip-active" : ""}`, onclick: () => ((f.mode = "tickets"), draw()) }, "🎫 Biletlar (yozma ish)"));
    finalBox.style.display = f.mode === "final" ? "" : "none";
    bankBox.style.display = f.mode === "bank" ? "" : "none";
    ticketBox.style.display = filterCard.style.display = "none";
    if (f.mode === "tickets") {
      ticketBox.style.display = "";
      const { tickets, total } = buildTickets(f.maxTopic);
      ticketInfo.textContent = `1–${f.maxTopic}-mavzular bo'yicha ${total} ta yozma ish savolidan ${tickets.length} ta bilet tuzildi (har biletda 3 ta savol, 3 xil mavzudan). Har bir savol kamida bir marta ishlatilgan.`;
      list.replaceChildren(...tickets.map((t) => h("article", { class: "card bank-item" }, h("b", { class: "bank-num" }, `${t.no}-bilet`), h("ol", {}, t.questions.map((q) => h("li", { class: "bank-q" }, q.q, h("span", { class: "muted small" }, ` (${q.topic}-mavzu)`)))))));
      more.hidden = true;
      return;
    }
    filterCard.style.display = "";
    chips.replaceChildren(...BANK_TYPES.map((t) => h("button", { class: `chip ${f.types.has(t.key) ? "chip-active" : ""}`, onclick: () => (f.types.has(t.key) ? f.types.delete(t.key) : f.types.add(t.key), draw()) }, `${t.icon} ${t.label}`)));
    const xs = items();
    list.replaceChildren(...xs.slice(0, f.shown).map((x, i) => itemCard(x, x.n || i + 1, f.answers)));
    more.hidden = xs.length <= f.shown;
    more.textContent = `Yana ko'rsatish (jami ${xs.length})`;
  };
  const finalBox = h("div", { class: "card stack" },
    h("h3", {}, `🎯 Yakuniy nazorat — ${FINAL_TEST.length} ta test`),
    h("p", { class: "muted small" }, `Faqat savollar bankidagi testlardan tanlangan: ma'ruza testlari, nazariy (qo'shimcha) testlar va atama savollari (har atamadan bittasi). Ko'p bosqichli hisob-kitob va «masalada qaysi formula» savollari kiritilmagan; raqamli savollar faqat bir amalli, kalkulyatorsiz yechiladigan. 18 mavzu bo'yicha teng (27–28 tadan), takrorlanmaydi; to'g'ri javoblar: ${[0, 1, 2, 3].map((i) => `${L[i]} — ${FINAL_TEST.filter((x) => x.correct === i).length}`).join(", ")}.`),
    h("div", { class: "row wrap" },
      h("button", { class: "btn", onclick: () => exportFinalWord(false) }, "⬇ Word: testlar (javobsiz)"),
      h("button", { class: "btn ghost", onclick: () => exportFinalWord(true) }, "⬇ Word: javoblar kaliti bilan"),
      h("button", { class: "btn ghost", onclick: exportFinalCSV }, "⬇ Excel (CSV)"),
      h("button", { class: "btn ghost", onclick: exportFinalHemis }, "⬇ HEMIS formati (.txt)")),
    h("p", { class: "muted small" }, "HEMIS formati: savollar «++++», variantlar «====» bilan ajratilgan, to'g'ri javob oldida «#». Import qilishdan oldin tizimingiz shu formatni qabul qilishini tekshiring."));
  const bankBox = h("div", { class: "card stack" },
    h("h3", {}, `🗂️ Butun savollar banki — ${FINAL_BANK.length} ta`),
    h("p", { class: "muted small" }, "Mavzu va turni tanlang — fayl shu tanlov bo'yicha tuziladi."),
    chips,
    h("div", { class: "row wrap" },
      h("button", { class: "btn", onclick: () => exportWord(items(), f.answers, `Turistik korxonalar faoliyati tahlili — savollar banki${f.topic ? ` (${f.topic}-mavzu)` : ""}`) }, "⬇ Word"),
      h("button", { class: "btn ghost", onclick: () => exportCSV(items(), f.answers) }, "⬇ Excel (CSV)")));
  const ticketInfo = h("p", { class: "muted small" });
  // Talabalar ro'yxati (varaqlar uchun) — bo'lim ochilganda bir marta yuklanadi
  const students = (await api.get("admin/students").catch(() => [])).filter((u) => u.role === "student").sort((a, b) => (a.group || "").localeCompare(b.group || "") || a.name.localeCompare(b.name));
  const groups = [...new Set(students.map((u) => u.group).filter(Boolean))].sort();
  const namesArea = h("textarea", { rows: 8, placeholder: "Har qatorda bitta talaba: F.I.Sh. ; guruh (guruh ixtiyoriy)" });
  const fillNames = () => (namesArea.value = students.filter((u) => !f.group || u.group === f.group).map((u) => `${u.name}${u.group ? ` ; ${u.group}` : ""}`).join("\n"));
  fillNames();
  const readNames = () => namesArea.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, group = ""] = l.split(";").map((x) => x.trim());
    return { name, group };
  });
  const sheetsBtn = h("button", { class: "btn", onclick: async () => {
    const list = readNames();
    if (!list.length) return toast("Talabalar ro'yxati bo'sh", "error");
    sheetsBtn.disabled = true;
    sheetsBtn.textContent = "PDF tayyorlanmoqda…";
    try {
      await downloadExamSheets({ students: list, maxTopic: f.maxTopic, pages: f.pages, kind: f.kind, date: f.date });
    } catch (e) {
      toast(e.message, "error");
    } finally {
      sheetsBtn.disabled = false;
      sheetsBtn.textContent = "⬇ PDF: talabalar varaqlari";
    }
  } }, "⬇ PDF: talabalar varaqlari");
  const ticketBox = h("div", { class: "stack" },
    h("div", { class: "card stack" },
      h("h3", {}, "🎫 Nazorat biletlari (yozma ish)"),
      h("p", { class: "muted small" }, "Savollar — «Savollar banki»dagi yozma ish savollari (ma'ruza nazorat savollari asosida). Har biletda 3 ta savol, 3 xil mavzudan."),
      h("div", { class: "row wrap" },
        h("label", { class: "field" }, h("span", {}, "Nazorat turi"), h("select", { onchange: (e) => (f.kind = e.target.value) }, ["Oraliq nazorat", "Yakuniy nazorat"].map((k) => h("option", { value: k }, k)))),
        h("label", { class: "field" }, h("span", {}, "Qaysi mavzugacha"), h("select", { onchange: (e) => ((f.maxTopic = Number(e.target.value)), draw()) },
          TOPICS.filter((t) => t.num >= 3).map((t) => h("option", { value: String(t.num), selected: t.num === f.maxTopic }, `1–${t.num}-mavzular`))))),
      ticketInfo,
      h("div", { class: "row wrap" },
        h("button", { class: "btn", onclick: async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          try {
            await downloadTicketsPdf({ maxTopic: f.maxTopic, pages: f.pages, kind: f.kind, date: f.date });
          } catch (err) {
            toast(err.message, "error");
          } finally {
            b.disabled = false;
          }
        } }, "⬇ PDF: biletlar (ism-familiya uchun bo'sh joy bilan)"),
        h("button", { class: "btn ghost", onclick: () => exportTicketsWord(f.maxTopic, f.kind) }, "⬇ Word: biletlar ro'yxati")),
      h("p", { class: "muted small" }, "PDF: har bir bilet alohida A4 varaqda — tepada talaba F.I.Sh. va guruhini yozish uchun bo'sh joy, 3 ta savol, qolgan qismi yozish uchun chiziqlar. Betlar soni va sana pastdagi sozlamalardan olinadi.")),
    h("div", { class: "card stack" },
      h("h3", {}, "📝 Talabalar uchun nazorat varaqlari (A4, PDF)"),
      h("p", { class: "muted small" }, "Har bir talabaga alohida A4 varaq: tepada F.I.Sh., guruh, bilet raqami va 3 ta savol; varaqning qolgan qismi va keyingi betlar yozish uchun chiziqlar. Biletlar ro'yxat tartibida navbat bilan beriladi — yonma-yon o'tirgan talabalarga har xil bilet tushadi."),
      h("div", { class: "row wrap" },
        h("label", { class: "field" }, h("span", {}, "Guruh"), h("select", { onchange: (e) => ((f.group = e.target.value), fillNames()) }, h("option", { value: "" }, `Barcha talabalar (${students.length})`), groups.map((g) => h("option", { value: g }, `${g} (${students.filter((u) => u.group === g).length})`)))),
        h("label", { class: "field" }, h("span", {}, "Har talabaga"), h("select", { onchange: (e) => (f.pages = Number(e.target.value)) }, [[2, "2 bet (old va orqa tomoni)"], [1, "1 bet"], [3, "3 bet"]].map(([v, t]) => h("option", { value: String(v) }, t)))),
        h("label", { class: "field" }, h("span", {}, "Sana (ixtiyoriy)"), h("input", { type: "text", placeholder: "kk.oo.yyyy", oninput: (e) => (f.date = e.target.value.trim()) }))),
      h("label", { class: "field" }, h("span", {}, "Talabalar ro'yxati (tahrirlash mumkin: qo'shish, o'chirish)"), namesArea),
      h("div", { class: "row wrap" }, sheetsBtn)));
  const filterCard = h("div", { class: "card row wrap" },
      h("label", { class: "field" }, h("span", {}, "Mavzu"), h("select", { onchange: (e) => ((f.topic = Number(e.target.value)), draw()) },
        h("option", { value: "0" }, "Barcha mavzular"), TOPICS.map((t) => h("option", { value: String(t.num) }, `${t.num}. ${t.title}`)))),
      h("label", { class: "row" }, h("input", { type: "checkbox", checked: true, onchange: (e) => ((f.answers = e.target.checked), draw(false)) }), "Javoblarni ko'rsatish (faylga ham yoziladi)"));
  draw();
  mount(el,
    h("div", { class: "alert alert-info" }, "Bu fayllar faqat o'qituvchi panelida. Talabalar «Savollar banki» oynasida faqat savollarni ko'radi — javoblarsiz, yuklab olish tugmalarisiz va nusxa olish himoyasi bilan."),
    tabs,
    filterCard,
    ticketBox,
    finalBox,
    bankBox,
    list,
    more);
}
