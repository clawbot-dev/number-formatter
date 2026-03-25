// popup.js

'use strict';

const TIERS = [
  { threshold: 1e15, suffix: 'P',  divisor: 1e15 },  // Peta (Quadrillion)
  { threshold: 1e12, suffix: 'T',  divisor: 1e12 },  // Trillion
  { threshold: 1e9,  suffix: 'B',  divisor: 1e9  },  // Billion
  { threshold: 1e6,  suffix: 'M',  divisor: 1e6  },  // Million
  { threshold: 1e3,  suffix: 'K',  divisor: 1e3  }   // Thousand
];

function smartFixed(value, maxDecimals = 2) {
  return parseFloat(value.toFixed(maxDecimals)).toString();
}

function parseNumber(raw) {
  let s = raw.trim().replace(/^[$€£¥₩₹\s]+|[%\s]+$/g, '');
  const negative = s.startsWith('-') || s.startsWith('(');
  s = s.replace(/^[()\-+]/g, '').replace(/[()]/g, '');

  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    s = s.replace(/,/g, '').replace(/_/g, '');
  }

  if (!/^\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)) return null;
  const n = Number(s);
  if (!isFinite(n)) return null;
  return negative ? -n : n;
}

function formatNumber(n) {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';

  const comma = sign + abs.toLocaleString('en-US', { maximumFractionDigits: 20 });

  let short = null;
  for (const { threshold, suffix, divisor } of TIERS) {
    if (abs >= threshold) {
      short = sign + smartFixed(abs / divisor) + suffix;
      break;
    }
  }

  return { comma, short };
}

// ── DOM ───────────────────────────────────────────────────────────────────────

const numInput   = document.getElementById('numInput');
const convertBtn = document.getElementById('convertBtn');
const resultEl   = document.getElementById('result');

function doFormat() {
  const raw = numInput.value.trim();
  if (!raw) {
    resultEl.className = 'error';
    resultEl.textContent = 'Please enter a number.';
    return;
  }

  const n = parseNumber(raw);
  if (n === null) {
    resultEl.className = 'error';
    resultEl.textContent = 'Could not parse a number from that input.';
    return;
  }

  const { comma, short } = formatNumber(n);
  const abs = Math.abs(n);

  resultEl.className = '';
  resultEl.innerHTML = '';

  // Primary line
  const primary = document.createElement('div');
  primary.className = 'result-primary';
  primary.textContent = short ? `${comma}  (${short})` : comma;
  resultEl.appendChild(primary);

  // Detail rows
  function addRow(label, value) {
    const row = document.createElement('div');
    row.className = 'result-row';
    row.innerHTML = `<span>${label}</span><span class="val">${value}</span>`;
    resultEl.appendChild(row);
  }

  if (short) {
    addRow('Comma', comma);
    addRow('Short', short);
  }

  // All applicable tiers
  const activeTiers = TIERS.filter(t => abs >= t.threshold);
  if (activeTiers.length > 1) {
    activeTiers.forEach(({ suffix, divisor }) => {
      const sign = n < 0 ? '-' : '';
      addRow(`In ${suffix}`, `${sign}${smartFixed(abs / divisor)}${suffix}`);
    });
  }
}

convertBtn.addEventListener('click', doFormat);
numInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') doFormat(); });
