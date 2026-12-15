// Yakuniy nazorat (yozma ish) biletlari: har biletda 3 ta savol, savollar yozma ish savollaridan
// (written-questions.js — ma'ruza nazorat savollari asosida qayta ishlangan) 1..maxTopic mavzular bo'yicha olinadi.
// Tuzish qoidasi: savollar «savol raqami → mavzu» tartibida qatorga terilib, bilet k ga k, k+N, k+2N o'rindagi savollar
// beriladi (N — biletlar soni). Shu tufayli bir biletdagi 3 savol doim 3 xil mavzudan va fan bo'ylab tarqalgan bo'ladi;
// har bir savol kamida bir marta ishlatiladi.
import { WRITTEN } from "./written-questions.js";

export function buildTickets(maxTopic = 14) {
  const topics = Object.keys(WRITTEN).map(Number).filter((n) => n <= maxTopic).sort((a, b) => a - b);
  const perTopic = Math.max(...topics.map((t) => WRITTEN[t].length));
  const seq = [];
  for (let i = 0; i < perTopic; i++) for (const t of topics) if (WRITTEN[t][i]) seq.push({ topic: t, n: i + 1, q: WRITTEN[t][i] });
  const count = Math.ceil(seq.length / 3);
  const slot = (j) => seq[j % seq.length];
  const tickets = [];
  for (let k = 0; k < count; k++) {
    let qs = [slot(k), slot(k + count), slot(k + 2 * count)];
    // Ehtiyot uchun: mavzular takrorlansa (kam mavzu tanlanganda), qo'shni savol bilan almashtiriladi
    for (let s = 1; new Set(qs.map((x) => x.topic)).size < 3 && s < seq.length; s++) qs = [qs[0], qs[1], slot(k + 2 * count + s)];
    tickets.push({ no: k + 1, questions: qs.sort((a, b) => a.topic - b.topic) });
  }
  return { tickets, total: seq.length, topics };
}
