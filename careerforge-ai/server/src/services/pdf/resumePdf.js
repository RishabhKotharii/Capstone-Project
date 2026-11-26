import PDFDocument from 'pdfkit';
const clean = (value) =>
  String(value || '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
const bullets = (doc, items) => {
  for (const item of items || []) {
    const text =
      typeof item === 'string'
        ? item
        : item.description || [item.title, item.company, item.school].filter(Boolean).join(' — ');
    if (text) doc.text(`• ${clean(text)}`, { indent: 12 });
  }
};
export function writeResumePdf(resume, res) {
  const c = resume.content || {};
  const doc = new PDFDocument({
    size: 'LETTER',
    margins: { top: 48, bottom: 48, left: 54, right: 54 },
    info: { Title: `${c.name || 'Resume'} — CareerForge AI`, Author: 'CareerForge AI' },
  });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="careerforge-resume-${resume._id}.pdf"`,
  );
  doc.pipe(res);
  doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .text(clean(c.name) || 'Resume', { align: 'center' });
  doc.moveDown(0.2);
  const contact = [
    c.contact?.email,
    c.contact?.phone,
    c.contact?.location,
    c.contact?.linkedin,
    c.contact?.github,
    c.contact?.website,
  ]
    .filter(Boolean)
    .join(' | ');
  if (contact) doc.font('Helvetica').fontSize(9).text(clean(contact), { align: 'center' });
  doc.moveDown();
  const section = (title, fn) => {
    doc.moveDown(0.4).font('Helvetica-Bold').fontSize(12).text(title.toUpperCase());
    doc
      .moveTo(doc.page.margins.left, doc.y + 2)
      .lineTo(558, doc.y + 2)
      .strokeColor('#64748b')
      .lineWidth(0.5)
      .stroke();
    doc.moveDown(0.4).font('Helvetica').fontSize(10);
    fn();
  };
  if (c.summary) section('Summary', () => doc.text(clean(c.summary)));
  if (c.skills?.length) section('Skills', () => doc.text(c.skills.map(clean).join(' • ')));
  if (c.experience?.length) section('Experience', () => bullets(doc, c.experience));
  if (c.projects?.length)
    section('Projects', () => {
      for (const p of c.projects) {
        doc.font('Helvetica-Bold').text(clean(p.title));
        doc.font('Helvetica').text(clean(p.description));
        if (p.techStack?.length) doc.text(`Technologies: ${p.techStack.map(clean).join(', ')}`);
        if (p.link) doc.text(clean(p.link));
        doc.moveDown(0.3);
      }
    });
  if (c.education?.length) section('Education', () => bullets(doc, c.education));
  if (c.achievements?.length) section('Achievements', () => bullets(doc, c.achievements));
  if (c.interests?.length) section('Interests', () => doc.text(c.interests.map(clean).join(', ')));
  doc.end();
}
