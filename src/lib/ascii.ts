import { seededRandom } from './utils';

// ============================================================
// ASCII art engine — the visual identity of [gatezero].
// Every event gets a deterministic, procedurally generated
// ASCII "poster" derived from its slug, so the whole catalogue
// has unique artwork with zero image payloads (fast on 2G/3G).
// ============================================================

export type Tone = 'dim' | 'fg' | 'amber' | 'red';
export type ArtCell = { ch: string; tone: Tone | null };
export type ArtLine = ArtCell[];

// 5-row block font (A-Z, 0-9, a few symbols)
const BLOCK_FONT: Record<string, string[]> = {
  A: [' ███ ', '█   █', '█████', '█   █', '█   █'],
  B: ['████ ', '█   █', '████ ', '█   █', '████ '],
  C: [' ████', '█    ', '█    ', '█    ', ' ████'],
  D: ['████ ', '█   █', '█   █', '█   █', '████ '],
  E: ['█████', '█    ', '████ ', '█    ', '█████'],
  F: ['█████', '█    ', '████ ', '█    ', '█    '],
  G: [' ████', '█    ', '█  ██', '█   █', ' ████'],
  H: ['█   █', '█   █', '█████', '█   █', '█   █'],
  I: ['█████', '  █  ', '  █  ', '  █  ', '█████'],
  J: ['█████', '   █ ', '   █ ', '█  █ ', ' ██  '],
  K: ['█   █', '█  █ ', '███  ', '█  █ ', '█   █'],
  L: ['█    ', '█    ', '█    ', '█    ', '█████'],
  M: ['█   █', '██ ██', '█ █ █', '█   █', '█   █'],
  N: ['█   █', '██  █', '█ █ █', '█  ██', '█   █'],
  O: [' ███ ', '█   █', '█   █', '█   █', ' ███ '],
  P: ['████ ', '█   █', '████ ', '█    ', '█    '],
  Q: [' ███ ', '█   █', '█ █ █', '█  █ ', ' ██ █'],
  R: ['████ ', '█   █', '████ ', '█  █ ', '█   █'],
  S: [' ████', '█    ', ' ███ ', '    █', '████ '],
  T: ['█████', '  █  ', '  █  ', '  █  ', '  █  '],
  U: ['█   █', '█   █', '█   █', '█   █', ' ███ '],
  V: ['█   █', '█   █', '█   █', ' █ █ ', '  █  '],
  W: ['█   █', '█   █', '█ █ █', '██ ██', '█   █'],
  X: ['█   █', ' █ █ ', '  █  ', ' █ █ ', '█   █'],
  Y: ['█   █', ' █ █ ', '  █  ', '  █  ', '  █  '],
  Z: ['█████', '   █ ', '  █  ', ' █   ', '█████'],
  '0': [' ███ ', '█  ██', '█ █ █', '██  █', ' ███ '],
  '1': ['  █  ', ' ██  ', '  █  ', '  █  ', '█████'],
  '2': [' ███ ', '█   █', '  ██ ', ' █   ', '█████'],
  '3': ['████ ', '    █', ' ███ ', '    █', '████ '],
  '4': ['█  █ ', '█  █ ', '█████', '   █ ', '   █ '],
  '5': ['█████', '█    ', '████ ', '    █', '████ '],
  '6': [' ███ ', '█    ', '████ ', '█   █', ' ███ '],
  '7': ['█████', '    █', '   █ ', '  █  ', ' █   '],
  '8': [' ███ ', '█   █', ' ███ ', '█   █', ' ███ '],
  '9': [' ███ ', '█   █', ' ████', '    █', ' ███ '],
  '-': ['     ', '     ', '█████', '     ', '     '],
  '_': ['     ', '     ', '     ', '     ', '█████'],
  '.': ['     ', '     ', '     ', '     ', '  █  '],
  '!': ['  █  ', '  █  ', '  █  ', '     ', '  █  '],
  '?': [' ███ ', '█   █', '  ██ ', '     ', '  █  '],
  ':': ['     ', '  █  ', '     ', '  █  ', '     '],
  '+': ['     ', '  █  ', '█████', '  █  ', '     '],
  ' ': ['     ', '     ', '     ', '     ', '     '],
};

