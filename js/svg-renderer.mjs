// Pure #000000 black vector SVG renderer (single die-cut & US Letter 2-up with 6.00 in / 150.0 mm rulers)
import { renderIconSvg } from './safe-handling-icons.mjs';

const MM_TO_PT = 72 / 25.4;

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderPanelItemsSvg(items, ox, oy) {
  const out = [];
  for (const it of items) {
    if (it.type === 'rect') {
      out.push(
        `<rect x="${(ox + it.x).toFixed(2)}" y="${(oy + it.y).toFixed(2)}" width="${it.w.toFixed(2)}" height="${it.h.toFixed(2)}" fill="none" stroke="#000000" stroke-width="${it.sw.toFixed(2)}"/>`
      );
    } else if (it.type === 'line') {
      out.push(
        `<line x1="${(ox + it.x1).toFixed(2)}" y1="${(oy + it.y1).toFixed(2)}" x2="${(ox + it.x2).toFixed(2)}" y2="${(oy + it.y2).toFixed(2)}" stroke="#000000" stroke-width="${it.sw.toFixed(2)}"/>`
      );
    } else if (it.type === 'icon') {
      out.push(renderIconSvg(it.iconId, ox + it.x, oy + it.y, it.size));
    } else if (it.type === 'text') {
      const anchor = it.align === 'center' ? 'middle' : it.align === 'right' ? 'end' : 'start';
      const fw = it.bold ? '700' : '400';
      const fst = it.italic ? 'italic' : 'normal';
      out.push(
        `<text x="${(ox + it.x).toFixed(2)}" y="${(oy + it.y).toFixed(2)}" font-family="Helvetica, Arial, sans-serif" font-size="${it.fs.toFixed(2)}" font-weight="${fw}" font-style="${fst}" fill="#000000" text-anchor="${anchor}">${escXml(it.text)}</text>`
      );
    }
  }
  return out.join('\n  ');
}

function renderCropMarksSvg(x, y, w, h) {
  const g = 3;
  const len = 10;
  const lines = [
    [x - g - len, y, x - g, y], [x, y - g - len, x, y - g],
    [x + w + g, y, x + w + g + len, y], [x + w, y - g - len, x + w, y - g],
    [x - g - len, y + h, x - g, y + h], [x, y + h + g, x, y + h + g + len],
    [x + w + g, y + h, x + w + g + len, y + h], [x + w, y + h + g, x + w, y + h + g + len]
  ];
  return lines
    .map(([x1, y1, x2, y2]) => `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="#000000" stroke-width="0.6"/>`)
    .join('\n  ');
}

function renderDualRulersSvg(pageW, topY) {
  const parts = [];
  const inLen = 6 * 72; // 432.00 pt
  const mmLen = 150 * MM_TO_PT; // 425.20 pt
  const xIn = (pageW - inLen) / 2;
  const xMm = (pageW - mmLen) / 2;

  // 6.00 inch ruler
  parts.push(`<line x1="${xIn.toFixed(2)}" y1="${topY.toFixed(2)}" x2="${(xIn + inLen).toFixed(2)}" y2="${topY.toFixed(2)}" stroke="#000000" stroke-width="0.8"/>`);
  for (let i = 0; i <= 6; i += 1) {
    const tx = xIn + i * 72;
    parts.push(`<line x1="${tx.toFixed(2)}" y1="${(topY - 5).toFixed(2)}" x2="${tx.toFixed(2)}" y2="${(topY + 5).toFixed(2)}" stroke="#000000" stroke-width="0.7"/>`);
  }
  parts.push(`<text x="${(pageW / 2).toFixed(2)}" y="${(topY - 7).toFixed(2)}" font-family="Helvetica, Arial, sans-serif" font-size="6.50" font-weight="700" fill="#000000" text-anchor="middle">CALIBRATION RULER: 6.00 in EXACT (VERIFY AT 100% PRINT SCALE)</text>`);

  // 150.0 mm ruler
  const yMm = topY + 34;
  parts.push(`<line x1="${xMm.toFixed(2)}" y1="${yMm.toFixed(2)}" x2="${(xMm + mmLen).toFixed(2)}" y2="${yMm.toFixed(2)}" stroke="#000000" stroke-width="0.8"/>`);
  for (let m = 0; m <= 150; m += 10) {
    const tx = xMm + m * MM_TO_PT;
    const h = m % 50 === 0 ? 5.5 : 3.0;
    parts.push(`<line x1="${tx.toFixed(2)}" y1="${(yMm - h).toFixed(2)}" x2="${tx.toFixed(2)}" y2="${(yMm + h).toFixed(2)}" stroke="#000000" stroke-width="0.65"/>`);
  }
  parts.push(`<text x="${(pageW / 2).toFixed(2)}" y="${(yMm - 7).toFixed(2)}" font-family="Helvetica, Arial, sans-serif" font-size="6.50" font-weight="700" fill="#000000" text-anchor="middle">METRIC CALIBRATION RULER: 150.0 mm EXACT</text>`);
  return parts.join('\n  ');
}

export function renderLabelSvg(layoutResult) {
  const tpl = layoutResult.template;
  const W = tpl.widthPt;
  const H = tpl.heightPt;
  const body = [];
  body.push(`<rect x="0" y="0" width="${W.toFixed(2)}" height="${H.toFixed(2)}" fill="#FFFFFF"/>`);

  if (tpl.isMultiUp) {
    body.push(
      `<text x="${(W / 2).toFixed(2)}" y="28.00" font-family="Helvetica, Arial, sans-serif" font-size="8.00" font-weight="700" fill="#000000" text-anchor="middle">US LETTER 8.5" x 11" PREPRESS SHEET (2-UP) — PRINT AT 100% ACTUAL SIZE</text>`
    );
    const pw = layoutResult.panelW;
    const ph = layoutResult.panelH;
    const positions = [[36, 56], [312, 56]];
    for (const [ox, oy] of positions) {
      body.push(`<rect x="${ox.toFixed(2)}" y="${oy.toFixed(2)}" width="${pw.toFixed(2)}" height="${ph.toFixed(2)}" fill="#FFFFFF" stroke="#000000" stroke-width="0.45" stroke-dasharray="3,2"/>`);
      body.push(renderCropMarksSvg(ox, oy, pw, ph));
      body.push(renderPanelItemsSvg(layoutResult.items, ox, oy));
    }
    body.push(renderDualRulersSvg(W, 704));
  } else {
    body.push(renderPanelItemsSvg(layoutResult.items, 0, 0));
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}" width="${W.toFixed(2)}pt" height="${H.toFixed(2)}pt">
  ${body.join('\n  ')}
</svg>`;
}
