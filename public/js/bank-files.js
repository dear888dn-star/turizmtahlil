// O'qituvchi paneli → «🗂️ Savollar banki fayllari»: 500 talik yakuniy test va butun bankni javoblar bilan
// ko'rish hamda Word, Excel (CSV) va HEMIS formatida yuklab olish. Talabaga ko'rinmaydi (panel faqat o'qituvchiga).
import { h, mount, downloadFile, emptyState } from "./ui.js";
import { api } from "./api.js";
import { TOPICS } from "../data/topics.js";
import { FINAL_BANK, BANK_TYPES, FINAL_TEST, LEVELS, isTest } from "../data/final-bank.js";
import { toCSV } from "./stats.js";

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
      x.sub ? h("span", { class: "chip chip-soft" }, x.sub) : null,
      x.level ? h("span", { class: "chip chip-soft", title: LEVELS[x.level - 1].desc }, `${x.level}-daraja · ${LEVELS[x.level - 1].name}`) : null),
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

const levelName = (l) => `${l}-daraja (${LEVELS[l - 1].name.toLowerCase()})`;
const lvlSuffix = (lv) => (lv ? `-${lv}-daraja` : "");

/** Yakuniy test: savollar (javobsiz) + alohida javoblar kaliti. lv — faqat bitta daraja (0 — hammasi, darajalar bo'yicha bo'limlarga ajratilgan). */
function exportFinalWord(withKey, lv = 0) {
  const xs = lv ? FINAL_TEST.filter((x) => x.level === lv) : FINAL_TEST;
  const q = (x) => `<p><b>${x.n}.</b> ${esc(x.q)}</p><ol type="A">${x.options.map((o) => `<li>${esc(o)}</li>`).join("")}</ol>`;
  const body = (lv ? [lv] : [1, 2, 3, 4]).map((l) => `<h3 style="text-align:center">${levelName(l)} — ${LEVELS[l - 1].desc}: ${xs.filter((x) => x.level === l).length} ta savol</h3>${xs.filter((x) => x.level === l).map(q).join("\n")}`).join("\n");
  const key = `<br style="page-break-before:always"><h2 style="text-align:center">Javoblar kaliti</h2><table border="1" cellspacing="0" cellpadding="3" style="border-collapse:collapse;font-size:11pt">${Array.from({ length: Math.ceil(xs.length / 10) }, (_, r) => `<tr>${xs.slice(r * 10, r * 10 + 10).map((x) => `<td>${x.n} — <b>${L[x.correct]}</b> <small>(${x.level})</small></td>`).join("")}</tr>`).join("")}</table>`;
  const html = `<html><head><meta charset="utf-8"><style>body{font-family:'Times New Roman',serif;font-size:13pt}p{margin:9pt 0 3pt}ol{margin-top:0}h3{margin-top:18pt}</style></head><body>
<h2 style="text-align:center">${COURSE_TITLE}<br>Yakuniy nazorat — ${xs.length} ta test${lv ? `, ${levelName(lv)}` : " (4 daraja × 125 ta)"}</h2>${body}${withKey ? key : ""}</body></html>`;
  downloadFile(`yakuniy-test-500${lvlSuffix(lv)}${withKey ? "-javoblar-bilan" : ""}.doc`, "\ufeff" + html, "application/msword;charset=utf-8");
}
function exportFinalCSV(lv = 0) {
  downloadFile(`yakuniy-test-500${lvlSuffix(lv)}.csv`, toCSV([
    ["№", "Daraja", "Mavzu", "Manba", "Savol", "A", "B", "C", "D", "To'g'ri javob"],
    ...FINAL_TEST.filter((x) => !lv || x.level === lv).map((x) => [x.n, x.level, x.topic, x.sub || "Ma'ruza testi", x.q, ...x.options, L[x.correct]]),
  ]));
}
/** HEMIS va boshqa test tizimlariga import uchun keng tarqalgan matn formati: ++++ savollar, ==== variantlar, # to'g'ri javob. */
function exportFinalHemis(lv = 0) {
  const txt = FINAL_TEST.filter((x) => !lv || x.level === lv).map((x) => [x.q, ...x.options.map((o, i) => `${i === x.correct ? "#" : ""}${o}`)].join("\n====\n")).join("\n++++\n");
  downloadFile(`yakuniy-test-500${lvlSuffix(lv)}-hemis.txt`, "\ufeff" + txt, "text/plain;charset=utf-8");
}

