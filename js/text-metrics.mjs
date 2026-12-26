// Exact Adobe Type 1 Helvetica & Helvetica-Bold AFM character widths (1/1000 em)
// Tabular numerals 0-9 = 556/1000 em; dagger U+2020 = 556/1000 em; zero heuristic distortion

export const HELVETICA_CAP_RATIO = 0.718;
export const HELVETICA_X_RATIO = 0.523;
export const MIN_BODY_PT = 6.0;

const W_REG = {
  ' ': 278, '!': 278, '"': 355, '#': 556, '$': 556, '%': 889, '&': 667, "'": 191,
  '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
  ':': 278, ';': 278, '<': 584, '=': 584, '>': 584, '?': 556, '@': 1015,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500,
  K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611,
  U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611, '[': 278, '\\': 278, ']': 278, '_': 556,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222,
  k: 500, l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278,
  u: 556, v: 500, w: 722, x: 500, y: 500, z: 500
};

const W_BOLD = {
  ' ': 278, '!': 333, '"': 474, '#': 556, '$': 556, '%': 889, '&': 722, "'": 238,
  '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
  ':': 333, ';': 333, '<': 584, '=': 584, '>': 584, '?': 611, '@': 975,
  A: 722, B: 722, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 556,
  K: 722, L: 611, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611,
  U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611, '[': 333, '\\': 278, ']': 333, '_': 556,
  a: 556, b: 611, c: 556, d: 611, e: 556, f: 333, g: 611, h: 611, i: 278, j: 278,
  k: 556, l: 278, m: 889, n: 611, o: 611, p: 611, q: 611, r: 389, s: 556, t: 333,
  u: 611, v: 556, w: 778, x: 556, y: 556, z: 500
};

function charWidth1000(ch, bold) {
  if (ch >= '0' && ch <= '9') return 556;
  const tbl = bold ? W_BOLD : W_REG;
  if (Object.prototype.hasOwnProperty.call(tbl, ch)) return tbl[ch];
  if (ch === '\u2020' || ch === '\u2021') return 556;
  if (ch === '\u2014') return 1000;
  if (ch === '\u2013') return 556;
  if (ch === '\u00D7' || ch === '\u00B1') return 584;
  if (ch === '\u00B7' || ch === '\u2022') return 350;
  const base = ch.normalize('NFD').charAt(0);
  if (Object.prototype.hasOwnProperty.call(tbl, base)) return tbl[base];
  return bold ? 611 : 556;
}

export function measureTextPt(str, fs, bold = false, italic = false) {
  let sum = 0;
  for (const ch of String(str || '')) sum += charWidth1000(ch, bold);
  const cushion = italic ? 1.03 : 1.02;
  return (sum / 1000) * fs * cushion;
}

function splitOversizedToken(token, maxW, fs, bold, italic) {
  if (measureTextPt(token, fs, bold, italic) <= maxW) return [token];
  const parts = [];
  const segs = token.split(/(?<=[/\-,])/);
  let cur = '';
  for (const seg of segs) {
    if (!cur) cur = seg;
    else if (measureTextPt(cur + seg, fs, bold, italic) <= maxW) cur += seg;
    else { parts.push(cur); cur = seg; }
  }
  if (cur) parts.push(cur);
  const out = [];
  for (const p of parts) {
    if (measureTextPt(p, fs, bold, italic) <= maxW) {
      out.push(p);
    } else {
      let chunk = '';
      for (const ch of p) {
        if (chunk && measureTextPt(chunk + ch, fs, bold, italic) > maxW) {
          out.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) out.push(chunk);
    }
  }
  return out;
}

export function wrapText(text, maxW, fs, bold = false, italic = false) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let cur = '';
  for (const w of words) {
    const pieces = splitOversizedToken(w, maxW, fs, bold, italic);
    for (const p of pieces) {
      const cand = cur ? `${cur} ${p}` : p;
      if (!cur || measureTextPt(cand, fs, bold, italic) <= maxW) {
        cur = cand;
      } else {
        lines.push(cur);
        cur = p;
      }
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
