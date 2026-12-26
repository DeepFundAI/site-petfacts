// Pure #000000 Vector PDF 1.4 generator (single die-cut, US Letter 2-up, and multi-page Batch CSV sheets)
import { assemblePdfDocument, drawLinePdf, drawRectPdf, drawTextPdf } from './pdf-primitives.mjs';
import { renderIconPdf } from './safe-handling-icons.mjs';
import { measureTextPt, wrapText } from './text-metrics.mjs';

const MM_TO_PT = 72 / 25.4;

function fitBatchSkuLines(sku, mode, maxWidthPt) {
  const caption = `SKU: ${String(sku || '').trim()} (${String(mode || 'pflm').toUpperCase()})`;
  if (measureTextPt(caption, 6.5, true) <= maxWidthPt) {
    return { fs: 6.5, lines: [caption] };
  }
  if (measureTextPt(caption, 6.0, true) <= maxWidthPt) {
    return { fs: 6.0, lines: [caption] };
  }
  return { fs: 6.0, lines: wrapText(caption, maxWidthPt, 6.0, true) };
}

function drawPanelItemsPdf(ops, items, ox, oy, pageH) {
  for (const it of items) {
    if (it.type === 'rect') {
      drawRectPdf(ops, ox + it.x, oy + it.y, it.w, it.h, { stroke: '#000000', strokeWidth: it.sw }, pageH);
    } else if (it.type === 'line') {
      drawLinePdf(ops, ox + it.x1, oy + it.y1, ox + it.x2, oy + it.y2, it.sw, '#000000', pageH);
    } else if (it.type === 'icon') {
      renderIconPdf(ops, it.iconId, ox + it.x, oy + it.y, it.size, pageH);
    } else if (it.type === 'text') {
      drawTextPdf(ops, ox + it.x, oy + it.y, it.text, it.fs, Boolean(it.bold), '#000000', pageH, it.align || 'left', Boolean(it.italic));
    }
  }
}

function drawCropMarksPdf(ops, x, y, w, h, pageH) {
  const g = 3;
  const len = 10;
  const segs = [
    [x - g - len, y, x - g, y], [x, y - g - len, x, y - g],
    [x + w + g, y, x + w + g + len, y], [x + w, y - g - len, x + w, y - g],
    [x - g - len, y + h, x - g, y + h], [x, y + h + g, x, y + h + g + len],
    [x + w + g, y + h, x + w + g + len, y + h], [x + w, y + h + g, x + w, y + h + g + len]
  ];
  for (const [x1, y1, x2, y2] of segs) {
    drawLinePdf(ops, x1, y1, x2, y2, 0.6, '#000000', pageH);
  }
}

function drawDualRulersPdf(ops, pageW, topY, pageH) {
  const inLen = 6 * 72; // 432.00 pt exact
  const mmLen = 150 * MM_TO_PT; // 425.19685 pt exact
  const xIn = (pageW - inLen) / 2;
  const xMm = (pageW - mmLen) / 2;

  drawLinePdf(ops, xIn, topY, xIn + inLen, topY, 0.8, '#000000', pageH);
  for (let i = 0; i <= 6; i += 1) {
    const tx = xIn + i * 72;
    drawLinePdf(ops, tx, topY - 5, tx, topY + 5, 0.7, '#000000', pageH);
  }
  drawTextPdf(ops, pageW / 2, topY - 7, 'CALIBRATION RULER: 6.00 in EXACT (VERIFY AT 100% PRINT SCALE)', 6.5, true, '#000000', pageH, 'center');

  const yMm = topY + 34;
  drawLinePdf(ops, xMm, yMm, xMm + mmLen, yMm, 0.8, '#000000', pageH);
  for (let m = 0; m <= 150; m += 10) {
    const tx = xMm + m * MM_TO_PT;
    const h = m % 50 === 0 ? 5.5 : 3.0;
    drawLinePdf(ops, tx, yMm - h, tx, yMm + h, 0.65, '#000000', pageH);
  }
  drawTextPdf(ops, pageW / 2, yMm - 7, 'METRIC CALIBRATION RULER: 150.0 mm EXACT', 6.5, true, '#000000', pageH, 'center');
}

export function generateSingleLabelPdf(layoutResult) {
  const tpl = layoutResult.template;
  const W = tpl.widthPt;
  const H = tpl.heightPt;
  const ops = [];
  drawRectPdf(ops, 0, 0, W, H, { fill: '#FFFFFF' }, H);

  if (tpl.isMultiUp) {
    drawTextPdf(ops, W / 2, 28, 'US LETTER 8.5" x 11" PREPRESS SHEET (2-UP) - PRINT AT 100% ACTUAL SIZE', 8.0, true, '#000000', H, 'center');
    const pw = layoutResult.panelW;
    const ph = layoutResult.panelH;
    for (const [ox, oy] of [[36, 56], [312, 56]]) {
      drawRectPdf(ops, ox, oy, pw, ph, { stroke: '#000000', strokeWidth: 0.45, dash: '3 2' }, H);
      drawCropMarksPdf(ops, ox, oy, pw, ph, H);
      drawPanelItemsPdf(ops, layoutResult.items, ox, oy, H);
    }
    drawDualRulersPdf(ops, W, 704, H);
  } else {
    drawPanelItemsPdf(ops, layoutResult.items, 0, 0, H);
  }

  return assemblePdfDocument([{ w: W, h: H, ops }]);
}

export function generateBatchMultiUpPdf(readyItems) {
  const W = 612;
  const H = 792;
  const pages = [];
  const positions = [[36, 56], [312, 56]];

  for (let i = 0; i < readyItems.length; i += 2) {
    const ops = [];
    drawRectPdf(ops, 0, 0, W, H, { fill: '#FFFFFF' }, H);
    const pageNum = Math.floor(i / 2) + 1;
    const totalPages = Math.ceil(readyItems.length / 2);
    drawTextPdf(
      ops, W / 2, 26,
      `PETFACTS LOCAL BATCH SHEET - PAGE ${pageNum} OF ${totalPages} (100% SCALE)`,
      8.0, true, '#000000', H, 'center'
    );

    const slice = readyItems.slice(i, i + 2);
    slice.forEach((entry, idx) => {
      const [ox, oy] = positions[idx];
      const lay = entry.layout;
      drawRectPdf(ops, ox, oy, lay.panelW, lay.panelH, { stroke: '#000000', strokeWidth: 0.45, dash: '3 2' }, H);
      drawCropMarksPdf(ops, ox, oy, lay.panelW, lay.panelH, H);
      drawPanelItemsPdf(ops, lay.items, ox, oy, H);
      const maxCaptionW = Math.max(80, lay.panelW - 12);
      const fitted = fitBatchSkuLines(entry.sku, entry.state.mode, maxCaptionW);
      fitted.lines.forEach((ln, lnIdx) => {
        drawTextPdf(ops, ox + 6, oy + lay.panelH + 22 + lnIdx * 7.6, ln, fitted.fs, true, '#000000', H, 'left');
      });
    });

    drawDualRulersPdf(ops, W, 704, H);
    pages.push({ w: W, h: H, ops });
  }

  return assemblePdfDocument(pages);
}
