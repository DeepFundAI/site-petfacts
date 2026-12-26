// Zero-dependency ISO 32000-1 Vector PDF 1.4 primitives with 4 WinAnsi Type1 fonts
import { measureTextPt } from './text-metrics.mjs';
import { encodePdfWinAnsi } from './winansi.mjs';

export function f(n) { return Number(n).toFixed(2); }

export function hexToRgbOps(hex) {
  const clean = String(hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

function fontTag(bold, italic) {
  if (bold && italic) return 'F4';
  if (bold) return 'F2';
  if (italic) return 'F3';
  return 'F1';
}

export function drawTextPdf(ops, x, topY, text, fs, bold, color, pageH, align = 'left', italic = false) {
  const display = String(text ?? '');
  const encoded = encodePdfWinAnsi(display);
  let tx = x;
  if (align === 'center') tx = x - measureTextPt(display, fs, bold, italic) / 2;
  else if (align === 'right') tx = x - measureTextPt(display, fs, bold, italic);
  ops.push(`BT /${fontTag(bold, italic)} ${f(fs)} Tf ${hexToRgbOps(color)} rg ${f(tx)} ${f(pageH - topY)} Td (${encoded}) Tj ET`);
}

export function drawLinePdf(ops, x1, topY1, x2, topY2, width, color, pageH, dash = '') {
  const dashOp = dash ? `[${dash}] 0 d ` : '';
  ops.push(`q ${hexToRgbOps(color)} RG ${f(width)} w ${dashOp}${f(x1)} ${f(pageH - topY1)} m ${f(x2)} ${f(pageH - topY2)} l S Q`);
}

export function drawRectPdf(ops, x, topY, w, h, { fill = '', stroke = '', strokeWidth = 0.8, dash = '' } = {}, pageH) {
  const py = pageH - topY - h;
  ops.push('q');
  if (fill) ops.push(`${hexToRgbOps(fill)} rg`);
  if (stroke) ops.push(`${hexToRgbOps(stroke)} RG ${f(strokeWidth)} w`);
  if (dash) ops.push(`[${dash}] 0 d`);
  ops.push(`${f(x)} ${f(py)} ${f(w)} ${f(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
  ops.push('Q');
}

export function drawPolyPdf(ops, pts, { fill = '', stroke = '', strokeWidth = 0.8, closed = true } = {}, pageH) {
  if (!pts || pts.length < 2) return;
  ops.push('q');
  if (fill) ops.push(`${hexToRgbOps(fill)} rg`);
  if (stroke) ops.push(`${hexToRgbOps(stroke)} RG ${f(strokeWidth)} w 1 J 1 j`);
  const segs = pts.map((p, idx) => `${f(p[0])} ${f(pageH - p[1])} ${idx === 0 ? 'm' : 'l'}`);
  if (closed) segs.push('h');
  const paint = fill && stroke ? 'B' : fill ? 'f' : 'S';
  ops.push(`${segs.join(' ')} ${paint}`);
  ops.push('Q');
}

export function drawCirclePdf(ops, cx, topCy, r, { fill = '', stroke = '', strokeWidth = 0.8 } = {}, pageH) {
  const cy = pageH - topCy;
  const k = r * 0.55228475;
  ops.push('q');
  if (fill) ops.push(`${hexToRgbOps(fill)} rg`);
  if (stroke) ops.push(`${hexToRgbOps(stroke)} RG ${f(strokeWidth)} w`);
  const path = [
    `${f(cx + r)} ${f(cy)} m`,
    `${f(cx + r)} ${f(cy + k)} ${f(cx + k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} c`,
    `${f(cx - k)} ${f(cy + r)} ${f(cx - r)} ${f(cy + k)} ${f(cx - r)} ${f(cy)} c`,
    `${f(cx - r)} ${f(cy - k)} ${f(cx - k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} c`,
    `${f(cx + k)} ${f(cy - r)} ${f(cx + r)} ${f(cy - k)} ${f(cx + r)} ${f(cy)} c h`
  ].join(' ');
  ops.push(`${path} ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
  ops.push('Q');
}

export function assemblePdfDocument(pages) {
  const objects = [];
  const addObj = (body) => { objects.push(body); return objects.length; };
  const catalogId = addObj('');
  const pagesId = addObj('');
  const f1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const f3Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');
  const f4Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>');

  const pageIds = [];
  for (const pg of pages) {
    const stream = pg.ops.join('\n') + '\n';
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const pid = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${f(pg.w)} ${f(pg.h)}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R /F4 ${f4Id} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pid);
  }
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const chunks = ['%PDF-1.4\n'];
  const offsets = [0];
  let byteLen = chunks[0].length;
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(byteLen);
    const block = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    chunks.push(block);
    byteLen += block.length;
  }
  const xrefPos = byteLen;
  chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i += 1) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const text = chunks.join('');
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
}
