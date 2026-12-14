// "Savollar banki": yakuniy nazorat uchun barcha savol va topshiriqlar — ma'ruza nazorat savollari, testlar,
// interaktiv mashg'ulotlar, Kahoot (Live) savollari, amaliy masalalar, mustaqil ishlar.
// Javoblar, 500 talik yakuniy test va yuklab olish faqat o'qituvchiga ko'rinadi.
// Talaba uchun: faqat platformada ko'rish — nusxa olish, belgilash, chop etish, saqlash bloklanadi, suv belgisi qo'yiladi.
import { h, mount, downloadFile } from "../ui.js";
import { session, api } from "../api.js";
import { TOPICS } from "../../data/topics.js";
import { FINAL_BANK, BANK_TYPES, FINAL_TEST, isTest } from "../../data/final-bank.js";
import { toCSV } from "../stats.js";

const L = "ABCD";
const PAGE = 60;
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

function exportWord(items, showAnswers, title) {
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

/** Talaba uchun himoya: nusxa olish, belgilash, kontekst menyu, chop etish, saqlash va PrintScreen bloklanadi. */
function protect(el) {
  const name = session.user?.name || "Mehmon";
  const stamp = `${name} · ${new Date().toLocaleDateString("uz-UZ")} · TurTahlil`;
  const mark = h("div", { class: "bank-watermark", "aria-hidden": "true" }, Array.from({ length: 40 }, () => h("span", {}, stamp)));
  const shield = h("div", { class: "bank-shield", hidden: true }, h("div", {}, "🔒 Savollar banki faqat platformada ko'rish uchun", h("br"), h("small", {}, "Davom etish uchun sahifani bosing")));
  document.body.append(mark, shield);
  document.body.classList.add("bank-protected");
  const stop = (e) => (e.preventDefault(), false);
  const hide = () => (shield.hidden = false);
  const show = () => (shield.hidden = true);
  const onKey = (e) => {
    const k = (e.key || "").toLowerCase();
    if (k === "printscreen") {
      hide();
      navigator.clipboard?.writeText?.("Savollar banki faqat platformada ko'rish uchun.").catch(() => {});
      return stop(e);
    }
    if ((e.ctrlKey || e.metaKey) && ["c", "x", "a", "s", "p", "u"].includes(k)) return stop(e);
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && ["s", "3", "4", "5"].includes(k)) return (hide(), stop(e));
  };
  const onVis = () => (document.hidden ? hide() : null);
  const events = [["copy", stop], ["cut", stop], ["contextmenu", stop], ["selectstart", stop], ["dragstart", stop], ["keydown", onKey], ["keyup", (e) => (e.key === "PrintScreen" ? onKey(e) : null)], ["visibilitychange", onVis]];
  for (const [ev, fn] of events) document.addEventListener(ev, fn, true);
  window.addEventListener("blur", hide);
  window.addEventListener("beforeprint", hide);
  shield.addEventListener("click", show);
  return () => {
    for (const [ev, fn] of events) document.removeEventListener(ev, fn, true);
    window.removeEventListener("blur", hide);
    window.removeEventListener("beforeprint", hide);
    mark.remove();
    shield.remove();
    document.body.classList.remove("bank-protected");
  };
}

