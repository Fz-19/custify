// Painel: resumo do período para um estabelecimento ou para todos (consolidado).
import { html } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, summary, setupPending, getRange, scopeId, activeBusiness, sales as scopedSales, channelName, bizName, expenses as scopedExpenses } from '../store.js';
import { chanMark } from '../ui/logo.js';
import { kpi, delta, card, pageHead, hbar, estimateNote, badge, actions, initials, toneOf, moneyTone, money } from '../ui/kit.js';
import { periodBar, periodLabel } from '../ui/common.js';
import { performanceChart } from '../ui/chart.js';
import { formatBRL, formatPct } from '../lib/money.js';
import { previousRange, eachDay, addDays, toISODate, dayOf, inRange, formatDateTime, diffDays } from '../lib/dates.js';
import { saleTotals, groupSales, isCancelled } from '../lib/finance.js';
import { openSaleDialog, saleStatusBadge } from './sales.js';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };

function chartPoints(range) {
  const today = toISODate(new Date());
  let days = eachDay(range);
  if (days.length === 1) days = eachDay({ from: addDays(range.to, -6), to: range.to });
  if (days.length > 31) days = days.slice(-31);
  const mine = scopedSales().filter((s) => !isCancelled(s));
  const by = {}; for (const s of mine) { const d = dayOf(s.at); (by[d] ??= []).push(saleTotals(s)); }
  return days.filter((d) => d <= today || days.length < 8).map((day) => ({ day, bars: (by[day] ?? []).reduce((a, t) => a + t.grossCents, 0), line: (by[day] ?? []).reduce((a, t) => a + t.profitCents, 0) }));
}

function setupBanner() {
  if (scopeId() === null) return '';
  const pend = setupPending(scopeId()); if (!pend.length) return '';
  return html`<div class="banner banner--estimate" role="note">${icon('alert', { size: 18 })}<div><strong>Falta configurar para o lucro ficar certo:</strong> ${pend.map((x, i) => html`${i ? ' · ' : ''}<a href="${x.href}">${x.label}</a>`)}.</div></div>`;
}

