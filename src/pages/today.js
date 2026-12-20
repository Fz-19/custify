// Pedidos: tela simples para o dia a dia. Toque nos produtos da loja, escolha canal e pagamento e registre.
// Mostra o total e o resultado estimado antes de confirmar. O histórico e o cancelamento ficam em “Histórico de vendas”.
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, scopeId, activeBusiness, opsOf, saveSale, currentCost, emit, setOrderStage, STAGES } from '../store.js';
import { pageHead, kpi, actions, lives, emptyState, toast, money, badge } from '../ui/kit.js';
import { openComanda } from '../ui/comanda.js';
import { needBusiness } from '../ui/common.js';
import { makeFeeSnapshot, saleTotals, isCancelled } from '../lib/finance.js';
import { PAYMENT_METHODS } from '../data/demo.js';
import { formatBRL, parseBRL } from '../lib/money.js';
import { toISODate, toISODateTime, addDays, dayOf, formatDate } from '../lib/dates.js';

const cart = { dfee: '', tab: 'novo', customer: '', notes: '', search: '', last: null, bizId: '', qty: {}, channelId: '', payment: 'Pix', delivery: true, motoboyId: '', discount: '', pending: false };
const todayISO = () => toISODate(new Date());
const motoboys = (b) => opsOf(b).staff.filter((p) => p.kind === 'motoboy');
const canDeliver = (b) => opsOf(b).motoboyPerDeliveryCents > 0 || motoboys(b).length > 0;

function ensureCart(b) {
  const channels = state.db.channels.filter((c) => c.businessId === b.id && c.active);
  if (cart.bizId !== b.id) { Object.assign(cart, { dfee: '', tab: 'novo', customer: '', notes: '', bizId: b.id, search: '', last: null, qty: {}, payment: 'Pix', discount: '', pending: false, motoboyId: '', channelId: channels[0]?.id ?? '' }); cart.delivery = canDeliver(b) && channels[0]?.key !== 'retirada'; }
  if (!channels.some((c) => c.id === cart.channelId)) cart.channelId = channels[0]?.id ?? '';
  return channels;
}
const cartItems = (b) => Object.entries(cart.qty).filter(([, q]) => q > 0).map(([id, qty]) => { const p = state.db.products.find((x) => x.id === id); return { p, qty }; }).filter((x) => x.p && x.p.businessId === b.id);

