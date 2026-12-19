import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBRL, formatBRL, mulBp, parsePct, formatPct, allocate } from '../src/lib/money.js';
import { convert, sameDimension } from '../src/lib/units.js';
import { presetRange, previousRange, addDays } from '../src/lib/dates.js';
import { recipeCost, productCost, productMarginBp, makeFeeSnapshot, saleTotals, summarize, expenseShare, payables, groupSales, stockBalance, stockStatus } from '../src/lib/finance.js';
import { toCSV } from '../src/lib/csv.js';
import { email, money, pct, passwordStrength } from '../src/lib/validate.js';

/* ---- dinheiro ---- */
test('parseBRL aceita formatos brasileiros e rejeita lixo', () => {
  assert.equal(parseBRL('1.234,56'), 123456);
  assert.equal(parseBRL('R$ 12,5'), 1250);
  assert.equal(parseBRL('12.50'), 1250);
  assert.equal(parseBRL('1.234'), 123400);
  assert.equal(parseBRL('0,99'), 99);
  assert.equal(parseBRL('abc'), null);
  assert.equal(parseBRL('1,234'), null);
  assert.equal(parseBRL(''), null);
  assert.equal(parseBRL('-5'), null);
});
test('formatBRL formata centavos', () => {
  assert.equal(formatBRL(123456), 'R$ 1.234,56');
  assert.equal(formatBRL(0), 'R$ 0,00');
  assert.equal(formatBRL(null), '—');
});
test('mulBp arredonda meio para cima com inteiros', () => {
  assert.equal(mulBp(333, 1250), 42);   // 41,625
  assert.equal(mulBp(1, 5000), 1);      // 0,5 -> 1
  assert.equal(mulBp(10000, 1200), 1200);
  assert.equal(mulBp(0, 1200), 0);
});
test('percentuais', () => {
  assert.equal(parsePct('12,5'), 1250);
  assert.equal(parsePct('100'), 10000);
  assert.equal(parsePct('100,01'), null);
  assert.equal(parsePct('x'), null);
  assert.equal(formatPct(1250), '12,5%');
});
test('allocate (rateio) nunca perde nem cria centavo', () => {
  assert.deepEqual(allocate(10000, [60, 40]), [6000, 4000]);
  const parts = allocate(10001, [1, 1, 1]);
  assert.equal(parts.reduce((a, b) => a + b, 0), 10001);
  assert.deepEqual(parts, [3334, 3334, 3333]);
  assert.throws(() => allocate(100, [0, 0]));
});

/* ---- unidades ---- */
test('conversão de unidades', () => {
  assert.equal(convert(300, 'g', 'kg'), 0.3);
  assert.equal(convert(2, 'l', 'ml'), 2000);
  assert.equal(sameDimension('g', 'ml'), false);
  assert.throws(() => convert(1, 'kg', 'l'));
});

