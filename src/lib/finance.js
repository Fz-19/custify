// Regras financeiras do Custify. Funções puras: recebem dados, devolvem números. Sem tela, sem banco.
// Todas as regras estão explicadas em docs/03-REGRAS-FINANCEIRAS.md.
import { mulBp, allocate } from './money.js';
import { convert, sameDimension } from './units.js';
import { dayOf, inRange, addDays, diffDays } from './dates.js';

/* ---------- Custo de ficha técnica ---------- */

/**
 * Custo de UMA unidade vendida a partir da ficha técnica.
 * custo = (soma dos ingredientes ÷ (1 − perda%)) ÷ rendimento + embalagem
 * Se algum ingrediente não tem preço, o resultado é marcado como incompleto.
 */
export function recipeCost(recipe, ingredientsById) {
  const missing = [];
  let batch = 0;
  const lines = [];
  for (const line of recipe?.lines ?? []) {
    const ing = ingredientsById[line.ingredientId];
    if (!ing || !ing.priceCents || !sameDimension(line.unit, ing.unit)) { missing.push(line.ingredientId); continue; }
    const qtyInPriceUnit = convert(line.qty, line.unit, ing.unit);
    const cost = qtyInPriceUnit * ing.priceCents; // centavos (fracionado até o final)
    lines.push({ ingredientId: line.ingredientId, costCents: cost });
    batch += cost;
  }
  const lossBp = recipe?.lossBp ?? 0;
  if (lossBp >= 10000) throw new Error('A perda não pode ser 100% ou mais.');
  const yieldQty = recipe?.yieldQty > 0 ? recipe.yieldQty : 1;
  const withLoss = batch / (1 - lossBp / 10000);
  const perUnit = withLoss / yieldQty + (recipe?.packagingCents ?? 0);
  return { costCents: Math.round(perUnit), incomplete: missing.length > 0 || (recipe?.lines ?? []).length === 0, missing, lines };
}

/** Custo unitário atual de um produto: pela ficha, manual, ou desconhecido (null). */
export function productCost(product, ingredientsById) {
  if (product.costMode === 'recipe') { const r = recipeCost(product.recipe, ingredientsById); return { costCents: r.costCents, incomplete: r.incomplete, source: 'ficha' }; }
  if (product.costMode === 'manual' && Number.isInteger(product.manualCostCents)) return { costCents: product.manualCostCents, incomplete: false, source: 'manual' };
  return { costCents: null, incomplete: true, source: 'nenhum' };
}

/** Margem de contribuição do produto em pontos-base: (preço − custo) ÷ preço. */
export function productMarginBp(priceCents, costCents) {
  if (!priceCents || costCents === null || costCents === undefined) return null;
  return Math.round(((priceCents - costCents) * 10000) / priceCents);
}

/* ---------- Taxas (snapshot gravado na venda) ---------- */

/**
 * Calcula as taxas de uma venda e devolve o "snapshot": configuração usada + valores em centavos.
 * O snapshot é gravado dentro da venda; mudar a taxa do canal depois NÃO altera vendas antigas.
 * fees: { configured, commissionBp, commissionBase: 'net'|'gross', paymentBp, fixedCents, promoBp }
 * A mensalidade do canal NÃO entra aqui: ela é lançada como despesa recorrente (evita contar duas vezes).
 */
export function makeFeeSnapshot({ grossCents, discountCents = 0, fees }) {
  const f = {
    configured: !!fees?.configured,
    commissionBp: fees?.commissionBp ?? 0,
    commissionBase: fees?.commissionBase === 'gross' ? 'gross' : 'net',
    paymentBp: fees?.paymentBp ?? 0,
    fixedCents: fees?.fixedCents ?? 0,
    promoBp: fees?.promoBp ?? 0,
  };
  const net = Math.max(0, grossCents - discountCents);
  const commission = mulBp(f.commissionBase === 'gross' ? grossCents : net, f.commissionBp);
  const payment = mulBp(net, f.paymentBp);
  const promo = mulBp(net, f.promoBp);
  const fixed = net > 0 ? f.fixedCents : 0;
  return { ...f, amounts: { commission, payment, fixed, promo, total: commission + payment + fixed + promo } };
}

/* ---------- Totais de uma venda ---------- */

export const isCancelled = (sale) => sale.status === 'cancelled';

