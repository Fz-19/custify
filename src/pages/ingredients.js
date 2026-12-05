// Ingredientes (preço de compra, fornecedor, histórico de custo) e fornecedores.
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, scopeId, ingredients as scopedIngs, suppliers as scopedSup, saveIngredient, saveSupplier, emit } from '../store.js';
import { kpi, card, pageHead, badge, actions, forms, field, moneyField, selectField, tabs, banner, showErrors, formData, openDialog, closeDialog, dialogFoot, toast, emptyState, money } from '../ui/kit.js';
import { needBusiness } from '../ui/common.js';
import { formatBRL, parseBRL, formatPct } from '../lib/money.js';
import { UNITS, unitLabel } from '../lib/units.js';
import { formatDate, diffDays, toISODate } from '../lib/dates.js';
import { required, money as vMoney } from '../lib/validate.js';

let tab = 'ing';
const fmtC = (c) => (c / 100).toFixed(2).replace('.', ',');
const supName = (id) => state.db.suppliers.find((s) => s.id === id)?.name ?? '—';
const usedIn = (id) => state.db.products.filter((p) => p.costMode === 'recipe' && p.recipe.lines.some((l) => l.ingredientId === id)).length;

export function render() {
  if (scopeId() === null) return html`<div class="stack">${pageHead('Ingredientes e fornecedores', 'Preços de compra que alimentam o custo dos produtos.')}${needBusiness('Ingredientes e fornecedores')}</div>`;
  const ings = scopedIngs(); const sups = scopedSup(); const today = toISODate(new Date()); const old = ings.filter((i) => diffDays(today, i.updatedOn) > 30).length;
  const body = tab === 'ing' ? (ings.length ? html`<div class="table-wrap"><table class="table rtable"><caption class="visually-hidden">Ingredientes</caption><thead><tr><th>Ingrediente</th><th>Unidade</th><th class="num">Preço de compra</th><th>Fornecedor</th><th>Atualizado em</th><th class="num">Usado em</th></tr></thead><tbody>
      ${ings.map((i) => html`<tr class="is-click" tabindex="0" data-action="ing-open" data-id="${i.id}" aria-label="Abrir ${i.name}"><td class="cell-main" data-label=""><strong>${i.name}</strong></td><td data-label="Unidade">${unitLabel(i.unit)}</td><td class="num" data-label="Preço">${money(i.priceCents)} <span class="faint">/ ${unitLabel(i.unit)}</span></td><td data-label="Fornecedor">${supName(i.supplierId)}</td><td data-label="Atualizado">${formatDate(i.updatedOn)} ${diffDays(today, i.updatedOn) > 30 ? badge('Revisar preço', 'wait', true) : ''}</td><td class="num" data-label="Usado em">${usedIn(i.id)} ${usedIn(i.id) === 1 ? 'produto' : 'produtos'}</td></tr>`)}</tbody></table></div>`
      : emptyState({ ico: 'layers', title: 'Nenhum ingrediente cadastrado', text: 'Cadastre os ingredientes e seus preços para calcular o custo das fichas técnicas.', action: html`<button class="btn btn--primary" data-action="new-ing">${icon('plus', { size: 18 })}Novo ingrediente</button>` }))
    : (sups.length ? html`<div class="table-wrap"><table class="table rtable"><caption class="visually-hidden">Fornecedores</caption><thead><tr><th>Fornecedor</th><th>Contato</th><th>Telefone</th><th class="num">Ingredientes</th><th><span class="visually-hidden">Ações</span></th></tr></thead><tbody>
      ${sups.map((s) => html`<tr><td class="cell-main" data-label=""><strong>${s.name}</strong></td><td data-label="Contato">${s.contact || '—'}</td><td data-label="Telefone">${s.phone || '—'}</td><td class="num" data-label="Ingredientes">${ings.filter((i) => i.supplierId === s.id).length}</td><td data-label=""><button class="btn btn--sm" data-action="sup-open" data-id="${s.id}">${icon('edit', { size: 16 })}Editar</button></td></tr>`)}</tbody></table></div>`
      : emptyState({ ico: 'truck', title: 'Nenhum fornecedor', text: 'Cadastre seus fornecedores para saber de quem você compra cada ingrediente.', action: html`<button class="btn btn--primary" data-action="new-sup">${icon('plus', { size: 18 })}Novo fornecedor</button>` }));
  return html`<div class="stack">${pageHead('Ingredientes e fornecedores', 'Preços de compra que alimentam o custo dos produtos.', html`<button class="btn" data-action="new-sup">${icon('plus', { size: 18 })}Fornecedor</button><button class="btn btn--primary" data-action="new-ing">${icon('plus', { size: 18 })}Ingrediente</button>`)}
    <div class="grid grid--kpi grid--kpi-3">${kpi({ tone: 'plain', ico: 'layers', label: 'Ingredientes', value: String(ings.length), hint: 'Insumos e embalagens' })}${kpi({ tone: 'plain', ico: 'truck', label: 'Fornecedores', value: String(sups.length) })}${kpi({ tone: old ? 'alert' : 'plain', ico: 'clock', label: 'Preços desatualizados', value: String(old), hint: 'Sem atualização há mais de 30 dias' })}</div>
    <section class="card card--flush"><div class="toolbar">${tabs([['ing', 'Ingredientes'], ['sup', 'Fornecedores']], tab, 'ing-tab')}</div>${body}</section></div>`;
}
actions['ing-tab'] = (el) => { tab = el.dataset.tab; emit(); };
actions['new-ing'] = () => openIng();
actions['ing-open'] = (el) => openIng(el.dataset.id);
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('tr[data-action="ing-open"]')) { e.preventDefault(); openIng(e.target.dataset.id); } });
let editing = null;
function openIng(id = null) {
  editing = id; const i = id ? state.db.ingredients.find((x) => x.id === id) : null; const sups = scopedSup();
  const hist = i ? state.db.costHistory.filter((h) => h.ingredientId === id).sort((a, b) => (a.on < b.on ? 1 : -1)) : [];
  const body = html`<div class="form"><div class="form-grid form-grid--2">${field({ name: 'name', label: 'Nome do ingrediente', required: true, value: i?.name ?? '', cls: 'span-2', maxlength: 80 })}
    ${i ? html`<div class="field"><span class="label">Unidade de compra</span><div class="input" aria-disabled="true">${unitLabel(i.unit)}</div><div class="field__hint">A unidade não muda depois de criada, para não quebrar as fichas técnicas.</div></div>` : selectField({ name: 'unit', label: 'Unidade de compra', required: true, value: 'kg', options: UNITS.map((u) => [u, unitLabel(u)]) })}
    ${moneyField({ name: 'price', label: 'Preço por unidade de compra', required: true, value: i ? fmtC(i.priceCents) : '', hint: 'Ex.: R$ 38,90 por kg.' })}
    ${selectField({ name: 'supplierId', label: 'Fornecedor', value: i?.supplierId ?? '', placeholder: 'Sem fornecedor', options: sups.map((s) => [s.id, s.name]) })}</div>
    ${i ? html`<div><h3 class="card__title">Histórico de custo</h3><div class="list mt-3">${hist.map((h, k) => { const prev = hist[k + 1]; const ch = prev ? ((h.priceCents - prev.priceCents) / prev.priceCents) * 100 : null; return html`<div class="list__row"><span>${formatDate(h.on)}<span class="sub">${supName(h.supplierId)}</span></span><span><strong>${formatBRL(h.priceCents)}</strong> ${ch !== null ? html`<span class="${ch > 0 ? 'neg' : 'pos'}">${ch > 0 ? '+' : ''}${ch.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span>` : ''}</span></div>`; })}</div></div>` : ''}</div>`;
  openDialog({ title: i ? i.name : 'Novo ingrediente', subtitle: i ? `Usado em ${usedIn(i.id)} produto(s).` : 'Preço de compra e fornecedor.', formName: 'ing', body, footer: dialogFoot(i ? 'Salvar' : 'Criar ingrediente'), labelId: 'ing-title' });
}
forms.ing = (f) => {
  const d = formData(f); const e = {}; const price = parseBRL(d.price);
  if (required(d.name)) e.name = 'Dê um nome ao ingrediente.'; if (price === null || price <= 0) e.price = 'Informe o preço de compra.';
  if (!showErrors(f, e)) return;
  const cur = editing ? state.db.ingredients.find((x) => x.id === editing) : null;
  const { affected } = saveIngredient({ businessId: scopeId(), name: d.name, unit: cur?.unit ?? d.unit, priceCents: price, supplierId: d.supplierId || null }, editing);
  closeDialog(f);
  toast(affected ? `Preço atualizado. O custo atual de ${affected} ${affected === 1 ? 'ficha técnica foi' : 'fichas técnicas foram'} recalculado; vendas antigas foram preservadas.` : 'Ingrediente salvo.'); emit();
};
actions['new-sup'] = () => openSup(); actions['sup-open'] = (el) => openSup(el.dataset.id);
let editingSup = null;
function openSup(id = null) { editingSup = id; const s = id ? state.db.suppliers.find((x) => x.id === id) : null;
  openDialog({ title: s ? s.name : 'Novo fornecedor', formName: 'sup', body: html`<div class="form">${field({ name: 'name', label: 'Nome do fornecedor', required: true, value: s?.name ?? '' })}${field({ name: 'contact', label: 'Pessoa de contato', value: s?.contact ?? '' })}${field({ name: 'phone', label: 'Telefone / WhatsApp', value: s?.phone ?? '', type: 'tel', inputmode: 'tel', autocomplete: 'off' })}</div>`, footer: dialogFoot('Salvar fornecedor'), labelId: 'sup-title' }); }
forms.sup = (f) => { const d = formData(f); if (!showErrors(f, required(d.name) ? { name: 'Informe o nome do fornecedor.' } : {})) return; saveSupplier({ businessId: scopeId(), name: d.name, contact: d.contact, phone: d.phone }, editingSup); closeDialog(f); toast('Fornecedor salvo.'); emit(); };
