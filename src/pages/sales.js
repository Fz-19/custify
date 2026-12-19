// Vendas: lista, registro, edição, cancelamento e histórico de auditoria.
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, sales as scopedSales, scopeId, getRange, channelName, bizName, auditFor, saveSale, cancelSale, markSaleReceived, emit, currentCost, opsOf } from '../store.js';
import { kpi, card, pageHead, badge, actions, forms, lives, field, moneyField, selectField, textareaField, checkField, banner, showErrors, formData, openDialog, closeDialog, dialogFoot, toast, emptyState, money, moneyTone, estimateNote } from '../ui/kit.js';
import { periodBar, periodLabel } from '../ui/common.js';
import { formatBRL, formatPct, parseBRL } from '../lib/money.js';
import { formatDateTime, formatDate, toISODateTime, dayOf, inRange, addDays, toISODate, isValidISODate } from '../lib/dates.js';
import { saleTotals, makeFeeSnapshot, summarize, isCancelled } from '../lib/finance.js';
import { PAYMENT_METHODS } from '../data/demo.js';
import { positiveInt } from '../lib/validate.js';

const view = { q: '', channel: '', status: '', page: 1 };
const PAGE = 20;

export const saleStatusBadge = (s) => isCancelled(s) ? badge('Cancelada', 'bad') : s.receipt.status === 'received' ? badge('Recebido', 'ok') : badge('A receber', 'wait');

function filtered() {
  const r = getRange(); const q = view.q.trim().toLowerCase();
  return scopedSales().filter((s) => inRange(dayOf(s.at), r)
    && (!view.channel || s.channelId === view.channel || state.db.channels.find((c) => c.id === s.channelId)?.key === view.channel)
    && (!view.status || (view.status === 'cancelled' ? isCancelled(s) : view.status === 'pending' ? !isCancelled(s) && s.receipt.status === 'pending' : !isCancelled(s) && s.receipt.status === 'received'))
    && (!q || String(s.number).includes(q.replace('#', '')) || s.items.some((i) => i.name.toLowerCase().includes(q))));
}
function tableHtml() {
  const rows = filtered(); const pages = Math.max(1, Math.ceil(rows.length / PAGE)); view.page = Math.min(view.page, pages);
  const slice = rows.slice((view.page - 1) * PAGE, view.page * PAGE); const all = scopeId() === null;
  if (!rows.length) return emptyState({ ico: 'cart', title: 'Nenhuma venda encontrada', text: 'Ajuste o período ou os filtros, ou registre uma nova venda.', action: html`<button class="btn btn--primary" data-action="new-sale">${icon('plus', { size: 18 })}Registrar venda</button>` });
  return html`<div class="table-wrap"><table class="table rtable"><caption class="visually-hidden">Histórico de vendas</caption><thead><tr><th>Pedido</th><th>Data</th>${all ? html`<th>Negócio</th>` : ''}<th>Itens</th><th>Canal</th><th>Pagamento</th><th class="num">Total</th><th>Situação</th></tr></thead><tbody>
    ${slice.map((s) => { const t = saleTotals(s); const first = s.items[0]?.name + (s.items.length > 1 ? ` +${s.items.length - 1}` : ''); return html`<tr class="is-click" tabindex="0" data-action="sale-detail" data-id="${s.id}" aria-label="Abrir venda ${s.number}">
      <td class="cell-main" data-label=""><strong>#${s.number}</strong></td><td data-label="Data">${formatDateTime(s.at)}</td>${all ? html`<td data-label="Negócio">${bizName(s.businessId)}</td>` : ''}<td data-label="Itens">${first}</td><td data-label="Canal">${channelName(s.channelId)}</td><td data-label="Pagamento">${s.paymentMethod}</td>
      <td class="num" data-label="Total">${isCancelled(s) ? html`<s class="faint">${formatBRL(s.items.reduce((a, i) => a + i.qty * i.unitPriceCents, 0) - (s.discountCents ?? 0))}</s>` : money(t.netRevenueCents)}</td><td data-label="Situação">${saleStatusBadge(s)}</td></tr>`; })}</tbody></table></div>
    <div class="pager"><span>${rows.length} ${rows.length === 1 ? 'venda' : 'vendas'} · página ${view.page} de ${pages}</span><div class="row"><button class="btn btn--sm" data-action="sales-page" data-d="-1" ${view.page <= 1 ? raw('disabled') : ''}>${icon('chevronLeft', { size: 16 })}Anterior</button><button class="btn btn--sm" data-action="sales-page" data-d="1" ${view.page >= pages ? raw('disabled') : ''}>Próxima${icon('chevronRight', { size: 16 })}</button></div></div>`;
}

