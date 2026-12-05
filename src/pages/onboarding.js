// Primeiros passos: cria o primeiro estabelecimento (4 etapas). Nesta versão grava só em memória.
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { actions, forms, field, selectField, banner, showErrors, formData, toast, checkField } from '../ui/kit.js';
import { BUSINESS_CATEGORIES, CHANNEL_CATALOG } from '../data/demo.js';
import { createBusiness, setActiveBusiness } from '../store.js';
import { required } from '../lib/validate.js';

let deps = { go: (p) => { location.hash = '#/' + p; } };
export const init = (d) => { deps = d; };
const draft = { step: 1, name: '', category: 'Pizzaria', city: '', channels: ['ifood', 'whatsapp', 'retirada'] };
const STEPS = ['Seu negócio', 'Moeda e região', 'Canais de venda', 'Revisão'];

export function render() {
  const s = draft.step;
  const body = s === 1 ? html`<h1>Vamos cadastrar seu delivery</h1><p class="muted">Você poderá adicionar outros estabelecimentos depois.</p><div class="form">
      ${field({ name: 'name', label: 'Nome do estabelecimento', required: true, value: draft.name, placeholder: 'Ex.: Pizzaria do Guga', maxlength: 80 })}
      ${selectField({ name: 'category', label: 'Categoria', options: BUSINESS_CATEGORIES.map((c) => [c, c]), value: draft.category, required: true })}
      ${field({ name: 'city', label: 'Cidade e estado (opcional)', value: draft.city, placeholder: 'Ex.: Campo Grande, MS' })}</div>`
    : s === 2 ? html`<h1>Moeda e região</h1><p class="muted">O Custify usa o padrão brasileiro. Esta configuração é fixa por enquanto.</p><div class="form-grid form-grid--2">
      <div class="field"><label for="x-cur">Moeda</label><select class="select" id="x-cur" disabled><option>Real brasileiro (R$)</option></select></div>
      <div class="field"><label for="x-tz">Fuso horário</label><select class="select" id="x-tz" disabled><option>Brasília (UTC−3)</option></select><div class="field__hint">Define onde “termina” o dia nos relatórios.</div></div>
      <div class="field"><label for="x-fmt">Formato de data</label><select class="select" id="x-fmt" disabled><option>DD/MM/AAAA</option></select></div></div>`
    : s === 3 ? html`<h1>Onde você vende?</h1><p class="muted">Marque os canais que você usa. As taxas de cada canal são informadas por você, conforme o seu contrato — o Custify não presume percentuais.</p>
      <div class="pill-row">${CHANNEL_CATALOG.map((c) => html`<label class="chip-check"><input type="checkbox" name="ch" value="${c.key}" ${draft.channels.includes(c.key) ? raw('checked') : ''}><span>${c.name}</span></label>`)}</div>
      <p class="field__hint mt-3">Canais personalizados podem ser criados depois, em “Canais e taxas”.</p>`
    : html`<h1>Tudo certo?</h1><p class="muted">Confira antes de criar.</p><dl class="kv"><dt>Nome</dt><dd>${draft.name}</dd><dt>Categoria</dt><dd>${draft.category}</dd><dt>Cidade</dt><dd>${draft.city || '—'}</dd><dt>Moeda</dt><dd>Real brasileiro (R$)</dd><dt>Canais</dt><dd>${draft.channels.map((k) => CHANNEL_CATALOG.find((c) => c.key === k)?.name).join(', ') || 'Nenhum'}</dd></dl>
      ${banner('info', 'Próximo passo: configurar as taxas de cada canal em “Canais e taxas”. Até lá, os resultados aparecem como estimados.')}`;
  return html`<div class="onb"><img class="onb__logo" src="assets/brand/custify-simbolo.png" alt="Custify"><div class="onb__card card"><div class="card__body">
    <ol class="steps" aria-label="Etapas">${STEPS.map((l, i) => html`<li class="${i + 1 < s ? 'done' : i + 1 === s ? 'current' : ''}" ${i + 1 === s ? raw('aria-current="step"') : ''}><i></i>${i + 1}. ${l}</li>`)}</ol>
    <form data-form="onb" novalidate class="stack">${body}<div class="row row--between">${s > 1 ? html`<button type="button" class="btn" data-action="onb-back">Voltar</button>` : html`<a class="btn" href="#/painel">Pular por agora</a>`}<button type="submit" class="btn btn--primary">${s === 4 ? 'Criar estabelecimento' : 'Continuar'}</button></div></form></div></div></div>`;
}
forms.onb = (f) => {
  if (draft.step === 1) { const d = formData(f); const err = { name: required(d.name, 'Dê um nome ao seu estabelecimento.') }; if (!err.name) delete err.name; if (!showErrors(f, err)) return; Object.assign(draft, { name: d.name, category: d.category, city: d.city }); }
  if (draft.step === 3) draft.channels = [...f.querySelectorAll('input[name=ch]:checked')].map((i) => i.value);
  if (draft.step < 4) { draft.step++; return window.dispatchEvent(new HashChangeEvent('hashchange')); }
  const b = createBusiness({ name: draft.name, category: draft.category, city: draft.city, channelKeys: draft.channels });
  setActiveBusiness(b.id); Object.assign(draft, { step: 1, name: '', city: '' });
  deps.go('painel'); toast(`“${b.name}” criado (apenas nesta demonstração).`);
};
actions['onb-back'] = () => { draft.step = Math.max(1, draft.step - 1); window.dispatchEvent(new HashChangeEvent('hashchange')); };
