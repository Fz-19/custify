// Vendas do dia: tela simples para o dia a dia. Toque nos produtos, escolha canal e pagamento e registre.
// Mostra também as vendas de hoje, com o total e o resultado estimado antes de confirmar.
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, scopeId, activeBusiness, opsOf, saveSale, currentCost, emit } from '../store.js';
import { pageHead, kpi, badge, actions, lives, emptyState, toast, money } from '../ui/kit.js';
import { needBusiness } from '../ui/common.js';
import { makeFeeSnapshot, saleTotals, isCancelled } from '../lib/finance.js';
import { PAYMENT_METHODS } from '../data/demo.js';
import { formatBRL, parseBRL } from '../lib/money.js';
import { toISODate, toISODateTime, addDays, dayOf, formatDate } from '../lib/dates.js';

const cart = { bizId: '', qty: {}, channelId: '', payment: 'Pix', delivery: true, motoboyId: '', discount: '', pending: false };
const todayISO = () => toISODate(new Date());
const motoboys = (b) => opsOf(b).staff.filter((p) => p.kind === 'motoboy');
const canDeliver = (b) => opsOf(b).motoboyPerDeliveryCents > 0 || motoboys(b).length > 0;

function ensureCart(b) {
  const channels = state.db.channels.filter((c) => c.businessId === b.id && c.active);
  if (cart.bizId !== b.id) { Object.assign(cart, { bizId: b.id, qty: {}, payment: 'Pix', discount: '', pending: false, motoboyId: '', channelId: channels[0]?.id ?? '' }); cart.delivery = canDeliver(b) && channels[0]?.key !== 'retirada'; }
  if (!channels.some((c) => c.id === cart.channelId)) cart.channelId = channels[0]?.id ?? '';
  return channels;
}
const cartItems = (b) => Object.entries(cart.qty).filter(([, q]) => q > 0).map(([id, qty]) => { const p = state.db.products.find((x) => x.id === id); return { p, qty }; }).filter((x) => x.p && x.p.businessId === b.id);

