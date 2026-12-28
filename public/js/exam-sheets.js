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
export async function downloadExamSheets({ students, tickets: given = null, maxTopic = 14, pages = 2, kind = "Oraliq nazorat", date = "", fileName = "", header = null }) {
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
  // Biletlar: konstruktordan berilgan bo'lsa — o'sha, aks holda standart (yozma savollar, 1..maxTopic)
  const tickets = given?.length ? given : buildTickets(maxTopic).tickets;

  students.forEach((s, i) => {
    const ticket = tickets[i % tickets.length];
    if (i > 0) doc.addPage();
    let y = P.t + 4;
    // Sarlavha: bilet shablonidan (konstruktor) yoki standart
    const H = { university: "O'zbekiston Milliy universitetining Jizzax filiali", dept: "«Iqtisodiyot va turizm» kafedrasi", subject: COURSE.title, title: `${kind.toUpperCase()}`, meta: "", ...(header || {}) };
    center(H.university, y, 10, "bold");
    if (H.dept) center(H.dept, (y += 5), 10);
    center(`«${H.subject}» fanidan`, (y += 6), 11);
    if (H.meta) center(H.meta, (y += 5), 9);
    center(`${H.title} — ${ticket.no}-BILET`, (y += 6), 12, "bold");
    y += 9;
    font(11, "bold");
    doc.text("Talaba (F.I.Sh.):", P.l, y);
    const labelW = doc.getTextWidth("Talaba (F.I.Sh.):") + 3;
    doc.setLineWidth(0.3);
    if (s.name) {
      font(12, "bold");
      doc.text(clean(s.name), P.l + labelW, y);
    } else doc.line(P.l + labelW, y + 1, P.w - P.r, y + 1); // talaba o'zi yozadi
    y += 9;
    font(11);
    doc.text("Guruh:", P.l, y);
    if (s.group) doc.text(clean(s.group), P.l + doc.getTextWidth("Guruh:") + 2, y);
    else doc.line(P.l + doc.getTextWidth("Guruh:") + 2, y + 1, P.l + 70, y + 1);
    doc.text(`Sana: ${date || "____.____.20____"}`, P.w - P.r, y, { align: "right" });
    y += 4;
    doc.setLineWidth(0.4);
    doc.line(P.l, y, P.w - P.r, y);
    y += 6;
    font(11);
    const LH = 11 * 0.3528 * 1.25;
    ticket.questions.filter(Boolean).forEach((q, k) => {
      if (y > P.h - P.b - 30) (doc.addPage(), (y = P.t + 6)); // ko'p savolli bilet keyingi betga o'tadi
      const wrapped = doc.splitTextToSize(clean(q.q), width - 7);
      font(11, "bold");
      doc.text(`${k + 1}.`, P.l, y);
      font(11);
      doc.text(wrapped, P.l + 7, y, { lineHeightFactor: 1.25 });
      y += wrapped.length * LH;
      // Interaktiv topshiriq bandlari va test variantlari
      for (const d of q.details || []) {
        const w = doc.splitTextToSize(`• ${clean(d)}`, width - 11);
        font(10);
        doc.text(w, P.l + 9, y, { lineHeightFactor: 1.2 });
        y += w.length * 10 * 0.3528 * 1.2;
      }
      (q.options || []).forEach((o, j) => {
        const w = doc.splitTextToSize(`${"ABCDEF"[j]}) ${clean(o)}`, width - 11);
        font(10);
        doc.text(w, P.l + 9, y, { lineHeightFactor: 1.2 });
        y += w.length * 10 * 0.3528 * 1.2;
      });
      y += 2.5;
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
      doc.text(clean(s.name ? `${s.name}${s.group ? ` · ${s.group}` : ""} · ${ticket.no}-bilet · ${p}-bet` : `${ticket.no}-bilet · ${p}-bet · Talaba: ______________________________`), P.l, P.t);
      doc.setTextColor(0);
      const last = p === pages;
      lines(P.t + LINE, last ? footer - 6 : P.h - P.b);
      if (last) gradeLine(footer);
    }
  });

  function gradeLine(y) {
    font(10);
    doc.text("Ball: ________", P.l, y);
    doc.text(clean(`O'qituvchi: ______________ ${header?.author || COURSE.teacher}`), P.w - P.r, y, { align: "right" });
  }

  doc.save(fileName || `${kind.toLowerCase().replace(/\s+/g, "-")}-varaqlar-${students.length}-talaba.pdf`);
}

/** Biletlar PDF: har bir bilet alohida varaqda, ism-familiya uchun bo'sh joy bilan (talaba o'zi yozadi). */
export function downloadTicketsPdf({ tickets: given = null, maxTopic = 14, pages = 2, kind = "Oraliq nazorat", date = "", fileName = "", header = null }) {
  const tickets = given?.length ? given : buildTickets(maxTopic).tickets;
  return downloadExamSheets({ students: tickets.map(() => ({ name: "", group: "" })), tickets, maxTopic, pages, kind, date, header, fileName: fileName || `${kind.toLowerCase().replace(/\s+/g, "-")}-biletlar-1-${maxTopic}-mavzu.pdf` });
}
