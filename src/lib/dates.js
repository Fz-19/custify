// Datas em texto local: "2026-12-04" (dia) e "2026-12-04T19:30" (data e hora).
const pad = (n) => String(n).padStart(2, '0');
export const toISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toISODateTime = (d) => `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const fromISODate = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const dayOf = (s) => (s ? s.slice(0, 10) : null);
export const addDays = (s, n) => { const d = fromISODate(s); d.setDate(d.getDate() + n); return toISODate(d); };
export const diffDays = (a, b) => Math.round((fromISODate(a) - fromISODate(b)) / 86400000);
export const inRange = (day, range) => !!day && day >= range.from && day <= range.to;
export const isValidISODate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && toISODate(fromISODate(s)) === s;

export function formatDate(s) { if (!s) return '—'; const [y, m, d] = s.slice(0, 10).split('-'); return `${d}/${m}/${y}`; }
export function formatDateShort(s) { if (!s) return '—'; const [, m, d] = s.slice(0, 10).split('-'); return `${d}/${m}`; }
export function formatDateTime(s) { if (!s) return '—'; return `${formatDate(s)} ${s.slice(11, 16)}`; }
const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const weekdayShort = (s) => WEEK[fromISODate(s).getDay()];

/** Períodos prontos: hoje, semana (segunda a domingo), mês e personalizado. */
export function presetRange(preset, today = toISODate(new Date()), custom = {}) {
  if (preset === 'day') return { from: today, to: today };
  if (preset === 'last7') return { from: addDays(today, -6), to: today };
  if (preset === 'last30') return { from: addDays(today, -29), to: today };
  if (preset === 'week') {
    const dow = (fromISODate(today).getDay() + 6) % 7; // segunda = 0
    const from = addDays(today, -dow);
    return { from, to: addDays(from, 6) };
  }
  if (preset === 'month') {
    const d = fromISODate(today);
    return { from: toISODate(new Date(d.getFullYear(), d.getMonth(), 1)), to: toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
  }
  const from = isValidISODate(custom.from) ? custom.from : today;
  const to = isValidISODate(custom.to) ? custom.to : from;
  return from <= to ? { from, to } : { from: to, to: from };
}
/** Período imediatamente anterior, com a mesma duração (para comparar "vs. período anterior"). */
export function previousRange(range) {
  const len = diffDays(range.to, range.from) + 1;
  return { from: addDays(range.from, -len), to: addDays(range.from, -1) };
}
export function eachDay(range) {
  const out = []; for (let d = range.from; d <= range.to; d = addDays(d, 1)) out.push(d); return out;
}
