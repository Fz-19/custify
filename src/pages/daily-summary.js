// Resumo do dia: faturamento, ticket médio, pedidos, taxas e resultado de um dia (ou de um intervalo curto),
// com filtros por data, canal e status. Pode ser impresso.
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, scopeId, activeBusiness, bizName } from '../store.js';
import { pageHead, banner, badge, actions, lives, emptyState, estimateNote, money } from '../ui/kit.js';
import { dayReport } from '../lib/finance.js';
import { formatBRL, formatPct, ratioToBp } from '../lib/money.js';
import { toISODate, addDays, dayOf, formatDate, isValidISODate } from '../lib/dates.js';

const view = { from: '', to: '', channels: null, statuses: ['received', 'pending'], bizKey: '' };
const today = () => toISODate(new Date());
const STATUS = [['received', 'Recebidas'], ['pending', 'A receber'], ['cancelled', 'Canceladas']];

function scopeSales() {
  const id = scopeId(); const key = id ?? 'all';
  if (view.bizKey !== key) { view.bizKey = key; view.channels = null; }
  if (!view.from) view.from = view.to = today();
  const all = state.db.sales.filter((s) => (id === null || s.businessId === id) && dayOf(s.at) >= view.from && dayOf(s.at) <= view.to);
  const statusOf = (s) => (s.status === 'cancelled' ? 'cancelled' : s.receipt.status === 'received' ? 'received' : 'pending');
  return all.filter((s) => view.statuses.includes(statusOf(s)) && (view.channels === null || view.channels.includes(s.channelId)));
}
const bar = (value, max) => html`<svg class="hbar" viewBox="0 0 100 6" preserveAspectRatio="none" role="img" aria-label="${max ? Math.round((value / max) * 100) : 0}% do maior"><rect class="hbar__bg" width="100" height="6" rx="3"/><rect class="hbar__fg" width="${max ? Math.max(1, Math.round((value / max) * 100)) : 0}" height="6" rx="3"/></svg>`;
const share = (a, b) => (b ? formatPct(ratioToBp(a / b)) : '0,0%');