/* ---------- carrinho e prévia ---------- */
const fmtC = (c) => (c / 100).toFixed(2).replace('.', ',');
const feeOf = (b) => { if (cart.dfee === '') return opsOf(b).motoboyPerDeliveryCents; const v = parseBRL(cart.dfee); return v === null ? opsOf(b).motoboyPerDeliveryCents : v; };
function cartHtml(b, channels) {
  const items = cartItems(b); const ch = channels.find((c) => c.id === cart.channelId);
  const gross = items.reduce((s, { p, qty }) => s + p.priceCents * qty, 0); const dRaw = cart.discount ? parseBRL(cart.discount) : 0; const disc = dRaw === null ? 0 : Math.min(dRaw, gross);
  const fs = ch ? makeFeeSnapshot({ grossCents: gross, discountCents: disc, fees: ch.fees }) : null;
  let cogs = 0, unknown = false; for (const { p, qty } of items) { const c = currentCost(p).costCents; if (c === null) unknown = true; else cogs += c * qty; }
  const moto = cart.delivery && canDeliver(b) ? feeOf(b) : 0; const fees = fs?.amounts.total ?? 0;
  const result = gross - disc - fees - cogs - moto;
  return html`<h2 class="card__title">Pedido atual</h2>
    ${items.length ? html`<div class="list">${items.map(({ p, qty }) => html`<div class="list__row"><span>${qty}× ${p.name}<span class="sub">${formatBRL(p.priceCents)} cada</span></span><span class="row"><button type="button" class="btn btn--sm" data-action="hoje-sub" data-id="${p.id}" aria-label="Tirar um ${p.name}">−</button><button type="button" class="btn btn--sm" data-action="hoje-add" data-id="${p.id}" aria-label="Adicionar um ${p.name}">+</button></span></div>`)}</div>`
      : html`<p class="muted">Toque nos produtos ao lado para montar o pedido.</p>`}
    <div class="form mt-3">
      <div class="form-grid form-grid--2">
        <div class="field"><label for="h-ch">Canal</label><select class="select" id="h-ch" data-live="hoje-ctl">${channels.map((c) => html`<option value="${c.id}" ${c.id === cart.channelId ? raw('selected') : ''}>${c.name}</option>`)}</select></div>
        <div class="field"><label for="h-pay">Pagamento</label><select class="select" id="h-pay" data-live="hoje-ctl">${PAYMENT_METHODS.map((m) => html`<option ${m === cart.payment ? raw('selected') : ''}>${m}</option>`)}</select></div></div>
      <div class="field"><label for="h-cust">Cliente (opcional)</label><input class="input" id="h-cust" value="${cart.customer}" placeholder="Nome do cliente" data-live-input="hoje-note"></div>
      <div class="field"><label for="h-notes">Observações do pedido</label><input class="input" id="h-notes" value="${cart.notes}" placeholder="Ex.: sem cebola, troco para 50" data-live-input="hoje-note"></div>
      ${canDeliver(b) ? html`<div class="form-grid form-grid--2"><label class="check"><input type="checkbox" id="h-del" ${cart.delivery ? raw('checked') : ''} data-live="hoje-ctl"><span>Entrega com motoboy</span></label>
        ${cart.delivery && motoboys(b).length ? html`<div class="field"><label for="h-moto">Quem entregou</label><select class="select" id="h-moto" data-live="hoje-ctl"><option value="">Não informado</option>${motoboys(b).map((p) => html`<option value="${p.id}" ${p.id === cart.motoboyId ? raw('selected') : ''}>${p.name ?? p.role}</option>`)}</select></div>` : ''}</div>` : ''}
      ${cart.delivery && canDeliver(b) ? html`<div class="field"><label for="h-dfee">Valor da entrega (R$)</label><input class="input" id="h-dfee" inputmode="decimal" value="${cart.dfee === '' ? fmtC(opsOf(b).motoboyPerDeliveryCents) : cart.dfee}" placeholder="0,00" data-live="hoje-ctl"><span class="field__hint">Pré-preenchido com o valor padrão. Mude se este pedido tiver outro valor.</span></div>` : ''}
      <div class="form-grid form-grid--2"><div class="field"><label for="h-disc">Desconto (opcional)</label><div class="input-affix"><span>R$</span><input class="input" id="h-disc" inputmode="decimal" value="${cart.discount}" placeholder="0,00" data-live="hoje-ctl"></div></div>
        <label class="check"><input type="checkbox" id="h-pend" ${cart.pending ? raw('checked') : ''} data-live="hoje-ctl"><span>Ainda não recebi (a receber)</span></label></div></div>
    ${items.length && ch ? html`<div class="preview mt-3"><div class="list"><div class="list__row total"><span>Total do pedido</span>${money(gross - disc)}</div>
      <div class="list__row"><span>(−) Taxas do canal</span>${money(-fees)}</div><div class="list__row"><span>(−) Custo dos produtos</span>${money(-cogs)}</div>${moto ? html`<div class="list__row"><span>(−) Motoboy</span>${money(-moto)}</div>` : ''}
      <div class="list__row"><span>Resultado estimado</span><strong>${formatBRL(result)}</strong></div></div>
      ${!fs.configured ? html`<span class="field__hint">${icon('alert', { size: 14 })} Este canal não tem taxas configuradas: a taxa entra como zero.</span>` : ''}${unknown ? html`<span class="field__hint">${icon('alert', { size: 14 })} Algum produto está sem custo: o resultado é estimado.</span>` : ''}</div>` : ''}
    ${dRaw === null ? html`<div class="field__error" role="alert">Digite o desconto em reais, como 5,00.</div>` : ''}
    <div class="row mt-3"><button type="button" class="btn btn--primary btn--lg" data-action="hoje-submit" ${items.length ? '' : raw('disabled')}>${icon('check', { size: 20 })}Registrar pedido${items.length ? ` · ${formatBRL(gross - disc)}` : ''}</button>${items.length ? html`<button type="button" class="btn btn--ghost" data-action="hoje-clear">Limpar</button>` : ''}</div>`;
}
const norm = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const tileOf = (p) => { const q = cart.qty[p.id] ?? 0; return html`<button type="button" class="tile ${q ? 'tile--on' : ''}" data-action="hoje-add" data-id="${p.id}">${p.image ? html`<img class="tile__img" src="${p.image}" alt="">` : ''}<strong>${p.name}</strong><span>${formatBRL(p.priceCents)}</span>${q ? html`<span class="tile__qty" aria-label="${q} no pedido">${q}</span>` : ''}</button>`; };
function tilesHtml(b) {
  const all = state.db.products.filter((p) => p.businessId === b.id && p.status === 'active');
  if (!all.length) return emptyState({ ico: 'box', title: 'Esta loja ainda não tem produtos', text: 'Cadastre os produtos da loja (com a ficha técnica, para ter o custo) e eles aparecem aqui para você vender com um toque.', action: html`<a class="btn btn--primary" href="#/produtos">Cadastrar produtos</a>` });
  const q = norm(cart.search); const ps = q ? all.filter((p) => norm(p.name).includes(q) || norm(p.category).includes(q)) : all;
  if (!ps.length) return html`<p class="muted mt-3">Nenhum produto encontrado para “${cart.search}”.</p>`;
  const cats = [...new Set(ps.map((p) => p.category || 'Outros'))].sort((a, c) => a.localeCompare(c, 'pt-BR'));
  return html`${cats.map((c) => html`<h3 class="tile-cat">${c}</h3><div class="tile-grid">${ps.filter((p) => (p.category || 'Outros') === c).map(tileOf)}</div>`)}`;
}
const ageOf = (iso) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const COLS = [['fazer', 'A fazer'], ['pronto', 'Prontos'], ['aguardando', 'Aguardando entrega'], ['em_entrega', 'Em entrega']];
const openOrders = (b) => state.db.sales.filter((s) => s.businessId === b.id && !isCancelled(s) && COLS.some(([k]) => k === s.stage)).sort((a, c) => a.at.localeCompare(c.at));
function orderCard(s) {
  const ch = state.db.channels.find((c) => c.id === s.channelId); const b = activeBusiness(); const mb = motoboys(b);
  const act = { fazer: html`<button type="button" class="btn btn--primary btn--sm" data-action="ord-next" data-id="${s.id}" data-to="${s.delivery ? 'aguardando' : 'pronto'}">Marcar pronto</button>`,
    pronto: html`<button type="button" class="btn btn--primary btn--sm" data-action="ord-next" data-id="${s.id}" data-to="concluido">Entregue ao cliente</button>`,
    aguardando: html`${mb.length ? html`<select class="select select--sm" id="ord-m-${s.id}" aria-label="Motoboy do pedido ${s.number}"><option value="">Motoboy</option>${mb.map((p) => html`<option value="${p.id}" ${p.id === s.motoboyId ? raw('selected') : ''}>${p.name ?? p.role}</option>`)}</select>` : ''}<button type="button" class="btn btn--primary btn--sm" data-action="ord-next" data-id="${s.id}" data-to="em_entrega">Saiu para entrega</button>`,
    em_entrega: html`<button type="button" class="btn btn--primary btn--sm" data-action="ord-next" data-id="${s.id}" data-to="concluido">Entregue</button>` }[s.stage];
  return html`<article class="order"><header><strong>#${s.number}</strong><span class="sub">${ageOf(s.at)} · ${ch?.name ?? ''}</span>${badge(s.delivery ? 'Entrega' : 'Retirada', s.delivery ? 'info' : 'neutral')}</header>
    ${s.customer ? html`<div class="order__cust">${s.customer}</div>` : ''}<ul class="order__items">${s.items.map((i) => html`<li>${i.qty}× ${i.name}</li>`)}</ul>${s.notes ? html`<div class="order__obs">OBS: ${s.notes}</div>` : ''}
    <footer>${act}<button type="button" class="btn btn--ghost btn--sm" data-action="comanda-open" data-id="${s.id}">Comanda</button><button type="button" class="linklike" data-action="sale-detail" data-id="${s.id}">Detalhes</button></footer></article>`;
}
function boardHtml(b) {
  const all = openOrders(b);
  if (!all.length) return emptyState({ ico: 'cart', title: 'Nenhum pedido em andamento', text: 'Os pedidos que você registrar entram aqui como “A fazer” e passam por pronto, aguardando entrega e em entrega.' });
  return html`<div class="board">${COLS.map(([k, l]) => { const list = all.filter((s) => s.stage === k); return html`<section class="board__col" aria-label="${l}"><h3>${l} <span class="badge">${list.length}</span></h3>${list.length ? list.map(orderCard) : html`<p class="muted">Nada aqui.</p>`}</section>`; })}</div>`;
}
const barHtml = (b) => { const items = cartItems(b); const n = items.reduce((s, x) => s + x.qty, 0); const gross = items.reduce((s, { p, qty }) => s + p.priceCents * qty, 0); return n ? html`<span><strong>${n} ${n === 1 ? 'item' : 'itens'}</strong> · ${formatBRL(gross)}</span><button type="button" class="btn btn--primary" data-action="hoje-review">Revisar e registrar</button>` : ''; };