export function render() {
  const range = getRange(); const s = summarize({ sales: state.db.sales, expenses: [], range, businessId: scopeId(), today: toISODate(new Date()) });
  const chans = [...new Map(scopedSales().map((x) => { const c = state.db.channels.find((k) => k.id === x.channelId); return [c.key, c.name]; })).entries()];
  return html`<div class="stack">
    ${pageHead('Histórico de vendas', 'Consulte, edite ou cancele vendas e veja o que realmente sobra em cada uma.', html`<button class="btn btn--primary" data-action="new-sale">${icon('plus', { size: 18 })}Registrar venda</button>`)}
    ${periodBar()}
    ${s.warnings.salesWithoutCost || s.warnings.salesWithoutFees ? estimateNote(`Algumas vendas têm custo ou taxa não informados (${s.warnings.salesWithoutCost} sem custo, ${s.warnings.salesWithoutFees} sem taxa). O resultado mostrado é estimado.`) : ''}
    <div class="grid grid--kpi">
      ${kpi({ tone: 'plain', ico: 'cart', label: 'Vendas no período', value: String(s.salesCount), hint: s.cancelledCount ? `${s.cancelledCount} cancelada(s) fora da conta` : 'Pedidos concluídos' })}
      ${kpi({ tone: 'plain', ico: 'tag', label: 'Ticket médio', value: formatBRL(s.avgTicketCents), hint: 'Após descontos' })}
      ${kpi({ tone: 'plain', ico: 'trend', label: 'Faturamento bruto', value: formatBRL(s.grossCents), hint: `Descontos: ${formatBRL(s.discountCents)}` })}
      ${kpi({ tone: 'navy', ico: 'calculator', label: 'Resultado das vendas', value: formatBRL(s.netRevenueCents - s.feesCents - s.cogsCents), hint: 'Após taxas e custo dos produtos' })}
    </div>
    <section class="card card--flush"><div class="toolbar"><div class="input-affix"><span>${icon('search', { size: 18 })}</span><input class="input" type="search" placeholder="Buscar por nº do pedido ou produto" aria-label="Buscar vendas" value="${view.q}" data-live-input="sales-search"></div>
      <select class="select" aria-label="Filtrar por canal" data-action-change="sales-filter" data-key="channel"><option value="">Todos os canais</option>${chans.map(([k, n]) => html`<option value="${k}" ${view.channel === k ? raw('selected') : ''}>${n}</option>`)}</select>
      <select class="select" aria-label="Filtrar por situação" data-action-change="sales-filter" data-key="status">${[['', 'Todas as situações'], ['received', 'Recebidas'], ['pending', 'A receber'], ['cancelled', 'Canceladas']].map(([v, l]) => html`<option value="${v}" ${view.status === v ? raw('selected') : ''}>${l}</option>`)}</select><span class="muted">${periodLabel()}</span></div>
      <div id="sales-table">${tableHtml()}</div></section></div>`;
}
const refreshTable = () => { const el = document.getElementById('sales-table'); if (el) el.innerHTML = String(tableHtml()); };
lives['sales-search'] = (el) => { view.q = el.value; view.page = 1; refreshTable(); };
actions['sales-filter'] = (el) => { view[el.dataset.key] = el.value; view.page = 1; refreshTable(); };
actions['sales-page'] = (el) => { view.page += Number(el.dataset.d); refreshTable(); };

