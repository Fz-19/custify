// Peças de interface reutilizáveis (botões, campos, cartões, avisos, diálogos, avisos rápidos).
import { html, raw, esc } from '../lib/html.js';
import { icon } from './icons.js';
import { formatBRL, formatPct } from '../lib/money.js';

/* ---------- ações por atributo (sem onclick inline: compatível com política de segurança CSP) ---------- */
export const actions = {};  // data-action="nome"
export const forms = {};    // data-form="nome"  (submit)
export const lives = {};    // data-live="nome"  (input/change em tempo real)

/* ---------- blocos visuais ---------- */
export const kpi = ({ tone = 'plain', label, ico, value, foot = '', hint = '', vtone = '' }) => html`
  <article class="kpi kpi--${tone}">
    <div class="kpi__label">${ico ? icon(ico, { size: 18 }) : ''}<span>${label}</span></div>
    <div class="kpi__value ${vtone}">${value}</div>
    ${foot ? html`<div class="kpi__foot">${foot}</div>` : ''}${hint ? html`<div class="kpi__hint">${hint}</div>` : ''}
  </article>`;

/** "↑ 12,5% vs. período anterior" — devolve vazio se não houver base de comparação. */
export function delta(cur, prev, { invert = false } = {}) {
  if (!prev || prev <= 0) return html`<span>Sem período anterior para comparar</span>`;
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  const good = invert ? pct <= 0 : pct >= 0;
  return html`<span class="${good ? 'up' : 'down'}">${icon(pct >= 0 ? 'arrowUp' : 'arrowDown', { size: 14 })}${Math.abs(pct).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span><span>vs. período anterior</span>`;
}

export const badge = (text, tone = '', plain = false) => html`<span class="badge ${tone ? 'badge--' + tone : ''} ${plain ? 'badge--plain' : ''}">${text}</span>`;
export const banner = (tone, content, ico = 'info') => html`<div class="banner banner--${tone}" role="${tone === 'error' ? 'alert' : 'note'}">${icon(ico, { size: 18 })}<div>${content}</div></div>`;
export const demoBanner = () => banner('demo', html`<strong>Versão de demonstração.</strong> Dados fictícios, nada é salvo ao recarregar. Ainda não há login, banco de dados nem sincronização reais.`, 'info');
export const estimateNote = (text) => banner('estimate', html`<strong>Resultado estimado.</strong> ${text}`, 'alert');

export const pageHead = (title, sub, actionsHtml = '') => html`<header class="page-head"><div><h1>${title}</h1>${sub ? html`<p>${sub}</p>` : ''}</div>${actionsHtml ? html`<div class="page-head__actions">${actionsHtml}</div>` : ''}</header>`;
export const card = ({ title, sub, head = '', body, flush = false, foot = '' }) => html`
  <section class="card ${flush ? 'card--flush' : ''}">
    ${title || head ? html`<div class="card__head"><div>${title ? html`<h2 class="card__title">${title}</h2>` : ''}${sub ? html`<p class="card__sub">${sub}</p>` : ''}</div>${head}</div>` : ''}
    <div class="card__body">${body}</div>${foot ? html`<div class="card__foot">${foot}</div>` : ''}
  </section>`;

export const emptyState = ({ ico = 'info', title, text, action = '' }) => html`<div class="state"><div class="state__icon">${icon(ico, { size: 26 })}</div><h3>${title}</h3><p>${text}</p>${action}</div>`;
export const errorState = (text = 'Não foi possível carregar esta tela. Seus dados não foram alterados.') => html`<div class="state state--error" role="alert"><div class="state__icon">${icon('alert', { size: 26 })}</div><h3>Algo deu errado</h3><p>${text}</p><button class="btn btn--primary" data-action="retry">${icon('refresh', { size: 18 })}Tentar novamente</button></div>`;
export const loadingState = () => html`<div class="stack" aria-busy="true" aria-live="polite"><span class="visually-hidden">Carregando…</span><div class="grid grid--kpi"><div class="skeleton skeleton--kpi"></div><div class="skeleton skeleton--kpi"></div><div class="skeleton skeleton--kpi"></div><div class="skeleton skeleton--kpi"></div></div><div class="skeleton skeleton--block"></div></div>`;

