// Produtos e fichas técnicas. O custo vem dos ingredientes (rendimento, perda e embalagem); vendas antigas não mudam.
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, scopeId, products as scoped, ingredients as scopedIngs, ingById, currentCost, saveProduct, toggleProduct, sales as allSales, getRange, summary, emit } from '../store.js';
import { readLogo } from '../lib/image.js';
import { kpi, card, pageHead, badge, actions, forms, lives, field, moneyField, pctField, selectField, banner, showErrors, formData, openDialog, closeDialog, dialogFoot, toast, emptyState, money, estimateNote } from '../ui/kit.js';
import { needBusiness } from '../ui/common.js';
import { formatBRL, formatPct, parseBRL, parsePct } from '../lib/money.js';
import { recipeCost, productMarginBp, groupSales } from '../lib/finance.js';
import { compatibleUnits, unitLabel, UNITS } from '../lib/units.js';
import { required, money as vMoney, pct as vPct, positiveNumber } from '../lib/validate.js';
import { inRange, dayOf } from '../lib/dates.js';

const view = { q: '', cat: '' };
const fmtC = (c) => (c / 100).toFixed(2).replace('.', ',');

function rows() {
  const q = view.q.toLowerCase();
  return scoped().filter((p) => (!view.cat || p.category === view.cat) && (!q || p.name.toLowerCase().includes(q)));
}
function tableHtml() {
  const list = rows();
  if (!list.length) return emptyState({ ico: 'box', title: 'Nenhum produto encontrado', text: 'Cadastre seu primeiro produto ou ajuste a busca.', action: html`<button class="btn btn--primary" data-action="new-product">${icon('plus', { size: 18 })}Novo produto</button>` });
  return html`<div class="table-wrap"><table class="table rtable"><caption class="visually-hidden">Catálogo de produtos</caption><thead><tr><th>Produto</th><th>Categoria</th><th class="num">Preço de venda</th><th class="num">Custo unitário</th><th class="num">Margem</th><th>Status</th></tr></thead><tbody>
    ${list.map((p) => { const c = currentCost(p); const m = productMarginBp(p.priceCents, c.costCents); return html`<tr class="is-click" tabindex="0" data-action="product-open" data-id="${p.id}" aria-label="Abrir ${p.name}">
      <td class="cell-main" data-label=""><span class="pname">${p.image ? html`<img class="pthumb" src="${p.image}" alt="">` : ''}<strong>${p.name}</strong></span></td><td data-label="Categoria">${p.category}</td><td class="num" data-label="Preço">${money(p.priceCents)}</td>
      <td class="num" data-label="Custo">${c.costCents === null ? badge('Não informado', 'wait') : html`${formatBRL(c.costCents)} ${c.incomplete ? badge('Ficha incompleta', 'wait', true) : html`<span class="faint">(${c.source})</span>`}`}</td>
      <td class="num" data-label="Margem">${m === null ? '—' : html`<span class="${m < 3000 ? 'neg' : ''}">${formatPct(m)}</span>`}</td><td data-label="Status">${p.status === 'active' ? badge('Ativo', 'ok') : badge('Inativo')}</td></tr>`; })}</tbody></table></div>`;
}
export function render() {
  if (scopeId() === null) return html`<div class="stack">${pageHead('Produtos', 'Preço, custo e margem de cada item do cardápio.')}${needBusiness('Produtos e fichas técnicas')}</div>`;
  const list = scoped(); const costs = list.map((p) => ({ p, c: currentCost(p) })); const withM = costs.filter((x) => x.c.costCents !== null).map((x) => productMarginBp(x.p.priceCents, x.c.costCents));
  const avg = withM.length ? Math.round(withM.reduce((a, b) => a + b, 0) / withM.length) : null; const need = costs.filter((x) => x.c.costCents === null || x.c.incomplete).length;
  const top = groupSales(allSales().filter((s) => inRange(dayOf(s.at), getRange())), (s) => s.items.map((it) => ({ key: it.productId, label: it.name, item: it }))).sort((a, b) => b.qty - a.qty)[0];
  const cats = [...new Set(list.map((p) => p.category))];
  return html`<div class="stack">
    ${pageHead('Produtos', 'Preço, custo e margem de cada item do cardápio.', html`<button class="btn btn--primary" data-action="new-product">${icon('plus', { size: 18 })}Novo produto</button>`)}
    ${need ? estimateNote(html`${need} produto(s) estão sem custo ou com ficha técnica incompleta. Vendas desses itens entram com custo zero até você completar o cadastro.`) : ''}
    <div class="grid grid--kpi">${kpi({ tone: 'plain', ico: 'box', label: 'Produtos cadastrados', value: String(list.length), hint: `${list.filter((p) => p.status === 'active').length} ativos` })}
      ${kpi({ tone: 'plain', ico: 'percent', label: 'Margem média', value: formatPct(avg), hint: 'Só produtos com custo conhecido' })}
      ${kpi({ tone: 'plain', ico: 'star', label: 'Mais vendido no período', value: top ? top.label : '—', hint: top ? `${top.qty} unidades` : 'Sem vendas no período' })}
      ${kpi({ tone: need ? 'alert' : 'plain', ico: 'alert', label: 'Precisam de atenção', value: `${need} ${need === 1 ? 'item' : 'itens'}`, hint: 'Custo não informado ou incompleto' })}</div>
    <section class="card card--flush"><div class="toolbar"><div class="input-affix"><span>${icon('search', { size: 18 })}</span><input class="input" type="search" placeholder="Buscar produto" aria-label="Buscar produto" value="${view.q}" data-live-input="prod-search"></div>
      <select class="select" aria-label="Filtrar por categoria" data-action-change="prod-cat"><option value="">Todas as categorias</option>${cats.map((c) => html`<option ${view.cat === c ? raw('selected') : ''}>${c}</option>`)}</select></div><div id="prod-table">${tableHtml()}</div></section></div>`;
}
const refresh = () => { const el = document.getElementById('prod-table'); if (el) el.innerHTML = String(tableHtml()); };
lives['prod-search'] = (el) => { view.q = el.value; refresh(); };
actions['prod-cat'] = (el) => { view.cat = el.value; refresh(); };
actions['new-product'] = () => openProduct();
actions['product-open'] = (el) => openProduct(el.dataset.id);
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('tr[data-action="product-open"]')) { e.preventDefault(); openProduct(e.target.dataset.id); } });

