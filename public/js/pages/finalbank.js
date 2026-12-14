// "Savollar banki": yakuniy nazorat uchun barcha savol va topshiriqlar — ma'ruza nazorat savollari, testlar,
// interaktiv mashg'ulotlar, Kahoot (Live) savollari, amaliy masalalar, mustaqil ishlar.
// Javoblar va yuklab olish faqat o'qituvchiga ko'rinadi.
import { h, mount, downloadFile } from "../ui.js";
import { session } from "../api.js";
import { TOPICS } from "../../data/topics.js";
import { FINAL_BANK, BANK_TYPES, isTest } from "../../data/final-bank.js";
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

export async function render(el) {
  const teacher = session.user?.role === "teacher";
  const f = { topic: 0, types: new Set(BANK_TYPES.map((t) => t.key)), q: "", answers: teacher, shown: PAGE };
  const list = h("div", { class: "stack" });
  const info = h("p", { class: "muted small" });
  const chips = h("div", { class: "chips" });
  const more = h("button", { class: "btn ghost", onclick: () => ((f.shown += PAGE), draw(false)) }, "Yana ko'rsatish");

  const filtered = () => {
    const q = f.q.trim().toLowerCase();
    return FINAL_BANK.filter((x) => (!f.topic || x.topic === f.topic) && f.types.has(x.type) && (!q || `${x.q} ${(x.options || []).join(" ")} ${(x.details || []).join(" ")} ${x.sub || ""}`.toLowerCase().includes(q)));
  };
  const draw = (reset = true) => {
    if (reset) f.shown = PAGE;
    const base = FINAL_BANK.filter((x) => !f.topic || x.topic === f.topic);
    chips.replaceChildren(...BANK_TYPES.map((t) => h("button", { class: `chip ${f.types.has(t.key) ? "chip-active" : ""}`, title: t.desc, onclick: () => (f.types.has(t.key) ? f.types.delete(t.key) : f.types.add(t.key), draw()) }, `${t.icon} ${t.label} (${base.filter((x) => x.type === t.key).length})`)));
    const items = filtered();
    const tests = items.filter(isTest).length;
    info.textContent = `Tanlangan: ${items.length} ta (shundan test shaklida — ${tests} ta, ochiq savol va topshiriqlar — ${items.length - tests} ta)`;
    list.replaceChildren(...(items.length ? items.slice(0, f.shown).map((x, i) => itemCard(x, i + 1, f.answers)) : [h("p", { class: "muted" }, "Hech narsa topilmadi.")]));
    more.hidden = items.length <= f.shown;
    more.textContent = `Yana ko'rsatish (${Math.min(PAGE, items.length - f.shown)} ta, jami ${items.length})`;
  };

  const counts = BANK_TYPES.map((t) => [t, FINAL_BANK.filter((x) => x.type === t.key).length]);
  const totalTests = FINAL_BANK.filter(isTest).length;
  const title = () => `Turistik korxonalar faoliyati tahlili — yakuniy nazorat savollar banki${f.topic ? ` (${f.topic}-mavzu)` : ""}`;
  draw();
  mount(
    el,
    h("div", { class: "page-head" }, h("div", {},
      h("h1", {}, "🗂️ Savollar banki"),
      h("p", { class: "muted" }, `Yakuniy nazorat uchun ${FINAL_BANK.length} ta savol va topshiriq: ma'ruzalardagi nazorat savollari, testlar, interaktiv mashg'ulotlar, Kahoot (Live viktorina) savollari, amaliy masalalar va mustaqil ishlar — 18 mavzu bo'yicha.`))),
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
    chips,
    info,
    list,
    more,
    h("p", { class: "muted small" }, teacher
      ? "Yuklab olish joriy filtr bo'yicha ishlaydi (mavzu, tur, qidiruv). «Javoblarni ko'rsatish» belgilansa, faylga to'g'ri javoblar ham yoziladi. Bu bank asosida yakuniy nazorat uchun test variantlari tuziladi."
      : "Bu ro'yxat yakuniy nazoratga tayyorlanish uchun. To'g'ri javoblarni mavzu testlari, Live viktorina va amaliy mashg'ulotlarda tekshirishingiz mumkin.")
  );
}