/** Valores de uma venda a partir do que está GRAVADO nela (nunca do cadastro atual). */
export function saleTotals(sale) {
  const zero = { grossCents: 0, discountCents: 0, netRevenueCents: 0, feesCents: 0, cogsCents: 0, deliveryCents: 0, profitCents: 0, netReceivableCents: 0, cogsIncomplete: false, feesUnconfigured: false, cancelled: true };
  if (isCancelled(sale)) return zero; // venda cancelada não é receita
  const grossCents = sale.items.reduce((s, i) => s + i.qty * i.unitPriceCents, 0);
  const discountCents = Math.min(sale.discountCents ?? 0, grossCents);
  const netRevenueCents = grossCents - discountCents;
  const feesCents = sale.feesSnapshot?.amounts?.total ?? 0;
  const deliveryCents = sale.deliveryCostCents ?? 0; // motoboy: valor gravado na venda
  let cogsIncomplete = false;
  const cogsCents = sale.items.reduce((s, i) => {
    if (i.unitCostCentsSnapshot === null || i.unitCostCentsSnapshot === undefined) { cogsIncomplete = true; return s; }
    return s + i.qty * i.unitCostCentsSnapshot;
  }, 0);
  return {
    grossCents, discountCents, netRevenueCents, feesCents, cogsCents, deliveryCents,
    profitCents: netRevenueCents - feesCents - cogsCents - deliveryCents,
    netReceivableCents: netRevenueCents - feesCents, // o que a plataforma repassa ao lojista
    cogsIncomplete, feesUnconfigured: sale.feesSnapshot ? !sale.feesSnapshot.configured : true, cancelled: false,
  };
}

/* ---------- Despesas ---------- */

/** Parte de uma despesa que pertence a um estabelecimento (considera rateio). businessId null = consolidado. */
export function expenseShare(expense, businessId) {
  if (businessId === null || businessId === undefined) return expense.amountCents;
  if (expense.allocations?.length) {
    const parts = allocate(expense.amountCents, expense.allocations.map((a) => a.weight));
    const idx = expense.allocations.findIndex((a) => a.businessId === businessId);
    return idx >= 0 ? parts[idx] : 0;
  }
  return expense.businessId === businessId ? expense.amountCents : 0;
}
export const isPaid = (e) => !!e.paidOn;

/** Contas a pagar (pendentes) em qualquer data: total, vencidas e a vencer em 7 dias. */
export function payables(expenses, businessId, today) {
  let total = 0, overdue = 0, dueSoon = 0, count = 0;
  for (const e of expenses) {
    if (isPaid(e)) continue;
    const v = expenseShare(e, businessId);
    if (!v) continue;
    total += v; count++;
    if (e.dueOn < today) overdue += v;
    else if (diffDays(e.dueOn, today) <= 7) dueSoon += v;
  }
  return { totalCents: total, overdueCents: overdue, dueSoonCents: dueSoon, count };
}

/* ---------- Equipe (diárias) ---------- */

/**
 * Custo estimado das diárias da equipe em um período.
 * Cada pessoa: valor da diária × dias trabalhados por semana. O período é contado até hoje
 * (dias futuros ainda não aconteceram) e a partir da data em que o estabelecimento foi criado.
 * custo = diária × dias por semana × dias do período ÷ 7  (arredondado, em centavos)
 * É uma ESTIMATIVA: a folga real de cada dia não é registrada.
 */
export function staffCostForRange(staff, range, today, startOn = null) {
  const from = startOn && startOn > range.from ? startOn : range.from;
  const to = today && today < range.to ? today : range.to;
  if (!(to >= from)) return 0;
  const days = diffDays(to, from) + 1;
  let total = 0;
  for (const p of staff ?? []) {
    const daily = p.dailyCents ?? 0; const perWeek = Math.min(7, Math.max(0, p.daysPerWeek ?? 0));
    total += Math.round((daily * perWeek * days) / 7);
  }
  return total;
}

/**
 * Comprovante de ganhos de uma pessoa da equipe em um dia.
 *  - diária (se trabalhou naquele dia) + entregas feitas por ela (motoboy), com o valor gravado em cada venda.
 * Vendas canceladas não contam.
 */
export function dayStatement({ person, date, sales, worked = true }) {
  const deliveries = person.kind === 'motoboy'
    ? sales.filter((s) => !isCancelled(s) && s.delivery && s.motoboyId === person.id && dayOf(s.at) === date)
      .sort((a, b) => (a.at < b.at ? -1 : 1)).map((s) => ({ saleId: s.id, number: s.number, at: s.at, cents: s.deliveryCostCents ?? 0 }))
    : [];
  const dailyCents = worked ? (person.dailyCents ?? 0) : 0;
  const deliveriesCents = deliveries.reduce((sum, d) => sum + d.cents, 0);
  return { dailyCents, deliveries, deliveriesCents, totalCents: dailyCents + deliveriesCents };
}

/**
 * Resumo de um conjunto de vendas (por exemplo, as de um dia), para a tela "Resumo do dia".
 * Vendas canceladas não entram em faturamento, taxas, custos nem pedidos: aparecem só em `cancelled`.
 *  faturamento = bruto − descontos · líquido = faturamento − taxas · resultado = líquido − custo dos produtos − motoboy
 * (o resultado ainda não desconta despesas fixas nem diárias da equipe).
 */
