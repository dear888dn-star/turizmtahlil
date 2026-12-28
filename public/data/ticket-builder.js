// Bilet konstruktori — mantiq (brauzer va tekshiruv skripti uchun umumiy, DOMga bog'liq emas).
// Bilet o'rinlari (slots): har birining turi, ixtiyoriy o'z mavzulari va bali bor. Savollar «Savollar banki»dan,
// masalalar — amaliy mashg'ulotlardan (har biletga boshqa raqamli variant), keyslar — interaktiv keys-stadilardan.
// Taqsimlash qoidalari (muhimlik tartibida):
//   1) bir biletda bir savol ikki marta bo'lmaydi;
//   2) ixtiyoriy: bir biletdagi savollar har xil mavzudan;
//   3) ixtiyoriy («takrorlanmasin»): savollar teng ishlatiladi (avval ishlatilmaganlari);
//   4) mavzular biletlar bo'ylab teng tarqaladi.
// Bir xil «seed» — bir xil natija.
import { FINAL_BANK, FINAL_TEST } from "./final-bank.js";
import { TOPICS } from "./topics.js";
import { practiceFor, variantNumber } from "./practice-variants.js";

export const SLOT_TYPES = [
  { key: "nazorat", label: "Yozma savol", icon: "✍️" },
  { key: "test", label: "Test (4 variantli)", icon: "📝" },
  { key: "amaliy", label: "Masala (har biletda boshqa raqamlar)", icon: "🧮" },
  { key: "case", label: "Keys (vaziyatli topshiriq)", icon: "💼" },
  { key: "any", label: "Masala yoki keys (tasodifiy)", icon: "🎲" },
  { key: "interaktiv", label: "Interaktiv topshiriq", icon: "🧠" },
  { key: "mustaqil", label: "Mustaqil ish topshirig'i", icon: "🧩" },
];
export const MAX_SLOTS = 8;
export const MAX_TICKETS = 300;

const strip = (x, type = x.type) => ({ id: x.id, type, topic: x.topic, q: x.q, ...(x.options ? { options: x.options, correct: x.correct } : {}), ...(x.details?.length ? { details: x.details } : {}), ...(x.sub ? { sub: x.sub } : {}) });

// Masalalar: amaliy mashg'ulot topshiriqlari (asl matn — namuna; biletga variant raqamlari bilan tushadi)
const PROBLEMS = TOPICS.flatMap((t) => (t.practice?.tasks || []).map((task) => ({ id: `masala-${task.id}`, type: "amaliy", topic: t.num, taskId: task.id, sub: task.title, q: task.text })));
const CASES = FINAL_BANK.filter((x) => x.type === "interaktiv" && x.sub === "Keys-stadi").map((x) => strip(x, "case"));

/** Bankdagi barcha nomzodlar (tur bo'yicha). */
function allOf(type) {
  if (type === "test") return FINAL_TEST.map((x) => strip(x, "test"));
  if (type === "amaliy") return PROBLEMS;
  if (type === "case") return CASES;
  if (type === "any") return [...PROBLEMS, ...CASES];
  return FINAL_BANK.filter((x) => x.type === type).map((x) => strip(x));
}

/** O'rin uchun savollar to'plami: o'rinning o'z mavzulari (bo'lmasa — umumiy mavzular), chiqarib tashlanganlarsiz. */
export function poolFor(type, topics, excluded = []) {
  const set = new Set(topics);
  const ex = new Set(excluded);
  return allOf(type).filter((x) => set.has(x.topic) && !ex.has(x.id));
}
const slotTopics = (slot, cfg) => (slot.topics?.length ? slot.topics : cfg.topics);
const slotPool = (slot, cfg) => poolFor(slot.type, slotTopics(slot, cfg), cfg.excluded);

/** Bank ro'yxati (chiqarib tashlash oynasi uchun): tanlangan turlar bo'yicha. */
export const bankFor = (types) => [...new Set(types.flatMap((t) => (t === "any" ? ["amaliy", "case"] : [t])))].flatMap(allOf);

