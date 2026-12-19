// Equipe e entregas: motoboy (valor por entrega) e diárias da equipe, por estabelecimento.
// Esses custos entram no lucro estimado. Mudar o valor vale só daqui para frente: vendas já feitas guardam o valor da época.
import { html } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, scopeId, activeBusiness, opsOf, updateBusinessOps, emit } from '../store.js';
import { pageHead, card, banner, actions, forms, field, moneyField, selectField, showErrors, formData, openDialog, closeDialog, dialogFoot, toast, money } from '../ui/kit.js';
import { needBusiness } from '../ui/common.js';
import { formatBRL, parseBRL } from '../lib/money.js';

const WEEK = [1, 2, 3, 4, 5, 6, 7].map((n) => [String(n), n === 1 ? '1 dia por semana' : `${n} dias por semana`]);
const monthly = (p) => Math.round((p.dailyCents * p.daysPerWeek * 30) / 7);
const fmtC = (c) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');

export function render() {
  if (scopeId() === null) return needBusiness('Equipe e entregas');
  const b = activeBusiness(); const ops = opsOf(b); const total = ops.staff.reduce((s, p) => s + monthly(p), 0);
  return html`<div class="stack">${pageHead('Equipe e entregas', `Custos de ${b.name} que entram no cálculo do lucro: motoboy e diárias.`)}
    ${banner('info', html`<strong>Atenção para não contar duas vezes.</strong> Se você já lança salários ou o motoboy como despesa em “Despesas”, não repita aqui. Aqui o Custify calcula o custo automaticamente.`)}
    ${card({ title: 'Motoboy (entrega própria)', sub: 'Valor que você paga ao motoboy por entrega. Em cada venda você marca se houve entrega com motoboy.', body: html`<form class="form" data-form="ops-motoboy" novalidate>
      ${moneyField({ name: 'motoboy', label: 'Valor por entrega', value: fmtC(ops.motoboyPerDeliveryCents), hint: 'Deixe em branco ou zero se você não paga por entrega. Se o motoboy recebe diária, cadastre-o em “Diárias da equipe”.' })}
      <div><button class="btn btn--primary" type="submit">Salvar valor do motoboy</button></div></form>` })}
    ${card({ title: 'Diárias da equipe', sub: 'Quanto cada pessoa recebe por dia trabalhado e quantos dias por semana.', head: html`<button class="btn btn--primary btn--sm" data-action="staff-new">${icon('plus', { size: 16 })}Adicionar pessoa</button>`, body: ops.staff.length ? html`<div class="list">${ops.staff.map((p) => html`<div class="list__row"><span><strong>${p.role}</strong><span class="sub">${formatBRL(p.dailyCents)} por dia · ${p.daysPerWeek} ${p.daysPerWeek === 1 ? 'dia' : 'dias'} por semana · cerca de ${formatBRL(monthly(p))} por mês</span></span><button class="btn btn--sm" data-action="staff-edit" data-id="${p.id}">${icon('edit', { size: 16 })}Editar</button></div>`)}
      <div class="list__row total"><span>Total estimado por mês (30 dias)<span class="sub">Estimativa: o Custify não sabe em quais dias cada pessoa realmente trabalhou.</span></span>${money(total)}</div></div>`
      : html`<p class="muted">Ninguém cadastrado ainda. Adicione, por exemplo, “Chapeiro”, “Ajudante” ou “Motoboy” com o valor da diária.</p>` })}</div>`;
}

const staffBody = (p) => html`<div class="form">${field({ name: 'role', label: 'Função ou nome', required: true, value: p?.role ?? '', placeholder: 'Ex.: Chapeiro, Ajudante, Motoboy', maxlength: 60 })}
  ${moneyField({ name: 'daily', label: 'Valor da diária', required: true, value: fmtC(p?.dailyCents) })}
  ${selectField({ name: 'days', label: 'Quantos dias trabalha', required: true, value: String(p?.daysPerWeek ?? 5), options: WEEK })}</div>`;
let editingStaff = null;
actions['staff-new'] = () => { editingStaff = null; openDialog({ title: 'Adicionar pessoa', subtitle: 'O custo entra no lucro dia a dia, a partir de hoje.', formName: 'ops-staff', body: staffBody(null), footer: dialogFoot('Adicionar'), labelId: 'staff-title' }); };
actions['staff-edit'] = (el) => {
  const p = opsOf(activeBusiness()).staff.find((x) => x.id === el.dataset.id); editingStaff = p.id;
  openDialog({ title: p.role, subtitle: 'Alterar vale daqui para frente.', formName: 'ops-staff', body: staffBody(p), footer: html`<button type="button" class="btn btn--ghost" data-action="staff-del">Remover</button>${dialogFoot('Salvar')}`, labelId: 'staff-title' });
};
actions['staff-del'] = (el) => { const b = activeBusiness(); const ops = opsOf(b); updateBusinessOps(b.id, { ...ops, staff: ops.staff.filter((x) => x.id !== editingStaff) }); closeDialog(el); toast('Pessoa removida da equipe.'); emit(); };
forms['ops-staff'] = (f) => {
  const d = formData(f); const e = {}; const daily = parseBRL(d.daily);
  if (!d.role) e.role = 'Informe a função ou o nome.';
  if (daily === null || daily <= 0) e.daily = 'Informe o valor da diária em reais.';
  if (!showErrors(f, e)) return;
  const b = activeBusiness(); const ops = opsOf(b); const person = { id: editingStaff, role: d.role, dailyCents: daily, daysPerWeek: Number(d.days) };
  updateBusinessOps(b.id, { ...ops, staff: editingStaff ? ops.staff.map((x) => (x.id === editingStaff ? person : x)) : [...ops.staff, person] });
  closeDialog(f); toast('Equipe atualizada.'); emit();
};
forms['ops-motoboy'] = (f) => {
  const d = formData(f); const v = d.motoboy ? parseBRL(d.motoboy) : 0;
  if (!showErrors(f, v === null ? { motoboy: 'Digite um valor em reais, como 6,00.' } : {})) return;
  const b = activeBusiness(); updateBusinessOps(b.id, { ...opsOf(b), motoboyPerDeliveryCents: v }); toast('Valor do motoboy salvo. Vale para as próximas vendas.'); emit();
};
