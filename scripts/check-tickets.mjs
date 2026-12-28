// Bilet konstruktori tekshiruvi: node scripts/check-tickets.mjs
// Turli sozlamalarda: avto sondagi biletlarda savol takrorlanmaydi, bir biletda mavzu takrorlanmaydi,
// bo'sh o'rin yo'q, o'rinning o'z mavzulari va turi hurmat qilinadi, chiqarib tashlangan savol tushmaydi,
// masalalar har biletda boshqa raqamlar bilan va javobi bilan, almashtirish qoidalarni buzmaydi, natija seed bo'yicha takrorlanadi.
import { SLOT_TYPES, autoCount, generateTickets, replaceQuestion, ticketStats, poolFor, toNewAlphabet } from "../public/data/ticket-builder.js";

let errors = 0;
const err = (m) => (errors++, console.log("❌", m));
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const S = (type, topics = []) => ({ type, topics, points: 10 });
const cases = [
  { topics: range(1, 14), slots: [S("nazorat"), S("nazorat"), S("nazorat")] },
  { topics: range(1, 18), slots: [S("nazorat"), S("test"), S("amaliy")] },
  { topics: range(10, 18), slots: [S("nazorat"), S("nazorat"), S("test"), S("test")] },
  { topics: range(1, 18), slots: [S("nazorat", range(1, 6)), S("nazorat", range(7, 12)), S("nazorat", range(13, 18)), S("any")] },
  { topics: range(1, 18), slots: [S("nazorat"), S("nazorat"), S("nazorat"), S("nazorat"), S("any")], excluded: ["t1-nazorat-1", "t2-nazorat-1"] },
  { topics: [3, 7], slots: [S("nazorat"), S("test")] },
];
for (const base of cases) {
  const c = { distinct: true, noRepeat: true, excluded: [], ...base };
  const n = autoCount(c);
  const label = `${c.slots.map((s) => s.type + (s.topics.length ? `[${s.topics[0]}–${s.topics.at(-1)}]` : "")).join("+")} / ${c.topics[0]}–${c.topics.at(-1)}`;
  if (n < 1) {
    err(`${label}: avto son 0`);
    continue;
  }
  for (const seed of ["1", "abc", "x9"]) {
    const t = generateTickets({ ...c, seed }, n);
    const s = ticketStats(t);
    if (t.length !== n) err(`${label}: ${t.length} ta bilet, kerak ${n}`);
    if (s.repeated) err(`${label} (${seed}): avto sonda ${s.repeated} ta savol takrorlangan`);
    if (s.empty) err(`${label} (${seed}): ${s.empty} ta bo'sh o'rin`);
    if (s.sameTopic && c.topics.length >= c.slots.length) err(`${label} (${seed}): ${s.sameTopic} ta biletda mavzu takrorlangan`);
    for (const tk of t) tk.questions.forEach((q, i) => {
      const slot = c.slots[i];
      const okType = slot.type === "any" ? ["amaliy", "case"].includes(q.type) : q.type === slot.type;
      if (!okType) err(`${label}: ${tk.no}-bilet ${i + 1}-o'rin turi ${q.type}, kerak ${slot.type}`);
      const allowed = slot.topics.length ? slot.topics : c.topics;
      if (!allowed.includes(q.topic)) err(`${label}: ${tk.no}-bilet ${i + 1}-o'rinda ruxsat etilmagan mavzu ${q.topic}`);
      if (c.excluded.includes(q.id)) err(`${label}: chiqarib tashlangan savol tushdi: ${q.id}`);
      if (q.type === "amaliy" && (!q.answer || !q.variant)) err(`${label}: masalada variant yoki javob yo'q (${q.id})`);
    });
    const r = replaceQuestion(t, 0, 0, { ...c, seed }, "r");
    if (r[0].questions[0].id === t[0].questions[0].id && poolFor(c.slots[0].type, c.slots[0].topics.length ? c.slots[0].topics : c.topics).length > n) err(`${label}: almashtirish savolni o'zgartirmadi`);
    if (ticketStats(r).sameTopic > s.sameTopic) err(`${label}: almashtirishdan keyin mavzu takrorlandi`);
  }
  if (JSON.stringify(generateTickets({ ...c, seed: "s" }, n)) !== JSON.stringify(generateTickets({ ...c, seed: "s" }, n))) err(`${label}: bir xil seed — har xil natija`);
  console.log(`ℹ️  ${label}: avto ${n} ta bilet`);
}
// Masala: bir xil topshiriq turli biletlarda — turli raqamlar
const mt = generateTickets({ topics: [2], slots: [S("amaliy")], distinct: true, noRepeat: false, excluded: [], seed: "v" }, 12);
const byTask = new Map();
for (const t of mt) {
  const q = t.questions[0];
  (byTask.get(q.id) || byTask.set(q.id, new Set()).get(q.id)).add(q.q);
}
if (![...byTask.values()].some((s) => s.size > 1)) err("Masala variantlari biletlarda farq qilmayapti");
// Ko'proq bilet so'ralganda savollar teng takrorlanadi
const many = generateTickets({ topics: range(1, 14), slots: [S("nazorat"), S("nazorat"), S("nazorat")], distinct: true, noRepeat: true, excluded: [], seed: "m" }, 66);
const useCount = new Map();
for (const t of many) for (const q of t.questions) useCount.set(q.id, (useCount.get(q.id) || 0) + 1);
const vals = [...useCount.values()];
if (Math.max(...vals) - Math.min(...vals) > 1) err(`66 ta biletda savollar notekis ishlatilgan: ${Math.min(...vals)}–${Math.max(...vals)}`);
if (SLOT_TYPES.some((t) => !poolFor(t.key, range(1, 18)).length)) err("Ba'zi savol turlari uchun bank bo'sh");
if (toNewAlphabet("o'z mablag'i, ta'sir") !== "oʻz mablagʻi, taʼsir") err(`Yangi alifbo: ${toNewAlphabet("o'z mablag'i, ta'sir")}`);
console.log(errors ? `\n${errors} ta xato.` : "✅ Bilet konstruktori to'g'ri ishlaydi.");
process.exit(errors ? 1 : 0);
