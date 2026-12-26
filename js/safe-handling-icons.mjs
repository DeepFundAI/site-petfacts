// Pure 100% #000000 black vector geometric Safe Handling icons (24x24 normalized grid)
// Shared identically between SVG preview and PDF 1.4 vector stream
import { drawCirclePdf, drawLinePdf, drawPolyPdf, drawRectPdf } from './pdf-primitives.mjs';

export const ICON_SHAPES = {
  wash_hands: [
    // Droplet + hand silhouette + soap bubbles
    { type: 'poly', pts: [[12, 2.5], [15.2, 7.2], [12, 10.2], [8.8, 7.2]], fill: '#000000', closed: true },
    { type: 'poly', pts: [[4, 15.5], [8.5, 13.5], [16.5, 13.5], [20, 15.8], [18.5, 19.5], [6, 19.5]], stroke: '#000000', sw: 1.4, closed: true },
    { type: 'line', x1: 6.5, y1: 11.2, x2: 17.5, y2: 11.2, sw: 1.1 },
    { type: 'circle', cx: 6.5, cy: 6.0, r: 1.3, stroke: '#000000', sw: 1.1 },
    { type: 'circle', cx: 18.0, cy: 6.5, r: 1.1, stroke: '#000000', sw: 1.1 }
  ],
  refrigerate: [
    // Fridge outline + freezer divider + handles + snowflake dot
    { type: 'rect', x: 5.5, y: 2.5, w: 13.0, h: 19.0, stroke: '#000000', sw: 1.5 },
    { type: 'line', x1: 5.5, y1: 9.2, x2: 18.5, y2: 9.2, sw: 1.3 },
    { type: 'line', x1: 8.2, y1: 5.0, x2: 8.2, y2: 7.5, sw: 1.4 },
    { type: 'line', x1: 8.2, y1: 11.5, x2: 8.2, y2: 15.5, sw: 1.4 },
    { type: 'line', x1: 13.5, y1: 13.0, x2: 13.5, y2: 18.0, sw: 1.0 },
    { type: 'line', x1: 11.0, y1: 15.5, x2: 16.0, y2: 15.5, sw: 1.0 }
  ],
  freeze: [
    // Geometric 6-branch snowflake star
    { type: 'line', x1: 12, y1: 3, x2: 12, y2: 21, sw: 1.5 },
    { type: 'line', x1: 3, y1: 12, x2: 21, y2: 12, sw: 1.5 },
    { type: 'line', x1: 5.6, y1: 5.6, x2: 18.4, y2: 18.4, sw: 1.3 },
    { type: 'line', x1: 18.4, y1: 5.6, x2: 5.6, y2: 18.4, sw: 1.3 },
    { type: 'circle', cx: 12, cy: 12, r: 2.2, fill: '#000000' },
    { type: 'poly', pts: [[10, 5.2], [12, 7.2], [14, 5.2]], stroke: '#000000', sw: 1.1, closed: false },
    { type: 'poly', pts: [[10, 18.8], [12, 16.8], [14, 18.8]], stroke: '#000000', sw: 1.1, closed: false }
  ],
  cool_dry: [
    // Storage house + thermometer/dry shield
    { type: 'poly', pts: [[3, 10.5], [12, 3.2], [21, 10.5]], stroke: '#000000', sw: 1.6, closed: false },
    { type: 'rect', x: 5.5, y: 10.5, w: 13.0, h: 10.0, stroke: '#000000', sw: 1.4 },
    { type: 'line', x1: 12, y1: 12.2, x2: 12, y2: 17.5, sw: 1.5 },
    { type: 'circle', cx: 12, cy: 18.0, r: 1.6, fill: '#000000' }
  ],
  wash_bowls: [
    // Pet bowl trapezoid + water waves / sparkles
    { type: 'poly', pts: [[3.5, 19.5], [6.0, 12.5], [18.0, 12.5], [20.5, 19.5]], stroke: '#000000', sw: 1.5, closed: true },
    { type: 'line', x1: 7.2, y1: 16.2, x2: 16.8, y2: 16.2, sw: 1.1 },
    { type: 'circle', cx: 8.5, cy: 7.5, r: 1.6, stroke: '#000000', sw: 1.2 },
    { type: 'circle', cx: 13.2, cy: 5.5, r: 2.0, stroke: '#000000', sw: 1.2 },
    { type: 'circle', cx: 16.8, cy: 8.8, r: 1.2, stroke: '#000000', sw: 1.2 }
  ]
};

