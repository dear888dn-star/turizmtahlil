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
// Faqat savollar bankidagi test shaklidagi savollardan tanlanadi (scripts/check-final-test.mjs tekshiradi).
// Kiritilmaydi: amaliy masalalardan olingan ko'p bosqichli hisob-kitob savollari (kalkulyatorsiz yechib bo'lmaydi),
// «… masalasida qaysi formula» savollari (masala matnisiz mantiqsiz) va quyidagi ro'yxatdagi savollar.
// Atama savollari: har bir atamadan bittasi, faqat «Qaysi tushuncha ta'rifi» shaklida.
// To'g'ri javob o'rni A/B/C/D bo'yicha teng taqsimlanadi («hammasi», «barcha» kabi variantli savollardan tashqari).
export const FINAL_TEST_SIZE = 500;
const KEEP_ORDER = /barcha|hammasi|yuqoridagi|hech biri|to'g'ri javob yo'q|a va b|b va c/i;
export const FINAL_EXCLUDE = new Set([
  // kitob tuzilishi / muallif fikri haqidagi savollar — bilimni tekshirmaydi
  "Kitob muallifi auditorlarning tahlilni bilish darajasi haqida nima deydi?",
  "Kitobdagi XVII bob paragraflari amalda qaysi mavzuni yoritadi?",
  // kalkulyatorsiz yechib bo'lmaydigan, yaqin variantli hisob-kitob
  "Uzoq muddatli 2 600, qisqa muddatli 1 500, kreditorlik 1 300. Uzoq muddatli ulushi?",
  "Jami majburiyat 5 200, uzoq muddatli 2 700, aylanma aktivlar 6 000. Aylanma aktivlardagi tashqi mablag' ulushi?",
  // tez o'zgaradigan ko'rsatkich (muayyan oydagi stavka)
  "Markaziy bankning asosiy stavkasi 2026-yil sentyabrida qancha edi?",
]);
const SKIP_SUB = new Set(["Hisob-kitob", "Formula"]);

