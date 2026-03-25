// content.js — injected into every page

'use strict';

// ── Number parsing ────────────────────────────────────────────────────────────

/**
 * Extract a numeric value from raw selected text.
 * Handles: integers, decimals, negatives, existing commas/underscores as
 * thousand separators, and leading $ / % / currency-adjacent characters.
 * Returns a finite Number or null on failure.
 */
function parseNumber(raw) {
  // Strip common surrounding noise: currency symbols, %, whitespace
  let s = raw.trim().replace(/^[$€£¥₩₹\s]+|[%\s]+$/g, '');

  // Determine sign
  const negative = s.startsWith('-') || s.startsWith('(');
  s = s.replace(/^[()\-+]/g, '').replace(/[()]/g, '');

  // Remove thousand separators (commas or underscores between digits)
  // Distinguish comma-as-separator from comma-as-decimal:
  //   "1,234"   → separator   "1,2" → probably not a number
  //   "1,234.5" → separator
  //   "1.234,5" → European format (swap)
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    // European: dots as thousands, comma as decimal → normalise
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    // Standard: commas as thousands, dot as decimal
    s = s.replace(/,/g, '').replace(/_/g, '');
  }

  if (!/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)) return null;

  const n = Number(s);
  if (!isFinite(n)) return null;

  return negative ? -n : n;
}

// ── Number formatting ─────────────────────────────────────────────────────────

const TIERS = [
  { threshold: 1e15, suffix: 'P',  divisor: 1e15 },  // Peta (Quadrillion)
  { threshold: 1e12, suffix: 'T',  divisor: 1e12 },  // Trillion
  { threshold: 1e9,  suffix: 'B',  divisor: 1e9  },  // Billion
  { threshold: 1e6,  suffix: 'M',  divisor: 1e6  },  // Million
  { threshold: 1e3,  suffix: 'K',  divisor: 1e3  }   // Thousand
];

/**
 * Format a number with up to `sigDecimals` significant decimal places,
 * stripping trailing zeros.
 */
function smartFixed(value, maxDecimals = 2) {
  // Avoid floating-point representation artifacts
  const s = value.toFixed(maxDecimals);
  return parseFloat(s).toString();  // strips trailing zeros
}

/**
 * Returns an object with:
 *   comma  — "1,234,567.89"
 *   short  — "1.23M"   (null if abs(n) < 1000)
 *   pieces — array of { label, value } rows for display
 */
function formatNumber(n) {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';

  // Comma-separated full form
  const comma = sign + abs.toLocaleString('en-US', {
    maximumFractionDigits: 20   // preserve original decimals
  });

  // Shorthand notation
  let short = null;
  for (const { threshold, suffix, divisor } of TIERS) {
    if (abs >= threshold) {
      short = sign + smartFixed(abs / divisor) + suffix;
      break;
    }
  }

  return { comma, short };
}

// ── Tooltip ───────────────────────────────────────────────────────────────────

let tooltip = null;
let hideTimer = null;

function removeTooltip() {
  if (tooltip)    { tooltip.remove(); tooltip = null; }
  if (hideTimer)  { clearTimeout(hideTimer); hideTimer = null; }
}

function showTooltip(lines, x, y) {
  removeTooltip();

  tooltip = document.createElement('div');
  tooltip.id = '__num-fmt-tooltip__';

  Object.assign(tooltip.style, {
    position:      'fixed',
    zIndex:        '2147483647',
    background:    '#12122a',
    color:         '#e8e8f0',
    border:        '1px solid #6a5acd',
    borderRadius:  '9px',
    padding:       '11px 15px',
    fontSize:      '13px',
    fontFamily:    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace',
    lineHeight:    '1.7',
    boxShadow:     '0 6px 28px rgba(0,0,0,0.55)',
    maxWidth:      '340px',
    pointerEvents: 'none',
    userSelect:    'none',
    whiteSpace:    'pre'
  });

  // Build structured rows
  const fragment = document.createDocumentFragment();
  lines.forEach((line, i) => {
    if (i > 0) fragment.appendChild(document.createTextNode('\n'));
    const span = document.createElement('span');
    span.textContent = line.text;
    Object.assign(span.style, line.style || {});
    fragment.appendChild(span);
  });
  tooltip.appendChild(fragment);
  document.body.appendChild(tooltip);

  // Flip if near viewport edges
  const pad = 14;
  const { width: tw, height: th } = tooltip.getBoundingClientRect();
  let left = x + 14;
  let top  = y + 14;
  if (left + tw > window.innerWidth  - pad) left = x - tw - 14;
  if (top  + th > window.innerHeight - pad) top  = y - th - 14;
  tooltip.style.left = Math.max(pad, left) + 'px';
  tooltip.style.top  = Math.max(pad, top)  + 'px';

  hideTimer = setTimeout(removeTooltip, 6000);
}

document.addEventListener('click', removeTooltip, true);

// ── Mouse position tracking ───────────────────────────────────────────────────

let lastX = 0, lastY = 0;

document.addEventListener('mousemove', (e) => { lastX = e.clientX; lastY = e.clientY; }, { passive: true });
document.addEventListener('mousedown', (e) => {
  if (e.button === 2) { lastX = e.clientX; lastY = e.clientY; }
}, { passive: true });

// ── Message handler ───────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action !== 'formatFromSelection') return;

  const raw = (msg.text || '').trim();
  const n = parseNumber(raw);

  if (n === null) {
    showTooltip([
      { text: '✗ Could not parse a number', style: { color: '#f07070' } },
      { text: `  Selected: "${raw.slice(0, 60)}"`, style: { color: '#666688', fontSize: '11px' } }
    ], lastX, lastY);
    return;
  }

  const { comma, short } = formatNumber(n);

  // Primary display line: comma form + notation
  const primary = short ? `${comma}  (${short})` : comma;

  const lines = [
    { text: `# ${primary}`, style: { color: '#b8a0ff', fontWeight: '700', fontSize: '14px' } }
  ];

  // Extra breakdown rows for large numbers
  if (short) {
    lines.push({ text: '' });
    lines.push({ text: `  Comma   ${comma}`,  style: { color: '#aacfff' } });
    lines.push({ text: `  Short   ${short}`,  style: { color: '#aacfff' } });
  }

  // Show all applicable tiers
  const abs = Math.abs(n);
  const activeTiers = TIERS.filter(t => abs >= t.threshold);
  if (activeTiers.length > 1) {
    lines.push({ text: '' });
    for (const { suffix, divisor } of activeTiers) {
      const val = smartFixed(abs / divisor);
      const neg = n < 0 ? '-' : '';
      lines.push({ text: `  in ${suffix.padEnd(2)}    ${neg}${val}${suffix}`, style: { color: '#888899', fontSize: '12px' } });
    }
  }

  showTooltip(lines, lastX, lastY);
});
