import { html } from '../lib/html.js';
import { icon } from './icons.js';
import { state, getRange, setPeriod, setActiveBusiness } from '../store.js';
import { formatDate } from '../lib/dates.js';
import { actions, emptyState } from './kit.js';

const PRESETS = [['day', 'Hoje'], ['week', 'Semana'], ['month', 'Mês'], ['last30', '30 dias'], ['custom', 'Personalizado']];
export function periodBar() {
  const r = getRange(); const p = state.period.preset;
  return html`<div class="stack" role="group" aria-label="Período">
    <div class="segment">${PRESETS.map(([k, l]) => html`<button type="button" aria-pressed="${p === k}" data-action="period" data-preset="${k}">${l}</button>`)}</div>
    ${p === 'custom' ? html`<div class="row"><div class="field"><label for="per-from">De</label><input class="input" id="per-from" type="date" value="${r.from}" data-action-change="period-custom"></div><div class="field"><label for="per-to">Até</label><input class="input" id="per-to" type="date" value="${r.to}" data-action-change="period-custom"></div></div>` : ''}
    
  </div>`;
}
export const periodLabel = () => { const r = getRange(); return r.from === r.to ? formatDate(r.from) : `${formatDate(r.from)} a ${formatDate(r.to)}`; };

actions.period = (el) => { const preset = el.dataset.preset; const r = getRange(); setPeriod(preset, preset === 'custom' ? { from: r.from, to: r.to } : undefined); };
actions['period-custom'] = () => { setPeriod('custom', { from: document.getElementById('per-from').value, to: document.getElementById('per-to').value }); };

/** Páginas que dependem de UM estabelecimento mostram este bloco quando "Todos os negócios" está ativo. */
export function needBusiness(what) {
  return html`<div class="card">${emptyState({ ico: 'store', title: 'Escolha um estabelecimento', text: `${what} pertencem a cada estabelecimento e não são misturados no painel consolidado. Selecione qual negócio você quer ver.`,
    action: html`<div class="pill-row">${state.db.businesses.map((b) => html`<button class="btn" data-action="pick-business" data-id="${b.id}">${icon('store', { size: 18 })}${b.name}</button>`)}</div>` })}</div>`;
}
actions['pick-business'] = (el) => setActiveBusiness(el.dataset.id);
