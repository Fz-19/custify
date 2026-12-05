// Unidades de medida de ingredientes: g, kg, ml, l, un.
const TABLE = {
  g: { dim: 'massa', factor: 1, label: 'g' },
  kg: { dim: 'massa', factor: 1000, label: 'kg' },
  ml: { dim: 'volume', factor: 1, label: 'ml' },
  l: { dim: 'volume', factor: 1000, label: 'L' },
  un: { dim: 'unidade', factor: 1, label: 'un.' },
};
export const UNITS = Object.keys(TABLE);
export const unitLabel = (u) => TABLE[u]?.label ?? u;
export const unitDimension = (u) => TABLE[u]?.dim ?? null;
export const sameDimension = (a, b) => !!TABLE[a] && !!TABLE[b] && TABLE[a].dim === TABLE[b].dim;

/** Converte quantidade entre unidades da mesma natureza (kg->g). Lança erro se forem incompatíveis. */
export function convert(qty, from, to) {
  if (!sameDimension(from, to)) throw new Error(`Não é possível converter ${from} para ${to}.`);
  return (qty * TABLE[from].factor) / TABLE[to].factor;
}
/** Unidades compatíveis com a unidade de compra (kg aceita g e kg). */
export const compatibleUnits = (u) => UNITS.filter((x) => sameDimension(x, u));
