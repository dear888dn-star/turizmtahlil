// Kitob matniga tuzatishlarni qo'llash (book-fixes.js).
const APOS = "['‘’ʻʼ`]";
const LETTER = "A-Za-zЀ-ӿ‘’ʻʼ'`";
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// «so'z» — butun so'z; «o'zak*» — shu o'zak bilan boshlanadigan barcha so'zlar (qo'shimchalari saqlanadi)
const wordRe = (bad) => {
  const stem = bad.endsWith("*");
  const core = esc(stem ? bad.slice(0, -1) : bad).replace(/'/g, APOS);
  return new RegExp(`(?<![${LETTER}])${core}${stem ? "" : `(?![${LETTER}])`}`, "gi");
};

// Katta-kichik harfni asl so'zdagidek saqlash; apostrofni asl matndagi belgi bilan
function shape(orig, good) {
  const apos = orig.match(/[‘’ʻʼ'`]/)?.[0] || "‘";
  let out = good.replace(/'/g, apos);
  if (orig === orig.toUpperCase() && orig !== orig.toLowerCase()) return out.toUpperCase();
  if (orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()) out = out[0].toUpperCase() + out.slice(1);
  return out;
}

export function applyWordFixes(text, words) {
  let s = text;
  for (const [bad, good] of words) s = s.replace(wordRe(bad), (m) => shape(m, good.replace(/\*$/, "")));
  return s;
}

// PDFdagi Symbol shrifti belgilari xususiy (PUA) kodlarda saqlangan — brauzer ularni ko'rsatmaydi.
// Symbol kodlash jadvali bo'yicha Unicode belgilariga almashtiriladi.
const SYMBOL = { "\uF044": "Δ", "\uF0B1": "±", "\uF0E5": "Σ", "\uF0D5": "Π", "\uF0BD": "" };
export const normalizeSymbols = (s) =>
  s.replace(/[\uF000-\uF0FF]/g, (c) => SYMBOL[c] ?? "").replace(/([ΔΣΠ]) (?=[A-Za-z(])/g, "$1").replace(/ ± (?=Δ)/g, " + ");

/** formulas — [mavzu, topiladigan, o'rniga] (shu mavzu uchun), words — imlo tuzatishlari. */
export function applyFixes(html, formulas, words) {
  let s = normalizeSymbols(html);
  for (const [, find, repl] of formulas) {
    if (find instanceof RegExp) s = s.replace(find, repl);
    else {
      const i = s.indexOf(find);
      if (i >= 0) s = s.slice(0, i) + repl + s.slice(i + find.length);
    }
  }
  return words.length ? applyWordFixes(s, words) : s;
}

export const wordFixCount = (text, bad) => (text.match(wordRe(bad)) || []).length;
