// Gráfico do painel: barras (faturamento) + linha (resultado das vendas). SVG puro, sem biblioteca.
import { html, raw } from '../lib/html.js';
import { formatBRL } from '../lib/money.js';
import { weekdayShort, formatDateShort } from '../lib/dates.js';

function niceMax(v) { if (v <= 0) return 1000; const p = 10 ** Math.floor(Math.log10(v)); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
const compact = (c) => { const r = c / 100; return r >= 1000 ? `R$ ${(r / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(r)}`; };

/** points: [{ day, bars (centavos), line (centavos) }] */
export function performanceChart(points, { title = 'Desempenho financeiro' } = {}) {
  const W = 640, H = 250, L = 56, R = 12, T = 12, B = 30;
  const max = niceMax(Math.max(...points.map((p) => Math.max(p.bars, p.line, 0))));
  const iw = W - L - R, ih = H - T - B; const step = iw / points.length; const bw = Math.min(34, step * 0.56);
  const y = (v) => T + ih - (Math.max(v, 0) / max) * ih;
  const grid = [0, 1, 2, 3, 4].map((i) => { const v = (max / 4) * i; return `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${compact(v)}</text>`; }).join('');
  const many = points.length > 14; const every = many ? Math.ceil(points.length / 8) : 1;
  const bars = points.map((p, i) => { const x = L + step * i + (step - bw) / 2; const h = ih - (y(p.bars) - T);
    return `<rect class="bar" x="${x.toFixed(1)}" y="${y(p.bars).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(h, 0).toFixed(1)}" rx="4"><title>${p.day.split('-').reverse().join('/')}: faturamento ${formatBRL(p.bars)}; resultado das vendas ${formatBRL(p.line)}</title></rect>`; }).join('');
  const lx = (i) => L + step * i + step / 2;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${lx(i).toFixed(1)} ${y(p.line).toFixed(1)}`).join(' ');
  const dots = many ? '' : points.map((p, i) => `<circle class="pt" cx="${lx(i).toFixed(1)}" cy="${y(p.line).toFixed(1)}" r="4"/>`).join('');
  const labels = points.map((p, i) => (i % every === 0 ? `<text class="axis" x="${lx(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${many ? formatDateShort(p.day) : weekdayShort(p.day)}</text>` : '')).join('');
  const summary = `Gráfico: ${title}. ${points.length} dias. Maior faturamento do período: ${formatBRL(Math.max(...points.map((p) => p.bars)))}.`;
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${summary}">${raw(grid + bars + `<path class="line" d="${path}"/>` + dots + labels)}</svg>`;
}