export function render() {
  if (scopeId() === null) return needBusiness('Pedidos');
  const b = activeBusiness(); const channels = ensureCart(b); const day = todayISO();
  const live = state.db.sales.filter((s) => s.businessId === b.id && dayOf(s.at) === day && !isCancelled(s)); const rev = live.reduce((s, x) => s + saleTotals(x).netRevenueCents, 0);
  if (!channels.length) return html`<div class="stack">${pageHead('Pedidos', b.name)}<div class="card">${emptyState({ ico: 'percent', title: 'Ative ao menos um canal de venda', text: 'Escolha onde você vende e informe as taxas em “Canais e taxas”.', action: html`<a class="btn btn--primary" href="#/canais">Ir para Canais e taxas</a>` })}</div></div>`;
  return html`<div class="stack">${pageHead('Pedidos', `${b.name} · ${formatDate(day)}`, html`<a class="btn btn--sm" href="#/resumo-dia">${icon('chart', { size: 18 })}Resumo do dia</a><a class="btn btn--sm" href="#/vendas">${icon('history', { size: 18 })}Histórico de vendas</a>`)}
    <div id="hoje-last">${lastHtml()}</div>
    <div class="grid grid--kpi kpi-compact">${kpi({ tone: 'navy', label: 'Vendido hoje', ico: 'wallet', value: formatBRL(rev), foot: 'Após descontos, sem as vendas canceladas' })}${kpi({ label: 'Pedidos', ico: 'cart', value: String(live.length), foot: live.length ? 'Registrados hoje' : 'Nenhum ainda' })}${kpi({ label: 'Ticket médio', ico: 'tag', value: formatBRL(live.length ? Math.round(rev / live.length) : 0), foot: 'Valor médio por pedido' })}</div>
    <div class="tabs" role="tablist"><button type="button" class="tab" role="tab" aria-selected="${cart.tab === 'novo'}" data-action="hoje-tab" data-tab="novo">Novo pedido</button><button type="button" class="tab" role="tab" aria-selected="${cart.tab === 'andamento'}" data-action="hoje-tab" data-tab="andamento">Acompanhar pedidos (${openOrders(b).length})</button></div>
    ${cart.tab === 'andamento' ? html`<div id="hoje-board">${boardHtml(b)}</div>` : html`<div class="today-grid"><section class="card"><div class="card__body"><h2 class="card__title">Produtos de ${b.name}</h2>
        <div class="field mt-3"><label class="visually-hidden" for="h-search">Buscar produto</label><div class="input-affix"><span>${icon('search', { size: 16 })}</span><input class="input" type="search" id="h-search" placeholder="Buscar produto" value="${cart.search}" data-live-input="hoje-search"></div></div>
        <div id="hoje-tiles">${tilesHtml(b)}</div></div></section>
      <section class="card today-cart" id="hoje-cart-card"><div class="card__body" id="hoje-cart">${cartHtml(b, channels)}</div></section></div>`}
    <div class="cartbar no-print" id="hoje-bar">${cart.tab === 'novo' ? barHtml(b) : ''}</div></div>`;
}
function lastHtml() {
  const s = cart.last && state.db.sales.find((x) => x.id === cart.last); if (!s) return '';
  return html`<div class="banner banner--ok" role="status">${icon('check', { size: 18 })}<div><strong>Pedido #${s.number} registrado</strong> · ${formatBRL(saleTotals(s).netRevenueCents)}${isCancelled(s) ? ' (cancelado)' : ''}. <button type="button" class="linklike" data-action="sale-detail" data-id="${s.id}">Ver, editar ou cancelar</button></div></div>`;
}