/* ---------- formulário com ficha técnica ---------- */
let editingId = null;
function bodyHtml(v) {
  const ings = scopedIngs(); const byId = ingById();
  const recipe = { lines: v.lines.filter((l) => l.ingredientId && Number(String(l.qty).replace(',', '.')) > 0).map((l) => ({ ingredientId: l.ingredientId, qty: Number(String(l.qty).replace(',', '.')), unit: l.unit })), yieldQty: Number(String(v.yieldQty).replace(',', '.')) || 1, lossBp: Math.min(parsePct(v.lossPct || '0') ?? 0, 9900), packagingCents: parseBRL(v.packaging || '0') ?? 0 };
  const rc = recipeCost(recipe, byId); const price = parseBRL(v.price) ?? 0;
  const cost = v.costMode === 'recipe' ? rc.costCents : v.costMode === 'manual' ? (parseBRL(v.manualCost) ?? null) : null;
  const m = cost !== null && price ? productMarginBp(price, cost) : null;
  return html`<div class="form"><div class="form-grid form-grid--2">
    <div class="field span-2 photo-field"><label for="prod-photo">Foto do produto (opcional)</label><div class="photo-field__row"><div id="prod-photo-prev" class="photo-field__prev">${photoHtml()}</div>
      <div class="stack"><input class="input" type="file" id="prod-photo" accept="image/png,image/jpeg,image/webp" data-live="prod-photo"><button type="button" class="btn btn--ghost btn--sm" id="prod-photo-rm" data-action="prod-photo-rm" ${pendingImage ? '' : raw('hidden')}>Remover foto</button><span class="field__hint" id="prod-photo-msg" role="status">PNG, JPG ou WebP. A foto é reduzida automaticamente e aparece com o nome do produto em Pedidos.</span></div></div></div>
    ${field({ name: 'name', label: 'Nome do produto', required: true, value: v.name, maxlength: 90, cls: 'span-2' })}
    ${field({ name: 'category', label: 'Categoria', required: true, value: v.category, placeholder: 'Ex.: Pizzas salgadas', attrs: 'list="cat-list"' })}<datalist id="cat-list">${[...new Set(scoped().map((p) => p.category))].map((c) => html`<option value="${c}">`)}</datalist>
    ${moneyField({ name: 'price', label: 'Preço de venda', required: true, value: v.price, attrs: 'data-live="prod-calc"' })}
    ${selectField({ name: 'costMode', label: 'Como calcular o custo?', value: v.costMode, options: [['recipe', 'Pela ficha técnica (ingredientes)'], ['manual', 'Informar o custo manualmente'], ['none', 'Ainda não sei o custo']], attrs: 'data-live="prod-mode"' })}
    ${selectField({ name: 'status', label: 'Status', value: v.status, options: [['active', 'Ativo'], ['inactive', 'Inativo']] })}</div>
    ${v.costMode === 'manual' ? moneyField({ name: 'manualCost', label: 'Custo unitário', value: v.manualCost, required: true, attrs: 'data-live="prod-calc"', hint: 'Custo para produzir uma unidade, incluindo embalagem.' }) : ''}
    ${v.costMode === 'none' ? banner('estimate', 'Sem custo, as vendas deste produto entram com custo zero e o lucro fica estimado.', 'alert') : ''}
    ${v.costMode === 'recipe' ? html`<fieldset class="fieldset"><legend>Ficha técnica</legend>
      ${ings.length ? html`<div class="lines" id="recipe-lines">${v.lines.map((l, i) => { const ing = byId[l.ingredientId]; const units = ing ? compatibleUnits(ing.unit) : UNITS; return html`<div class="line-item">
        ${selectField({ name: `ing_${i}`, label: 'Ingrediente', required: true, value: l.ingredientId, placeholder: 'Escolha', options: ings.map((x) => [x.id, `${x.name} — ${formatBRL(x.priceCents)}/${unitLabel(x.unit)}`]), attrs: `data-live="prod-ing" data-i="${i}"` })}
        ${field({ name: `rq_${i}`, label: 'Quantidade', value: l.qty, inputmode: 'decimal', attrs: 'data-live="prod-calc"' })}
        ${selectField({ name: `ru_${i}`, label: 'Unidade', value: l.unit, options: units.map((u) => [u, unitLabel(u)]), attrs: 'data-live="prod-calc"' })}
        <button type="button" class="icon-btn rm" data-action="prod-rm-line" data-i="${i}" aria-label="Remover ingrediente ${i + 1}">${icon('trash')}</button></div>`; })}</div>
        <div class="mt-3"><button type="button" class="btn btn--sm" data-action="prod-add-line">${icon('plus', { size: 16 })}Adicionar ingrediente</button></div>`
        : banner('info', html`Cadastre ingredientes antes de montar a ficha. <a href="#/ingredientes">Ir para Ingredientes</a>`)}
      <div class="form-grid form-grid--3 mt-4">${field({ name: 'yieldQty', label: 'Rendimento (unidades)', value: v.yieldQty, inputmode: 'decimal', hint: 'Quantas unidades a receita rende.', attrs: 'data-live="prod-calc"' })}${pctField({ name: 'lossPct', label: 'Perda / desperdício', value: v.lossPct, hint: 'Aparas, queima, sobras.', attrs: 'data-live="prod-calc"' })}${moneyField({ name: 'packaging', label: 'Embalagem extra por unidade', value: v.packaging, attrs: 'data-live="prod-calc"' })}</div></fieldset>` : ''}
    <div class="preview" id="prod-preview" aria-live="polite"><strong>Custo e margem</strong><div class="list"><div class="list__row"><span>Custo por unidade</span><strong>${cost === null ? 'Não informado' : formatBRL(cost)}</strong></div><div class="list__row"><span>Margem de contribuição</span><strong>${m === null ? '—' : formatPct(m)}</strong></div>${cost !== null && price ? html`<div class="list__row"><span>Sobra por unidade vendida</span><strong>${formatBRL(price - cost)}</strong></div>` : ''}</div>
      ${v.costMode === 'recipe' && rc.incomplete ? html`<span class="field__hint">${icon('alert', { size: 14 })} Há ingrediente sem preço, sem linha válida ou com unidade incompatível: o custo está incompleto.</span>` : ''}<span class="field__hint">Ao mudar o preço de um ingrediente, o custo atual desta ficha é atualizado; vendas já feitas não mudam.</span></div></div>`;
}
function read(form) {
  const g = (n) => form.elements[n]?.value ?? ''; const lines = []; let i = 0; while (form.elements[`ing_${i}`]) { lines.push({ ingredientId: g(`ing_${i}`), qty: g(`rq_${i}`), unit: g(`ru_${i}`) }); i++; }
  const prev = form._v ?? {};
  return { name: g('name'), category: g('category'), price: g('price'), status: g('status') || 'active', costMode: g('costMode') || 'recipe', manualCost: form.elements.manualCost ? g('manualCost') : prev.manualCost ?? '', lines: (g('costMode') || 'recipe') === 'recipe' ? lines : prev.lines ?? lines, yieldQty: form.elements.yieldQty ? g('yieldQty') : prev.yieldQty ?? '1', lossPct: form.elements.lossPct ? g('lossPct') : prev.lossPct ?? '', packaging: form.elements.packaging ? g('packaging') : prev.packaging ?? '' };
}
let pendingImage = '';
const photoHtml = () => (pendingImage ? html`<img src="${pendingImage}" alt="Foto do produto">` : html`<span class="muted">Sem foto</span>`);
const paintPhoto = () => { const b = document.getElementById('prod-photo-prev'); if (b) b.innerHTML = String(photoHtml()); const r = document.getElementById('prod-photo-rm'); if (r) r.hidden = !pendingImage; };
lives['prod-photo'] = async (el) => { const f = el.files?.[0]; if (!f) return; try { pendingImage = await readLogo(f, 480); paintPhoto(); } catch (e) { el.value = ''; const m = document.getElementById('prod-photo-msg'); if (m) { m.textContent = e.message; m.classList.add('field__error'); } } };
actions['prod-photo-rm'] = () => { pendingImage = ''; const i = document.getElementById('prod-photo'); if (i) i.value = ''; paintPhoto(); };
const redraw = (f, v) => { f._v = v; f.querySelector('.dialog__body').innerHTML = String(bodyHtml(v)); };
function openProduct(id = null) {
  editingId = id; const p = id ? state.db.products.find((x) => x.id === id) : null; pendingImage = p?.image ?? '';
  const v = p ? { name: p.name, category: p.category, price: fmtC(p.priceCents), status: p.status, costMode: p.costMode, manualCost: p.manualCostCents !== null ? fmtC(p.manualCostCents) : '', lines: p.recipe.lines.map((l) => ({ ingredientId: l.ingredientId, qty: String(l.qty).replace('.', ','), unit: l.unit })), yieldQty: String(p.recipe.yieldQty), lossPct: p.recipe.lossBp ? String(p.recipe.lossBp / 100).replace('.', ',') : '', packaging: p.recipe.packagingCents ? fmtC(p.recipe.packagingCents) : '' }
    : { name: '', category: '', price: '', status: 'active', costMode: 'recipe', manualCost: '', lines: [{ ingredientId: '', qty: '', unit: 'g' }], yieldQty: '1', lossPct: '', packaging: '' };
  const dlg = openDialog({ title: p ? p.name : 'Novo produto', subtitle: 'Defina preço e custo. A ficha técnica calcula o custo a partir dos ingredientes.', size: 'wide', formName: 'product', body: bodyHtml(v), footer: html`${p ? html`<button type="button" class="btn btn--ghost" data-action="product-toggle" data-id="${p.id}">${p.status === 'active' ? 'Desativar' : 'Reativar'}</button>` : ''}${dialogFoot(p ? 'Salvar produto' : 'Criar produto')}`, labelId: 'prod-title' });
  dlg.querySelector('form')._v = v;
}
actions['product-toggle'] = (el) => { toggleProduct(el.dataset.id); const pr = state.db.products.find((x) => x.id === el.dataset.id); closeDialog(el); toast(pr.status === 'active' ? 'Produto ativado. Ele volta a aparecer em Pedidos.' : 'Produto desativado. Ele some de Pedidos, mas o histórico fica.'); emit(); };
const withForm = (el, fn) => { const f = el.closest('form'); const v = read(f); fn(v); redraw(f, v); };
actions['prod-add-line'] = (el) => withForm(el, (v) => v.lines.push({ ingredientId: '', qty: '', unit: 'g' }));
actions['prod-rm-line'] = (el) => withForm(el, (v) => v.lines.splice(Number(el.dataset.i), 1));
lives['prod-mode'] = (el) => { const f = el.closest('form'); redraw(f, read(f)); };
lives['prod-ing'] = (el) => { const f = el.closest('form'); const v = read(f); const i = Number(el.dataset.i); const ing = ingById()[el.value]; if (ing) v.lines[i].unit = ing.unit === 'kg' ? 'g' : ing.unit === 'l' ? 'ml' : ing.unit; redraw(f, v); };
lives['prod-calc'] = (el) => { const f = el.closest('form'); const v = read(f); f._v = v; const keep = document.activeElement; const tmp = document.createElement('div'); tmp.innerHTML = String(bodyHtml(v)); const nb = tmp.querySelector('#prod-preview'); const ob = f.querySelector('#prod-preview'); if (nb && ob) ob.innerHTML = nb.innerHTML; keep?.focus?.(); };

