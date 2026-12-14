// "Savollar banki": yakuniy nazorat uchun barcha savol va topshiriqlar — yozma ish savollari, testlar,
// interaktiv mashg'ulotlar, Kahoot (Live) savollari, amaliy masalalar, mustaqil ishlar.
// Bu oynada faqat savollar: javoblar, 500 talik test va Word/Excel fayllar — o'qituvchi panelida («Savollar banki fayllari»).
// Talaba uchun: faqat platformada ko'rish — nusxa olish, belgilash, chop etish, saqlash bloklanadi, suv belgisi qo'yiladi.
import { h, mount } from "../ui.js";
import { session, api } from "../api.js";
import { TOPICS } from "../../data/topics.js";
import { FINAL_BANK, BANK_TYPES, isTest } from "../../data/final-bank.js";

const PAGE = 60;
const typeOf = (k) => BANK_TYPES.find((t) => t.key === k);

function itemCard(x, n) {
  const t = typeOf(x.type);
  return h("article", { class: "card bank-item" },
    h("div", { class: "row wrap bank-meta" },
      h("b", { class: "bank-num" }, `${n}.`),
      h("span", { class: "chip" }, `${t.icon} ${t.label}`),
      h("span", { class: "chip chip-soft" }, `${x.topic}-mavzu`),
      x.sub ? h("span", { class: "chip chip-soft" }, x.sub) : null),
    h("p", { class: "bank-q" }, x.q),
    x.details?.length ? h("ul", { class: "bank-details" }, x.details.map((d) => h("li", {}, d))) : null,
    isTest(x) ? h("ol", { class: "bank-options", type: "A" }, x.options.map((o) => h("li", {}, o))) : null);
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
  // O'qituvchi ekanligi server orqali tekshiriladi (faqat himoyani o'chirish uchun)
  const me = await api.get("me").catch(() => null);
  const teacher = me?.role === "teacher";
  const f = { topic: 0, types: new Set(BANK_TYPES.map((t) => t.key)), q: "", shown: PAGE };
  const list = h("div", { class: "stack" });
  const info = h("p", { class: "muted small" });
  const chips = h("div", { class: "chips" });
  const more = h("button", { class: "btn ghost", onclick: () => ((f.shown += PAGE), draw(false)) });
  const filtered = () => {
    const q = f.q.trim().toLowerCase();
    return FINAL_BANK.filter((x) => (!f.topic || x.topic === f.topic) && f.types.has(x.type) && (!q || `${x.q} ${(x.options || []).join(" ")} ${(x.details || []).join(" ")} ${x.sub || ""}`.toLowerCase().includes(q)));
  };
  const draw = (reset = true) => {
    if (reset) f.shown = PAGE;
    const base = FINAL_BANK.filter((x) => !f.topic || x.topic === f.topic);
    chips.replaceChildren(...BANK_TYPES.map((t) => h("button", { class: `chip ${f.types.has(t.key) ? "chip-active" : ""}`, title: t.desc, onclick: () => (f.types.has(t.key) ? f.types.delete(t.key) : f.types.add(t.key), draw()) }, `${t.icon} ${t.label} (${base.filter((x) => x.type === t.key).length})`)));
    const items = filtered();
    info.textContent = `Tanlangan: ${items.length} ta savol va topshiriq`;
    list.replaceChildren(...(items.length ? items.slice(0, f.shown).map((x, i) => itemCard(x, i + 1)) : [h("p", { class: "muted" }, "Hech narsa topilmadi.")]));
    more.hidden = items.length <= f.shown;
    more.textContent = `Yana ko'rsatish (${Math.min(PAGE, items.length - f.shown)} ta, jami ${items.length})`;
  };
  draw();
  mount(
    el,
    h("div", { class: "page-head" }, h("div", {},
      h("h1", {}, "🗂️ Savollar banki"),
      h("p", { class: "muted" }, `Yakuniy nazoratga tayyorlanish uchun ${FINAL_BANK.length} ta savol va topshiriq — 18 mavzu bo'yicha.`))),
    h("div", { class: "card row wrap" },
      h("label", { class: "field" }, h("span", {}, "Mavzu"), h("select", { onchange: (e) => ((f.topic = Number(e.target.value)), draw()) },
        h("option", { value: "0" }, "Barcha mavzular"), TOPICS.map((t) => h("option", { value: String(t.num) }, `${t.num}. ${t.title}`)))),
      h("label", { class: "field grow" }, h("span", {}, "Qidirish"), h("input", { type: "search", placeholder: "Savol matni bo'yicha…", oninput: (e) => ((f.q = e.target.value), draw()) }))),
    chips,
    info,
    list,
    more,
    teacher
      ? h("p", { class: "muted small" }, "Javoblar, 500 talik yakuniy test va Word/Excel fayllar: ", h("a", { href: "#/teacher/bank-files" }, "Panel → Savollar banki fayllari"), ".")
      : h("p", { class: "muted small" }, "🔒 Savollar banki faqat platformada ko'rish uchun: nusxa olish, chop etish va saqlash o'chirilgan.")
  );
  return teacher ? null : protect(el);
}