export function renderIconSvg(iconId, x, y, sizePt) {
  const shapes = ICON_SHAPES[iconId] || ICON_SHAPES.cool_dry;
  const sc = sizePt / 24;
  const parts = [
    `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${sizePt.toFixed(2)}" height="${sizePt.toFixed(2)}" fill="#FFFFFF" stroke="#000000" stroke-width="0.7"/>`
  ];
  for (const s of shapes) {
    const sw = ((s.sw || 1.2) * sc).toFixed(2);
    if (s.type === 'line') {
      parts.push(
        `<line x1="${(x + s.x1 * sc).toFixed(2)}" y1="${(y + s.y1 * sc).toFixed(2)}" x2="${(x + s.x2 * sc).toFixed(2)}" y2="${(y + s.y2 * sc).toFixed(2)}" stroke="#000000" stroke-width="${sw}" stroke-linecap="round"/>`
      );
    } else if (s.type === 'rect') {
      parts.push(
        `<rect x="${(x + s.x * sc).toFixed(2)}" y="${(y + s.y * sc).toFixed(2)}" width="${(s.w * sc).toFixed(2)}" height="${(s.h * sc).toFixed(2)}" fill="${s.fill || 'none'}" stroke="${s.stroke || 'none'}" stroke-width="${sw}"/>`
      );
    } else if (s.type === 'circle') {
      parts.push(
        `<circle cx="${(x + s.cx * sc).toFixed(2)}" cy="${(y + s.cy * sc).toFixed(2)}" r="${(s.r * sc).toFixed(2)}" fill="${s.fill || 'none'}" stroke="${s.stroke || 'none'}" stroke-width="${sw}"/>`
      );
    } else if (s.type === 'poly') {
      const pts = s.pts.map((p) => `${(x + p[0] * sc).toFixed(2)},${(y + p[1] * sc).toFixed(2)}`).join(' ');
      const tag = s.closed ? 'polygon' : 'polyline';
      parts.push(
        `<${tag} points="${pts}" fill="${s.fill || 'none'}" stroke="${s.stroke || 'none'}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`
      );
    }
  }
  return parts.join('');
}

export function renderIconPdf(ops, iconId, x, y, sizePt, pageH) {
  const shapes = ICON_SHAPES[iconId] || ICON_SHAPES.cool_dry;
  const sc = sizePt / 24;
  drawRectPdf(ops, x, y, sizePt, sizePt, { fill: '#FFFFFF', stroke: '#000000', strokeWidth: 0.7 }, pageH);
  for (const s of shapes) {
    const sw = (s.sw || 1.2) * sc;
    if (s.type === 'line') {
      drawLinePdf(ops, x + s.x1 * sc, y + s.y1 * sc, x + s.x2 * sc, y + s.y2 * sc, sw, '#000000', pageH);
    } else if (s.type === 'rect') {
      drawRectPdf(ops, x + s.x * sc, y + s.y * sc, s.w * sc, s.h * sc, { fill: s.fill || '', stroke: s.stroke || '', strokeWidth: sw }, pageH);
    } else if (s.type === 'circle') {
      drawCirclePdf(ops, x + s.cx * sc, y + s.cy * sc, s.r * sc, { fill: s.fill || '', stroke: s.stroke || '', strokeWidth: sw }, pageH);
    } else if (s.type === 'poly') {
      const pts = s.pts.map((p) => [x + p[0] * sc, y + p[1] * sc]);
      drawPolyPdf(ops, pts, { fill: s.fill || '', stroke: s.stroke || '', strokeWidth: sw, closed: Boolean(s.closed) }, pageH);
    }
  }
}