forms.product = (f) => {
  const v = read(f); const e = {}; const byId = ingById();
  const nameErr = required(v.name, 'Dê um nome ao produto.'); if (nameErr) e.name = nameErr;
  const catErr = required(v.category, 'Informe a categoria.'); if (catErr) e.category = catErr;
  const price = parseBRL(v.price); if (price === null || price <= 0) e.price = 'Informe o preço de venda.';
  let manual = null; if (v.costMode === 'manual') { manual = parseBRL(v.manualCost); if (manual === null) e.manualCost = 'Informe o custo unitário.'; }
  const lines = [];
  if (v.costMode === 'recipe') {
    v.lines.forEach((l, i) => { if (!l.ingredientId) e[`ing_${i}`] = 'Escolha o ingrediente.'; const q = Number(String(l.qty).replace(',', '.')); if (!(q > 0)) e[`rq_${i}`] = 'Informe a quantidade.'; if (l.ingredientId && q > 0) lines.push({ ingredientId: l.ingredientId, qty: q, unit: l.unit }); });
    if (!v.lines.length) e._general = 'Adicione ao menos um ingrediente à ficha técnica (ou escolha outro modo de custo).';
    if (v.lossPct && vPct(v.lossPct)) e.lossPct = vPct(v.lossPct); else if ((parsePct(v.lossPct || '0') ?? 0) >= 10000) e.lossPct = 'A perda precisa ser menor que 100%.';
    if (v.yieldQty && positiveNumber(v.yieldQty)) e.yieldQty = 'Informe um rendimento maior que zero.';
    if (v.packaging && vMoney(v.packaging, { allowZero: true })) e.packaging = 'Digite um valor em reais.';
  }
  if (!showErrors(f, e)) return;
  const payload = { businessId: scopeId(), image: pendingImage, name: v.name, category: v.category, priceCents: price, status: v.status, costMode: v.costMode, manualCostCents: v.costMode === 'manual' ? manual : null, recipe: { lines: v.costMode === 'recipe' ? lines : [], yieldQty: Number(String(v.yieldQty || '1').replace(',', '.')) || 1, lossBp: parsePct(v.lossPct || '0') ?? 0, packagingCents: parseBRL(v.packaging || '0') ?? 0 } };
  if (editingId) delete payload.businessId;
  saveProduct(payload, editingId); closeDialog(f); toast('Produto salvo. O custo atual foi recalculado; vendas antigas não mudaram.'); emit();
};
