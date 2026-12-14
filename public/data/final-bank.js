// Yakuniy nazorat uchun savollar banki: ma'ruzalardagi nazorat savollari, test savollari, interaktiv mashg'ulotlar,
// Kahoot uslubidagi jonli viktorina (Live) savollari, amaliy masalalar va mustaqil ish topshiriqlari — bitta ro'yxatda.
// Har bir yozuv: { id, topic, topicTitle, type, sub?, q, options?, correct?, answer?, details? }.
import { TOPICS } from "./topics.js";

export const BANK_TYPES = [
  { key: "nazorat", label: "Nazorat savollari", icon: "❓", desc: "Ma'ruza oxiridagi nazorat savollari (ochiq javobli)" },
  { key: "test", label: "Test savollari", icon: "📝", desc: "Ma'ruza testlari (4 variantli, bitta to'g'ri javob)" },
  { key: "kahoot", label: "Kahoot (Live viktorina)", icon: "🎮", desc: "Jonli viktorinada beriladigan test savollari" },
  { key: "interaktiv", label: "Interaktiv mashg'ulotlar", icon: "🧠", desc: "Klaster, keys, moslashtirish, INSERT, FSMU va boshqalar" },
  { key: "amaliy", label: "Amaliy masalalar", icon: "🧮", desc: "Amaliy mashg'ulot hisob-kitob masalalari" },
  { key: "mustaqil", label: "Mustaqil ish topshiriqlari", icon: "🧩", desc: "Mustaqil ta'lim topshiriqlari" },
];

const KAHOOT_SUB = { extra: "Qo'shimcha test", auto: "Atama (glossariy)", formula: "Formula", calc: "Hisob-kitob" };
const METHOD_NAME = { cluster: "Klaster", ordering: "Tartiblash", case: "Keys-stadi", matching: "Moslashtirish", venn: "Venn diagrammasi", tchart: "T-jadval", insert: "INSERT", brainstorm: "Aqliy hujum", fsmu: "FSMU" };
const VENN = (m, k) => (k === "a" ? m.a : k === "b" ? m.b : "Ikkalasiga ham");

function methodItem(m) {
  const base = { sub: METHOD_NAME[m.type] || m.type, q: `${m.title}. ${m.instruction}` };
  switch (m.type) {
    case "cluster":
      return { ...base, details: [`Markaz: ${m.center}`], answer: (m.sample || []).join("; ") };
    case "ordering":
      return { ...base, answer: m.items.map((x, i) => `${i + 1}) ${x}`).join("; ") };
    case "case":
      return { ...base, details: [m.text, ...(m.questions || []).map((x, i) => `${i + 1}. ${x}`)], answer: m.model || "" };
    case "matching":
      return { ...base, details: m.pairs.map(([a]) => a), answer: m.pairs.map(([a, b]) => `${a} — ${b}`).join("; ") };
    case "venn":
      return { ...base, details: m.items.map(([x]) => x), answer: m.items.map(([x, k]) => `${x} — ${VENN(m, k)}`).join("; ") };
    case "tchart":
      return { ...base, details: [`Chap ustun: ${m.left}`, `O'ng ustun: ${m.right}`] };
    case "insert":
      return { ...base, details: m.sentences };
    case "brainstorm":
      return { ...base, answer: (m.examples || []).join("; ") };
    case "fsmu":
      return { ...base, details: [`Fikr: ${m.statement}`], answer: "F — fikringiz; S — sababi; M — misol; U — umumlashtirish" };
    default:
      return base;
  }
}

function build() {
  const out = [];
  const seenTests = new Set();
  for (const t of TOPICS) {
    const top = { topic: t.num, topicTitle: t.title };
    const add = (type, i, x) => out.push({ id: `${t.id}-${type}-${i + 1}`, type, ...top, ...x });
    t.questions.forEach((q, i) => add("nazorat", i, { q }));
    t.quiz.forEach((q, i) => add("test", i, { q: q.q, options: q.options, correct: q.correct }));
    // Live viktorina (Kahoot) banki: ma'ruza testlari allaqachon "test" turida — takrorlanmasin
    for (const q of t.quiz) seenTests.add(q.q);
    t.bank.filter((b) => b.kind !== "test" && !seenTests.has(b.q) && seenTests.add(b.q)).forEach((b, i) => add("kahoot", i, { sub: KAHOOT_SUB[b.kind] || "Test", q: b.q, options: b.options, correct: b.correct }));
    t.methods.forEach((m, i) => add("interaktiv", i, methodItem(m)));
    (t.practice?.tasks || []).forEach((p, i) =>
      add("amaliy", i, { sub: p.title, q: p.text, answer: [p.fields.map((f) => `${f.label}: ${String(f.value).replace(".", ",")}${f.unit ? ` ${f.unit}` : ""}`).join("; "), p.solution].filter(Boolean).join(". "), details: p.formula ? [`Formula: ${p.formula}`] : undefined })
    );
    t.selfStudy.forEach((s, i) => add("mustaqil", i, { sub: s.type, q: `${s.title}. ${s.description}` }));
  }
  return out;
}

export const FINAL_BANK = build();
export const isTest = (x) => Array.isArray(x.options) && Number.isInteger(x.correct);
