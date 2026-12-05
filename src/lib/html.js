// Montagem de HTML com proteção automática contra injeção (XSS).
// Tudo que é interpolado em html`...` é "escapado" — texto digitado pelo usuário nunca vira código.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => MAP[c]);
export const raw = (s) => new Safe(String(s));
const conv = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(conv).join('') : v === null || v === undefined || v === false ? '' : esc(v));
export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += conv(v) + strings[i + 1]; });
  return new Safe(out);
}