/** Render text in the 5-row block font. Returns 5 lines. */
export function renderBigText(text: string): string[] {
  const chars = text
    .toUpperCase()
    .split('')
    .filter((c) => BLOCK_FONT[c] ?? BLOCK_FONT['?']);
  const lines = ['', '', '', '', ''];
  for (const c of chars) {
    const glyph = BLOCK_FONT[c] ?? BLOCK_FONT['?'];
    for (let r = 0; r < 5; r++) lines[r] += glyph[r] + ' ';
  }
  return lines;
}

/** The [gatezero] wordmark. */
export function logoAscii(): string[] {
  return renderBigText('GATEZERO');
}

export function toneLine(line: string, tone: Tone = 'fg'): ArtLine {
  return line.split('').map((ch) => ({ ch, tone }));
}

// ---------- event posters ----------

const NOISE = [' ', ' ', ' ', ' ', ' ', '·', '·', '░', '▒', '/', '\\', '-', '|', '*', '∙'];

export type PosterOptions = {
  title: string;
  category?: string;
  city?: string;
  minAge?: number;
  priceLabel?: string;
  meta?: string;
  cols?: number;
  rows?: number;
  accent?: 'green' | 'amber';
};

/** Deterministic ASCII poster for an event (or organizer). */
export function renderPoster(seed: string, opts: PosterOptions): ArtLine[] {
  const rand = seededRandom(seed);
  const cols = opts.cols ?? 38;
  const rows = opts.rows ?? 11;
  const accent: Tone = opts.accent === 'amber' ? 'amber' : 'fg';
  const art: ArtLine[] = [];

  // big glyphs: first meaningful token of the title, max 4 chars
  const words = (opts.title || 'EVENT').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const big = (words[0] ?? 'EVENT').slice(0, 4);
  const glyphs = renderBigText(big).map((l) => l.trimEnd());

  const metaLeft = `${opts.category ?? 'EVENT'} · ${(opts.city ?? 'CITY').toUpperCase()}`.slice(0, cols - 12);
  const metaRight = opts.minAge && opts.minAge > 0 ? `${opts.minAge}+` : 'ALL';
  const pad = cols - metaLeft.length - metaRight.length - 2;

  art.push(
    toneLine(
      metaLeft +
        ' '.repeat(Math.max(0, pad)) +
        metaRight,
      'dim',
    ),
  );
  art.push(toneLine('─'.repeat(cols), 'dim'));

  // noise field with glyphs overlaid
  const glyphW = Math.max(...glyphs.map((g) => g.length));
  const glyphX = Math.floor((cols - glyphW) / 2);
  const glyphY = 1;
  const letterArea = rows - 6; // rows available for glyphs

  for (let r = 0; r < letterArea; r++) {
    const line: ArtCell[] = [];
    for (let c = 0; c < cols; c++) {
      // deterministic noise — sparse so it reads as texture
      const roll = rand();
      let ch = ' ';
      let tone: Tone | null = null;
      if (roll < 0.28) {
        ch = NOISE[Math.floor(rand() * NOISE.length)];
        tone = roll < 0.08 ? 'amber' : 'dim';
      }
      line.push({ ch, tone });
    }
    // overlay glyph row
    const glyphLine = glyphs[Math.min(glyphY + r, glyphs.length - 1)] ?? '';
    for (let i = 0; i < glyphLine.length; i++) {
      const x = glyphX + i;
      if (x >= 0 && x < cols && glyphLine[i] !== ' ') {
        line[x] = { ch: glyphLine[i], tone: accent };
      }
    }
    art.push(line);
  }

  art.push(toneLine('─'.repeat(cols), 'dim'));

  // info bars
  if (opts.priceLabel) {
    const left = `> FROM ${opts.priceLabel}`;
    art.push(toneLine((left + ' '.repeat(Math.max(0, cols - left.length))).slice(0, cols), 'fg'));
  }
  if (opts.meta) {
    const m = opts.meta.slice(0, cols);
    art.push(toneLine(m + ' '.repeat(Math.max(0, cols - m.length)), 'dim'));
  }
  // progress bar (deterministic fullness from seed)
  const fill = 4 + Math.floor(rand() * (cols - 8));
  const bar = '[' + '▓'.repeat(fill) + '░'.repeat(cols - 6 - fill) + ']';
  art.push(toneLine(bar, 'fg'));

  return art;
}