/* ---- datas ---- */
test('períodos: semana começa na segunda; período anterior tem mesma duração', () => {
  assert.deepEqual(presetRange('week', '2026-12-04'), { from: '2026-11-30', to: '2026-12-06' });
  assert.deepEqual(presetRange('last7', '2026-12-04'), { from: '2026-11-28', to: '2026-12-04' });
  assert.deepEqual(presetRange('last30', '2026-12-04'), { from: '2026-11-05', to: '2026-12-04' });
  assert.deepEqual(presetRange('month', '2026-02-10'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(previousRange({ from: '2026-12-01', to: '2026-12-07' }), { from: '2026-11-24', to: '2026-11-30' });
  assert.deepEqual(presetRange('custom', '2026-12-04', { from: '2026-12-10', to: '2026-12-01' }), { from: '2026-12-01', to: '2026-12-10' });
});

/* ---- ficha técnica ---- */
const ings = {
  farinha: { id: 'farinha', unit: 'kg', priceCents: 500 },
  queijo: { id: 'queijo', unit: 'kg', priceCents: 4000 },
  sem_preco: { id: 'sem_preco', unit: 'kg', priceCents: 0 },
};
const recipe = { lines: [{ ingredientId: 'farinha', qty: 300, unit: 'g' }, { ingredientId: 'queijo', qty: 200, unit: 'g' }], yieldQty: 1, lossBp: 500, packagingCents: 150 };

test('custo da ficha: ingredientes + perda + rendimento + embalagem', () => {
  // (150 + 800) / 0,95 = 1000 ; /1 ; + 150 embalagem
  const r = recipeCost(recipe, ings);
  assert.equal(r.costCents, 1150);
  assert.equal(r.incomplete, false);
});
test('rendimento divide o custo do lote', () => {
  const r = recipeCost({ ...recipe, lossBp: 0, packagingCents: 0, yieldQty: 2 }, ings);
  assert.equal(r.costCents, 475);
});
test('ingrediente sem preço marca a ficha como incompleta', () => {
  const r = recipeCost({ lines: [{ ingredientId: 'sem_preco', qty: 1, unit: 'kg' }] }, ings);
  assert.equal(r.incomplete, true);
  assert.deepEqual(r.missing, ['sem_preco']);
});
test('atualizar preço do ingrediente atualiza o custo atual da ficha', () => {
  const novo = { ...ings, queijo: { ...ings.queijo, priceCents: 5000 } };
  assert.equal(recipeCost(recipe, novo).costCents, Math.round((150 + 1000) / 0.95) + 150);
});
test('custo do produto: ficha, manual ou desconhecido', () => {
  assert.equal(productCost({ costMode: 'recipe', recipe }, ings).costCents, 1150);
  assert.equal(productCost({ costMode: 'manual', manualCostCents: 700 }, ings).costCents, 700);
  assert.equal(productCost({ costMode: 'none' }, ings).costCents, null);
  assert.equal(productMarginBp(5990, 2140), 6427);
  assert.equal(productMarginBp(5990, null), null);
});

/* ---- taxas e snapshot ---- */
const feeCfg = { configured: true, commissionBp: 1200, commissionBase: 'net', paymentBp: 320, fixedCents: 100, promoBp: 0 };
test('snapshot de taxas: comissão, pagamento e valor fixo sobre o valor após desconto', () => {
  const s = makeFeeSnapshot({ grossCents: 8990, discountCents: 990, fees: feeCfg });
  assert.deepEqual(s.amounts, { commission: 960, payment: 256, fixed: 100, promo: 0, total: 1316 });
});
test('comissão pode ser calculada sobre o valor bruto', () => {
  const s = makeFeeSnapshot({ grossCents: 8990, discountCents: 990, fees: { ...feeCfg, commissionBase: 'gross' } });
  assert.equal(s.amounts.commission, 1079);
});
test('canal sem taxa configurada gera snapshot zerado e marcado', () => {
  const s = makeFeeSnapshot({ grossCents: 5000, fees: undefined });
  assert.equal(s.configured, false);
  assert.equal(s.amounts.total, 0);
});

/* ---- vendas ---- */
function sale(over = {}) {
  const items = over.items ?? [{ productId: 'p1', name: 'Pizza', qty: 2, unitPriceCents: 4500, unitCostCentsSnapshot: 1500 }];
  const gross = items.reduce((s, i) => s + i.qty * i.unitPriceCents, 0);
  return {
    id: 's' + Math.random(), businessId: 'b1', at: '2026-12-02T20:00', status: 'completed', channelId: 'c1',
    discountCents: 0, items, receipt: { status: 'received' },
    feesSnapshot: makeFeeSnapshot({ grossCents: gross, discountCents: over.discountCents ?? 0, fees: feeCfg }), ...over,
  };
}
test('totais da venda usam os valores gravados', () => {
  const t = saleTotals(sale());
  // bruto 9000; taxas: 12% = 1080, 3,2% = 288, fixo 100 => 1468 ; custo 3000
  assert.equal(t.grossCents, 9000);
  assert.equal(t.feesCents, 1468);
  assert.equal(t.cogsCents, 3000);
  assert.equal(t.profitCents, 9000 - 1468 - 3000);
  assert.equal(t.netReceivableCents, 9000 - 1468);
});
test('venda cancelada não é receita', () => {
  const t = saleTotals(sale({ status: 'cancelled' }));
  assert.equal(t.grossCents, 0); assert.equal(t.profitCents, 0); assert.equal(t.cancelled, true);
});
test('mudar o cadastro do produto/ingrediente/taxa NÃO altera venda antiga (snapshot)', () => {
  const s = sale();
  const antes = saleTotals(s);
  const novoCusto = recipeCost(recipe, { ...ings, queijo: { ...ings.queijo, priceCents: 99999 } }).costCents; // cadastro mudou
  assert.ok(novoCusto > 1150);
  assert.deepEqual(saleTotals(s), antes); // a venda guardou o próprio custo e taxas
});
test('desconto maior que o bruto não gera receita negativa', () => {
  const t = saleTotals(sale({ discountCents: 999999 }));
  assert.equal(t.netRevenueCents, 0);
});
test('custo ausente marca resultado como estimado', () => {
  const t = saleTotals(sale({ items: [{ productId: 'x', name: 'X', qty: 1, unitPriceCents: 1000, unitCostCentsSnapshot: null }] }));
  assert.equal(t.cogsIncomplete, true);
});

/* ---- resumo do período ---- */
const range = { from: '2026-12-01', to: '2026-12-07' };
const today = '2026-12-04';
const exp = (o) => ({ id: 'e' + Math.random(), businessId: 'b1', amountCents: 10000, dueOn: '2026-12-03', paidOn: null, ...o });

test('lucro = receita − taxas − custo − despesas; lucro não é saldo', () => {
  const sales = [sale(), sale({ at: '2026-12-03T12:00', receipt: { status: 'pending' } }), sale({ at: '2026-12-02T12:00', status: 'cancelled' }), sale({ at: '2026-11-20T12:00' })];
  const expenses = [exp({ amountCents: 20000, paidOn: '2026-12-03' }), exp({ amountCents: 5000 })];
  const r = summarize({ sales, expenses, range, businessId: 'b1', today });
  assert.equal(r.salesCount, 2);
  assert.equal(r.cancelledCount, 1);
  assert.equal(r.grossCents, 18000);
  assert.equal(r.feesCents, 2936);
  assert.equal(r.cogsCents, 6000);
  assert.equal(r.expensesCents, 25000);
  assert.equal(r.expensesPaidCents, 20000);
  assert.equal(r.expensesPendingCents, 5000);
  assert.equal(r.profitCents, 18000 - 2936 - 6000 - 25000);
  // dinheiro: só a 1ª venda foi recebida (líquida de taxas); a 2ª está a receber
  assert.equal(r.receivedCents, 9000 - 1468);
  assert.equal(r.toReceiveCents, 9000 - 1468);
  assert.equal(r.cashPaidCents, 20000);
  assert.equal(r.balanceEstimateCents, 9000 - 1468 - 20000);
  assert.notEqual(r.profitCents, r.balanceEstimateCents);
});
test('despesa paga e pendente nunca se misturam; vencidas e próximas', () => {
  const expenses = [exp({ dueOn: '2026-12-01' }), exp({ dueOn: '2026-12-08' }), exp({ dueOn: '2026-12-30' }), exp({ dueOn: '2026-12-01', paidOn: '2026-12-01' })];
  const p = payables(expenses, 'b1', today);
  assert.equal(p.totalCents, 30000);
  assert.equal(p.overdueCents, 10000);
  assert.equal(p.dueSoonCents, 10000);
  assert.equal(p.count, 3);
});
test('rateio: cada estabelecimento recebe sua parte e o consolidado conta uma vez só', () => {
  const shared = { id: 'e1', businessId: null, amountCents: 10001, dueOn: '2026-12-03', paidOn: null, allocations: [{ businessId: 'b1', weight: 60 }, { businessId: 'b2', weight: 40 }] };
  const a = expenseShare(shared, 'b1'), b = expenseShare(shared, 'b2');
  assert.equal(a + b, 10001);
  assert.equal(expenseShare(shared, null), 10001);
  assert.equal(expenseShare(shared, 'b3'), 0);
});
test('consolidado = soma dos estabelecimentos, sem dupla contagem', () => {
  const sales = [sale({ businessId: 'b1' }), sale({ businessId: 'b2' }), sale({ businessId: 'b2' })];
  const shared = { id: 'e1', businessId: null, amountCents: 10001, dueOn: '2026-12-03', paidOn: null, allocations: [{ businessId: 'b1', weight: 60 }, { businessId: 'b2', weight: 40 }] };
  const own = exp({ businessId: 'b2', amountCents: 777 });
  const expenses = [shared, own];
  const all = summarize({ sales, expenses, range, businessId: null, today });
  const b1 = summarize({ sales, expenses, range, businessId: 'b1', today });
  const b2 = summarize({ sales, expenses, range, businessId: 'b2', today });
  for (const k of ['grossCents', 'feesCents', 'cogsCents', 'expensesCents', 'profitCents', 'receivedCents']) {
    assert.equal(all[k], b1[k] + b2[k], k);
  }
});
test('perdas de estoque entram no lucro; compras de ingredientes não são despesa', () => {
  const r = summarize({ sales: [sale()], expenses: [], stockLosses: [{ businessId: 'b1', on: '2026-12-02', costCents: 400 }], range, businessId: 'b1', today });
  assert.equal(r.stockLossCents, 400);
  assert.equal(r.profitCents, 9000 - 1468 - 3000 - 400);
});
test('avisos de estimativa: venda sem custo e canal sem taxa', () => {
  const s1 = sale({ items: [{ productId: 'x', name: 'X', qty: 1, unitPriceCents: 1000, unitCostCentsSnapshot: null }] });
  const s2 = sale({ feesSnapshot: makeFeeSnapshot({ grossCents: 9000, fees: undefined }) });
  const r = summarize({ sales: [s1, s2], range, businessId: 'b1', today });
  assert.equal(r.warnings.salesWithoutCost, 1);
  assert.equal(r.warnings.salesWithoutFees, 1);
});
test('agrupamento por canal e por produto', () => {
  const s1 = sale({ channelId: 'c1' }); const s2 = sale({ channelId: 'c2' }); const s3 = sale({ channelId: 'c1' });
  const byCh = groupSales([s1, s2, s3], (s) => s.channelId);
  assert.equal(byCh[0].key, 'c1'); assert.equal(byCh[0].count, 2); assert.equal(byCh[0].grossCents, 18000);
  const byProd = groupSales([s1, s3], (s) => s.items.map((it) => ({ key: it.productId, label: it.name, item: it })));
  assert.equal(byProd[0].qty, 4); assert.equal(byProd[0].profitCents, 4 * (4500 - 1500));
});

/* ---- estoque ---- */
test('saldo de estoque soma entradas e ajustes e subtrai saídas, perdas e consumo', () => {
  const ing = { id: 'i1', unit: 'kg' };
  const mv = [
    { ingredientId: 'i1', type: 'entrada', qty: 10, unit: 'kg' },
    { ingredientId: 'i1', type: 'consumo', qty: 2500, unit: 'g' },
    { ingredientId: 'i1', type: 'perda', qty: 0.5, unit: 'kg' },
    { ingredientId: 'i1', type: 'ajuste', qty: -1, unit: 'kg' },
    { ingredientId: 'i1', type: 'estorno', qty: 500, unit: 'g' },
    { ingredientId: 'outro', type: 'entrada', qty: 99, unit: 'kg' },
  ];
  assert.equal(stockBalance(mv, ing), 6.5);
  assert.equal(stockStatus(6.5, 5), 'ok');
  assert.equal(stockStatus(3, 5), 'low');
  assert.equal(stockStatus(0, 5), 'zero');
});

/* ---- CSV e validação ---- */
test('CSV usa ; e BOM, escapa aspas e bloqueia injeção de fórmula', () => {
  const csv = toCSV(['Nome', 'Valor'], [['=HYPERLINK("x")', '12,50'], ['Ana; "Dona"', '-5']]);
  assert.ok(csv.startsWith('﻿'));
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes('"Ana; ""Dona"""'));
  assert.ok(csv.includes(';-5'));
});
test('validações em português', () => {
  assert.equal(email('a@b.com'), ''); assert.notEqual(email('a@b'), '');
  assert.equal(money('10,00'), ''); assert.notEqual(money('0'), ''); assert.notEqual(money('x'), '');
  assert.equal(pct('12,5'), ''); assert.notEqual(pct('120'), '');
  assert.ok(passwordStrength('abc') < passwordStrength('Abc!defgh123'));
});

/* ---- motoboy e diárias ---- */
import { staffCostForRange } from '../src/lib/finance.js';
const saleBase = (over = {}) => ({ id: 's', businessId: 'b', at: '2026-12-10T12:00', status: 'completed', items: [{ qty: 1, unitPriceCents: 5000, unitCostCentsSnapshot: 1500 }], discountCents: 0, feesSnapshot: { configured: true, amounts: { total: 500, commission: 500, payment: 0, fixed: 0, promo: 0 } }, receipt: { status: 'received' }, ...over });
test('motoboy por entrega reduz o lucro da venda mas não o repasse da plataforma', () => {
  const t = saleTotals(saleBase({ deliveryCostCents: 700 }));
  assert.equal(t.deliveryCents, 700);
  assert.equal(t.profitCents, 5000 - 500 - 1500 - 700);
  assert.equal(t.netReceivableCents, 4500);
});
test('venda sem motoboy continua igual e cancelada não conta motoboy', () => {
  assert.equal(saleTotals(saleBase()).profitCents, 3000);
  assert.equal(saleTotals(saleBase({ status: 'cancelled', deliveryCostCents: 700 })).deliveryCents, 0);
});
test('diárias: valor × dias por semana × dias do período ÷ 7', () => {
  const staff = [{ dailyCents: 8000, daysPerWeek: 5 }, { dailyCents: 6000, daysPerWeek: 3 }];
  // 14 dias = 2 semanas: 8000×5×2 + 6000×3×2 = 80000 + 36000
  assert.equal(staffCostForRange(staff, { from: '2026-12-01', to: '2026-12-14' }, '2026-12-31'), 116000);
  assert.equal(staffCostForRange([], { from: '2026-12-01', to: '2026-12-14' }, '2026-12-31'), 0);
});
test('diárias só contam até hoje e depois da criação do negócio', () => {
  const staff = [{ dailyCents: 7000, daysPerWeek: 7 }];
  assert.equal(staffCostForRange(staff, { from: '2026-12-01', to: '2026-12-31' }, '2026-12-10'), 70000); // 10 dias
  assert.equal(staffCostForRange(staff, { from: '2026-12-01', to: '2026-12-31' }, '2026-12-10', '2026-12-06'), 35000); // 5 dias
  assert.equal(staffCostForRange(staff, { from: '2026-12-20', to: '2026-12-31' }, '2026-12-10'), 0); // período futuro
});
test('resumo desconta motoboy e diárias do lucro, por estabelecimento', () => {
  const range = { from: '2026-12-01', to: '2026-12-14' };
  const businesses = [{ id: 'b', createdOn: '2026-01-01', ops: { staff: [{ dailyCents: 8000, daysPerWeek: 5 }] } }, { id: 'c', createdOn: '2026-01-01', ops: { staff: [] } }];
  const sales = [saleBase({ deliveryCostCents: 700 })];
  const r = summarize({ sales, businesses, range, businessId: 'b', today: '2026-12-31' });
  assert.equal(r.deliveryCents, 700); assert.equal(r.laborCents, 80000);
  assert.equal(r.profitCents, 3000 - 700 - 80000);
  const all = summarize({ sales, businesses, range, businessId: null, today: '2026-12-31' });
  assert.equal(all.laborCents, 80000);
  const c = summarize({ sales, businesses, range, businessId: 'c', today: '2026-12-31' });
  assert.equal(c.laborCents, 0);
});

/* ---- comprovante do dia ---- */
import { dayStatement } from '../src/lib/finance.js';
test('comprovante do motoboy: diária + entregas dele no dia (valor gravado em cada venda)', () => {
  const moto = { id: 'm1', kind: 'motoboy', dailyCents: 6000 };
  const sales = [
    saleBase({ id: 'a', number: 1, at: '2026-12-10T19:30', delivery: true, deliveryCostCents: 600, motoboyId: 'm1' }),
    saleBase({ id: 'b', number: 2, at: '2026-12-10T20:10', delivery: true, deliveryCostCents: 700, motoboyId: 'm1' }),
    saleBase({ id: 'c', number: 3, at: '2026-12-10T20:15', delivery: true, deliveryCostCents: 600, motoboyId: 'outro' }),
    saleBase({ id: 'd', number: 4, at: '2026-12-10T21:00', delivery: true, deliveryCostCents: 600, motoboyId: 'm1', status: 'cancelled' }),
    saleBase({ id: 'e', number: 5, at: '2026-12-11T12:00', delivery: true, deliveryCostCents: 600, motoboyId: 'm1' }),
  ];
  const r = dayStatement({ person: moto, date: '2026-12-10', sales });
  assert.equal(r.deliveries.length, 2); assert.equal(r.deliveriesCents, 1300); assert.equal(r.dailyCents, 6000); assert.equal(r.totalCents, 7300);
  assert.equal(dayStatement({ person: moto, date: '2026-12-10', sales, worked: false }).totalCents, 1300);
});
test('comprovante do diarista: só a diária, e zero se não trabalhou', () => {
  const p = { id: 'd1', kind: 'diarista', dailyCents: 8000 };
  assert.equal(dayStatement({ person: p, date: '2026-12-10', sales: [] }).totalCents, 8000);
  assert.equal(dayStatement({ person: p, date: '2026-12-10', sales: [], worked: false }).totalCents, 0);
});

/* ---- resumo do dia ---- */
import { dayReport } from '../src/lib/finance.js';
test('resumo do dia: faturamento, líquido, ticket médio e resultado', () => {
  const a = saleBase({ id: 'a', at: '2026-12-10T12:10', channelId: 'c1', paymentMethod: 'Pix', delivery: true, deliveryCostCents: 600, motoboyId: 'm1', items: [{ productId: 'p', name: 'Pizza', qty: 2, unitPriceCents: 5000, unitCostCentsSnapshot: 1500 }], discountCents: 1000, feesSnapshot: { configured: true, amounts: { total: 900 } } });
  const b = saleBase({ id: 'b', at: '2026-12-10T20:05', channelId: 'c2', paymentMethod: 'Dinheiro', items: [{ productId: 'p', name: 'Pizza', qty: 1, unitPriceCents: 5000, unitCostCentsSnapshot: 1500 }], feesSnapshot: { configured: false, amounts: { total: 0 } } });
  const c = saleBase({ id: 'c', at: '2026-12-10T21:00', status: 'cancelled' });
  const r = dayReport([a, b, c]);
  assert.equal(r.orders, 2); assert.equal(r.cancelledCount, 1);
  assert.equal(r.revenueCents, 9000 + 5000); // (10000−1000) + 5000
  assert.equal(r.feesCents, 900); assert.equal(r.liquidCents, 13100);
  assert.equal(r.cogsCents, 4500); assert.equal(r.deliveryCents, 600);
  assert.equal(r.resultCents, 13100 - 4500 - 600);
  assert.equal(r.ticketCents, 7000); assert.equal(r.ticketLiquidCents, 6550);
  assert.equal(r.deliveries, 1); assert.equal(r.avgDeliveryCents, 600);
  assert.equal(r.byProduct.p.qty, 3); assert.equal(r.byHour[12], 9000); assert.equal(r.byHour[20], 5000);
  assert.equal(r.byMotoboy.m1.deliveries, 1); assert.equal(r.feesMissing, 1);
});