/* ---------- detalhe ---------- */
actions['sale-detail'] = (el) => openSaleDetail(el.dataset.id);
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('tr[data-action="sale-detail"]')) { e.preventDefault(); openSaleDetail(e.target.dataset.id); } });

function openSaleDetail(id) {
  const s = state.db.sales.find((x) => x.id === id); if (!s) return; const t = saleTotals(s); const fs = s.feesSnapshot; const a = fs.amounts;
  const hist = auditFor('sale', id);
  const body = html`<div class="stack">
    <div class="row">${saleStatusBadge(s)}<span class="muted">${formatDateTime(s.at)} · ${bizName(s.businessId)}</span></div>
    ${isCancelled(s) ? banner('error', html`<strong>Venda cancelada.</strong> ${s.cancelReason ?? ''} Ela não conta como receita.`, 'alert') : ''}
    <div><h3 class="card__title">Itens</h3><div class="list">${s.items.map((i) => html`<div class="list__row"><span>${i.qty}× ${i.name}<span class="sub">${formatBRL(i.unitPriceCents)} cada · custo gravado ${i.unitCostCentsSnapshot === null ? 'não informado' : formatBRL(i.unitCostCentsSnapshot)}</span></span>${money(i.qty * i.unitPriceCents)}</div>`)}</div></div>
    <div><h3 class="card__title">Como o resultado foi calculado</h3><div class="list">
      <div class="list__row"><span>Total dos itens</span>${money(t.grossCents)}</div><div class="list__row"><span>(−) Desconto</span>${money(-t.discountCents)}</div>
      <div class="list__row"><span>(−) Taxas gravadas<span class="sub">${fs.configured ? `Comissão ${formatPct(fs.commissionBp)} (${fs.commissionBase === 'gross' ? 'sobre o bruto' : 'após desconto'}) = ${formatBRL(a.commission)} · pagamento ${formatPct(fs.paymentBp)} = ${formatBRL(a.payment)} · fixo ${formatBRL(a.fixed)} · promoções ${formatBRL(a.promo)}` : 'Canal sem taxas configuradas na hora da venda: taxa considerada zero (estimado).'}</span></span>${money(-t.feesCents)}</div>
      <div class="list__row"><span>(−) Custo dos produtos<span class="sub">${t.cogsIncomplete ? 'Há item sem custo informado (estimado).' : 'Custo gravado na hora da venda.'}</span></span>${money(-t.cogsCents)}</div>
      ${t.deliveryCents ? html`<div class="list__row"><span>(−) Motoboy<span class="sub">${motoName(s)}Valor por entrega gravado na venda.</span></span>${money(-t.deliveryCents)}</div>` : ''}
      <div class="list__row total"><span>Resultado da venda</span>${moneyTone(t.profitCents)}</div></div>
      <p class="field__hint mt-3">Taxas e custos ficam gravados na venda. Se você alterar a taxa do canal ou o preço de um ingrediente depois, esta venda não muda.</p></div>
    <div><h3 class="card__title">Recebimento</h3><p>${s.paymentMethod} · ${s.receipt.status === 'received' ? `Recebido em ${formatDate(s.receipt.receivedOn)}` : `A receber${s.receipt.expectedOn ? ` (previsto ${formatDate(s.receipt.expectedOn)})` : ''}`} · Líquido: <strong>${formatBRL(t.netReceivableCents)}</strong></p></div>
    ${s.notes ? html`<div><h3 class="card__title">Observações</h3><p>${s.notes}</p></div>` : ''}
    <div><h3 class="card__title">Histórico de alterações</h3><div class="timeline mt-3">${hist.map((h) => html`<div class="timeline__item ${h.action === 'cancelada' ? 'is-cancel' : ''}"><span class="timeline__dot"></span><div><strong>${h.summary}</strong><div class="when">${formatDateTime(h.at)} · ${h.user}</div>${h.changes?.length ? html`<div class="diff">${h.changes.map((c) => html`<div>${c.field}: <s>${c.from}</s> → <strong>${c.to}</strong></div>`)}</div>` : ''}</div></div>`)}</div></div></div>`;
  const foot = isCancelled(s) ? html`<button class="btn" data-action="close-dialog">Fechar</button>` : html`${s.receipt.status === 'pending' ? html`<button class="btn" data-action="sale-received" data-id="${id}">${icon('check', { size: 18 })}Marcar como recebida</button>` : ''}<button class="btn" data-action="sale-edit" data-id="${id}">${icon('edit', { size: 18 })}Editar</button><button class="btn btn--danger" data-action="sale-cancel" data-id="${id}">Cancelar venda</button>`;
  openDialog({ title: `Venda #${s.number}`, subtitle: 'Detalhes e histórico', body, footer: foot, size: 'side', labelId: 'sale-title' });
}
actions['sale-received'] = (el) => { markSaleReceived(el.dataset.id); closeDialog(el); toast('Recebimento confirmado.'); emit(); };
actions['sale-edit'] = (el) => { const id = el.dataset.id; closeDialog(el); openSaleDialog(id); };
actions['sale-cancel'] = (el) => {
  const id = el.dataset.id; const s = state.db.sales.find((x) => x.id === id); closeDialog(el);
  openDialog({ title: `Cancelar venda #${s.number}?`, subtitle: 'A venda deixa de contar como receita e o estoque consumido é devolvido. O registro e o histórico são mantidos.', formName: 'sale-cancel', body: html`<input type="hidden" name="id" value="${id}">${selectField({ name: 'reason', label: 'Motivo do cancelamento', required: true, placeholder: 'Escolha um motivo', options: ['Cliente desistiu do pedido', 'Pedido duplicado', 'Erro de digitação', 'Endereço fora da área de entrega', 'Falta de ingrediente', 'Outro'].map((x) => [x, x]) })}${textareaField({ name: 'detail', label: 'Detalhes (opcional)' })}`, footer: dialogFoot('Cancelar venda', { danger: true }) });
};
forms['sale-cancel'] = (f) => { const d = formData(f); if (!showErrors(f, d.reason ? {} : { reason: 'Escolha o motivo do cancelamento.' })) return; cancelSale(d.id, d.detail ? `${d.reason} — ${d.detail}` : d.reason); closeDialog(f); toast('Venda cancelada. O histórico foi mantido.'); };