/** Panel bo'limi: yakuniy test (500) va butun bank fayllari. */
export async function bankFilesView(el) {
  // Brauzerdagi rolga emas, serverga ishoniladi: talaba localStorage'ni o'zgartirsa ham fayllar ochilmaydi
  const me = await api.get("me").catch(() => null);
  if (me?.role !== "teacher") return mount(el, emptyState("🔒", "Bu bo'lim faqat o'qituvchi uchun"));
  const f = { level: 0, topic: 0, types: new Set(BANK_TYPES.map((t) => t.key)), answers: true, mode: "final", shown: PAGE };
  const list = h("div", { class: "stack" });
  const more = h("button", { class: "btn ghost", onclick: () => ((f.shown += PAGE), draw(false)) });
  const chips = h("div", { class: "chips" });
  const items = () => (f.mode === "final" ? FINAL_TEST : FINAL_BANK).filter((x) => (!f.topic || x.topic === f.topic) && (f.mode === "final" ? !f.level || x.level === f.level : f.types.has(x.type)));
  const levelChips = h("div", { class: "chips" });
  const tabs = h("div", { class: "chips" });
  const draw = (reset = true) => {
    if (reset) f.shown = PAGE;
    tabs.replaceChildren(
      h("button", { class: `chip ${f.mode === "final" ? "chip-active" : ""}`, onclick: () => ((f.mode = "final"), draw()) }, `🎯 Yakuniy test (${FINAL_TEST.length})`),
      h("button", { class: `chip ${f.mode === "bank" ? "chip-active" : ""}`, onclick: () => ((f.mode = "bank"), draw()) }, `🗂️ Butun bank (${FINAL_BANK.length})`),
      h("a", { class: "chip", href: "#/teacher/tickets" }, "🎫 Bilet konstruktori →"));
    finalBox.style.display = f.mode === "final" ? "" : "none";
    bankBox.style.display = f.mode === "bank" ? "" : "none";
    filterCard.style.display = "";
    levelChips.replaceChildren(...[0, 1, 2, 3, 4].map((l) => h("button", { class: `chip ${f.level === l ? "chip-active" : ""}`, title: l ? LEVELS[l - 1].desc : "", onclick: () => ((f.level = l), draw()) }, l ? `${levelName(l)} — ${FINAL_TEST.filter((x) => x.level === l).length}` : `Barcha darajalar — ${FINAL_TEST.length}`)));
    chips.replaceChildren(...BANK_TYPES.map((t) => h("button", { class: `chip ${f.types.has(t.key) ? "chip-active" : ""}`, onclick: () => (f.types.has(t.key) ? f.types.delete(t.key) : f.types.add(t.key), draw()) }, `${t.icon} ${t.label}`)));
    const xs = items();
    list.replaceChildren(...xs.slice(0, f.shown).map((x, i) => itemCard(x, x.n || i + 1, f.answers)));
    more.hidden = xs.length <= f.shown;
    more.textContent = `Yana ko'rsatish (jami ${xs.length})`;
  };
  const finalBox = h("div", { class: "card stack" },
    h("h3", {}, `🎯 Yakuniy nazorat — ${FINAL_TEST.length} ta test`),
    h("p", { class: "muted small" }, `Faqat savollar bankidagi testlardan tanlangan: ma'ruza testlari, nazariy (qo'shimcha) testlar va atama savollari (har atamadan bittasi). Ko'p bosqichli hisob-kitob va «masalada qaysi formula» savollari kiritilmagan; raqamli savollar faqat bir amalli, kalkulyatorsiz yechiladigan. 18 mavzu bo'yicha teng (27–28 tadan), takrorlanmaydi; to'g'ri javoblar: ${[0, 1, 2, 3].map((i) => `${L[i]} — ${FINAL_TEST.filter((x) => x.correct === i).length}`).join(", ")}.`),
    h("p", { class: "small" }, h("b", {}, "Qiyinlik darajalari (4 × 125 ta): "), LEVELS.map((l) => `${l.n} — ${l.name.toLowerCase()} (${l.desc.toLowerCase()})`).join("; "), ". Fayllar tanlangan daraja bo'yicha tuziladi; «Barcha darajalar»da savollar darajalar bo'yicha bo'limlarga ajratiladi."),
    levelChips,
    h("div", { class: "row wrap" },
      h("button", { class: "btn", onclick: () => exportFinalWord(false, f.level) }, "⬇ Word: testlar (javobsiz)"),
      h("button", { class: "btn ghost", onclick: () => exportFinalWord(true, f.level) }, "⬇ Word: javoblar kaliti bilan"),
      h("button", { class: "btn ghost", onclick: () => exportFinalCSV(f.level) }, "⬇ Excel (CSV)"),
      h("button", { class: "btn ghost", onclick: () => exportFinalHemis(f.level) }, "⬇ HEMIS formati (.txt)")),
    h("p", { class: "muted small" }, "HEMIS formati: savollar «++++», variantlar «====» bilan ajratilgan, to'g'ri javob oldida «#». Import qilishdan oldin tizimingiz shu formatni qabul qilishini tekshiring."));
  const bankBox = h("div", { class: "card stack" },
    h("h3", {}, `🗂️ Butun savollar banki — ${FINAL_BANK.length} ta`),
    h("p", { class: "muted small" }, "Mavzu va turni tanlang — fayl shu tanlov bo'yicha tuziladi."),
    chips,
    h("div", { class: "row wrap" },
      h("button", { class: "btn", onclick: () => exportWord(items(), f.answers, `Turistik korxonalar faoliyati tahlili — savollar banki${f.topic ? ` (${f.topic}-mavzu)` : ""}`) }, "⬇ Word"),
      h("button", { class: "btn ghost", onclick: () => exportCSV(items(), f.answers) }, "⬇ Excel (CSV)")));
  const filterCard = h("div", { class: "card row wrap" },
      h("label", { class: "field" }, h("span", {}, "Mavzu"), h("select", { onchange: (e) => ((f.topic = Number(e.target.value)), draw()) },
        h("option", { value: "0" }, "Barcha mavzular"), TOPICS.map((t) => h("option", { value: String(t.num) }, `${t.num}. ${t.title}`)))),
      h("label", { class: "row" }, h("input", { type: "checkbox", checked: true, onchange: (e) => ((f.answers = e.target.checked), draw(false)) }), "Javoblarni ko'rsatish (faylga ham yoziladi)"));
  draw();
  mount(el,
    h("div", { class: "alert alert-info" }, "Bu fayllar faqat o'qituvchi panelida. Talabalar «Savollar banki» oynasida faqat savollarni ko'radi — javoblarsiz, yuklab olish tugmalarisiz va nusxa olish himoyasi bilan."),
    tabs,
    filterCard,
    finalBox,
    bankBox,
    list,
    more);
}
