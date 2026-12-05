// Estoque: posição atual, alertas de reposição e movimentações (entrada, saída, perda e ajuste).
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, scopeId, ingredients as scopedIngs, stockMoves, ingredientBalance, addStockMovement, saveIngredient, emit, ingById } from '../store.js';
import { kpi, card, pageHead, badge, actions, forms, lives, field, moneyField, selectField, tabs, banner, showErrors, formData, openDialog, closeDialog, dialogFoot, toast, emptyState, money } from '../ui/kit.js';
import { needBusiness } from '../ui/common.js';
import { formatBRL, parseBRL } from '../lib/money.js';
import { stockStatus } from '../lib/finance.js';
import { unitLabel, compatibleUnits, convert } from '../lib/units.js';
import { formatDate, toISODate } from '../lib/dates.js';
import { positiveNumber } from '../lib/validate.js';

let tab = 'pos'; let typeFilter = '';
const qty = (n, u) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${unitLabel(u)}`;
const TYPES = { entrada: 'Entrada', saida: 'Saída', perda: 'Perda', ajuste: 'Ajuste', consumo: 'Baixa por venda', estorno: 'Estorno de venda' };
const STATUS = { ok: () => badge('Normal', 'ok'), low: () => badge('Baixo', 'wait'), zero: () => badge('Zerado', 'bad') };

export function render() {
  if (scopeId() === null) return html`<div class="stack">${pageHead('Estoque', 'Acompanhe insumos, quantidades e pontos de reposição.')}${needBusiness('O estoque')}</div>`;
  const ings = scopedIngs().map((i) => ({ i, bal: ingredientBalance(i) })).map((x) => ({ ...x, st: stockStatus(x.bal, x.i.minQty) }));
  const low = ings.filter((x) => x.st !== 'ok'); const value = ings.reduce((s, x) => s + Math.max(0, x.bal) * x.i.priceCents, 0);
  const moves = stockMoves().filter((m) => !typeFilter || m.type === typeFilter).slice(0, 60); const byId = ingById();
  const pos = html`<div class="table-wrap"><table class="table rtable"><caption class="visually-hidden">Posição atual do estoque</caption><thead><tr><th>Insumo</th><th class="num">Em estoque</th><th class="num">Mínimo</th><th>Situação</th><th class="num">Valor (estimado)</th><th><span class="visually-hidden">Ações</span></th></tr></thead><tbody>
    ${ings.map(({ i, bal, st }) => html`<tr><td class="cell-main" data-label=""><strong>${i.name}</strong></td><td class="num" data-label="Em estoque">${qty(bal, i.unit)}</td><td class="num" data-label="Mínimo">${qty(i.minQty, i.unit)}</td><td data-label="Situação">${STATUS[st]()}</td><td class="num" data-label="Valor">${money(Math.round(Math.max(0, bal) * i.priceCents))}</td><td data-label=""><button class="btn btn--sm" data-action="min-open" data-id="${i.id}">Definir mínimo</button></td></tr>`)}</tbody></table></div>`;
  const mv = html`<div class="toolbar"><select class="select" aria-label="Filtrar por tipo" data-action-change="mv-type"><option value="">Todos os tipos</option>${Object.entries(TYPES).map(([k, l]) => html`<option value="${k}" ${typeFilter === k ? raw('selected') : ''}>${l}</option>`)}</select><span class="muted">Mostrando as 60 mais recentes</span></div>
    <div class="table-wrap"><table class="table rtable"><caption class="visually-hidden">Movimentações de estoque</caption><thead><tr><th>Data</th><th>Insumo</th><th>Tipo</th><th class="num">Quantidade</th><th>Observação</th></tr></thead><tbody>
    ${moves.map((m) => html`<tr><td class="cell-main" data-label="">${formatDate(m.on)}</td><td data-label="Insumo"><strong>${byId[m.ingredientId]?.name}</strong></td><td data-label="Tipo">${badge(TYPES[m.type], m.type === 'perda' ? 'bad' : m.type === 'entrada' ? 'ok' : '', true)}</td><td class="num" data-label="Quantidade">${m.type === 'ajuste' && m.qty > 0 ? '+' : ''}${qty(m.qty, m.unit)}</td><td data-label="Observação">${m.note ?? ''}</td></tr>`)}</tbody></table></div>`;
  return html`<div class="stack">${pageHead('Estoque', 'Acompanhe insumos, quantidades e pontos de reposição.', html`<button class="btn btn--primary" data-action="new-move">${icon('plus', { size: 18 })}Registrar movimento</button>`)}
    ${low.length ? banner('estimate', html`<strong>Reposição necessária:</strong> ${low.map((x) => x.i.name).join(', ')}.`, 'alert') : ''}
    ${banner('info', html`<strong>Como o estoque conta:</strong> a baixa dos ingredientes acontece sozinha quando você registra uma venda, usando a ficha técnica. <em>Não lance saída manual para o mesmo consumo</em> (contaria duas vezes). Compras aumentam o estoque, mas só viram custo quando o produto é vendido.`)}
    <div class="grid grid--kpi">${kpi({ tone: 'plain', ico: 'layers', label: 'Itens controlados', value: String(ings.length), hint: 'Insumos e embalagens' })}${kpi({ tone: low.length ? 'alert' : 'plain', ico: 'alert', label: 'Estoque baixo', value: `${low.length} ${low.length === 1 ? 'item' : 'itens'}`, hint: 'Abaixo do mínimo definido' })}${kpi({ tone: 'plain', ico: 'wallet', label: 'Valor em estoque', value: formatBRL(Math.round(value)), hint: 'Estimado pelo preço atual de compra' })}${kpi({ tone: 'plain', ico: 'history', label: 'Última movimentação', value: stockMoves()[0] ? formatDate(stockMoves()[0].on) : '—' })}</div>
    <section class="card card--flush"><div class="toolbar">${tabs([['pos', 'Posição atual'], ['mov', 'Movimentações']], tab, 'inv-tab')}</div>${tab === 'pos' ? pos : mv}</section></div>`;
}
actions['inv-tab'] = (el) => { tab = el.dataset.tab; emit(); };
actions['mv-type'] = (el) => { typeFilter = el.value; emit(); };
actions['new-move'] = () => openMove();
actions['min-open'] = (el) => { const i = state.db.ingredients.find((x) => x.id === el.dataset.id); openDialog({ title: `Estoque mínimo — ${i.name}`, subtitle: 'Abaixo desta quantidade o item aparece como “baixo”.', formName: 'min', body: html`<input type="hidden" name="id" value="${i.id}">${field({ name: 'min', label: `Quantidade mínima (${unitLabel(i.unit)})`, value: String(i.minQty).replace('.', ','), inputmode: 'decimal', required: true })}`, footer: dialogFoot('Salvar'), labelId: 'min-title' }); };
forms.min = (f) => { const d = formData(f); const err = positiveNumber(d.min, { allowZero: true }); if (!showErrors(f, err ? { min: err } : {})) return; state.db.ingredients.find((x) => x.id === d.id).minQty = Number(d.min.replace(',', '.')); closeDialog(f); toast('Estoque mínimo salvo.'); emit(); };

function moveBody(v) {
  const ings = scopedIngs(); const ing = ings.find((i) => i.id === v.ingredientId); const units = ing ? compatibleUnits(ing.unit) : [];
  return html`<div class="form"><div class="banner banner--error" data-error-general hidden></div><div class="form-grid form-grid--2">
    ${selectField({ name: 'ingredientId', label: 'Insumo', required: true, value: v.ingredientId, placeholder: 'Escolha o insumo', options: ings.map((i) => [i.id, i.name]), attrs: 'data-live="mv-redraw"' })}
    ${selectField({ name: 'type', label: 'Tipo de movimento', required: true, value: v.type, options: [['entrada', 'Entrada (compra ou reposição)'], ['saida', 'Saída manual (uso fora das vendas)'], ['perda', 'Perda (vencimento, queda, sobra)'], ['ajuste', 'Ajuste de contagem']], attrs: 'data-live="mv-redraw"' })}
    ${field({ name: 'qty', label: v.type === 'ajuste' ? 'Quantidade contada agora' : 'Quantidade', required: true, value: v.qty, inputmode: 'decimal', hint: v.type === 'ajuste' ? 'Informe quanto existe de fato. O sistema calcula a diferença.' : '' })}
    ${selectField({ name: 'unit', label: 'Unidade', value: v.unit || ing?.unit || 'kg', options: (units.length ? units : ['kg']).map((u) => [u, unitLabel(u)]) })}
    ${field({ name: 'on', label: 'Data', type: 'date', value: v.on, required: true })}
    ${field({ name: 'note', label: 'Observação', value: v.note, placeholder: 'Ex.: nota fiscal 1234' })}</div>
    ${v.type === 'entrada' ? html`<fieldset class="fieldset"><legend>Valor da compra (opcional)</legend>${moneyField({ name: 'total', label: 'Total pago por esta compra', value: v.total, hint: 'Usado para atualizar o preço de compra do ingrediente.' })}<label class="check mt-3"><input type="checkbox" name="updatePrice" ${v.updatePrice ? raw('checked') : ''}><span>Atualizar o preço do ingrediente com esta compra<br><span class="field__hint">Atualiza o custo atual das fichas técnicas; vendas antigas não mudam.</span></span></label></fieldset>` : ''}</div>`;
}
const readMove = (f) => { const g = (n) => f.elements[n]?.value ?? ''; return { ingredientId: g('ingredientId'), type: g('type') || 'entrada', qty: g('qty'), unit: g('unit'), on: g('on'), note: g('note'), total: g('total'), updatePrice: !!f.elements.updatePrice?.checked }; };
function openMove() { const v = { ingredientId: '', type: 'entrada', qty: '', unit: '', on: toISODate(new Date()), note: '', total: '', updatePrice: false }; openDialog({ title: 'Registrar movimento de estoque', subtitle: 'Entradas, saídas manuais, perdas e ajustes de contagem.', formName: 'move', size: 'wide', body: moveBody(v), footer: dialogFoot('Registrar'), labelId: 'mv-title' }); }
lives['mv-redraw'] = (el) => { const f = el.closest('form'); const v = readMove(f); const ing = state.db.ingredients.find((i) => i.id === v.ingredientId); if (el.name === 'ingredientId') v.unit = ing?.unit ?? ''; f.querySelector('.dialog__body').innerHTML = String(moveBody(v)); };
forms.move = (f) => {
  const v = readMove(f); const e = {}; const ing = state.db.ingredients.find((i) => i.id === v.ingredientId);
  if (!ing) e.ingredientId = 'Escolha o insumo.'; const q = Number(String(v.qty).replace(',', '.'));
  const qErr = positiveNumber(v.qty, { allowZero: v.type === 'ajuste' }); if (qErr) e.qty = qErr;
  if (!v.on) e.on = 'Escolha a data.'; if (v.total && parseBRL(v.total) === null) e.total = 'Digite um valor em reais.';
  if (!showErrors(f, e)) return;
  let amount = q; let note = v.note;
  if (v.type === 'ajuste') { const counted = convert(q, v.unit, ing.unit); amount = counted - ingredientBalance(ing); note = `${note ? note + ' · ' : ''}Contagem: ${qty(counted, ing.unit)}`; if (Math.abs(amount) < 1e-9) { closeDialog(f); toast('A contagem bate com o estoque: nenhum ajuste necessário.', 'info'); return; } if (v.unit !== ing.unit) amount = amount; }
  addStockMovement({ ingredientId: ing.id, type: v.type, qty: v.type === 'ajuste' ? Math.round(amount * 1000) / 1000 : q, unit: v.type === 'ajuste' ? ing.unit : v.unit, on: v.on, note });
  let extra = '';
  if (v.type === 'entrada' && v.updatePrice && v.total) { const totalC = parseBRL(v.total); const per = Math.round(totalC / convert(q, v.unit, ing.unit)); const r = saveIngredient({ businessId: ing.businessId, name: ing.name, unit: ing.unit, priceCents: per, supplierId: ing.supplierId }, ing.id); extra = ` Preço atualizado para ${formatBRL(per)}/${unitLabel(ing.unit)} (${r.affected} ficha(s) recalculada(s)).`; }
  closeDialog(f); toast(`Movimento registrado.${extra}`); emit();
};
