// Bilet konstruktori — mantiq (brauzer va tekshiruv skripti uchun umumiy, DOMga bog'liq emas).
// O'qituvchi mavzularni, biletdagi savollar soni va turini (yozma savol, test, amaliy masala, interaktiv, mustaqil ish)
// va biletlar sonini tanlaydi; savollar «Savollar banki»dan olinadi.
// Taqsimlash qoidalari (muhimlik tartibida):
//   1) bir biletda bir savol ikki marta bo'lmaydi;
//   2) ixtiyoriy: bir biletdagi savollar har xil mavzudan;
//   3) savollar teng ishlatiladi (avval hech ishlatilmaganlari, keyin eng kam ishlatilganlari);
//   4) mavzular biletlar bo'ylab teng tarqaladi.
// Bir xil «seed» — bir xil natija (qayta aralashtirish uchun seed o'zgartiriladi).
import { FINAL_BANK, FINAL_TEST } from "./final-bank.js";

export const SLOT_TYPES = [
  { key: "nazorat", label: "Yozma savol", icon: "✍️" },
  { key: "test", label: "Test (4 variantli)", icon: "📝" },
  { key: "amaliy", label: "Amaliy masala", icon: "🧮" },
  { key: "interaktiv", label: "Interaktiv topshiriq", icon: "🧠" },
  { key: "mustaqil", label: "Mustaqil ish topshirig'i", icon: "🧩" },
];
export const MAX_SLOTS = 6;
export const MAX_TICKETS = 100;

const strip = (x) => ({ id: x.id, type: x.type === "kahoot" ? "test" : x.type, topic: x.topic, q: x.q, ...(x.options ? { options: x.options, correct: x.correct } : {}), ...(x.details?.length ? { details: x.details } : {}), ...(x.sub ? { sub: x.sub } : {}) });

/** Tanlangan tur va mavzular bo'yicha savollar to'plami. Test — sifati tekshirilgan yakuniy test savollaridan. */
export function poolFor(type, topics) {
  const set = new Set(topics);
  const src = type === "test" ? FINAL_TEST : FINAL_BANK.filter((x) => x.type === type);
  return src.filter((x) => set.has(x.topic)).map(strip);
}

/** Savollar takrorlanmaydigan eng ko'p biletlar soni (har tur bo'yicha: to'plam ÷ shu turdagi o'rinlar). */
export function autoCount(slots, topics) {
  if (!slots.length) return 0;
  const need = {};
  for (const s of slots) need[s] = (need[s] || 0) + 1;
  const n = Math.min(...Object.entries(need).map(([t, k]) => Math.floor(poolFor(t, topics).length / k)));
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

/** Hozirgi biletlar bo'yicha savollar va mavzular necha marta ishlatilgani. */
function usage(tickets) {
  const q = new Map(), t = new Map();
  for (const tk of tickets) for (const x of tk.questions) if (x) (q.set(x.id, (q.get(x.id) || 0) + 1), t.set(x.topic, (t.get(x.topic) || 0) + 1));
  return { q, t };
}

/** Bitta o'ringa eng mos savol: qoidalar bo'yicha ball, teng bo'lsa aralashtirilgan tartib. */
function pickBest(pool, { exclude, ticketTopics, distinct, use }) {
  let best = null, bestScore = Infinity;
  for (const x of pool) {
    if (exclude.has(x.id)) continue;
    const score = (distinct && ticketTopics.has(x.topic) ? 1e9 : 0) + (use.q.get(x.id) || 0) * 1e4 + (use.t.get(x.topic) || 0);
    if (score < bestScore) (best = x), (bestScore = score);
  }
  return best;
}

function generateOnce({ topics, slots, count, distinct, seed }) {
  const r = rng(seed);
  const pools = Object.fromEntries([...new Set(slots)].map((t) => [t, shuffle(poolFor(t, topics), r)]));
  // Savoli kam (zaxirasi tor) turdagi o'rinlar birinchi to'ldiriladi — mavzu to'qnashuvlari kamayadi
  const need = {};
  for (const t of slots) need[t] = (need[t] || 0) + 1;
  const order = slots.map((t, i) => i).sort((a, b) => pools[slots[a]].length / need[slots[a]] - pools[slots[b]].length / need[slots[b]] || a - b);
  const tickets = [];
  const use = { q: new Map(), t: new Map() };
  for (let k = 0; k < count; k++) {
    const questions = new Array(slots.length).fill(null);
    const exclude = new Set();
    const ticketTopics = new Set();
    for (const i of order) {
      const x = pickBest(pools[slots[i]], { exclude, ticketTopics, distinct, use });
      if (!x) continue;
      questions[i] = x;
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
 * Biletlar tuzish. Bir nechta urinish qilinadi (seed#0, seed#1, …) va eng yaxshisi olinadi:
 * avval takrorlangan savollar eng kam, keyin mavzusi takrorlangan biletlar eng kam. Natija seed bo'yicha takrorlanadi.
 * @param {{ topics: number[], slots: string[], count: number, distinct?: boolean, seed?: string }} o
 * @returns {{ no: number, questions: object[] }[]}
 */
export function generateTickets({ topics, slots, count, distinct = true, seed = "1" }) {
  const minRepeats = Math.max(0, count * slots.length - slots.reduce((n, t, i) => (slots.indexOf(t) === i ? n + poolFor(t, topics).length : n), 0));
  let best = null, bestScore = Infinity;
  for (let k = 0; k < 30; k++) {
    const t = generateOnce({ topics, slots, count, distinct, seed: `${seed}#${k}` });
    const s = ticketStats(t);
    const score = (s.empty * 1e6) + (Math.max(0, s.repeatedSlots - minRepeats) * 1e3) + s.sameTopic;
    if (score < bestScore) (best = t), (bestScore = score);
    if (score === 0) break;
  }
  return best;
}

/** Bitta savolni shu turdagi boshqa (eng kam ishlatilgan, biletdagi mavzulardan farqli) savolga almashtirish. */
export function replaceQuestion(tickets, ti, si, { topics, slots, distinct = true, seed = "r" }) {
  const type = slots[si];
  const cur = tickets[ti].questions[si];
  const use = usage(tickets);
  const others = tickets[ti].questions.filter((x, i) => x && i !== si);
  const pool = shuffle(poolFor(type, topics), rng(`${seed}|${ti}|${si}|${cur?.id}`));
  const x = pickBest(pool, { exclude: new Set([cur?.id, ...others.map((o) => o.id)]), ticketTopics: new Set(others.map((o) => o.topic)), distinct, use });
  if (!x) return tickets;
  return tickets.map((t, i) => (i !== ti ? t : { ...t, questions: t.questions.map((q, j) => (j === si ? x : q)) }));
}

/** Biletlar to'plami statistikasi: savollar soni, takrorlanganlar, mavzusi takrorlangan biletlar. */
export function ticketStats(tickets) {
  const { q } = usage(tickets);
  const repeated = [...q.values()].filter((n) => n > 1).length;
  const sameTopic = tickets.filter((t) => {
    const ts = t.questions.filter(Boolean).map((x) => x.topic);
    return new Set(ts).size < ts.length;
  }).length;
  const empty = tickets.reduce((n, t) => n + t.questions.filter((x) => !x).length, 0);
  // ortiqcha foydalanishlar soni (savol 3 marta ishlatilsa — 2)
  const repeatedSlots = [...q.values()].reduce((n, k) => n + Math.max(0, k - 1), 0);
  return { unique: q.size, repeated, sameTopic, empty, repeatedSlots };
}
