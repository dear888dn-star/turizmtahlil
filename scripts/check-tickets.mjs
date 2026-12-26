// Bilet konstruktori tekshiruvi: node scripts/check-tickets.mjs
// Turli sozlamalarda: avto sondagi biletlarda savol takrorlanmaydi, bir biletda mavzu takrorlanmaydi,
// bo'sh o'rin yo'q, almashtirish qoidalarni buzmaydi, natija seed bo'yicha takrorlanadi.
import { SLOT_TYPES, autoCount, generateTickets, replaceQuestion, ticketStats, poolFor } from "../public/data/ticket-builder.js";

let errors = 0;
const err = (m) => (errors++, console.log("❌", m));
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const cases = [
  { topics: range(1, 14), slots: ["nazorat", "nazorat", "nazorat"] },
  { topics: range(1, 18), slots: ["nazorat", "test", "amaliy"] },
  { topics: range(10, 18), slots: ["nazorat", "nazorat", "test", "test"] },
  { topics: range(1, 9), slots: ["interaktiv", "nazorat"] },
  { topics: [3, 7], slots: ["nazorat", "test"] },
];
for (const c of cases) {
  const n = autoCount(c.slots, c.topics);
  const label = `${c.slots.join("+")} / ${c.topics[0]}–${c.topics.at(-1)}`;
  if (n < 1) {
    err(`${label}: avto son 0`);
    continue;
  }
  for (const seed of ["1", "abc", "x9"]) {
    const t = generateTickets({ ...c, count: n, seed });
    const s = ticketStats(t);
    if (t.length !== n) err(`${label}: ${t.length} ta bilet, kerak ${n}`);
    if (s.repeated) err(`${label} (${seed}): avto sonda ${s.repeated} ta savol takrorlangan`);
    if (s.empty) err(`${label} (${seed}): ${s.empty} ta bo'sh o'rin`);
    // Mavzu takrori faqat mavzular soni o'rinlardan kam bo'lsa ruxsat
    if (s.sameTopic && c.topics.length >= c.slots.length) err(`${label} (${seed}): ${s.sameTopic} ta biletda mavzu takrorlangan`);
    for (const tk of t) tk.questions.forEach((q, i) => {
      if (q.type !== c.slots[i]) err(`${label}: ${tk.no}-bilet ${i + 1}-savol turi ${q.type}, kerak ${c.slots[i]}`);
      if (!c.topics.includes(q.topic)) err(`${label}: tanlanmagan mavzu ${q.topic}`);
    });
    const r = replaceQuestion(t, 0, 0, { ...c, seed: "r" });
    if (r[0].questions[0].id === t[0].questions[0].id && poolFor(c.slots[0], c.topics).length > n) err(`${label}: almashtirish savolni o'zgartirmadi`);
    const rs = ticketStats(r);
    if (rs.sameTopic > s.sameTopic) err(`${label}: almashtirishdan keyin mavzu takrorlandi`);
  }
  const a = JSON.stringify(generateTickets({ ...c, count: n, seed: "s" }));
  if (a !== JSON.stringify(generateTickets({ ...c, count: n, seed: "s" }))) err(`${label}: bir xil seed — har xil natija`);
  console.log(`ℹ️  ${label}: avto ${n} ta bilet`);
}
// Ko'proq bilet so'ralganda savollar teng takrorlanadi
const many = generateTickets({ topics: range(1, 14), slots: ["nazorat", "nazorat", "nazorat"], count: 66, seed: "m" });
const useCount = new Map();
for (const t of many) for (const q of t.questions) useCount.set(q.id, (useCount.get(q.id) || 0) + 1);
const vals = [...useCount.values()];
if (Math.max(...vals) - Math.min(...vals) > 1) err(`66 ta biletda savollar notekis ishlatilgan: ${Math.min(...vals)}–${Math.max(...vals)}`);
if (SLOT_TYPES.some((t) => !poolFor(t.key, range(1, 18)).length)) err("Ba'zi savol turlari uchun bank bo'sh");
console.log(errors ? `\n${errors} ta xato.` : "✅ Bilet konstruktori to'g'ri ishlaydi.");
process.exit(errors ? 1 : 0);
