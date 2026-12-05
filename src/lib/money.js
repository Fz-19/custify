// Dinheiro SEMPRE em centavos (número inteiro). Nunca use decimais para valores financeiros.
// Percentuais ficam em "pontos-base" (bp): 12,5% = 1250 bp.

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Formata centavos como "R$ 1.234,56". */
export function formatBRL(cents) {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return '—';
  return brl.format(cents / 100).replace(/ /g, ' ');
}

/** Converte texto digitado ("1.234,56", "R$ 12,5", "12.50") em centavos. Retorna null se inválido. */
export function parseBRL(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? Math.round(input * 100) : null;
  if (typeof input !== 'string') return null;
  let s = input.replace(/R\$/gi, '').replace(/\s/g, '');
  if (!s || !/^\d[\d.,]*$/.test(s)) return null;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ''); // "1.234" = mil duzentos e trinta e quatro
  }
  if ((s.match(/\./g) || []).length > 1) return null;
  const [int, dec = ''] = s.split('.');
  if (dec.length > 2) return null;
  return Number(int) * 100 + Number((dec + '00').slice(0, 2));
}

/** Multiplica centavos por pontos-base, arredondando meio para cima, só com inteiros. */
export function mulBp(cents, bp) {
  return Math.floor((2 * cents * bp + 10000) / 20000);
}

/** Converte texto de percentual ("12,5") em pontos-base (1250). Retorna null se inválido ou fora de 0–100. */
export function parsePct(input) {
  if (typeof input === 'number') input = String(input);
  if (typeof input !== 'string') return null;
  const s = input.replace('%', '').trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Math.round(Number(s) * 100);
  return n >= 0 && n <= 10000 ? n : null;
}

/** 1250 -> "12,5%" */
export function formatPct(bp, { decimals = 1 } = {}) {
  if (bp === null || bp === undefined || Number.isNaN(bp)) return '—';
  return (bp / 100).toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + '%';
}

/** Razão (0..1) -> bp inteiro. Ex.: 0.661 -> 6610 */
export function ratioToBp(ratio) {
  return Math.round(ratio * 10000);
}

/** Divide `total` centavos em partes proporcionais aos pesos, sem perder nem criar centavo. */
export function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) throw new Error('Os pesos do rateio devem somar mais que zero.');
  const raw = weights.map((w) => (total * w) / sum);
  const floors = raw.map(Math.floor);
  let rest = total - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; rest > 0; k++, rest--) floors[order[k % order.length].i] += 1;
  return floors;
}
