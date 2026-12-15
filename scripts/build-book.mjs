// Tuzatilgan kitob matnini yaratish: node scripts/build-book.mjs
// scripts/book-raw.js (PDFdan asl import) + scripts/book-fixes.js (formula va imlo tuzatishlari) → public/data/book.js.
// Tuzatishlar bir marta shu yerda qo'llanadi — sayt va server tayyor matnni o'qiydi (sahifa ochilishida hisoblanmaydi).
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { BOOK as RAW } from "./book-raw.js";
import { FORMULA_FIXES, WORD_FIXES } from "./book-fixes.js";
import { applyFixes } from "./book-apply.js";

export function buildBook() {
  const fix = (s, num) => (typeof s === "string" ? applyFixes(s, num ? FORMULA_FIXES.filter((f) => f[0] === num) : [], WORD_FIXES) : s);
  return {
    intro: fix(RAW.intro),
    topics: RAW.topics.map((t) => ({
      ...t,
      title: fix(t.title),
      plan: t.plan.map((x) => fix(x)),
      sections: t.sections.map((sec) => ({ ...sec, title: fix(sec.title), html: fix(sec.html, t.num) })),
      questions: t.questions.map((x) => fix(x)),
      keywords: t.keywords.map((x) => fix(x)),
    })),
    literature: RAW.literature.map((x) => fix(x)),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const book = buildBook();
  const head =
    "// Avtomatik yaratilgan fayl — qo'lda tahrirlamang.\n" +
    "// Manba: A.N. Xoliqulov. \"Turistik korxonalar faoliyati tahlili\". O'quv qo'llanma. Samarqand: STEP-SEL, 2024 (kirill → lotin).\n" +
    "// Asl import: scripts/book-raw.js (python3 scripts/import-pdf.py); tuzatishlar: scripts/book-fixes.js.\n" +
    "// Qayta yaratish: node scripts/build-book.mjs\n";
  fs.writeFileSync(new URL("../public/data/book.js", import.meta.url), head + "export const BOOK = " + JSON.stringify(book, null, 1) + ";\n");
  console.log(`✅ public/data/book.js yaratildi: ${FORMULA_FIXES.length} ta formula va ${WORD_FIXES.length} ta imlo tuzatishi qo'llandi.`);
}