/* ---------- eventos ---------- */
const refreshCart = () => { const b = activeBusiness(); const ch = ensureCart(b); const c = document.getElementById('hoje-cart'); if (c) c.innerHTML = String(cartHtml(b, ch)); const t = document.getElementById('hoje-tiles'); if (t) t.innerHTML = String(tilesHtml(b)); const bar = document.getElementById('hoje-bar'); if (bar) bar.innerHTML = String(barHtml(b)); };
lives['hoje-search'] = (el) => { cart.search = el.value; const b = activeBusiness(); const t = document.getElementById('hoje-tiles'); if (t) t.innerHTML = String(tilesHtml(b)); };
actions['hoje-review'] = () => { const c = document.getElementById('hoje-cart-card'); c?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
actions['hoje-add'] = (el) => { cart.qty[el.dataset.id] = (cart.qty[el.dataset.id] ?? 0) + 1; refreshCart(); };
actions['hoje-sub'] = (el) => { cart.qty[el.dataset.id] = Math.max(0, (cart.qty[el.dataset.id] ?? 0) - 1); refreshCart(); };
lives['hoje-note'] = (el) => { if (el.id === 'h-cust') cart.customer = el.value; else cart.notes = el.value; };
actions['hoje-tab'] = (el) => { cart.tab = el.dataset.tab; window.dispatchEvent(new HashChangeEvent('hashchange')); };
actions['ord-next'] = (el) => { const m = document.getElementById(`ord-m-${el.dataset.id}`); setOrderStage(el.dataset.id, el.dataset.to, m ? { motoboyId: m.value } : {}); toast(`Pedido atualizado: ${STAGES[el.dataset.to]}.`); emit(); };
actions['hoje-clear'] = () => { cart.qty = {}; cart.discount = ''; refreshCart(); };
lives['hoje-ctl'] = (el) => {
  const b = activeBusiness(); const g = (id) => document.getElementById(id);
  const prevCh = cart.channelId; cart.channelId = g('h-ch')?.value ?? cart.channelId; cart.payment = g('h-pay')?.value ?? cart.payment;
  if (cart.channelId !== prevCh) cart.delivery = canDeliver(b) && state.db.channels.find((c) => c.id === cart.channelId)?.key !== 'retirada';
  else if (g('h-del')) cart.delivery = g('h-del').checked;
  cart.motoboyId = g('h-moto')?.value ?? cart.motoboyId; if (g('h-dfee')) cart.dfee = g('h-dfee').value.trim(); cart.discount = g('h-disc')?.value.trim() ?? cart.discount;
  if (el.id === 'h-pay') cart.pending = cart.payment === 'Pago no aplicativo'; else if (g('h-pend')) cart.pending = g('h-pend').checked;
  refreshCart();
};
actions['hoje-submit'] = () => {
  const b = activeBusiness(); const items = cartItems(b); if (!items.length) return;
  const gross = items.reduce((s, { p, qty }) => s + p.priceCents * qty, 0); const disc = cart.discount ? parseBRL(cart.discount) : 0;
  if (disc === null || disc > gross) { toast('Confira o desconto: ele não pode passar do total do pedido.', 'error'); return; }
  const day = todayISO();
  const sale = saveSale({ businessId: b.id, at: toISODateTime(new Date()), channelId: cart.channelId, paymentMethod: cart.payment, items: items.map(({ p, qty }) => ({ productId: p.id, qty, unitPriceCents: p.priceCents })), discountCents: disc, notes: cart.notes.trim(), customer: cart.customer.trim(), stage: 'fazer', delivery: cart.delivery && canDeliver(b), deliveryCostCents: feeOf(b), motoboyId: cart.motoboyId,
    receipt: cart.pending ? { status: 'pending', expectedOn: addDays(day, 1) } : { status: 'received', receivedOn: day } });
  cart.qty = {}; cart.discount = ''; cart.dfee = ''; cart.customer = ''; cart.notes = ''; cart.pending = cart.payment === 'Pago no aplicativo';
  cart.last = sale.id; toast(`Pedido #${sale.number} registrado nesta demonstração.`); emit(); window.scrollTo({ top: 0 }); openComanda(sale);
};