/* ---------- formulário de venda ---------- */
let editing = null;
const blankItem = () => ({ productId: '', qty: '1', price: '' });
function bizChannels(biz) { return state.db.channels.filter((c) => c.businessId === biz && c.active); }
function bizProducts(biz) { return state.db.products.filter((p) => p.businessId === biz && p.status === 'active'); }

const motoboysOf = (businessId) => opsOf(state.db.businesses.find((b) => b.id === businessId)).staff.filter((p) => p.kind === 'motoboy');
const canDeliver = (businessId) => motoboyOf(businessId) > 0 || motoboysOf(businessId).length > 0;
const motoName = (s) => { const p = opsOf(state.db.businesses.find((b) => b.id === s.businessId)).staff.find((x) => x.id === s.motoboyId); return p ? `${p.name ?? p.role} · ` : ''; };
const motoboyOf = (businessId) => opsOf(state.db.businesses.find((b) => b.id === businessId)).motoboyPerDeliveryCents;
/** Ao editar uma venda que já teve motoboy, mostra o valor gravado nela (e não o atual). */
const deliveryKept = (v) => (editing && !v.recalc && editing.delivery ? editing.deliveryCostCents ?? 0 : null);
function saleFormBody(v) {
  const prods = bizProducts(v.businessId); const chs = bizChannels(v.businessId);
  const multi = scopeId() === null && !editing;
  return html`${editing ? banner('info', html`Você está editando a venda <strong>#${editing.number}</strong>. A alteração fica registrada no histórico.`) : ''}
    <div class="form"><div class="banner banner--error" data-error-general hidden></div>
    <div class="form-grid form-grid--2">
      ${multi ? selectField({ name: 'businessId', label: 'Estabelecimento', required: true, value: v.businessId, options: state.db.businesses.map((b) => [b.id, b.name]), attrs: 'data-live="sale-biz"' }) : html`<input type="hidden" name="businessId" value="${v.businessId}">`}
      ${field({ name: 'at', label: 'Data e hora', type: 'datetime-local', required: true, value: v.at })}
      ${selectField({ name: 'channelId', label: 'Canal de venda', required: true, value: v.channelId, placeholder: 'Escolha o canal', options: chs.map((c) => [c.id, c.name + (c.fees.configured ? '' : ' (taxas não configuradas)')]), attrs: 'data-live="sale-calc"' })}
      ${selectField({ name: 'paymentMethod', label: 'Forma de pagamento', required: true, value: v.paymentMethod, options: PAYMENT_METHODS.map((m) => [m, m]) })}</div>
    <fieldset class="fieldset"><legend>Itens do pedido</legend><div class="lines" id="sale-lines">${v.items.map((it, i) => html`<div class="line-item">
      ${selectField({ name: `product_${i}`, label: 'Produto', required: true, value: it.productId, placeholder: 'Escolha o produto', options: prods.map((p) => [p.id, `${p.name} — ${formatBRL(p.priceCents)}`]), attrs: `data-live="sale-product" data-i="${i}"` })}
      ${field({ name: `qty_${i}`, label: 'Qtd.', type: 'number', min: 1, step: 1, inputmode: 'numeric', value: it.qty, attrs: 'data-live="sale-calc"' })}
      ${moneyField({ name: `price_${i}`, label: 'Preço unit.', value: it.price, attrs: 'data-live="sale-calc"' })}
      ${v.items.length > 1 ? html`<button type="button" class="icon-btn rm" data-action="sale-rm-line" data-i="${i}" aria-label="Remover item ${i + 1}">${icon('trash')}</button>` : ''}</div>`)}</div>
      <div class="mt-3"><button type="button" class="btn btn--sm" data-action="sale-add-line">${icon('plus', { size: 16 })}Adicionar item</button></div><div class="field__error mt-3" data-error-for="items" hidden></div></fieldset>
    <div class="form-grid form-grid--2">${moneyField({ name: 'discount', label: 'Desconto (opcional)', value: v.discount, hint: 'Valor total do desconto em reais.', attrs: 'data-live="sale-calc"' })}
      ${selectField({ name: 'receiptStatus', label: 'Recebimento', required: true, value: v.receiptStatus, options: [['received', 'Já recebido'], ['pending', 'A receber']], attrs: 'data-live="sale-calc"' })}
      ${v.receiptStatus === 'pending' ? field({ name: 'expectedOn', label: 'Previsão de recebimento', type: 'date', value: v.expectedOn }) : ''}</div>
    ${canDeliver(v.businessId) ? html`<div class="form-grid form-grid--2">${checkField({ name: 'delivery', label: html`Entrega com motoboy (${formatBRL(deliveryKept(v) ?? motoboyOf(v.businessId))})`, checked: v.delivery, hint: 'Desmarque se o cliente retirou no balcão ou se a plataforma fez a entrega.' })}${motoboysOf(v.businessId).length ? selectField({ name: 'motoboyId', label: 'Quem fez a entrega', value: v.motoboyId, placeholder: 'Não informado', options: motoboysOf(v.businessId).map((p) => [p.id, p.name ?? p.role]), hint: 'Aparece no comprovante do motoboy.' }) : ''}</div>` : ''}
    ${textareaField({ name: 'notes', label: 'Observações (opcional)', value: v.notes })}
    ${editing ? html`${checkField({ name: 'recalc', label: 'Recalcular taxas e custos com os valores de hoje', checked: v.recalc, hint: 'Desmarcado (recomendado): mantém as taxas e custos gravados quando a venda foi feita.' })}` : ''}
    <div class="preview" id="sale-preview" aria-live="polite">${salePreview(v)}</div></div>`;
}
function salePreview(v) {
  const ch = state.db.channels.find((c) => c.id === v.channelId); const items = v.items.filter((i) => i.productId);
  if (!ch || !items.length) return html`<span class="muted">Escolha o canal e ao menos um produto para ver a prévia do resultado.</span>`;
  const gross = items.reduce((s, i) => s + (Number(i.qty) || 0) * (parseBRL(i.price) ?? 0), 0); const disc = Math.min(parseBRL(v.discount || '0') ?? 0, gross);
  const keep = editing && !v.recalc && editing.channelId === v.channelId; const rates = keep ? editing.feesSnapshot : ch.fees;
  const fs = makeFeeSnapshot({ grossCents: gross, discountCents: disc, fees: rates });
  let cogs = 0, unknown = false; for (const i of items) { const p = state.db.products.find((x) => x.id === i.productId); const old = keep ? editing.items.find((o) => o.productId === i.productId) : null; const c = old ? old.unitCostCentsSnapshot : currentCost(p).costCents; if (c === null) unknown = true; else cogs += c * (Number(i.qty) || 0); }
  const moto = v.delivery && canDeliver(v.businessId) && motoboyOf(v.businessId) > 0 ? (deliveryKept(v) ?? motoboyOf(v.businessId)) : 0;
  const profit = gross - disc - fs.amounts.total - cogs - moto;
  return html`<strong>Prévia do resultado desta venda</strong><div class="list"><div class="list__row"><span>Total após desconto</span>${money(gross - disc)}</div><div class="list__row"><span>(−) Taxas do canal ${keep ? '(gravadas na venda)' : '(configuração atual)'}</span>${money(-fs.amounts.total)}</div><div class="list__row"><span>(−) Custo dos produtos</span>${money(-cogs)}</div>${moto ? html`<div class="list__row"><span>(−) Motoboy</span>${money(-moto)}</div>` : ''}<div class="list__row total"><span>Resultado estimado</span>${moneyTone(profit)}</div></div>
    ${!fs.configured ? html`<span class="field__hint">${icon('alert', { size: 14 })} Este canal ainda não tem taxas configuradas: a taxa entra como zero.</span>` : ''}${unknown ? html`<span class="field__hint">${icon('alert', { size: 14 })} Algum produto está sem custo informado: o lucro é estimado.</span>` : ''}
    <span class="field__hint">As taxas e o custo serão gravados nesta venda e não mudam se os cadastros forem alterados depois.</span>`;
}
function readVals(form) {
  const g = (n) => form.elements[n]?.value ?? ''; const items = []; let i = 0;
  while (form.elements[`product_${i}`]) { items.push({ productId: g(`product_${i}`), qty: g(`qty_${i}`), price: g(`price_${i}`) }); i++; }
  return { businessId: g('businessId'), at: g('at'), channelId: g('channelId'), paymentMethod: g('paymentMethod'), items, discount: g('discount'), receiptStatus: g('receiptStatus'), expectedOn: g('expectedOn'), notes: g('notes'), recalc: !!form.elements.recalc?.checked, delivery: !!form.elements.delivery?.checked, motoboyId: form.elements.motoboyId?.value ?? '' };
}
const redraw = (form, v) => { const body = form.querySelector('.dialog__body'); body.innerHTML = String(saleFormBody(v)); };
const fmtPrice = (c) => (c / 100).toFixed(2).replace('.', ',');

export function openSaleDialog(id = null) {
  editing = id ? state.db.sales.find((s) => s.id === id) : null;
  let biz = editing?.businessId ?? scopeId() ?? state.db.businesses[0].id;
  const v = editing ? { businessId: biz, at: editing.at, channelId: editing.channelId, paymentMethod: editing.paymentMethod, items: editing.items.map((i) => ({ productId: i.productId, qty: String(i.qty), price: fmtPrice(i.unitPriceCents) })), discount: editing.discountCents ? fmtPrice(editing.discountCents) : '', receiptStatus: editing.receipt.status, expectedOn: editing.receipt.expectedOn ?? toISODate(new Date()), notes: editing.notes, recalc: false, delivery: !!editing.delivery, motoboyId: editing.motoboyId ?? '' }
    : { businessId: biz, at: toISODateTime(new Date()), channelId: '', paymentMethod: 'Pix', items: [blankItem()], discount: '', receiptStatus: 'received', expectedOn: addDays(toISODate(new Date()), 1), notes: '', recalc: false, delivery: true, motoboyId: '' };
  const dlg = openDialog({ title: editing ? `Editar venda #${editing.number}` : 'Registrar venda', subtitle: 'Informe o pedido. O sistema grava as taxas e custos de hoje nesta venda.', size: 'wide', formName: 'sale', body: saleFormBody(v), footer: dialogFoot(editing ? 'Salvar alterações' : 'Registrar venda'), labelId: 'sale-form-title' });
  return dlg;
}
const withForm = (el, fn) => { const f = el.closest('form'); const v = readVals(f); fn(v); redraw(f, v); };
actions['sale-add-line'] = (el) => withForm(el, (v) => v.items.push(blankItem()));
actions['sale-rm-line'] = (el) => withForm(el, (v) => v.items.splice(Number(el.dataset.i), 1));
lives['sale-biz'] = (el) => { const f = el.closest('form'); const v = readVals(f); v.channelId = ''; v.items = [blankItem()]; redraw(f, v); };
lives['sale-product'] = (el) => { const f = el.closest('form'); const i = el.dataset.i; const p = state.db.products.find((x) => x.id === el.value); if (p && f.elements[`price_${i}`]) f.elements[`price_${i}`].value = fmtPrice(p.priceCents); lives['sale-calc'](el); };
lives['sale-calc'] = (el) => { const f = el.closest('form'); if (el.name === 'channelId' && f.elements.delivery) f.elements.delivery.checked = state.db.channels.find((c) => c.id === el.value)?.key !== 'retirada'; const v = readVals(f); const box = f.querySelector('#sale-preview'); if (v.receiptStatus === 'pending' !== !!f.elements.expectedOn) { redraw(f, v); return; } if (box) box.innerHTML = String(salePreview(v)); };