const sgn = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : 'zero');
export function render() {
  const range = getRange(); const cur = summary(range); const prev = summary(previousRange(range));
  const b = activeBusiness(); const w = cur.warnings;
  const channelRows = groupSales(scopedSales().filter((s) => inRange(dayOf(s.at), range)), (s) => ({ key: s.channelId, label: channelName(s.channelId) }));
  const mergedByName = {}; for (const r of channelRows) { const k = r.label; mergedByName[k] ??= { ...r, key: k }; if (mergedByName[k] !== r) { mergedByName[k].netRevenueCents += r.netRevenueCents; mergedByName[k].count += r.count; } }
  const chans = Object.values(mergedByName).sort((a, b2) => b2.netRevenueCents - a.netRevenueCents).slice(0, 6); const totalNet = chans.reduce((s, r) => s + r.netRevenueCents, 0) || 1;
  const recent = scopedSales().filter((s) => !isCancelled(s)).slice(0, 5);
  const pts = chartPoints(range);
  const perBiz = scopeId() === null ? state.db.businesses.map((x) => ({ b: x, s: summary(range, x.id) })) : [];
  const warnParts = []; if (w.salesWithoutCost) warnParts.push(`${w.salesWithoutCost} venda(s) de produtos sem custo informado entraram com custo zero`); if (w.salesWithoutFees) warnParts.push(`${w.salesWithoutFees} venda(s) de canais sem taxas configuradas entraram sem desconto de taxa`);

  return html`<div class="stack">
    <header class="page-head hello"><div><h1>${greeting()}, ${state.db.user.name}!</h1><p>${b ? `Resumo de ${b.name}` : 'Resumo consolidado de todos os seus negócios'} · ${periodLabel()}</p></div>
      <div class="page-head__actions"><button class="btn btn--primary" data-action="new-sale">${icon('plus', { size: 18 })}Registrar venda</button></div></header>
    ${periodBar()}
    ${setupBanner()}
    ${warnParts.length ? estimateNote(html`${warnParts.join('; ')}. O lucro real pode ser menor. <a href="#/produtos">Revisar custos</a> · <a href="#/canais">Configurar taxas</a>`) : ''}
    <div class="grid grid--kpi">
      ${kpi({ tone: 'navy', ico: 'trend', label: 'Faturamento bruto', vtone: sgn(cur.grossCents), value: formatBRL(cur.grossCents), foot: delta(cur.grossCents, prev.grossCents), hint: `${cur.salesCount} vendas · ticket médio ${formatBRL(cur.avgTicketCents)}` })}
      ${kpi({ tone: 'cream', ico: 'receipt', label: 'Despesas', vtone: cur.expensesCents > 0 ? 'neg' : 'zero', value: formatBRL(cur.expensesCents), foot: delta(cur.expensesCents, prev.expensesCents, { invert: true }), hint: `${formatBRL(cur.expensesPaidCents)} pagas · ${formatBRL(cur.expensesPendingCents)} pendentes` })}
      ${kpi({ tone: 'red', ico: 'calculator', label: 'Lucro estimado', vtone: sgn(cur.profitCents), value: formatBRL(cur.profitCents), foot: delta(cur.profitCents, prev.profitCents), hint: 'Depois de descontos, taxas, custos e despesas' })}
      ${kpi({ tone: 'navy', ico: 'percent', label: 'Margem', vtone: sgn(cur.marginBp ?? 0), value: formatPct(cur.marginBp), foot: html`<span>do faturamento após descontos</span>`, hint: cur.marginBp !== null && cur.marginBp < 1000 ? 'Margem baixa neste período' : '' })}
    </div>
    <nav class="quick only-mobile" aria-label="Acesso rápido">${[['hoje', 'Pedidos', 'cart'], ['despesas', 'Despesas', 'receipt'], ['produtos', 'Produtos', 'box'], ['estoque', 'Estoque', 'truck'], ['relatorios', 'Relatórios', 'chart'], ['configuracoes', 'Ajustes', 'sliders']].map(([k, l, i]) => html`<a href="#/${k}">${icon(i, { size: 24 })}${l}</a>`)}</nav>
    <div class="grid grid--2">
      ${card({ title: pts.length <= 7 ? 'Desempenho dos últimos 7 dias' : `Desempenho no período`, sub: 'Barras: faturamento bruto. Linha: resultado das vendas (após descontos, taxas e custo dos produtos), antes das despesas.', head: html`<div class="legend"><span><i class="l-blue"></i>Faturamento</span><span><i class="l-red"></i>Resultado das vendas</span></div>`, body: performanceChart(pts) })}
      ${card({ title: 'Por canal de venda', sub: 'Participação no faturamento (após descontos)', body: chans.length ? html`<div class="stack">${chans.map((r, i) => html`<div class="chan-row">${chanMark(r.label, toneOf(r.label))}<strong>${r.label}</strong><span class="num"><strong>${formatPct(Math.round((r.netRevenueCents / totalNet) * 10000))}</strong></span><div class="hbar">${hbar((r.netRevenueCents / totalNet) * 100, ['', 'fill--red', 'fill--navy', 'fill--cream'][i % 4])}</div><span class="muted num">${formatBRL(r.netRevenueCents)}</span></div>`)}</div>` : html`<p class="muted">Sem vendas neste período.</p>` })}
    </div>
    <div class="grid grid--2 even">
      ${card({ title: 'Do faturamento ao lucro', sub: 'Cada linha mostra de onde vem o resultado. Despesas contam pelo vencimento.', body: html`<div class="list">
        <div class="list__row"><span>Faturamento bruto</span>${money(cur.grossCents)}</div>
        <div class="list__row"><span>(−) Descontos concedidos</span>${money(-cur.discountCents)}</div>
        <div class="list__row"><span>(−) Taxas e comissões<span class="sub">Comissão ${formatBRL(cur.feeKinds.commission)} · pagamento ${formatBRL(cur.feeKinds.payment)} · fixo ${formatBRL(cur.feeKinds.fixed)} · promoções ${formatBRL(cur.feeKinds.promo)}</span></span>${money(-cur.feesCents)}</div>
        <div class="list__row"><span>(−) Custo dos produtos vendidos<span class="sub">Gravado em cada venda</span></span>${money(-cur.cogsCents)}</div>
        ${cur.deliveryCents ? html`<div class="list__row"><span>(−) Motoboy (entregas)<span class="sub">Valor por entrega gravado em cada venda</span></span>${money(-cur.deliveryCents)}</div>` : ''}
        ${cur.laborCents ? html`<div class="list__row"><span>(−) Diárias da equipe<span class="sub">Estimativa: diária × dias por semana, até hoje</span></span>${money(-cur.laborCents)}</div>` : ''}
        <div class="list__row"><span>(−) Despesas do período<span class="sub">${formatBRL(cur.expensesPaidCents)} pagas + ${formatBRL(cur.expensesPendingCents)} pendentes</span></span>${money(-cur.expensesCents)}</div>
        ${cur.stockLossCents ? html`<div class="list__row"><span>(−) Perdas de estoque</span>${money(-cur.stockLossCents)}</div>` : ''}
        <div class="list__row total"><span>Lucro estimado</span>${moneyTone(cur.profitCents)}</div></div>` })}
      ${card({ title: 'Dinheiro: recebido e a receber', sub: 'Separado do lucro. Lucro não é saldo bancário.', body: html`<div class="list">
        <div class="list__row"><span>Já recebido<span class="sub">Vendas do período, líquido de taxas</span></span>${money(cur.receivedCents)}</div>
        <div class="list__row"><span>A receber (período)<span class="sub">Repasses ainda pendentes</span></span>${money(cur.toReceiveCents)}</div>
        <div class="list__row"><span>A receber (total geral)</span>${money(cur.toReceiveAllCents)}</div>
        <div class="list__row"><span>Contas a pagar<span class="sub">${cur.payables.count} pendentes${cur.payables.overdueCents ? ` · ${formatBRL(cur.payables.overdueCents)} vencidas` : ''}${cur.payables.dueSoonCents ? ` · ${formatBRL(cur.payables.dueSoonCents)} em 7 dias` : ''}</span></span>${money(cur.payables.totalCents, { cls: cur.payables.overdueCents ? 'neg' : '' })}</div>
        <div class="list__row total"><span>Saldo estimado do período<span class="sub">Recebido − despesas pagas. Não inclui saldo inicial do banco.</span></span>${moneyTone(cur.balanceEstimateCents)}</div></div>` })}
    </div>
    ${perBiz.length ? card({ title: 'Por estabelecimento', sub: 'Cada negócio calculado separadamente; o total acima é a soma deles.', flush: true, body: html`<div class="table-wrap"><table class="table rtable"><caption class="visually-hidden">Resultado por estabelecimento</caption><thead><tr><th>Estabelecimento</th><th class="num">Faturamento</th><th class="num">Despesas</th><th class="num">Lucro estimado</th><th class="num">Margem</th></tr></thead><tbody>
      ${perBiz.map(({ b: x, s }) => html`<tr><td class="cell-main" data-label=""><strong>${x.name}</strong></td><td class="num" data-label="Faturamento">${formatBRL(s.grossCents)}</td><td class="num" data-label="Despesas">${formatBRL(s.expensesCents)}</td><td class="num" data-label="Lucro estimado">${moneyTone(s.profitCents)}</td><td class="num" data-label="Margem">${formatPct(s.marginBp)}</td></tr>`)}</tbody></table></div>` }) : ''}
    ${card({ title: 'Movimentações recentes', sub: 'Últimas vendas registradas', head: html`<a class="btn btn--sm" href="#/vendas">Ver todas</a>`, flush: true, body: recent.length ? html`<div class="table-wrap"><table class="table rtable"><caption class="visually-hidden">Últimas vendas</caption><thead><tr><th>Pedido</th><th>Quando</th>${scopeId() === null ? html`<th>Negócio</th>` : ''}<th>Canal</th><th class="num">Valor</th><th>Recebimento</th></tr></thead><tbody>
      ${recent.map((s) => { const t = saleTotals(s); return html`<tr><td class="cell-main" data-label=""><strong>#${s.number}</strong></td><td data-label="Quando">${formatDateTime(s.at)}</td>${scopeId() === null ? html`<td data-label="Negócio">${bizName(s.businessId)}</td>` : ''}<td data-label="Canal">${channelName(s.channelId)}</td><td class="num" data-label="Valor">${money(t.netRevenueCents)}</td><td data-label="Recebimento">${saleStatusBadge(s)}</td></tr>`; })}</tbody></table></div>` : html`<p class="muted card__body">Nenhuma venda registrada ainda.</p>` })}
  </div>`;
}
actions['new-sale'] = () => openSaleDialog();
