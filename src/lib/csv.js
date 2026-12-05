// Exportação CSV pensada para abrir direto no Excel brasileiro (separador ";" e acentos corretos).
// Células que começam com = + - @ recebem um apóstrofo: impede "injeção de fórmula" em planilhas.
function cell(v) {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
  return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export function toCSV(headers, rows) {
  return '﻿' + [headers, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
}
export const centsToPlain = (c) => (c === null || c === undefined ? '' : (c / 100).toFixed(2).replace('.', ','));