export async function render(el) {
  // Rol brauzerdagi saqlangan ma'lumotdan emas, server orqali tekshiriladi (talaba localStorage'ni o'zgartirib, Word/Excel tugmalarini ocholmasin)
  const me = await api.get("me").catch(() => null);
  const teacher = me?.role === "teacher";
  const f = { topic: 0, types: new Set(BANK_TYPES.map((t) => t.key)), q: "", answers: teacher, shown: PAGE, final: false };
  const list = h("div", { class: "stack" });
  const info = h("p", { class: "muted small" });
  const chips = h("div", { class: "chips" });
  const more = h("button", { class: "btn ghost", onclick: () => ((f.shown += PAGE), draw(false)) }, "Yana ko'rsatish");

  const filtered = () => {
    const q = f.q.trim().toLowerCase();
    return (f.final ? FINAL_TEST : FINAL_BANK).filter((x) => (!f.topic || x.topic === f.topic) && (f.final || f.types.has(x.type)) && (!q || `${x.q} ${(x.options || []).join(" ")} ${(x.details || []).join(" ")} ${x.sub || ""}`.toLowerCase().includes(q)));
  };
  const draw = (reset = true) => {
    if (reset) f.shown = PAGE;
    const base = FINAL_BANK.filter((x) => !f.topic || x.topic === f.topic);
    chips.replaceChildren(...(f.final ? [] : BANK_TYPES.map((t) => h("button", { class: `chip ${f.types.has(t.key) ? "chip-active" : ""}`, title: t.desc, onclick: () => (f.types.has(t.key) ? f.types.delete(t.key) : f.types.add(t.key), draw()) }, `${t.icon} ${t.label} (${base.filter((x) => x.type === t.key).length})`))));
    if (finalBox) finalBox.style.display = f.final ? "" : "none";
    const items = filtered();
    const tests = items.filter(isTest).length;
    info.textContent = `Tanlangan: ${items.length} ta (shundan test shaklida — ${tests} ta, ochiq savol va topshiriqlar — ${items.length - tests} ta)`;
    list.replaceChildren(...(items.length ? items.slice(0, f.shown).map((x, i) => itemCard(x, x.n || i + 1, f.answers)) : [h("p", { class: "muted" }, "Hech narsa topilmadi.")]));
    more.hidden = items.length <= f.shown;
    more.textContent = `Yana ko'rsatish (${Math.min(PAGE, items.length - f.shown)} ta, jami ${items.length})`;
  };

  const finalBox = !teacher ? null : h("div", { class: "card stack", style: "display:none" },
    h("h3", {}, `🎯 Yakuniy nazorat — ${FINAL_TEST.length} ta test`),
    h("p", { class: "muted small" }, `Savollar bankidagi test shaklidagi savollardan tanlangan: barcha ma'ruza testlari va qo'shimcha testlar, formula, atama va hisob-kitob savollari. 18 mavzu bo'yicha teng taqsimlangan (27–28 tadan), takrorlanmaydi; to'g'ri javoblar A/B/C/D bo'yicha teng taqsimlangan (${[0, 1, 2, 3].map((i) => `${L[i]} — ${FINAL_TEST.filter((x) => x.correct === i).length}`).join(", ")}).`),
    h("div", { class: "row wrap" },
      h("button", { class: "btn", onclick: () => exportFinalWord(false) }, "⬇ Word: testlar (javobsiz)"),
      h("button", { class: "btn ghost", onclick: () => exportFinalWord(true) }, "⬇ Word: javoblar kaliti bilan"),
      h("button", { class: "btn ghost", onclick: exportFinalCSV }, "⬇ Excel (CSV)"),
      h("button", { class: "btn ghost", onclick: exportFinalHemis }, "⬇ HEMIS formati (.txt)")),
    h("p", { class: "muted small" }, "HEMIS formati: savollar «++++» bilan, variantlar «====» bilan ajratilgan, to'g'ri javob oldida «#» belgisi. Import qilishdan oldin tizimingiz talab qiladigan formatga mosligini tekshiring."));
  const modeTabs = teacher ? h("div", { class: "chips" },
    h("button", { class: "chip chip-active", onclick: (e) => ((f.final = false), e.currentTarget.classList.add("chip-active"), e.currentTarget.nextSibling.classList.remove("chip-active"), draw()) }, `🗂️ Butun bank (${FINAL_BANK.length})`),
    h("button", { class: "chip", onclick: (e) => ((f.final = true), e.currentTarget.classList.add("chip-active"), e.currentTarget.previousSibling.classList.remove("chip-active"), draw()) }, `🎯 Yakuniy test (${FINAL_TEST.length})`)) : null;
  const counts = BANK_TYPES.map((t) => [t, FINAL_BANK.filter((x) => x.type === t.key).length]);
  const totalTests = FINAL_BANK.filter(isTest).length;
  const title = () => `Turistik korxonalar faoliyati tahlili — yakuniy nazorat savollar banki${f.topic ? ` (${f.topic}-mavzu)` : ""}`;
  draw();
  mount(
    el,
    h("div", { class: "page-head" }, h("div", {},
      h("h1", {}, "🗂️ Savollar banki"),
      h("p", { class: "muted" }, `Yakuniy nazorat uchun ${FINAL_BANK.length} ta savol va topshiriq: yozma ish savollari, ma'ruza testlari, interaktiv mashg'ulotlar, Kahoot (Live viktorina) savollari, amaliy masalalar va mustaqil ishlar — 18 mavzu bo'yicha.`))),
    h("div", { class: "grid cols-3 bank-stats" },
      h("div", { class: "card stat-card" }, h("div", { class: "stat-icon" }, "🗂️"), h("b", {}, FINAL_BANK.length), h("span", { class: "muted small" }, "Jami savol va topshiriq")),
      h("div", { class: "card stat-card" }, h("div", { class: "stat-icon" }, "📝"), h("b", {}, totalTests), h("span", { class: "muted small" }, "Test shaklidagi savollar (4 variantli)")),
      h("div", { class: "card stat-card" }, h("div", { class: "stat-icon" }, "📚"), h("b", {}, TOPICS.length), h("span", { class: "muted small" }, "Mavzu"))),
    h("div", { class: "card" }, h("div", { class: "table-wrap" }, h("table", { class: "table" },
      h("thead", {}, h("tr", {}, h("th", {}, "Turi"), h("th", {}, "Tavsif"), h("th", { class: "num" }, "Soni"))),
      h("tbody", {}, counts.map(([t, n]) => h("tr", {}, h("td", {}, `${t.icon} ${t.label}`), h("td", { class: "muted small" }, t.desc), h("td", { class: "num" }, h("b", {}, n)))),
        h("tr", {}, h("td", {}, h("b", {}, "Jami")), h("td", {}), h("td", { class: "num" }, h("b", {}, FINAL_BANK.length))))))),
    h("div", { class: "card row wrap" },
      h("label", { class: "field" }, h("span", {}, "Mavzu"), h("select", { onchange: (e) => ((f.topic = Number(e.target.value)), draw()) },
        h("option", { value: "0" }, "Barcha mavzular"), TOPICS.map((t) => h("option", { value: String(t.num) }, `${t.num}. ${t.title}`)))),
      h("label", { class: "field grow" }, h("span", {}, "Qidirish"), h("input", { type: "search", placeholder: "Savol matni bo'yicha…", oninput: (e) => ((f.q = e.target.value), draw()) })),
      teacher ? h("label", { class: "row" }, h("input", { type: "checkbox", checked: f.answers, onchange: (e) => ((f.answers = e.target.checked), draw(false)) }), "Javoblarni ko'rsatish") : null,
      teacher ? h("button", { class: "btn ghost", onclick: () => exportWord(filtered(), f.answers, title()) }, "⬇ Word") : null,
      teacher ? h("button", { class: "btn ghost", onclick: () => exportCSV(filtered(), f.answers) }, "⬇ Excel (CSV)") : null),
    modeTabs,
    finalBox,
    chips,
    info,
    list,
    more,
    h("p", { class: "muted small" }, teacher
      ? "Yuklab olish joriy filtr bo'yicha ishlaydi (mavzu, tur, qidiruv). «Javoblarni ko'rsatish» belgilansa, faylga to'g'ri javoblar ham yoziladi. Bu bank asosida yakuniy nazorat uchun test variantlari tuziladi."
      : "🔒 Savollar banki faqat platformada ko'rish uchun mo'ljallangan: nusxa olish, chop etish va saqlash o'chirilgan, sahifada ismingiz yozilgan suv belgisi bor.")
  );
  return teacher ? null : protect(el);
}
