// Meus deliverys: lista de estabelecimentos, com resumo separado de cada um.
import { html } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, summary, getRange, setActiveBusiness, updateBusiness, emit } from '../store.js';
import { pageHead, badge, actions, forms, field, selectField, showErrors, formData, openDialog, closeDialog, dialogFoot, toast, initials, bizMark, toneOf, money, moneyTone } from '../ui/kit.js';
import { periodLabel } from '../ui/common.js';
import { BUSINESS_CATEGORIES } from '../data/demo.js';
import { formatBRL, formatPct } from '../lib/money.js';
import { formatDate } from '../lib/dates.js';
import { required } from '../lib/validate.js';
import { logoPicker } from '../ui/logo.js';

export function render() {
  const r = getRange();
  return html`<div class="stack">${pageHead('Meus deliverys', 'Cada estabelecimento tem produtos, estoque, canais, despesas e vendas próprios. Nada se mistura.', html`<a class="btn btn--primary" href="#/comecar">${icon('plus', { size: 18 })}Adicionar estabelecimento</a>`)}
    <div class="channels-grid">${state.db.businesses.map((b) => { const s = summary(r, b.id); const active = state.db.channels.filter((c) => c.businessId === b.id && c.active).length; return html`<article class="card channel-card"><div class="row">${b.logo ? html`<img class="biz-logo biz-logo--card" src="${b.logo}" alt="Logo de ${b.name}">` : html`<span class="chan-badge tone-${toneOf(b.id)}" aria-hidden="true">${initials(b.name)}</span>`}<div><h2 class="card__title">${b.name}</h2><span class="muted">${b.category}${b.city ? ' · ' + b.city : ''}</span></div></div>
      <dl><div><dt>Faturamento (${periodLabel()})</dt><dd>${formatBRL(s.grossCents)}</dd></div><div><dt>Lucro estimado</dt><dd>${moneyTone(s.profitCents)}</dd></div><div><dt>Canais ativos</dt><dd>${active}</dd></div><div><dt>Cadastrado em</dt><dd>${formatDate(b.createdOn)}</dd></div></dl>
      <div class="row"><button class="btn btn--primary btn--sm" data-action="biz-open" data-id="${b.id}">Abrir estabelecimento</button><button class="btn btn--sm" data-action="biz-edit" data-id="${b.id}">${icon('edit', { size: 16 })}Editar</button></div></article>`; })}</div>
    <a class="btn" href="#/painel" data-action="biz-all">${icon('layers', { size: 18 })}Ver painel consolidado de todos os negócios</a></div>`;
}
actions['biz-open'] = (el) => { setActiveBusiness(el.dataset.id); location.hash = '#/hoje'; };
actions['biz-all'] = () => setActiveBusiness('all');
let editing = null; let editLogo = '';
actions['biz-edit'] = (el) => { const b = state.db.businesses.find((x) => x.id === el.dataset.id); editing = b.id; editLogo = b.logo ?? ''; openDialog({ title: 'Editar estabelecimento', formName: 'biz', body: html`<div class="form">${field({ name: 'name', label: 'Nome', required: true, value: b.name })}${selectField({ name: 'category', label: 'Categoria', value: b.category, options: BUSINESS_CATEGORIES.map((c) => [c, c]) })}${field({ name: 'city', label: 'Cidade e estado', value: b.city })}${logoPicker(b.logo, (v) => { editLogo = v; })}</div>`, footer: dialogFoot('Salvar'), labelId: 'biz-title' }); };
forms.biz = (f) => { const d = formData(f); if (!showErrors(f, required(d.name) ? { name: 'Informe o nome.' } : {})) return; updateBusiness(editing, { name: d.name, category: d.category, city: d.city, logo: editLogo }); closeDialog(f); toast('Estabelecimento atualizado.'); emit(); };