/** Savollar takrorlanmaydigan eng ko'p biletlar soni. */
export function autoCount(cfg) {
  if (!cfg.slots.length) return 0;
  const groups = new Map();
  for (const s of cfg.slots) {
    const key = `${s.type}|${slotTopics(s, cfg).join(",")}`;
    const g = groups.get(key) || { n: 0, size: slotPool(s, cfg).length };
    g.n++;
    groups.set(key, g);
  }
  const n = Math.min(...[...groups.values()].map((g) => Math.floor(g.size / g.n)));
  return Math.max(0, Math.min(MAX_TICKETS, n));
}

function rng(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (arr, r) => {
  const x = [...arr];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};

/** Masalaga biletga xos raqamli variant beradi (javobi bilan). Boshqa turlar o'zgarishsiz. */
export function materialize(x, variantSeed) {
  if (!x || x.type !== "amaliy" || !x.taskId) return x;
  const v = practiceFor(x.topic, variantSeed);
  const t = v?.tasks.find((k) => k.id === x.taskId);
  if (!t) return x;
  const num = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
  // Shartda savol bo'lmasa — nimani topish kerakligi qo'shiladi; masala nomi boshida
  const asks = /hisoblang|toping|aniqlang|baholang|tuzing|taqsimlang|\?/i.test(t.text);
  const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  const text = `${t.title ? `${t.title}. ` : ""}${t.text}${asks ? "" : ` Toping: ${t.fields.map((f) => lower(f.label)).join("; ")}.`}`;
  return { ...x, q: text, variant: variantNumber(variantSeed, x.topic), answer: t.fields.map((f) => `${f.label}: ${num(f.value)}${f.unit ? ` ${f.unit}` : ""}`).join("; ") };
}

/** Hozirgi biletlar bo'yicha savollar (asos id) va mavzular necha marta ishlatilgani. */
function usage(tickets) {
  const q = new Map(), t = new Map();
  for (const tk of tickets) for (const x of tk.questions) if (x) (q.set(x.id, (q.get(x.id) || 0) + 1), t.set(x.topic, (t.get(x.topic) || 0) + 1));
  return { q, t };
}

function pickBest(pool, { exclude, ticketTopics, distinct, noRepeat, use, r }) {
  let best = null, bestScore = Infinity;
  for (const x of pool) {
    if (exclude.has(x.id)) continue;
    const score = (distinct && ticketTopics.has(x.topic) ? 1e9 : 0) + (noRepeat ? (use.q.get(x.id) || 0) * 1e4 + (use.t.get(x.topic) || 0) : r() * 10);
    if (score < bestScore) (best = x), (bestScore = score);
  }
  return best;
}

function generateOnce(cfg, count, seed) {
  const r = rng(seed);
  const distinct = cfg.distinct !== false;
  const noRepeat = cfg.noRepeat !== false;
  const pools = cfg.slots.map((s) => shuffle(slotPool(s, cfg), r));
  // To'plami tor o'rinlar birinchi to'ldiriladi — mavzu to'qnashuvlari kamayadi
  const order = cfg.slots.map((_, i) => i).sort((a, b) => pools[a].length - pools[b].length || a - b);
  const tickets = [];
  const use = { q: new Map(), t: new Map() };
  for (let k = 0; k < count; k++) {
    const questions = new Array(cfg.slots.length).fill(null);
    const exclude = new Set();
    const ticketTopics = new Set();
    for (const i of order) {
      const x = pickBest(pools[i], { exclude, ticketTopics, distinct, noRepeat, use, r });
      if (!x) continue;
      questions[i] = materialize(x, `${cfg.seed || "1"}|${k + 1}|${i}`);
      exclude.add(x.id);
      ticketTopics.add(x.topic);
      use.q.set(x.id, (use.q.get(x.id) || 0) + 1);
      use.t.set(x.topic, (use.t.get(x.topic) || 0) + 1);
    }
    tickets.push({ no: k + 1, questions });
  }
  return tickets;
}

/**
 * Biletlar tuzish. cfg: { topics, slots: [{ type, topics?, points? }], distinct, noRepeat, excluded, seed }.
 * Bir nechta urinishdan eng yaxshisi olinadi (bo'sh o'rin → ortiqcha takror → mavzu to'qnashuvi eng kam).
 */
export function generateTickets(cfg, count) {
  const seed = cfg.seed || "1";
  // Har bir (tur, mavzular) guruhi uchun muqarrar takrorlar soni
  const groups = new Map();
  cfg.slots.forEach((s) => {
    const key = `${s.type}|${slotTopics(s, cfg).join(",")}`;
    const g = groups.get(key) || { n: 0, size: slotPool(s, cfg).length };
    g.n++;
    groups.set(key, g);
  });
  const minRepeats = [...groups.values()].reduce((n, g) => n + Math.max(0, count * g.n - g.size), 0);
  let best = null, bestScore = Infinity;
  for (let k = 0; k < 30; k++) {
    const t = generateOnce(cfg, count, `${seed}#${k}`);
    const s = ticketStats(t);
    const score = s.empty * 1e6 + Math.max(0, s.repeatedSlots - minRepeats) * 1e3 * (cfg.noRepeat === false ? 0 : 1) + s.sameTopic;
    if (score < bestScore) (best = t), (bestScore = score);
    if (score === 0) break;
  }
  return best;
}

/** Bitta savolni shu o'rindagi boshqa (eng kam ishlatilgan, biletdagi mavzulardan farqli) savolga almashtirish. */
export function replaceQuestion(tickets, ti, si, cfg, salt = "r") {
  const cur = tickets[ti].questions[si];
  const use = usage(tickets);
  const others = tickets[ti].questions.filter((x, i) => x && i !== si);
  const r = rng(`${salt}|${ti}|${si}|${cur?.id}`);
  const pool = shuffle(slotPool(cfg.slots[si], cfg), r);
  const x = pickBest(pool, { exclude: new Set([cur?.id, ...others.map((o) => o.id)]), ticketTopics: new Set(others.map((o) => o.topic)), distinct: cfg.distinct !== false, noRepeat: true, use, r });
  if (!x) return tickets;
  return setQuestion(tickets, ti, si, x, cfg, salt);
}

/** Savolni qo'lda o'rnatish (masala bo'lsa — biletga xos variant bilan). */
export function setQuestion(tickets, ti, si, x, cfg, salt = "m") {
  const q = materialize(x, `${cfg.seed || "1"}|${ti + 1}|${si}|${salt}`);
  return tickets.map((t, i) => (i !== ti ? t : { ...t, questions: t.questions.map((qq, j) => (j === si ? q : qq)) }));
}

/** Biletlar to'plami statistikasi. */
export function ticketStats(tickets) {
  const { q } = usage(tickets);
  const repeated = [...q.values()].filter((n) => n > 1).length;
  const repeatedSlots = [...q.values()].reduce((n, k) => n + Math.max(0, k - 1), 0);
  const sameTopic = tickets.filter((t) => {
    const ts = t.questions.filter(Boolean).map((x) => x.topic);
    return new Set(ts).size < ts.length;
  }).length;
  const empty = tickets.reduce((n, t) => n + t.questions.filter((x) => !x).length, 0);
  return { unique: q.size, repeated, repeatedSlots, sameTopic, empty };
}

/** Yangi o'zbek lotin alifbosi: oʻ, gʻ (U+02BB) va tutuq belgisi ʼ (U+02BC). */
export function toNewAlphabet(s) {
  return String(s ?? "")
    .replace(/([oOgG])['’‘`ʻʼ´]/g, (_, ch) => `${ch}ʻ`)
    .replace(/(?<=\p{L})['’‘`´ʼ](?=\p{L})/gu, "ʼ");
}