forms.sale = (f) => {
  const v = readVals(f); const errors = {}; const biz = v.businessId; const chs = bizChannels(biz);
  if (!isValidISODate(v.at.slice(0, 10)) || v.at.length < 16) errors.at = 'Informe a data e a hora da venda.';
  if (!chs.some((c) => c.id === v.channelId)) errors.channelId = 'Escolha o canal de venda.';
  const items = []; let itemsErr = '';
  v.items.forEach((it, i) => {
    const pErr = it.productId ? '' : 'Escolha o produto.'; const qErr = positiveInt(it.qty); const pr = parseBRL(it.price);
    if (pErr) errors[`product_${i}`] = pErr; if (qErr) errors[`qty_${i}`] = qErr; if (pr === null || pr <= 0) errors[`price_${i}`] = 'Informe o preço.';
    if (!pErr && !qErr && pr > 0) items.push({ productId: it.productId, qty: Number(it.qty), unitPriceCents: pr });
  });
  if (!items.length && !Object.keys(errors).some((k) => /_\d/.test(k))) itemsErr = 'Adicione ao menos um item.';
  if (itemsErr) errors.items = itemsErr;
  const gross = items.reduce((s, i) => s + i.qty * i.unitPriceCents, 0); const disc = v.discount ? parseBRL(v.discount) : 0;
  if (disc === null) errors.discount = 'Digite um valor em reais, como 5,00.'; else if (disc > gross && gross > 0) errors.discount = 'O desconto não pode ser maior que o total dos itens.';
  if (v.receiptStatus === 'pending' && !isValidISODate(v.expectedOn)) errors.expectedOn = 'Informe a previsão de recebimento.';
  if (!showErrors(f, errors)) return;
  saveSale({ businessId: biz, at: v.at, channelId: v.channelId, paymentMethod: v.paymentMethod, items, discountCents: disc, notes: v.notes, delivery: v.delivery && canDeliver(biz), motoboyId: v.motoboyId, receipt: v.receiptStatus === 'received' ? { status: 'received', receivedOn: v.at.slice(0, 10) } : { status: 'pending', expectedOn: v.expectedOn } }, { id: editing?.id ?? null, recalc: v.recalc });
  closeDialog(f); toast(editing ? 'Venda atualizada. A alteração foi registrada no histórico.' : 'Venda registrada nesta demonstração.'); emit();
};