/* ---------- carrinho e prévia ---------- */
function cartHtml(b, channels) {
  const items = cartItems(b); const ch = channels.find((c) => c.id === cart.channelId);
  const gross = items.reduce((s, { p, qty }) => s + p.priceCents * qty, 0); const dRaw = cart.discount ? parseBRL(cart.discount) : 0; const disc = dRaw === null ? 0 : Math.min(dRaw, gross);
  const fs = ch ? makeFeeSnapshot({ grossCents: gross, discountCents: disc, fees: ch.fees }) : null;
  let cogs = 0, unknown = false; for (const { p, qty } of items) { const c = currentCost(p).costCents; if (c === null) unknown = true; else cogs += c * qty; }
  const moto = cart.delivery && canDeliver(b) ? opsOf(b).motoboyPerDeliveryCents : 0; const fees = fs?.amounts.total ?? 0;
  const result = gross - disc - fees - cogs - moto;
  return html`<h2 class="card__title">Pedido atual</h2>
    ${items.length ? html`<div class="list">${items.map(({ p, qty }) => html`<div class="list__row"><span>${qty}× ${p.name}<span class="sub">${formatBRL(p.priceCents)} cada</span></span><span class="row"><button type="button" class="btn btn--sm" data-action="hoje-sub" data-id="${p.id}" aria-label="Tirar um ${p.name}">−</button><button type="button" class="btn btn--sm" data-action="hoje-add" data-id="${p.id}" aria-label="Adicionar um ${p.name}">+</button></span></div>`)}</div>`
      : html`<p class="muted">Toque nos produtos ao lado para montar o pedido.</p>`}
    <div class="form mt-3">
      <div class="form-grid form-grid--2">
        <div class="field"><label for="h-ch">Canal</label><select class="select" id="h-ch" data-live="hoje-ctl">${channels.map((c) => html`<option value="${c.id}" ${c.id === cart.channelId ? raw('selected') : ''}>${c.name}</option>`)}</select></div>
        <div class="field"><label for="h-pay">Pagamento</label><select class="select" id="h-pay" data-live="hoje-ctl">${PAYMENT_METHODS.map((m) => html`<option ${m === cart.payment ? raw('selected') : ''}>${m}</option>`)}</select></div></div>
      ${canDeliver(b) ? html`<div class="form-grid form-grid--2"><label class="check"><input type="checkbox" id="h-del" ${cart.delivery ? raw('checked') : ''} data-live="hoje-ctl"><span>Entrega com motoboy (${formatBRL(opsOf(b).motoboyPerDeliveryCents)})</span></label>
        ${cart.delivery && motoboys(b).length ? html`<div class="field"><label for="h-moto">Quem entregou</label><select class="select" id="h-moto" data-live="hoje-ctl"><option value="">Não informado</option>${motoboys(b).map((p) => html`<option value="${p.id}" ${p.id === cart.motoboyId ? raw('selected') : ''}>${p.name ?? p.role}</option>`)}</select></div>` : ''}</div>` : ''}
      <div class="form-grid form-grid--2"><div class="field"><label for="h-disc">Desconto (opcional)</label><div class="input-affix"><span>R$</span><input class="input" id="h-disc" inputmode="decimal" value="${cart.discount}" placeholder="0,00" data-live="hoje-ctl"></div></div>
        <label class="check"><input type="checkbox" id="h-pend" ${cart.pending ? raw('checked') : ''} data-live="hoje-ctl"><span>Ainda não recebi (a receber)</span></label></div></div>
    ${items.length && ch ? html`<div class="preview mt-3"><div class="list"><div class="list__row total"><span>Total do pedido</span>${money(gross - disc)}</div>
      <div class="list__row"><span>(−) Taxas do canal</span>${money(-fees)}</div><div class="list__row"><span>(−) Custo dos produtos</span>${money(-cogs)}</div>${moto ? html`<div class="list__row"><span>(−) Motoboy</span>${money(-moto)}</div>` : ''}
      <div class="list__row"><span>Resultado estimado</span><strong>${formatBRL(result)}</strong></div></div>
      ${!fs.configured ? html`<span class="field__hint">${icon('alert', { size: 14 })} Este canal não tem taxas configuradas: a taxa entra como zero.</span>` : ''}${unknown ? html`<span class="field__hint">${icon('alert', { size: 14 })} Algum produto está sem custo: o resultado é estimado.</span>` : ''}</div>` : ''}
    ${dRaw === null ? html`<div class="field__error" role="alert">Digite o desconto em reais, como 5,00.</div>` : ''}
    <div class="row mt-3"><button type="button" class="btn btn--primary btn--lg" data-action="hoje-submit" ${items.length ? '' : raw('disabled')}>${icon('check', { size: 20 })}Registrar venda${items.length ? ` · ${formatBRL(gross - disc)}` : ''}</button>${items.length ? html`<button type="button" class="btn btn--ghost" data-action="hoje-clear">Limpar</button>` : ''}</div>`;
}
const tilesHtml = (b) => { const ps = state.db.products.filter((p) => p.businessId === b.id && p.status === 'active'); return ps.length ? html`<div class="tile-grid">${ps.map((p) => { const q = cart.qty[p.id] ?? 0; return html`<button type="button" class="tile ${q ? 'tile--on' : ''}" data-action="hoje-add" data-id="${p.id}"><strong>${p.name}</strong><span>${formatBRL(p.priceCents)}</span>${q ? html`<span class="tile__qty" aria-label="${q} no pedido">${q}</span>` : ''}</button>`; })}</div>` : emptyState({ ico: 'box', title: 'Nenhum produto ativo', text: 'Cadastre os produtos (com a ficha técnica) para registrar vendas por aqui.', action: html`<a class="btn btn--primary" href="#/produtos">Ir para Produtos</a>` }); };

/* ---------- vendas de hoje ---------- */
function listHtml(b, day) {
  const sales = state.db.sales.filter((s) => s.businessId === b.id && dayOf(s.at) === day).sort((a, c) => (a.at < c.at ? 1 : -1));
  if (!sales.length) return emptyState({ ico: 'cart', title: 'Nenhuma venda hoje ainda', text: 'Quando você registrar a primeira venda, ela aparece aqui.' });
  return html`<div class="list">${sales.map((s) => { const t = saleTotals(s); const ch = state.db.channels.find((c) => c.id === s.channelId); return html`<button type="button" class="list__row list__row--btn" data-action="sale-detail" data-id="${s.id}"><span><strong>#${s.number}</strong> · ${s.at.slice(11, 16)} · ${ch?.name ?? '—'}<span class="sub">${s.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</span></span>
    <span class="row">${isCancelled(s) ? badge('Cancelada', 'neg') : s.receipt.status === 'received' ? badge('Recebido', 'pos') : badge('A receber', 'warn')}${isCancelled(s) ? html`<s>${formatBRL(t.netRevenueCents)}</s>` : money(t.netRevenueCents)}</span></button>`; })}</div>`;
}

