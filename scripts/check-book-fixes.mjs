// Kitob tuzatishlari tekshiruvi: node scripts/check-book-fixes.mjs
// Har bir formula tuzatishi o'z mavzusida aniq topilishi, har bir imlo tuzatishi kamida bir marta qo'llanishi shart.
import { BOOK } from "./book-raw.js";
import { FORMULA_FIXES, WORD_FIXES } from "./book-fixes.js";
import { applyFixes, wordFixCount } from "./book-apply.js";
import { BOOK as BUILT } from "../public/data/book.js";
import { buildBook } from "./build-book.mjs";

let errors = 0;
const err = (m) => (errors++, console.log("❌", m));
for (const [i, [num, find]] of FORMULA_FIXES.entries()) {
  const t = BOOK.topics.find((x) => x.num === num);
  // ketma-ket qo'llash: oldingi tuzatishlardan keyingi holatda izlanadi
  const before = FORMULA_FIXES.slice(0, i).filter((f) => f[0] === num);
  const html = t.sections.map((s) => applyFixes(s.html, before, [])).join("\u0000");
  if (find instanceof RegExp ? !find.test(html) : !html.includes(find)) err(`Formula tuzatishi #${i} (${num}-mavzu) topilmadi: ${JSON.stringify(find).slice(0, 90)}`);
}
const all = [BOOK.intro, ...BOOK.literature, ...BOOK.topics.flatMap((t) => [...t.sections.map((s) => s.html), ...t.questions, ...t.keywords, ...t.plan])].join("\n");
for (const [bad, good] of WORD_FIXES) if (!wordFixCount(all, bad)) err(`Imlo tuzatishi topilmadi: ${bad} → ${good}`);
// public/data/book.js eskirmaganmi (tuzatishlar qo'shilgandan keyin build-book.mjs ishga tushirilganmi)
if (JSON.stringify(buildBook()) !== JSON.stringify(BUILT)) err("public/data/book.js eskirgan — node scripts/build-book.mjs ni ishga tushiring");
console.log(errors ? `\n${errors} ta xato.` : `✅ Kitob tuzatishlari to'g'ri: ${FORMULA_FIXES.length} ta formula, ${WORD_FIXES.length} ta imlo tuzatishi.`);
process.exit(errors ? 1 : 0);