// ---------- ascii map ----------

export type MapPoint = { lat: number; lng: number; label: string; highlighted?: boolean };

/**
 * Plot venues on a coarse ASCII city grid. Pure text — no map SDK,
 * no API keys, works offline. Swap for Leaflet/Mapbox in production
 * by feeding the same lat/lng points to a tile map.
 */
export function renderAsciiMap(
  center: { lat: number; lng: number },
  points: MapPoint[],
  cols = 44,
  rows = 14,
): ArtLine[] {
  const latPad = 0.18;
  const lngPad = 0.22;
  const latMin = center.lat - latPad;
  const latMax = center.lat + latPad;
  const lngMin = center.lng - lngPad;
  const lngMax = center.lng + lngPad;

  const grid: string[][] = Array.from({ length: rows }, () => Array(cols).fill(' '));
  const marks: { x: number; y: number; label: string; highlighted?: boolean }[] = [];

  for (const p of points) {
    const x = Math.round(((p.lng - lngMin) / (lngMax - lngMin)) * (cols - 1));
    const y = Math.round(((latMax - p.lat) / (latMax - latMin)) * (rows - 1));
    const px = Math.max(1, Math.min(cols - 2, x));
    const py = Math.max(1, Math.min(rows - 2, y));
    marks.push({ x: px, y: py, label: p.label, highlighted: p.highlighted });
  }

  // scatter faint texture
  const rand = seededRandom(`${center.lat.toFixed(3)}:${center.lng.toFixed(3)}`);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rand() < 0.03) grid[r][c] = '·';
    }
  }

  // roads: two faint axes
  const vx = Math.floor(cols / 3);
  const hx = Math.floor((cols * 2) / 3);
  for (let r = 0; r < rows; r++) {
    grid[r][vx] = grid[r][vx] === ' ' ? '│' : grid[r][vx];
    grid[r][hx] = grid[r][hx] === ' ' ? '│' : grid[r][hx];
  }
  const hy = Math.floor(rows / 2);
  for (let c = 0; c < cols; c++) {
    grid[hy][c] = grid[hy][c] === ' ' ? '─' : grid[hy][c];
  }

  // plot labels
  for (const m of marks) {
    const glyph = m.highlighted ? '◉' : '▪';
    if (grid[m.y][m.x] === ' ') grid[m.y][m.x] = glyph;
    const label = m.label.toUpperCase().slice(0, 10);
    for (let i = 0; i < label.length; i++) {
      const x = m.x + 1 + i;
      if (x < cols - 1 && m.y < rows) grid[m.y][x] = label[i];
    }
  }

  const lines: ArtLine[] = [];
  for (let r = 0; r < rows; r++) {
    const line: ArtCell[] = [];
    for (let c = 0; c < cols; c++) {
      const ch = grid[r][c];
      if (ch === '◉') line.push({ ch, tone: 'amber' });
      else if (ch === '▪') line.push({ ch, tone: 'fg' });
      else if (/[A-Z0-9]/.test(ch)) line.push({ ch, tone: 'fg' });
      else line.push({ ch, tone: 'dim' });
    }
    lines.push(line);
  }
  return lines;
}