export function render() {
  if (scopeId() === null) return needBusiness('Vendas do dia');
  const b = activeBusiness(); const channels = ensureCart(b); const day = todayISO();
  const live = state.db.sales.filter((s) => s.businessId === b.id && dayOf(s.at) === day && !isCancelled(s)); const rev = live.reduce((s, x) => s + saleTotals(x).netRevenueCents, 0);
  if (!channels.length) return html`<div class="stack">${pageHead('Vendas do dia', b.name)}<div class="card">${emptyState({ ico: 'percent', title: 'Ative ao menos um canal de venda', text: 'Escolha onde você vende e informe as taxas em “Canais e taxas”.', action: html`<a class="btn btn--primary" href="#/canais">Ir para Canais e taxas</a>` })}</div></div>`;
  return html`<div class="stack">${pageHead(`Vendas de hoje`, `${b.name} · ${formatDate(day)}`, html`<a class="btn" href="#/resumo-dia">${icon('chart', { size: 18 })}Resumo do dia</a>`)}
    <div class="grid grid--kpi">${kpi({ tone: 'navy', label: 'Vendido hoje', ico: 'wallet', value: formatBRL(rev), foot: 'Após descontos, sem as vendas canceladas' })}${kpi({ label: 'Pedidos', ico: 'cart', value: String(live.length), foot: live.length ? 'Registrados hoje' : 'Nenhum ainda' })}${kpi({ label: 'Ticket médio', ico: 'tag', value: formatBRL(live.length ? Math.round(rev / live.length) : 0), foot: 'Valor médio por pedido' })}</div>
    <div class="today-grid"><section class="card"><div class="card__body"><h2 class="card__title">Toque no produto para adicionar</h2><div id="hoje-tiles">${tilesHtml(b)}</div></div></section>
      <section class="card today-cart"><div class="card__body" id="hoje-cart">${cartHtml(b, channels)}</div></section></div>
    <section class="card"><div class="card__body"><div class="row row--between"><h2 class="card__title">Vendas de hoje</h2><a href="#/vendas">Ver todas as vendas</a></div><div id="hoje-list">${listHtml(b, day)}</div></div></section></div>`;
}

/* ---------- eventos ---------- */
const refreshCart = () => { const b = activeBusiness(); const ch = ensureCart(b); const c = document.getElementById('hoje-cart'); if (c) c.innerHTML = String(cartHtml(b, ch)); const t = document.getElementById('hoje-tiles'); if (t) t.innerHTML = String(tilesHtml(b)); };
actions['hoje-add'] = (el) => { cart.qty[el.dataset.id] = (cart.qty[el.dataset.id] ?? 0) + 1; refreshCart(); };
actions['hoje-sub'] = (el) => { cart.qty[el.dataset.id] = Math.max(0, (cart.qty[el.dataset.id] ?? 0) - 1); refreshCart(); };
actions['hoje-clear'] = () => { cart.qty = {}; cart.discount = ''; refreshCart(); };
lives['hoje-ctl'] = (el) => {
  const b = activeBusiness(); const g = (id) => document.getElementById(id);
  const prevCh = cart.channelId; cart.channelId = g('h-ch')?.value ?? cart.channelId; cart.payment = g('h-pay')?.value ?? cart.payment;
  if (cart.channelId !== prevCh) cart.delivery = canDeliver(b) && state.db.channels.find((c) => c.id === cart.channelId)?.key !== 'retirada';
  else if (g('h-del')) cart.delivery = g('h-del').checked;
  cart.motoboyId = g('h-moto')?.value ?? cart.motoboyId; cart.discount = g('h-disc')?.value.trim() ?? cart.discount;
  if (el.id === 'h-pay') cart.pending = cart.payment === 'Pago no aplicativo'; else if (g('h-pend')) cart.pending = g('h-pend').checked;
  refreshCart();
};
actions['hoje-submit'] = () => {
  const b = activeBusiness(); const items = cartItems(b); if (!items.length) return;
  const gross = items.reduce((s, { p, qty }) => s + p.priceCents * qty, 0); const disc = cart.discount ? parseBRL(cart.discount) : 0;
  if (disc === null || disc > gross) { toast('Confira o desconto: ele não pode passar do total do pedido.', 'error'); return; }
  const day = todayISO();
  saveSale({ businessId: b.id, at: toISODateTime(new Date()), channelId: cart.channelId, paymentMethod: cart.payment, items: items.map(({ p, qty }) => ({ productId: p.id, qty, unitPriceCents: p.priceCents })), discountCents: disc, notes: '', delivery: cart.delivery && canDeliver(b), motoboyId: cart.motoboyId,
    receipt: cart.pending ? { status: 'pending', expectedOn: addDays(day, 1) } : { status: 'received', receivedOn: day } });
  cart.qty = {}; cart.discount = ''; cart.pending = cart.payment === 'Pago no aplicativo';
  toast('Venda registrada nesta demonstração.'); emit();
};