/** Barra horizontal de percentual (SVG: não usa estilo inline). pct de 0 a 100 */
export const hbar = (pct, cls = '') => html`<svg viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label="${Math.round(pct)}%"><rect class="track" width="100" height="8" rx="4"/><rect class="fill ${cls}" width="${Math.max(0.01, Math.min(100, pct))}" height="8" rx="4"/></svg>`;

export const money = (c, { signed = false, cls = '' } = {}) => html`<span class="money amount ${cls}">${formatBRL(c)}</span>`;
export const moneyTone = (c) => html`<span class="money amount ${c < 0 ? 'neg' : c > 0 ? 'pos' : 'zero'}">${c > 0 ? '+' : ''}${formatBRL(c)}</span>`;
export const pct = (bp) => formatPct(bp);

/* ---------- campos de formulário ---------- */
const errSlot = (id, name) => html`<div class="field__error" id="${id}-err" data-error-for="${name}" hidden></div>`;
export function field({ name, label, type = 'text', value = '', required = false, hint = '', placeholder = '', inputmode = '', autocomplete = '', prefix = '', suffix = '', min, max, step, maxlength, extra = '', cls = '', readonly = false, attrs = '' }) {
  const id = `f-${name}`;
  const input = html`<input class="input ${suffix ? 'suffix' : ''}" id="${id}" name="${name}" type="${type}" value="${value ?? ''}" ${required ? raw('aria-required="true"') : ''} ${placeholder ? raw(`placeholder="${esc(placeholder)}"`) : ''} ${inputmode ? raw(`inputmode="${inputmode}"`) : ''} ${autocomplete ? raw(`autocomplete="${autocomplete}"`) : ''} ${min !== undefined ? raw(`min="${esc(min)}"`) : ''} ${max !== undefined ? raw(`max="${esc(max)}"`) : ''} ${step !== undefined ? raw(`step="${esc(step)}"`) : ''} ${maxlength ? raw(`maxlength="${maxlength}"`) : ''} ${readonly ? raw('readonly') : ''} ${raw(attrs)} aria-describedby="${id}-err ${hint ? id + '-hint' : ''}">`;
  return html`<div class="field ${cls}"><label for="${id}">${label}${required ? html` <span class="req" aria-hidden="true">*</span>` : ''}</label>
    ${prefix || suffix ? html`<div class="input-affix">${prefix ? html`<span>${prefix}</span>` : ''}${input}${suffix ? html`<span class="sfx">${suffix}</span>` : ''}</div>` : input}
    ${hint ? html`<div class="field__hint" id="${id}-hint">${hint}</div>` : ''}${errSlot(id, name)}${extra}</div>`;
}
export const moneyField = (o) => field({ inputmode: 'decimal', placeholder: '0,00', prefix: 'R$', ...o });
export const pctField = (o) => field({ inputmode: 'decimal', placeholder: '0,0', suffix: '%', ...o });
export function selectField({ name, label, options, value = '', required = false, hint = '', placeholder = '', cls = '', attrs = '' }) {
  const id = `f-${name}`;
  return html`<div class="field ${cls}"><label for="${id}">${label}${required ? html` <span class="req" aria-hidden="true">*</span>` : ''}</label>
    <select class="select" id="${id}" name="${name}" ${required ? raw('aria-required="true"') : ''} aria-describedby="${id}-err" ${raw(attrs)}>${placeholder ? html`<option value="">${placeholder}</option>` : ''}${options.map(([v, l]) => html`<option value="${v}" ${String(v) === String(value) ? raw('selected') : ''}>${l}</option>`)}</select>
    ${hint ? html`<div class="field__hint">${hint}</div>` : ''}${errSlot(id, name)}</div>`;
}
export function textareaField({ name, label, value = '', hint = '', placeholder = '', cls = '' }) {
  const id = `f-${name}`;
  return html`<div class="field ${cls}"><label for="${id}">${label}</label><textarea class="textarea" id="${id}" name="${name}" ${placeholder ? raw(`placeholder="${esc(placeholder)}"`) : ''} aria-describedby="${id}-err">${value}</textarea>${hint ? html`<div class="field__hint">${hint}</div>` : ''}${errSlot(id, name)}</div>`;
}
export const checkField = ({ name, label, checked = false, hint = '' }) => html`<label class="check"><input type="checkbox" name="${name}" ${checked ? raw('checked') : ''}><span>${label}${hint ? html`<br><span class="field__hint">${hint}</span>` : ''}</span></label>`;

