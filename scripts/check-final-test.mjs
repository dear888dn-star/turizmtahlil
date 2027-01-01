// Yakuniy test (500) tekshiruvi: node scripts/check-final-test.mjs
// 1) har bir savol aynan savollar bankida bor (matni, variantlari va to'g'ri javobi bir xil);
// 2) 500 ta, takrorlanmaydi, har birida 4 ta har xil variant;
// 3) hisob-kitob va formula savollari, chiqarib tashlangan savollar yo'q; bir atama ikki marta yo'q;
// 4) mavzular va to'g'ri javob harflari bo'yicha muvozanat; ko'p raqamli savollar ro'yxati (qo'lda ko'rish uchun).
import { FINAL_BANK, FINAL_TEST, FINAL_TEST_SIZE, FINAL_EXCLUDE, isTest } from "../public/data/final-bank.js";

let errors = 0;
const err = (m) => (errors++, console.log("❌", m));
const bank = new Map(FINAL_BANK.map((x) => [x.id, x]));

if (FINAL_TEST.length !== FINAL_TEST_SIZE) err(`Testlar soni ${FINAL_TEST.length}, kerak ${FINAL_TEST_SIZE}`);
const qs = new Set();
const terms = new Set();
for (const x of FINAL_TEST) {
  const b = bank.get(x.id);
  if (!b || !isTest(b)) err(`${x.n}: bankda yo'q (${x.id})`);
  else {
    if (b.q !== x.q) err(`${x.n}: matni bankdagidan farq qiladi`);
    if ([...b.options].sort().join("|") !== [...x.options].sort().join("|")) err(`${x.n}: variantlari bankdagidan farq qiladi`);
    if (b.options[b.correct] !== x.options[x.correct]) err(`${x.n}: to'g'ri javob bankdagidan farq qiladi`);
  }
  if (qs.has(x.q)) err(`${x.n}: takror savol`);
  qs.add(x.q);
  if (new Set(x.options).size !== 4) err(`${x.n}: variantlar 4 ta har xil emas`);
  if (x.sub === "Hisob-kitob" || x.sub === "Formula") err(`${x.n}: ${x.sub} savoli kirib qolgan`);
  if (FINAL_EXCLUDE.has(x.q)) err(`${x.n}: chiqarib tashlangan savol`);
  if (x.sub === "Atama (glossariy)") {
    const term = /— bu…$/.test(x.q) ? x.q.match(/^«(.+)» — bu…$/)[1] : x.options[x.correct];
    if (terms.has(`${x.topic}|${term}`)) err(`${x.n}: «${term}» atamasi ikki marta`);
    terms.add(`${x.topic}|${term}`);
  }
}
const byTopic = {};
for (const x of FINAL_TEST) byTopic[x.topic] = (byTopic[x.topic] || 0) + 1;
const counts = Object.values(byTopic);
// Mavzular orasidagi farq ≤ 8: javobni ochib qo'yadigan ta'rif savollari olinmagani uchun mavzular 25–32 oralig'ida
if (Math.max(...counts) - Math.min(...counts) > 8) err(`Mavzular bo'yicha muvozanat buzilgan: ${JSON.stringify(byTopic)}`);
const pos = [0, 1, 2, 3].map((i) => FINAL_TEST.filter((x) => x.correct === i).length);
if (Math.max(...pos) - Math.min(...pos) > 10) err(`To'g'ri javob harflari muvozanatsiz: ${pos}`);

// Raqamli savollar: qo'lda ko'rib chiqish uchun (oddiy, bir amalli hisob bo'lishi kerak)
const numeric = FINAL_TEST.filter((x) => (x.q.match(/\d[\d\s]*(?:,\d+)?/g) || []).filter((n) => n.replace(/\s/g, "").length >= 2).length >= 2);
console.log(`ℹ️  Raqamli (oddiy hisob) savollar: ${numeric.length} ta`);
for (const x of numeric) console.log(`   ${x.n}. ${x.q}`);
console.log(`ℹ️  Mavzular: ${JSON.stringify(byTopic)}; to'g'ri javoblar A/B/C/D: ${pos.join("/")}`);
console.log(errors ? `\n${errors} ta xato.` : `\n✅ Yakuniy test to'g'ri: ${FINAL_TEST.length} ta savol, hammasi savollar bankidan.`);
process.exit(errors ? 1 : 0);

// Qiyinlik darajalari: 4 × 125, tartib 1→4, raqamlar ketma-ket
{
  const lv = [1, 2, 3, 4].map((l) => FINAL_TEST.filter((x) => x.level === l).length);
  if (lv.some((c) => c !== FINAL_TEST.length / 4)) { console.log("❌ Darajalar teng emas:", lv); process.exitCode = 1; }
  if (FINAL_TEST.some((x, i) => x.n !== i + 1 || (i && FINAL_TEST[i - 1].level > x.level))) { console.log("❌ Tartib yoki raqamlash buzilgan"); process.exitCode = 1; }
  console.log(`ℹ️  Darajalar: ${lv.join(" / ")}`);
}
