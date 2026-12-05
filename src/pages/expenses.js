// Despesas fixas e variáveis, pagas e pendentes, com recorrência, anexos e rateio entre estabelecimentos.
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, scopeId, expenses as scopedExp, getRange, summary, saveExpense, markExpensePaid, bizName, emit } from '../store.js';
import { kpi, card, pageHead, badge, actions, forms, lives, field, moneyField, pctField, selectField, textareaField, checkField, tabs, banner, showErrors, formData, openDialog, closeDialog, dialogFoot, toast, emptyState, money } from '../ui/kit.js';
import { periodBar, periodLabel } from '../ui/common.js';
import { formatBRL, parseBRL, parsePct, formatPct } from '../lib/money.js';
import { expenseShare, isPaid } from '../lib/finance.js';
import { inRange, formatDate, toISODate, isValidISODate, diffDays } from '../lib/dates.js';
import { EXPENSE_CATEGORIES } from '../data/demo.js';
import { required } from '../lib/validate.js';

let tab = 'all';
const today = () => toISODate(new Date());
const fmtC = (c) => (c / 100).toFixed(2).replace('.', ',');
const statusBadge = (e) => isPaid(e) ? badge('Paga', 'ok') : e.dueOn < today() ? badge('Vencida', 'bad') : diffDays(e.dueOn, today()) <= 7 ? badge('Vence em breve', 'wait') : badge('Pendente', 'wait');

export function render() {
  const range = getRange(); const s = summary(range);
  const list = scopedExp().filter((e) => inRange(e.dueOn, range) && (tab === 'all' || (tab === 'paid' ? isPaid(e) : !isPaid(e))));
  const fixed = scopedExp().filter((e) => inRange(e.dueOn, range) && e.kind === 'fixa').reduce((a, e) => a + expenseShare(e, scopeId()), 0);
  const all = scopeId() === null;
  return html`<div class="stack">${pageHead('Despesas', 'Registre custos fixos e variáveis para ver o resultado real.', html`<button class="btn btn--primary" data-action="new-expense">${icon('plus', { size: 18 })}Nova despesa</button>`)}
    ${periodBar()}
    ${banner('info', html`<strong>Compras de ingredientes não são despesa aqui.</strong> Elas entram no estoque e viram custo quando o produto é vendido — assim o gasto não é contado duas vezes. Mensalidades de plataformas entram aqui, como despesa fixa.`)}
    <div class="grid grid--kpi">${kpi({ tone: 'cream', ico: 'receipt', label: 'Despesas do período', value: formatBRL(s.expensesCents), hint: `Por vencimento · ${periodLabel()}` })}${kpi({ tone: 'plain', ico: 'check', label: 'Pagas', value: formatBRL(s.expensesPaidCents), hint: s.expensesCents ? `${Math.round((s.expensesPaidCents / s.expensesCents) * 100)}% do total` : '' })}
      ${kpi({ tone: s.payables.overdueCents ? 'alert' : 'plain', ico: 'clock', label: 'A pagar (pendentes)', value: formatBRL(s.payables.totalCents), hint: s.payables.overdueCents ? `${formatBRL(s.payables.overdueCents)} vencidas` : 'Nenhuma vencida' })}${kpi({ tone: 'plain', ico: 'layers', label: 'Despesas fixas', value: formatBRL(fixed), hint: 'Aluguel, folha, energia e outras' })}</div>
    <section class="card card--flush"><div class="toolbar">${tabs([['all', 'Todas'], ['pending', 'Pendentes'], ['paid', 'Pagas']], tab, 'exp-tab')}</div>
    ${list.length ? html`<div class="table-wrap"><table class="table rtable"><caption class="visually-hidden">Lançamentos de despesas</caption><thead><tr><th>Descrição</th><th>Categoria</th><th>Tipo</th><th>Vencimento</th>${all ? html`<th>Negócio</th>` : ''}<th class="num">Valor</th><th>Situação</th><th><span class="visually-hidden">Ações</span></th></tr></thead><tbody>
      ${list.map((e) => html`<tr class="is-click" tabindex="0" data-action="exp-open" data-id="${e.id}" aria-label="Abrir ${e.description}"><td class="cell-main" data-label=""><strong>${e.description}</strong>${e.recurrence ? html` <span class="faint" title="Recorrência ${e.recurrence}">${icon('refresh', { size: 14 })}</span>` : ''}${e.attachments?.length ? html` <span class="faint" title="${e.attachments.length} anexo(s)">${icon('paperclip', { size: 14 })}</span>` : ''}</td><td data-label="Categoria">${e.category}</td><td data-label="Tipo">${e.kind === 'fixa' ? 'Fixa' : 'Variável'}</td><td data-label="Vencimento">${formatDate(e.dueOn)}</td>${all ? html`<td data-label="Negócio">${e.allocations ? 'Rateio' : bizName(e.businessId)}</td>` : ''}<td class="num" data-label="Valor">${money(expenseShare(e, scopeId()))}${e.allocations && !all ? html`<span class="faint"> (de ${formatBRL(e.amountCents)})</span>` : ''}</td><td data-label="Situação">${statusBadge(e)}</td>
      <td data-label="">${!isPaid(e) ? html`<button class="btn btn--sm" data-action="exp-pay" data-id="${e.id}">Marcar como paga</button>` : ''}</td></tr>`)}</tbody></table></div>` : emptyState({ ico: 'receipt', title: 'Nenhuma despesa neste filtro', text: 'Mude o período ou lance uma nova despesa.', action: html`<button class="btn btn--primary" data-action="new-expense">${icon('plus', { size: 18 })}Nova despesa</button>` })}</section></div>`;
}
actions['exp-tab'] = (el) => { tab = el.dataset.tab; emit(); };
actions['exp-pay'] = (el, ev) => { ev.stopPropagation(); markExpensePaid(el.dataset.id); toast('Despesa marcada como paga.'); emit(); };
actions['new-expense'] = () => openExpense();
actions['exp-open'] = (el, ev) => { if (ev.target.closest('button')) return; openExpense(el.dataset.id); };
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('tr[data-action="exp-open"]')) { e.preventDefault(); openExpense(e.target.dataset.id); } });