export function dayReport(sales) {
  const live = sales.filter((s) => !isCancelled(s)); const cancelled = sales.filter((s) => isCancelled(s));
  const r = { orders: live.length, cancelledCount: cancelled.length, cancelledCents: 0, grossCents: 0, discountCents: 0, revenueCents: 0, feesCents: 0, cogsCents: 0, deliveryCents: 0, deliveries: 0,
    byChannel: {}, byPayment: {}, byHour: Array(24).fill(0), byProduct: {}, byMotoboy: {}, feesMissing: 0, costMissing: 0 };
  for (const s of cancelled) r.cancelledCents += saleTotals({ ...s, status: 'completed' }).netRevenueCents;
  const add = (map, key, t) => { const m = (map[key] ??= { orders: 0, revenueCents: 0, feesCents: 0 }); m.orders += 1; m.revenueCents += t.netRevenueCents; m.feesCents += t.feesCents; };
  for (const s of live) {
    const t = saleTotals(s);
    r.grossCents += t.grossCents; r.discountCents += t.discountCents; r.revenueCents += t.netRevenueCents; r.feesCents += t.feesCents; r.cogsCents += t.cogsCents; r.deliveryCents += t.deliveryCents;
    if (s.delivery) r.deliveries += 1;
    if (!s.feesSnapshot?.configured) r.feesMissing += 1;
    if (s.items.some((i) => i.unitCostCentsSnapshot === null || i.unitCostCentsSnapshot === undefined)) r.costMissing += 1;
    add(r.byChannel, s.channelId, t); add(r.byPayment, s.paymentMethod, t);
    r.byHour[Number(s.at.slice(11, 13))] += t.netRevenueCents;
    for (const i of s.items) { const p = (r.byProduct[i.productId] ??= { name: i.name, qty: 0, revenueCents: 0 }); p.qty += i.qty; p.revenueCents += i.qty * i.unitPriceCents; }
    if (s.delivery && s.motoboyId) { const m = (r.byMotoboy[s.motoboyId] ??= { deliveries: 0, cents: 0 }); m.deliveries += 1; m.cents += t.deliveryCents; }
  }
  r.liquidCents = r.revenueCents - r.feesCents;
  r.resultCents = r.liquidCents - r.cogsCents - r.deliveryCents;
  r.ticketCents = r.orders ? Math.round(r.revenueCents / r.orders) : 0;
  r.ticketLiquidCents = r.orders ? Math.round(r.liquidCents / r.orders) : 0;
  r.avgDeliveryCents = r.deliveries ? Math.round(r.deliveryCents / r.deliveries) : 0;
  return r;
}

/* ---------- Resumo de um período ---------- */

/**
 * Resumo do período para um estabelecimento (businessId) ou todos (null).
 *  Lucro estimado = (bruto − descontos) − taxas − custo dos produtos − motoboy − diárias da equipe − despesas do período − perdas de estoque
 *  Despesas entram pela data de vencimento (competência); caixa usa a data de pagamento.
 *  Compras de ingredientes NÃO são despesa (viram custo quando o produto é vendido).
 */
