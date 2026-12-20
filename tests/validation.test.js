// Conferência independente dos números (skill validate-data): recalcula do zero a partir das vendas gravadas
// e compara com o que o Painel mostra. Também cobre as regras de entrada do servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDemo } from '../src/data/demo.js';
import { summarize, dayReport, saleTotals, isCancelled } from '../src/lib/finance.js';
import { state, validateSaleInput, STAGES } from '../src/store.js';

const db = buildDemo('2026-12-19');
const range = { from: '2026-11-20', to: '2026-12-19' };
const inR = (s) => s.at.slice(0, 10) >= range.from && s.at.slice(0, 10) <= range.to;

test('faturamento, taxas, custos e entrega batem com um cálculo independente', () => {
  const sm = summarize({ sales: db.sales, expenses: [], stockLosses: [], businesses: [], range, businessId: null, today: range.to });
  let gross = 0, disc = 0, fees = 0, cogs = 0, deliv = 0, n = 0;
  for (const s of db.sales.filter((x) => inR(x) && x.status !== 'cancelled')) {
    const g = s.items.reduce((a, i) => a + i.qty * i.unitPriceCents, 0); gross += g; disc += Math.min(s.discountCents ?? 0, g);
    fees += s.feesSnapshot?.amounts?.total ?? 0; cogs += s.items.reduce((a, i) => a + i.qty * (i.unitCostCentsSnapshot ?? 0), 0); deliv += s.deliveryCostCents ?? 0; n++;
  }
  assert.equal(sm.grossCents, gross); assert.equal(sm.discountCents, disc); assert.equal(sm.feesCents, fees);
  assert.equal(sm.cogsCents, cogs); assert.equal(sm.deliveryCents, deliv); assert.equal(sm.salesCount, n);
  assert.equal(sm.netRevenueCents, gross - disc);
});

test('venda cancelada não entra em nenhum total e não é contada duas vezes', () => {
  const base = db.sales.find((s) => !isCancelled(s)); const copy = { ...base, status: 'cancelled' };
  const only = summarize({ sales: [base], range: { from: '2000-01-01', to: '2100-01-01' }, today: '2026-12-19' });
  const both = summarize({ sales: [base, copy], range: { from: '2000-01-01', to: '2100-01-01' }, today: '2026-12-19' });
  assert.equal(both.grossCents, only.grossCents); assert.equal(both.salesCount, 1); assert.equal(both.cancelledCount, 1);
  assert.equal(saleTotals(copy).grossCents, 0);
});

test('resumo do dia fecha com o painel do mesmo dia', () => {
  const day = '2026-12-18'; const list = db.sales.filter((s) => s.at.startsWith(day));
  const rd = dayReport(list); const sm = summarize({ sales: db.sales, range: { from: day, to: day }, today: day });
  assert.equal(rd.revenueCents, sm.netRevenueCents); assert.equal(rd.orders, sm.salesCount);
});

test('lucro não é saldo: recebido e a receber somam o líquido das taxas', () => {
  const sm = summarize({ sales: db.sales, range, today: range.to });
  const all = db.sales.filter((s) => inR(s) && !isCancelled(s)).reduce((a, s) => a + saleTotals(s).netReceivableCents, 0);
  assert.equal(sm.receivedCents + sm.toReceiveCents, all);
});

test('entrada de venda inválida é recusada', () => {
  const ch = db.channels[0].id; const p = db.products[0].id; const ok = { channelId: ch, items: [{ productId: p, qty: 1, unitPriceCents: 1000 }] };
  const chk = (o) => validateSaleInput({ ...ok, ...o }, db);
  assert.doesNotThrow(() => chk({}));
  assert.throws(() => chk({ channelId: 'x' })); assert.throws(() => chk({ items: [] }));
  assert.throws(() => chk({ items: [{ productId: 'x', qty: 1, unitPriceCents: 1 }] }));
  assert.throws(() => chk({ items: [{ productId: p, qty: 0, unitPriceCents: 1 }] }));
  assert.throws(() => chk({ items: [{ productId: p, qty: 1.5, unitPriceCents: 1 }] }));
  assert.throws(() => chk({ discountCents: -1 })); assert.throws(() => chk({ deliveryCostCents: -5 })); assert.throws(() => chk({ stage: 'xyz' }));
  assert.ok('fazer' in STAGES && state);
});
