// Relatórios por período, produto, canal e estabelecimento, com exportação CSV e PDF (impressão).
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, emit, scopeId, sales as scopedSales, getRange, summary, channelName, bizName, activeBusiness, expenses as _e } from '../store.js';
import { kpi, card, pageHead, badge, actions, tabs, money, moneyTone, toast, estimateNote } from '../ui/kit.js';
import { periodBar, periodLabel } from '../ui/common.js';
import { formatBRL, formatPct } from '../lib/money.js';
import { groupSales, saleTotals, isCancelled } from '../lib/finance.js';
import { toCSV, centsToPlain } from '../lib/csv.js';
import { inRange, dayOf, eachDay, formatDate } from '../lib/dates.js';

let tab = 'period';
const mar = (profit, base) => (base > 0 ? formatPct(Math.round((profit * 10000) / base)) : '—');

function dataset() {
  const range = getRange(); const sales = scopedSales().filter((s) => inRange(dayOf(s.at), range));
  if (tab === 'period') {
    const days = eachDay(range).slice(-92); const by = {}; for (const s of sales) if (!isCancelled(s)) (by[dayOf(s.at)] ??= []).push(saleTotals(s));
    const rows = days.map((d) => { const t = by[d] ?? []; const sum = (k) => t.reduce((a, x) => a + x[k], 0); return { label: formatDate(d), count: t.length, gross: sum('grossCents'), discount: sum('discountCents'), fees: sum('feesCents'), cogs: sum('cogsCents'), team: sum('deliveryCents'), profit: sum('profitCents') }; }).filter((r) => r.count);
    return { title: 'Resultado por dia (vendas)', first: 'Dia', rows };
  }
  if (tab === 'product') { const g = groupSales(sales, (s) => s.items.map((it) => ({ key: it.productId, label: it.name, item: it }))); return { title: 'Desempenho por produto', first: 'Produto', extra: 'Qtd.', rows: g.map((r) => ({ label: r.label, count: r.qty, gross: r.grossCents, discount: 0, fees: null, cogs: r.cogsCents, team: 0, profit: r.profitCents })), note: 'Por produto, o resultado considera preço menos custo do produto. Taxas e descontos pertencem ao pedido inteiro e aparecem nos relatórios por canal e período.' }; }
  if (tab === 'channel') { const g = groupSales(sales, (s) => ({ key: channelName(s.channelId) + (scopeId() === null ? ` · ${bizName(s.businessId)}` : ''), label: channelName(s.channelId) + (scopeId() === null ? ` · ${bizName(s.businessId)}` : '') })); return { title: 'Desempenho por canal', first: 'Canal', rows: g.map((r) => ({ label: r.label, count: r.count, gross: r.grossCents, discount: r.grossCents - r.netRevenueCents, fees: r.feesCents, cogs: r.cogsCents, team: r.deliveryCents, profit: r.profitCents })) }; }
  const rows = state.db.businesses.map((b) => { const s = summary(range, b.id); return { label: b.name, count: s.salesCount, gross: s.grossCents, discount: s.discountCents, fees: s.feesCents, cogs: s.cogsCents, team: s.deliveryCents + s.laborCents, expenses: s.expensesCents, profit: s.profitCents }; });
  return { title: 'Desempenho por estabelecimento', first: 'Estabelecimento', rows, withExpenses: true, note: 'Aqui o lucro já considera as despesas de cada estabelecimento (incluindo a parte do rateio).' };
}

