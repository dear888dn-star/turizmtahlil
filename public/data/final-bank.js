// Yakuniy nazorat uchun savollar banki: yozma ish savollari (ma'ruza nazorat savollari asosida qayta ishlangan), test savollari, interaktiv mashg'ulotlar,
// Kahoot uslubidagi jonli viktorina (Live) savollari, amaliy masalalar va mustaqil ish topshiriqlari — bitta ro'yxatda.
// Har bir yozuv: { id, topic, topicTitle, type, sub?, q, options?, correct?, answer?, details? }.
import { TOPICS } from "./topics.js";
import { WRITTEN } from "./written-questions.js";

export const BANK_TYPES = [
  { key: "nazorat", label: "Yozma ish savollari", icon: "✍️", desc: "Yakuniy nazoratda yozma ish uchun: kengaytirilgan, tahliliy javob talab qiladi" },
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
    (WRITTEN[t.num] || t.questions).forEach((q, i) => add("nazorat", i, { q }));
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

// ---------- Yakuniy nazorat: 500 ta test ----------
// Tanlash tartibi: 1) ma'ruza testlari, qo'shimcha testlar va formula savollari — hammasi;
// 2) qolgan o'rinlar mavzular bo'yicha navbatma-navbat to'ldiriladi: hisob-kitob (har ko'rsatkichdan bittadan) →
// atama ta'rifi («… — bu…») → ta'rifdan atamani topish → qolgan hisob-kitob variantlari.
// To'g'ri javob o'rni A/B/C/D bo'yicha teng taqsimlanadi («barcha javoblar» kabi variantli savollardan tashqari).
export const FINAL_TEST_SIZE = 500;
const KEEP_ORDER = /barcha|hammasi|yuqoridagi|hech biri|to'g'ri javob yo'q|a va b|b va c/i;

function selectTests(size) {
  const tests = FINAL_BANK.filter(isTest);
  const topics = [...new Set(tests.map((x) => x.topic))];
  const prio = (x) => {
    if (x.type === "test" || x.sub === "Qo'shimcha test" || x.sub === "Formula") return 0;
    if (x.sub === "Hisob-kitob") return 1;
    if (x.sub === "Atama (glossariy)") return /— bu…$/.test(x.q) ? 2 : 3;
    return 4;
  };
  const picked = tests.filter((x) => prio(x) === 0);
  // Hisob-kitob: bir mavzudagi bir xil ko'rsatkich (variantlari) — birinchisi 1-navbatda, qolganlari oxirida
  const seenCalc = new Set();
  const queues = new Map(topics.map((t) => [t, []]));
  for (const x of tests) {
    if (prio(x) === 0) continue;
    let p = prio(x);
    if (p === 1) {
      const key = `${x.topic}|${(x.q.match(/«([^»]+)» nechaga teng\?$/) || [])[1]}`;
      if (seenCalc.has(key)) p = 4;
      else seenCalc.add(key);
    }
    queues.get(x.topic).push([p, x]);
  }
  for (const q of queues.values()) q.sort((a, b) => a[0] - b[0]);
  // Mavzular bo'yicha muvozanat: har qadamda eng kam savoli bor mavzuga navbat
  const count = new Map(topics.map((t) => [t, picked.filter((x) => x.topic === t).length]));
  while (picked.length < size) {
    const t = topics.filter((t) => queues.get(t).length).sort((a, b) => count.get(a) - count.get(b) || a - b)[0];
    if (t === undefined) break;
    picked.push(queues.get(t).shift()[1]);
    count.set(t, count.get(t) + 1);
  }
  const order = new Map(tests.map((x, i) => [x.id, i]));
  picked.sort((a, b) => a.topic - b.topic || order.get(a.id) - order.get(b.id));
  // To'g'ri javob o'rnini aylantirib taqsimlash
  return picked.map((x, i) => {
    const target = (i * 7 + x.topic) % 4;
    if (KEEP_ORDER.test(x.options.join(" ")) || x.correct === target) return { ...x, n: i + 1 };
    const options = [...x.options];
    [options[target], options[x.correct]] = [options[x.correct], options[target]];
    return { ...x, options, correct: target, n: i + 1 };
  });
}

export const FINAL_TEST = selectTests(FINAL_TEST_SIZE);