export function summarize({ sales, expenses = [], stockLosses = [], businesses = [], range, businessId = null, today }) {
  const mine = sales.filter((s) => (businessId === null || s.businessId === businessId) && inRange(dayOf(s.at), range));
  const done = mine.filter((s) => !isCancelled(s));
  let gross = 0, discount = 0, fees = 0, cogs = 0, delivery = 0, received = 0, toReceive = 0, incompleteCogs = 0, unconfigured = 0;
  const feeKinds = { commission: 0, payment: 0, fixed: 0, promo: 0 };
  for (const s of done) {
    const t = saleTotals(s);
    gross += t.grossCents; discount += t.discountCents; fees += t.feesCents; cogs += t.cogsCents; delivery += t.deliveryCents;
    if (t.cogsIncomplete) incompleteCogs++;
    if (t.feesUnconfigured) unconfigured++;
    for (const k of Object.keys(feeKinds)) feeKinds[k] += s.feesSnapshot?.amounts?.[k] ?? 0;
    if (s.receipt?.status === 'received') received += t.netReceivableCents; else toReceive += t.netReceivableCents;
  }
  const net = gross - discount;

  let expTotal = 0, expPaid = 0, expPending = 0, cashPaid = 0;
  for (const e of expenses) {
    const v = expenseShare(e, businessId);
    if (!v) continue;
    if (inRange(e.dueOn, range)) { expTotal += v; if (isPaid(e)) expPaid += v; else expPending += v; }
    if (isPaid(e) && inRange(e.paidOn, range)) cashPaid += v;
  }
  const lossTotal = stockLosses
    .filter((l) => (businessId === null || l.businessId === businessId) && inRange(l.on, range))
    .reduce((s, l) => s + l.costCents, 0);

  const labor = businesses
    .filter((b) => businessId === null || b.id === businessId)
    .reduce((sum, b) => sum + staffCostForRange(b.ops?.staff, range, today ?? range.to, b.createdOn), 0);
  const profit = net - fees - cogs - delivery - labor - expTotal - lossTotal;
  const toReceiveAll = sales
    .filter((s) => !isCancelled(s) && (businessId === null || s.businessId === businessId) && s.receipt?.status === 'pending')
    .reduce((s, x) => s + saleTotals(x).netReceivableCents, 0);

  return {
    range, salesCount: done.length, cancelledCount: mine.length - done.length,
    grossCents: gross, discountCents: discount, netRevenueCents: net,
    feesCents: fees, feeKinds, cogsCents: cogs, deliveryCents: delivery, laborCents: labor,
    expensesCents: expTotal, expensesPaidCents: expPaid, expensesPendingCents: expPending, stockLossCents: lossTotal,
    profitCents: profit, marginBp: net > 0 ? Math.round((profit * 10000) / net) : null,
    avgTicketCents: done.length ? Math.round(net / done.length) : 0,
    // Dinheiro (separado do lucro): recebido já líquido de taxas, menos o que foi efetivamente pago.
    receivedCents: received, toReceiveCents: toReceive, toReceiveAllCents: toReceiveAll,
    cashPaidCents: cashPaid, balanceEstimateCents: received - cashPaid,
    payables: payables(expenses, businessId, today ?? range.to),
    warnings: { salesWithoutCost: incompleteCogs, salesWithoutFees: unconfigured },
  };
}

/** Agrupa vendas concluídas por uma chave (canal, produto, estabelecimento...) com totais. */
export function groupSales(sales, keyFn) {
  const map = new Map();
  for (const s of sales) {
    if (isCancelled(s)) continue;
    const keys = keyFn(s);
    for (const entry of Array.isArray(keys) ? keys : [keys]) {
      const k = typeof entry === 'object' ? entry.key : entry;
      const share = typeof entry === 'object' ? entry : null;
      const row = map.get(k) ?? { key: k, label: share?.label ?? k, count: 0, qty: 0, grossCents: 0, netRevenueCents: 0, feesCents: 0, cogsCents: 0, profitCents: 0 };
      const t = saleTotals(s);
      if (share?.item) { // agrupamento por produto: usa só a linha do item
        const it = share.item; const lineGross = it.qty * it.unitPriceCents; const lineCogs = it.qty * (it.unitCostCentsSnapshot ?? 0);
        row.count += 1; row.qty += it.qty; row.grossCents += lineGross; row.netRevenueCents += lineGross; row.cogsCents += lineCogs; row.profitCents += lineGross - lineCogs;
      } else {
        row.count += 1; row.grossCents += t.grossCents; row.netRevenueCents += t.netRevenueCents; row.feesCents += t.feesCents; row.cogsCents += t.cogsCents; row.profitCents += t.profitCents;
      }
      map.set(k, row);
    }
  }
  return [...map.values()].sort((a, b) => b.netRevenueCents - a.netRevenueCents);
}

/** Série diária de faturamento líquido de descontos e despesas (por vencimento) para o gráfico. */
export function dailySeries({ sales, expenses, range, businessId = null, days }) {
  return days.map((day) => {
    const rev = sales.filter((s) => !isCancelled(s) && (businessId === null || s.businessId === businessId) && dayOf(s.at) === day)
      .reduce((a, s) => a + saleTotals(s).netRevenueCents, 0);
    const exp = expenses.filter((e) => e.dueOn === day).reduce((a, e) => a + expenseShare(e, businessId), 0);
    return { day, revenueCents: rev, expensesCents: exp };
  });
}

/* ---------- Estoque ---------- */

/** Quantidade com sinal na unidade do ingrediente. Ajuste guarda a diferença com sinal. */
export function signedQty(m, ingredientUnit) {
  const q = convert(m.qty, m.unit, ingredientUnit);
  if (m.type === 'entrada' || m.type === 'estorno') return q;
  if (m.type === 'ajuste') return q;
  return -q; // saida, perda, consumo
}
export function stockBalance(movements, ingredient) {
  return movements.filter((m) => m.ingredientId === ingredient.id).reduce((s, m) => s + signedQty(m, ingredient.unit), 0);
}
export function stockStatus(balance, min) {
  if (balance <= 0) return 'zero';
  if (min > 0 && balance < min) return 'low';
  return 'ok';
}