export function render() {
  const range = getRange(); const s = summary(range); const d = dataset(); const b = activeBusiness();
  const tot = d.rows.reduce((a, r) => ({ count: a.count + r.count, gross: a.gross + r.gross, discount: a.discount + (r.discount ?? 0), fees: a.fees + (r.fees ?? 0), cogs: a.cogs + r.cogs, team: a.team + (r.team ?? 0), expenses: a.expenses + (r.expenses ?? 0), profit: a.profit + r.profit }), { count: 0, gross: 0, discount: 0, fees: 0, cogs: 0, team: 0, expenses: 0, profit: 0 });
  return html`<div class="stack">
    <div class="print-head"><strong>Custify — Relatório</strong><br>${b ? b.name : 'Todos os negócios'} · ${periodLabel()} · gerado em ${new Date().toLocaleString('pt-BR')} · <em>dados de demonstração</em></div>
    ${pageHead('Relatórios', 'Transforme os números da operação em decisões.', html`<button class="btn" data-action="report-csv">${icon('download', { size: 18 })}Exportar CSV</button><button class="btn btn--primary" data-action="report-pdf">${icon('printer', { size: 18 })}Exportar PDF</button>`)}
    ${periodBar()}
    ${s.warnings.salesWithoutCost || s.warnings.salesWithoutFees ? estimateNote('Parte das vendas tem custo ou taxa não informados; os resultados abaixo são estimados.') : ''}
    <div class="grid grid--kpi">${kpi({ tone: 'navy', ico: 'trend', label: 'Faturamento bruto', value: formatBRL(s.grossCents) })}${kpi({ tone: 'plain', ico: 'tag', label: 'Taxas e comissões', value: formatBRL(s.feesCents) })}${kpi({ tone: 'plain', ico: 'box', label: 'Custo dos produtos', value: formatBRL(s.cogsCents) })}${kpi({ tone: 'red', ico: 'calculator', label: 'Lucro estimado', value: formatBRL(s.profitCents), hint: `Margem ${formatPct(s.marginBp)}` })}</div>
    <section class="card card--flush"><div class="toolbar">${tabs([['period', 'Por período'], ['product', 'Por produto'], ['channel', 'Por canal'], ['business', 'Por estabelecimento']], tab, 'rep-tab')}</div>
      <div class="card__head"><div><h2 class="card__title">${d.title}</h2><p class="card__sub">${periodLabel()}${d.note ? ' · ' + d.note : ''}</p></div></div>
      ${d.rows.length ? html`<div class="table-wrap"><table class="table rtable"><caption class="visually-hidden">${d.title}</caption><thead><tr><th>${d.first}</th><th class="num">${d.extra ?? 'Vendas'}</th><th class="num">Faturamento bruto</th>${tab !== 'product' ? html`<th class="num">Descontos</th><th class="num">Taxas</th>` : ''}<th class="num">Custo dos produtos</th>${tab !== 'product' ? html`<th class="num">Motoboy${tab === 'business' ? ' e diárias' : ''}</th>` : ''}${d.withExpenses ? html`<th class="num">Despesas</th>` : ''}<th class="num">Resultado</th><th class="num">Margem</th></tr></thead><tbody>
        ${d.rows.map((r) => html`<tr><td class="cell-main" data-label=""><strong>${r.label}</strong></td><td class="num" data-label="${d.extra ?? 'Vendas'}">${r.count}</td><td class="num" data-label="Bruto">${formatBRL(r.gross)}</td>${tab !== 'product' ? html`<td class="num" data-label="Descontos">${formatBRL(r.discount)}</td><td class="num" data-label="Taxas">${formatBRL(r.fees)}</td>` : ''}<td class="num" data-label="Custo">${formatBRL(r.cogs)}</td>${tab !== 'product' ? html`<td class="num" data-label="Motoboy">${formatBRL(r.team ?? 0)}</td>` : ''}${d.withExpenses ? html`<td class="num" data-label="Despesas">${formatBRL(r.expenses)}</td>` : ''}<td class="num" data-label="Resultado">${moneyTone(r.profit)}</td><td class="num" data-label="Margem">${mar(r.profit, r.gross - r.discount)}</td></tr>`)}</tbody>
        <tfoot><tr><td data-label="">Total</td><td class="num" data-label="${d.extra ?? 'Vendas'}">${tot.count}</td><td class="num" data-label="Bruto">${formatBRL(tot.gross)}</td>${tab !== 'product' ? html`<td class="num" data-label="Descontos">${formatBRL(tot.discount)}</td><td class="num" data-label="Taxas">${formatBRL(tot.fees)}</td>` : ''}<td class="num" data-label="Custo">${formatBRL(tot.cogs)}</td>${tab !== 'product' ? html`<td class="num" data-label="Motoboy">${formatBRL(tot.team)}</td>` : ''}${d.withExpenses ? html`<td class="num" data-label="Despesas">${formatBRL(tot.expenses)}</td>` : ''}<td class="num" data-label="Resultado">${formatBRL(tot.profit)}</td><td class="num" data-label="Margem">${mar(tot.profit, tot.gross - tot.discount)}</td></tr></tfoot></table></div>` : html`<p class="card__body muted">Sem vendas no período selecionado.</p>`}</section></div>`;
}
actions['rep-tab'] = (el) => { tab = el.dataset.tab; emit(); };
actions['report-pdf'] = () => window.print();
actions['report-csv'] = () => {
  const d = dataset(); const range = getRange();
  const headers = [d.first, d.extra ?? 'Vendas', 'Faturamento bruto (R$)', 'Descontos (R$)', 'Taxas (R$)', 'Custo dos produtos (R$)', ...(tab !== 'product' ? [tab === 'business' ? 'Motoboy e diárias (R$)' : 'Motoboy (R$)'] : []), ...(d.withExpenses ? ['Despesas (R$)'] : []), 'Resultado (R$)'];
  const rows = d.rows.map((r) => [r.label, r.count, centsToPlain(r.gross), centsToPlain(r.discount), centsToPlain(r.fees), centsToPlain(r.cogs), ...(tab !== 'product' ? [centsToPlain(r.team ?? 0)] : []), ...(d.withExpenses ? [centsToPlain(r.expenses)] : []), centsToPlain(r.profit)]);
  const blob = new Blob([toCSV(headers, rows)], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `custify-relatorio-${tab}-${range.from}-a-${range.to}.csv`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('CSV gerado com os dados da tela (demonstração).');
};