/** Aplica mensagens de erro nos campos. errors: { nome: 'mensagem' }. Foca o primeiro com erro. Retorna true se não há erros. */
export function showErrors(form, errors) {
  let first = null;
  form.querySelectorAll('[data-error-for]').forEach((el) => {
    const name = el.dataset.errorFor; const msg = errors[name];
    const input = form.elements[name];
    if (msg) { el.hidden = false; el.replaceChildren(); el.insertAdjacentHTML('beforeend', String(icon('alert', { size: 14 }))); el.append(document.createTextNode(msg)); if (input) { input.setAttribute('aria-invalid', 'true'); first ??= input; } }
    else { el.hidden = true; el.textContent = ''; if (input && input.removeAttribute) input.removeAttribute('aria-invalid'); }
  });
  const general = form.querySelector('[data-error-general]');
  if (general) { general.hidden = !errors._general; general.textContent = errors._general ?? ''; }
  if (first) first.focus();
  return !first && !errors._general;
}
export const formData = (form) => Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));

/* ---------- avisos rápidos ---------- */
export function toast(message, tone = 'ok') {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.className = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const el = document.createElement('div'); el.className = `toast toast--${tone}`;
  el.insertAdjacentHTML('beforeend', String(icon(tone === 'error' ? 'alert' : tone === 'info' ? 'info' : 'check', { size: 18 })));
  const span = document.createElement('span'); span.textContent = message; el.append(span); box.append(el);
  setTimeout(() => el.remove(), tone === 'error' ? 6500 : 4200);
}

/* ---------- diálogos (usa o <dialog> nativo: já prende o foco e fecha com Esc) ---------- */
export function openDialog({ title, subtitle = '', body, footer = '', size = '', formName = '', labelId = 'dlg-title' }) {
  const dlg = document.createElement('dialog');
  dlg.className = `dialog ${size ? 'dialog--' + size : ''}`; dlg.setAttribute('aria-labelledby', labelId);
  const inner = html`<div class="dialog__head"><div><h2 id="${labelId}">${title}</h2>${subtitle ? html`<p>${subtitle}</p>` : ''}</div><button type="button" class="icon-btn" data-action="close-dialog" aria-label="Fechar">${icon('x')}</button></div>`;
  dlg.innerHTML = formName
    ? String(html`<form class="dialog__form" data-form="${formName}" novalidate>${inner}<div class="dialog__body">${body}</div><div class="dialog__foot">${footer}</div></form>`)
    : String(html`${inner}<div class="dialog__body">${body}</div>${footer ? html`<div class="dialog__foot">${footer}</div>` : ''}`);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg); dlg.showModal();
  return dlg;
}
export const closeDialog = (el) => (el.closest ? el.closest('dialog') : el)?.close();
export const dialogFoot = (submitLabel, { danger = false } = {}) => html`<button type="button" class="btn" data-action="close-dialog">Cancelar</button><button type="submit" class="btn ${danger ? 'btn--accent' : 'btn--primary'}">${submitLabel}</button>`;
export const confirmDialog = ({ title, text, confirmLabel, danger = true, onConfirm }) => {
  const dlg = openDialog({ title, body: html`<p>${text}</p>`, footer: html`<button type="button" class="btn" data-action="close-dialog">Voltar</button><button type="button" class="btn ${danger ? 'btn--accent' : 'btn--primary'}" id="confirm-yes">${confirmLabel}</button>` });
  dlg.querySelector('#confirm-yes').addEventListener('click', () => { dlg.close(); onConfirm(); });
};

/* ---------- abas ---------- */
export const tabs = (items, current, action = 'tab') => html`<div class="tabs" role="tablist">${items.map(([k, l]) => html`<button class="tab" role="tab" aria-selected="${k === current}" data-action="${action}" data-tab="${k}">${l}</button>`)}</div>`;
export const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const toneOf = (key) => { let h = 0; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) % 6; return h + 1; };

/** Marca do estabelecimento: a logo enviada, ou o ícone padrão. */
export const bizMark = (b, size = 18) => (b?.logo ? html`<img class="biz-logo" src="${b.logo}" alt="">` : html`<span class="biz-dot">${icon('store', { size })}</span>`);