function selectTests(size) {
  const tests = FINAL_BANK.filter((x) => isTest(x) && !SKIP_SUB.has(x.sub) && !FINAL_EXCLUDE.has(x.q));
  const topics = [...new Set(tests.map((x) => x.topic))];
  // Atama savollari: atama kaliti bo'yicha juftlash, navbatma-navbat yo'nalish tanlash
  const termOf = (x) => (/— bu…$/.test(x.q) ? x.q.match(/^«(.+)» — bu…$/)?.[1] : x.options[x.correct]);
  const prio = new Map();
  for (const t of topics) {
    const gl = tests.filter((x) => x.topic === t && x.sub === "Atama (glossariy)");
    const terms = [...new Set(gl.map(termOf))];
    terms.forEach((term) => {
      const pair = gl.filter((x) => termOf(x) === term);
      // Faqat «ta'rif → atama» shakli: variantlarda boshqa atamalarning ta'riflari ko'rinmaydi,
      // shuning uchun bir savol boshqasining javobini aytib qo'ymaydi
      const first = pair.find((x) => !/— bu…$/.test(x.q));
      for (const x of pair) prio.set(x.id, x === first ? 1 : 2);
    });
  }
  // Ta'rif savoli boshqa test savolining javobini ochib qo'ymasin: atama shu mavzudagi oddiy test savolida
  // yoki uning to'g'ri javobida uchrasa, bu ta'rif savoli olinmaydi (o'zak bo'yicha solishtiriladi)
  const norm = (s) => String(s).toLowerCase().replace(/[“”«»"'‘’ʻʼ]/g, "").replace(/\s+/g, " ").trim();
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  // Atama variantlari: to'liq nomi, qavssiz nomi va qavs ichidagi qisqartmasi (masalan «ROS»); har so'z o'zagi bo'yicha
  const patterns = (term) => {
    const t = norm(term);
    const parts = [t.replace(/\(.*?\)/g, "").trim(), ...[...t.matchAll(/\(([^)]+)\)/g)].map((m) => m[1])].filter((x) => x.length >= 3 && x.length < 40);
    return parts.map((p) => new RegExp("(^|[^a-z])" + p.split(" ").map((w) => esc(w.slice(0, Math.max(4, w.length - 3)))).join("\\S*\\s+") + "", "i"));
  };
  const base = tests.filter((x) => x.type === "test" || x.sub === "Qo'shimcha test");
  for (const x of tests) {
    if (prio.get(x.id) !== 1) continue;
    const re = patterns(termOf(x));
    if (base.some((b) => b.topic === x.topic && re.some((r) => r.test(norm(b.q)) || r.test(norm(b.options[b.correct]))))) prio.set(x.id, 4);
  }
  const p = (x) => (x.type === "test" || x.sub === "Qo'shimcha test" ? 0 : prio.get(x.id) ?? 3);
  const picked = tests.filter((x) => p(x) === 0);
  // Bir atamaning ikkinchi yo'nalishi (p = 2) olinmaydi — bitta atama testda bir marta
  const queues = new Map(topics.map((t) => [t, tests.filter((x) => x.topic === t && [1, 3, 4].includes(p(x))).sort((a, b) => p(a) - p(b))]));
  const count = new Map(topics.map((t) => [t, picked.filter((x) => x.topic === t).length]));
  while (picked.length < size) {
    const t = topics.filter((t) => queues.get(t).length).sort((a, b) => count.get(a) - count.get(b) || a - b)[0];
    if (t === undefined) break;
    picked.push(queues.get(t).shift());
    count.set(t, count.get(t) + 1);
  }
  const order = new Map(FINAL_BANK.map((x, i) => [x.id, i]));
  picked.sort((a, b) => a.topic - b.topic || order.get(a.id) - order.get(b.id));
  return picked.map((x, i) => {
    const target = (i * 7 + x.topic) % 4;
    if (KEEP_ORDER.test(x.options.join(" ")) || x.correct === target) return { ...x, n: i + 1 };
    const options = [...x.options];
    [options[target], options[x.correct]] = [options[x.correct], options[target]];
    return { ...x, options, correct: target, n: i + 1 };
  });
}

// ---------- Qiyinlik darajasi: 4 daraja × 125 ta ----------
// 1 — oson (bilish), 2 — o'rta (tushunish), 3 — qiyin (qo'llash: formula, talqin),
// 4 — murakkab (tahlil: hisob-kitob, vaziyat). Ball: savol turi + chalg'ituvchi variantlar ishonarliligi;
// savollar ball bo'yicha tartiblanib, teng 4 guruhga bo'linadi.
export const LEVELS = [
  { n: 1, name: "Oson", desc: "Tushuncha va faktni bilish" },
  { n: 2, name: "O'rta", desc: "Tushunish, ishonarli variantlar orasidan tanlash" },
  { n: 3, name: "Qiyin", desc: "Qo'llash: formula va talqin" },
  { n: 4, name: "Murakkab", desc: "Tahlil: hisob-kitob va vaziyatli savollar" },
];
const WEAK = /^(Faqat|Hech|Ahamiyatsiz|Nolga|Ikki baravar|Ikki barobar|Xavf yo'q|Bog'liq emas|Tasodifiy|Har doim|Doim|Ta'sir qilmaydi|O'zgarmaydi|Muhim emas)/i;
const SILLY = /xodim|reklama|ofis|soliq(ni|qa) (bekor|kamayt)|kassa tekshir|inventarizatsiya|mebel/i;
export function difficultyScore(x) {
  const q = x.q, o = x.options, d = o.filter((_, j) => j !== x.correct);
  const nums = (q.match(/\d[\d ]*(?:,\d+)?/g) || []).filter((s) => s.trim().length >= 2 || /[×%]/.test(q));
  const calc = nums.length >= 2 && /\?|qancha|necha/.test(q) && o.every((s) => /^[−+\-]?[\d ]+(,\d+)?\s*(%|mln|ming|kun|ta|turist|soat|marta)?/.test(s.trim()) || /^\d/.test(s));
  const formula = !calc && o.filter((s) => /[\/×−+=]/.test(s)).length >= 3;
  const scen = !calc && (q.length > 85 || /bo'lsa|oshdi|tushdi|kamaydi|o'sdi|Turfirma|firma/.test(q));
  let s = calc ? 3 : scen ? 2 : formula ? 1.6 : 1;
  if (calc && (q.match(/\d[\d ]*(?:,\d+)?/g) || []).length >= 4) s += 1;
  s += (3 - d.filter((v) => WEAK.test(v) || SILLY.test(v)).length) * 0.35;
  if (o[x.correct].length / Math.max(...d.map((v) => v.length)) > 1.8) s -= 0.4;
  return s;
}
function withLevels(list) {
  const per = list.length / 4;
  const ranked = [...list].sort((a, b) => difficultyScore(a) - difficultyScore(b) || a.n - b.n);
  const lv = new Map(ranked.map((x, i) => [x.id, 1 + Math.floor(i / per)]));
  // Tartib: avval daraja, so'ng mavzu — 1–125: 1-daraja, 126–250: 2-daraja va h.k.
  return list
    .map((x) => ({ ...x, level: lv.get(x.id) }))
    .sort((a, b) => a.level - b.level || a.topic - b.topic || a.n - b.n)
    .map((x, i) => ({ ...x, n: i + 1 }));
}

export const FINAL_TEST = withLevels(selectTests(FINAL_TEST_SIZE));
