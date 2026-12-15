// Nazorat varaqlari (PDF, A4): har bir talaba uchun alohida varaq — tepada rekvizitlar, talabaning F.I.Sh. va guruhi,
// bilet raqami va 3 ta savol, varaqning qolgan qismi va keyingi betlar yozish uchun chiziqlar.
// PDF brauzerda yaratiladi (jsPDF + DejaVu Serif — o'zbekcha harflar uchun).
import { COURSE } from "../data/topics.js";
import { buildTickets } from "../data/tickets.js";
import { loadLib, clean } from "./selfstudy-pdf.js";

const FONT = "DejaVuSerif";
const P = { w: 210, h: 297, l: 20, r: 15, t: 14, b: 14 };
const LINE = 8.5; // yozish chiziqlari oralig'i, mm

/**
 * @param {{ students: {name: string, group?: string}[], maxTopic: number, pages: number, kind: string, date?: string }} o
 * kind — "Oraliq nazorat" yoki "Yakuniy nazorat"; pages — har talabaga varaq betlari (1 yoki 2).
 */
export async function downloadExamSheets({ students, maxTopic = 14, pages = 2, kind = "Oraliq nazorat", date = "" }) {
  if (!students.length) throw new Error("Talabalar ro'yxati bo'sh");
  const { jsPDF, regular, bold } = await loadLib();
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.addFileToVFS("DejaVuSerif.ttf", regular);
  doc.addFont("DejaVuSerif.ttf", FONT, "normal");
  doc.addFileToVFS("DejaVuSerif-Bold.ttf", bold);
  doc.addFont("DejaVuSerif-Bold.ttf", FONT, "bold");
  const font = (size, style = "normal") => (doc.setFont(FONT, style), doc.setFontSize(size));
  const width = P.w - P.l - P.r;
  const center = (text, y, size, style) => (font(size, style), doc.text(clean(text), P.w / 2, y, { align: "center" }));
  const lines = (from, to) => {
    doc.setDrawColor(170);
    doc.setLineWidth(0.2);
    for (let y = from; y <= to; y += LINE) doc.line(P.l, y, P.w - P.r, y);
    doc.setDrawColor(0);
  };
  const { tickets } = buildTickets(maxTopic);

  students.forEach((s, i) => {
    const ticket = tickets[i % tickets.length];
    if (i > 0) doc.addPage();
    let y = P.t + 4;
    center("O'zbekiston Milliy universitetining Jizzax filiali", y, 10, "bold");
    center("«Iqtisodiyot va turizm» kafedrasi", (y += 5), 10);
    center(`«${COURSE.title}» fanidan`, (y += 6), 11);
    center(`${kind.toUpperCase()} — ${ticket.no}-BILET`, (y += 6), 12, "bold");
    y += 9;
    font(11, "bold");
    doc.text("Talaba (F.I.Sh.):", P.l, y);
    const labelW = doc.getTextWidth("Talaba (F.I.Sh.):") + 3;
    font(12, "bold");
    doc.text(clean(s.name), P.l + labelW, y);
    y += 7;
    font(11);
    doc.text(`Guruh: ${clean(s.group) || "__________"}`, P.l, y);
    doc.text(`Sana: ${date || "____.____.20____"}`, P.w - P.r, y, { align: "right" });
    y += 4;
    doc.setLineWidth(0.4);
    doc.line(P.l, y, P.w - P.r, y);
    y += 6;
    font(11);
    ticket.questions.forEach((q, k) => {
      const wrapped = doc.splitTextToSize(clean(q.q), width - 7);
      font(11, "bold");
      doc.text(`${k + 1}.`, P.l, y);
      font(11);
      doc.text(wrapped, P.l + 7, y, { lineHeightFactor: 1.25 });
      y += wrapped.length * 11 * 0.3528 * 1.25 + 2.5;
    });
    doc.setLineWidth(0.4);
    doc.line(P.l, y, P.w - P.r, y);
    const footer = P.h - P.b - 2;
    lines(y + LINE, (pages > 1 ? P.h - P.b : footer - 6));
    if (pages === 1) gradeLine(footer);
    for (let p = 2; p <= pages; p++) {
      doc.addPage();
      font(9);
      doc.setTextColor(110);
      doc.text(clean(`${s.name}${s.group ? ` · ${s.group}` : ""} · ${ticket.no}-bilet · ${p}-bet`), P.l, P.t);
      doc.setTextColor(0);
      const last = p === pages;
      lines(P.t + LINE, last ? footer - 6 : P.h - P.b);
      if (last) gradeLine(footer);
    }
  });

  function gradeLine(y) {
    font(10);
    doc.text("Ball: ________", P.l, y);
    doc.text(clean(`O'qituvchi: ______________ ${COURSE.teacher}`), P.w - P.r, y, { align: "right" });
  }

  doc.save(`${kind.toLowerCase().replace(/\s+/g, "-")}-varaqlar-${students.length}-talaba.pdf`);
}