export function render() {
  const id = scopeId(); const b = activeBusiness(); const sales = scopeSales(); const r = dayReport(sales);
  const channels = id ? state.db.channels.filter((c) => c.businessId === id && c.active) : [];
  const one = view.from === view.to; const isToday = one && view.from === today();
  const rows = (map, nameOf) => Object.entries(map).map(([k, v]) => ({ k, name: nameOf(k), ...v })).sort((a, c) => c.revenueCents - a.revenueCents);
  const byChannel = rows(r.byChannel, (k) => { const c = state.db.channels.find((x) => x.id === k); return id ? c?.name ?? '—' : `${c?.name ?? '—'} · ${bizName(c?.businessId)}`; });
  const byPay = rows(r.byPayment, (k) => k); const maxCh = Math.max(0, ...byChannel.map((x) => x.revenueCents)); const maxPay = Math.max(0, ...byPay.map((x) => x.revenueCents));
  const hours = r.byHour.map((v, h) => ({ h, v })).filter((x) => x.v > 0); const maxH = Math.max(0, ...r.byHour);
  const prods = Object.values(r.byProduct).sort((a, c) => c.revenueCents - a.revenueCents).slice(0, 8); const maxP = Math.max(0, ...prods.map((p) => p.revenueCents));
  const staff = id ? b.ops?.staff ?? [] : [];
  const motos = Object.entries(r.byMotoboy).map(([k, v]) => ({ name: staff.find((p) => p.id === k)?.name ?? 'Motoboy removido', ...v }));
  const byBiz = id ? [] : state.db.businesses.map((x) => ({ name: x.name, ...dayReport(sales.filter((s) => s.businessId === x.id)) })).filter((x) => x.orders);
  return html`<div class="stack">${pageHead('Resumo do dia', id ? `${b.name} · ${one ? formatDate(view.from) : `${formatDate(view.from)} a ${formatDate(view.to)}`}` : 'Todos os negócios somados, sem misturar os registros.', html`<button class="btn" data-action="rd-print">${icon('printer', { size: 18 })}Imprimir</button>`)}
    <section class="card no-print"><div class="card__body stack">
      <div class="rd-controls">
        <div class="row"><button class="btn btn--sm" data-action="rd-prev" aria-label="Dia anterior">‹</button>
          <div class="field"><label class="visually-hidden" for="rd-from">De</label><input class="input" type="date" id="rd-from" value="${view.from}" max="${today()}" data-live="rd-dates"></div>
          <span aria-hidden="true">até</span><div class="field"><label class="visually-hidden" for="rd-to">Até</label><input class="input" type="date" id="rd-to" value="${view.to}" max="${today()}" data-live="rd-dates"></div>
          <button class="btn btn--sm" data-action="rd-next" aria-label="Próximo dia" ${view.to >= today() ? raw('disabled') : ''}>›</button></div>
        <div class="row"><button class="btn btn--sm ${isToday ? 'btn--primary' : ''}" data-action="rd-today">Hoje</button><button class="btn btn--sm" data-action="rd-refresh" aria-label="Atualizar">${icon('refresh', { size: 16 })}</button></div></div>
      <div class="rd-filters">
        ${id ? html`<div><strong class="rd-filters__title">Filtrar por canais</strong><div class="pill-row" id="rd-ch">${channels.map((c) => html`<label class="chip-check"><input type="checkbox" value="${c.id}" ${view.channels === null || view.channels.includes(c.id) ? raw('checked') : ''} data-live="rd-filter"><span>${c.name}</span></label>`)}</div></div>` : ''}
        <div><strong class="rd-filters__title">Filtrar por status</strong><div class="pill-row" id="rd-st">${STATUS.map(([k, l]) => html`<label class="chip-check"><input type="checkbox" value="${k}" ${view.statuses.includes(k) ? raw('checked') : ''} data-live="rd-filter"><span>${l}</span></label>`)}</div></div></div></div></section>

    <section class="card rd-hero"><div class="card__body"><span class="eyebrow">Faturamento ${id ? 'da sua loja' : 'de todos os negócios'}</span><div class="bignum">${formatBRL(r.revenueCents)}</div><p class="muted">${r.orders} ${r.orders === 1 ? 'pedido' : 'pedidos'}${r.cancelledCount ? ` · ${r.cancelledCount} ${r.cancelledCount === 1 ? 'cancelado' : 'cancelados'} (${formatBRL(r.cancelledCents)}, fora do faturamento)` : ''}. Faturamento = vendas menos descontos.</p></div></section>
    ${(r.feesMissing || r.costMissing) ? estimateNote(`${r.feesMissing ? `${r.feesMissing} pedido(s) em canais sem taxas configuradas entraram com taxa zero. ` : ''}${r.costMissing ? `${r.costMissing} pedido(s) têm produto sem custo informado. ` : ''}O líquido e o resultado são estimados até você completar esses cadastros.`) : ''}

    <div class="grid grid--kpi rd-kpis">
      <article class="kpi kpi--plain"><div class="kpi__label">${icon('wallet', { size: 18 })}<span>Faturamento total</span></div><div class="kpi__value">${formatBRL(r.revenueCents)}</div>${bar(r.liquidCents, r.revenueCents)}<dl class="kpi__sub"><div><dt>Faturamento líquido (após taxas)</dt><dd>${formatBRL(r.liquidCents)}</dd></div><div><dt>Taxas dos canais</dt><dd>${formatBRL(r.feesCents)} · ${share(r.feesCents, r.revenueCents)}</dd></div></dl></article>
      <article class="kpi kpi--plain"><div class="kpi__label">${icon('tag', { size: 18 })}<span>Ticket médio</span></div><div class="kpi__value">${formatBRL(r.ticketCents)}</div>${bar(r.ticketLiquidCents, r.ticketCents)}<dl class="kpi__sub"><div><dt>Ticket médio líquido</dt><dd>${formatBRL(r.ticketLiquidCents)}</dd></div><div><dt>Custo médio do motoboy por entrega</dt><dd>${formatBRL(r.avgDeliveryCents)}</dd></div></dl></article>
      <article class="kpi kpi--plain"><div class="kpi__label">${icon('cart', { size: 18 })}<span>Pedidos</span></div><div class="kpi__value">${r.orders}</div><dl class="kpi__sub"><div><dt>Com entrega (motoboy)</dt><dd>${r.deliveries}</dd></div><div><dt>Sem entrega do motoboy</dt><dd>${r.orders - r.deliveries}</dd></div><div><dt>Cancelados</dt><dd>${r.cancelledCount}</dd></div></dl></article>
      <article class="kpi kpi--navy"><div class="kpi__label">${icon('trend', { size: 18 })}<span>Resultado das vendas</span></div><div class="kpi__value">${formatBRL(r.resultCents)}</div><dl class="kpi__sub"><div><dt>Líquido</dt><dd>${formatBRL(r.liquidCents)}</dd></div><div><dt>(−) Custo dos produtos</dt><dd>${formatBRL(r.cogsCents)}</dd></div><div><dt>(−) Motoboy</dt><dd>${formatBRL(r.deliveryCents)}</dd></div></dl><span class="kpi__foot">Ainda não desconta despesas fixas nem diárias da equipe. Para o lucro completo, veja o Painel.</span></article></div>

    ${r.orders ? html`<div class="grid grid--2">
      <section class="card"><div class="card__body"><h2 class="card__title">${id ? 'Por canal' : 'Por canal e negócio'}</h2><div class="list">${byChannel.map((x) => html`<div class="rd-row"><span>${x.name}<span class="sub">${x.orders} ${x.orders === 1 ? 'pedido' : 'pedidos'} · taxas ${formatBRL(x.feesCents)}</span></span><strong>${formatBRL(x.revenueCents)}</strong>${bar(x.revenueCents, maxCh)}</div>`)}</div></div></section>
      <section class="card"><div class="card__body"><h2 class="card__title">Por forma de pagamento</h2><div class="list">${byPay.map((x) => html`<div class="rd-row"><span>${x.name}<span class="sub">${x.orders} ${x.orders === 1 ? 'pedido' : 'pedidos'}</span></span><strong>${formatBRL(x.revenueCents)}</strong>${bar(x.revenueCents, maxPay)}</div>`)}</div></div></section>
      <section class="card"><div class="card__body"><h2 class="card__title">Produtos mais vendidos</h2><div class="list">${prods.map((p) => html`<div class="rd-row"><span>${p.name}<span class="sub">${p.qty} ${p.qty === 1 ? 'unidade' : 'unidades'}</span></span><strong>${formatBRL(p.revenueCents)}</strong>${bar(p.revenueCents, maxP)}</div>`)}</div></div></section>
      <section class="card"><div class="card__body"><h2 class="card__title">Vendas por horário</h2><div class="list">${hours.map((x) => html`<div class="rd-row"><span>${String(x.h).padStart(2, '0')}h</span><strong>${formatBRL(x.v)}</strong>${bar(x.v, maxH)}</div>`)}</div></div></section>
      ${motos.length ? html`<section class="card"><div class="card__body"><h2 class="card__title">Entregas por motoboy</h2><div class="list">${motos.map((m) => html`<div class="list__row"><span>${m.name}<span class="sub">${m.deliveries} ${m.deliveries === 1 ? 'entrega' : 'entregas'}</span></span>${money(m.cents)}</div>`)}</div><a class="btn btn--sm mt-3 no-print" href="#/comprovantes">${icon('file', { size: 16 })}Emitir comprovantes</a></div></section>` : ''}
      ${byBiz.length ? html`<section class="card"><div class="card__body"><h2 class="card__title">Por estabelecimento</h2><div class="list">${byBiz.map((x) => html`<div class="list__row"><span>${x.name}<span class="sub">${x.orders} pedidos</span></span>${money(x.revenueCents)}</div>`)}</div></div></section>` : ''}</div>`
      : html`<div class="card">${emptyState({ ico: 'calendar', title: 'Nenhuma venda neste filtro', text: 'Mude o dia, os canais ou o status, ou registre vendas em “Vendas do dia”.', action: html`<a class="btn btn--primary" href="#/hoje">Ir para Vendas do dia</a>` })}</div>`}</div>`;
}

const rerender = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const shift = (n) => { const f = addDays(view.from, n); const t = addDays(view.to, n); if (t > today()) return; view.from = f; view.to = t; rerender(); };
actions['rd-prev'] = () => shift(-1); actions['rd-next'] = () => shift(1);
actions['rd-today'] = () => { view.from = view.to = today(); rerender(); };
actions['rd-refresh'] = () => rerender();
actions['rd-print'] = () => window.print();
lives['rd-dates'] = () => { const f = document.getElementById('rd-from').value; const t = document.getElementById('rd-to').value; if (!isValidISODate(f) || !isValidISODate(t)) return; view.from = f; view.to = t < f ? f : t; rerender(); };
lives['rd-filter'] = () => {
  const ch = [...document.querySelectorAll('#rd-ch input')]; if (ch.length) { const on = ch.filter((i) => i.checked).map((i) => i.value); view.channels = on.length === ch.length ? null : on; }
  view.statuses = [...document.querySelectorAll('#rd-st input:checked')].map((i) => i.value); rerender();
};
