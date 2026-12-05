// Validações de formulário com mensagens em português. Cada função devolve '' (ok) ou a mensagem de erro.
import { parseBRL, parsePct } from './money.js';
import { isValidISODate } from './dates.js';

export const required = (v, msg = 'Preencha este campo.') => (String(v ?? '').trim() ? '' : msg);
export const email = (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v ?? '').trim()) ? '' : 'Digite um e-mail válido, como nome@empresa.com.');
export const minLength = (v, n, msg) => (String(v ?? '').length >= n ? '' : msg ?? `Use pelo menos ${n} caracteres.`);
export const money = (v, { allowZero = false } = {}) => {
  const c = parseBRL(String(v ?? ''));
  if (c === null) return 'Digite um valor em reais, como 12,50.';
  return !allowZero && c <= 0 ? 'O valor precisa ser maior que zero.' : '';
};
export const pct = (v) => (parsePct(String(v ?? '')) === null ? 'Digite um percentual entre 0 e 100, como 12,5.' : '');
export const positiveNumber = (v, { allowZero = false } = {}) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || String(v ?? '').trim() === '') return 'Digite um número válido.';
  return allowZero ? (n < 0 ? 'Não pode ser negativo.' : '') : (n <= 0 ? 'Precisa ser maior que zero.' : '');
};
export const positiveInt = (v) => (/^\d+$/.test(String(v ?? '').trim()) && Number(v) > 0 ? '' : 'Digite uma quantidade inteira maior que zero.');
export const date = (v) => (isValidISODate(v) ? '' : 'Escolha uma data válida.');

/** Força da senha: 0 a 4 (usada só para orientar o usuário; a regra real fica no servidor). */
export function passwordStrength(p) {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return Math.min(4, s);
}