let editing = null;
const MAX_FILE = 5 * 1024 * 1024; const OK_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];
function body(v) {
  const bizs = state.db.businesses;
  return html`<div class="form"><div class="banner banner--error" data-error-general hidden></div><div class="form-grid form-grid--2">
    ${field({ name: 'description', label: 'Descrição', required: true, value: v.description, cls: 'span-2', maxlength: 100 })}
    ${selectField({ name: 'kind', label: 'Tipo', required: true, value: v.kind, options: [['fixa', 'Fixa (todo mês)'], ['variável', 'Variável']] })}
    ${selectField({ name: 'category', label: 'Categoria', required: true, value: v.category, options: EXPENSE_CATEGORIES.map((c) => [c, c]) })}
    ${moneyField({ name: 'amount', label: 'Valor total', required: true, value: v.amount })}
    ${field({ name: 'dueOn', label: 'Vencimento', type: 'date', required: true, value: v.dueOn })}
    ${selectField({ name: 'recurrence', label: 'Recorrência', value: v.recurrence, options: [['', 'Não se repete'], ['semanal', 'Toda semana'], ['mensal', 'Todo mês'], ['anual', 'Todo ano']] })}
    ${selectField({ name: 'owner', label: 'Pertence a', required: true, value: v.owner, options: [...bizs.map((b) => [b.id, b.name]), ['split', 'Ratear entre estabelecimentos']], attrs: 'data-live="exp-owner"' })}</div>
    ${v.owner === 'split' ? html`<fieldset class="fieldset"><legend>Rateio (soma = 100%)</legend><div class="form-grid form-grid--2">${bizs.map((b) => pctField({ name: `w_${b.id}`, label: b.name, value: v.weights[b.id] ?? '' }))}</div><div class="field__error mt-3" data-error-for="weights" hidden></div><p class="field__hint mt-3">Cada estabelecimento recebe sua parte no resultado. No painel consolidado a despesa é contada uma única vez.</p></fieldset>` : ''}
    <fieldset class="fieldset"><legend>Pagamento</legend><label class="check"><input type="checkbox" name="paid" ${v.paid ? raw('checked') : ''} data-live="exp-paid"><span>Esta despesa já foi paga</span></label>${v.paid ? html`<div class="mt-3">${field({ name: 'paidOn', label: 'Data do pagamento', type: 'date', value: v.paidOn })}</div>` : ''}</fieldset>
    <div class="field"><label for="f-files">Anexos (boleto, nota, comprovante)</label><input class="input" id="f-files" name="files" type="file" multiple accept=".pdf,.png,.jpg,.jpeg" aria-describedby="f-files-hint f-files-err"><div class="field__hint" id="f-files-hint">PDF, PNG ou JPG, até 5 MB cada. Nesta demonstração só o nome do arquivo é guardado; na versão conectada, os anexos ficam em armazenamento privado.</div><div class="field__error" id="f-files-err" data-error-for="files" hidden></div>${v.attachments.length ? html`<div class="pill-row mt-3">${v.attachments.map((a) => html`<span class="file-chip">${icon('paperclip', { size: 14 })}${a.name}</span>`)}</div>` : ''}</div>
    ${textareaField({ name: 'notes', label: 'Observações', value: v.notes })}</div>`;
}
const read = (f) => { const g = (n) => f.elements[n]?.value ?? ''; const weights = {}; state.db.businesses.forEach((b) => { if (f.elements[`w_${b.id}`]) weights[b.id] = g(`w_${b.id}`); }); return { description: g('description'), kind: g('kind') || 'fixa', category: g('category'), amount: g('amount'), dueOn: g('dueOn'), recurrence: g('recurrence'), owner: g('owner'), weights, paid: !!f.elements.paid?.checked, paidOn: g('paidOn') || today(), notes: g('notes'), attachments: f._att ?? [] }; };
function openExpense(id = null) {
  editing = id; const e = id ? state.db.expenses.find((x) => x.id === id) : null;
  const weights = {}; e?.allocations?.forEach((a) => { weights[a.businessId] = String(a.weight / 100).replace('.', ','); });
  const v = e ? { description: e.description, kind: e.kind, category: e.category, amount: fmtC(e.amountCents), dueOn: e.dueOn, recurrence: e.recurrence ?? '', owner: e.allocations ? 'split' : e.businessId, weights, paid: isPaid(e), paidOn: e.paidOn ?? today(), notes: e.notes ?? '', attachments: e.attachments ?? [] }
    : { description: '', kind: 'variável', category: 'Outros', amount: '', dueOn: today(), recurrence: '', owner: scopeId() ?? state.db.businesses[0].id, weights: {}, paid: false, paidOn: today(), notes: '', attachments: [] };
  const dlg = openDialog({ title: e ? 'Editar despesa' : 'Nova despesa', subtitle: 'Fixas e variáveis, pagas e pendentes.', size: 'wide', formName: 'expense', body: body(v), footer: dialogFoot(e ? 'Salvar alterações' : 'Lançar despesa'), labelId: 'exp-title' });
  dlg.querySelector('form')._att = v.attachments;
}
const redraw = (el) => { const f = el.closest('form'); const v = read(f); f._att = v.attachments; f.querySelector('.dialog__body').innerHTML = String(body(v)); };
lives['exp-owner'] = redraw; lives['exp-paid'] = redraw;
forms.expense = (f) => {
  const v = read(f); const e = {}; const amount = parseBRL(v.amount);
  if (required(v.description)) e.description = 'Descreva a despesa.'; if (amount === null || amount <= 0) e.amount = 'Informe o valor total.'; if (!isValidISODate(v.dueOn)) e.dueOn = 'Informe o vencimento.';
  if (v.paid && !isValidISODate(v.paidOn)) e.paidOn = 'Informe a data do pagamento.';
  let allocations = null;
  if (v.owner === 'split') { const ws = state.db.businesses.map((b) => ({ businessId: b.id, weight: parsePct(v.weights[b.id] || '0') })); if (ws.some((w) => w.weight === null)) e.weights = 'Digite percentuais válidos.'; else if (ws.reduce((s, w) => s + w.weight, 0) !== 10000) e.weights = 'Os percentuais do rateio precisam somar exatamente 100%.'; else allocations = ws.filter((w) => w.weight > 0); }
  const files = [...(f.elements.files?.files ?? [])]; const bad = files.find((x) => !OK_TYPES.includes(x.type) || x.size > MAX_FILE); if (bad) e.files = `“${bad.name}” não é aceito. Use PDF, PNG ou JPG de até 5 MB.`;
  if (!showErrors(f, e)) return;
  saveExpense({ businessId: v.owner === 'split' ? null : v.owner, allocations, description: v.description, kind: v.kind, category: v.category, amountCents: amount, dueOn: v.dueOn, paidOn: v.paid ? v.paidOn : null, recurrence: v.recurrence || null, attachments: [...v.attachments, ...files.map((x) => ({ name: x.name, size: x.size }))], notes: v.notes }, editing);
  closeDialog(f); toast(editing ? 'Despesa atualizada.' : 'Despesa lançada.'); emit();
};
