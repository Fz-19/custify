// Canais e taxas: cada estabelecimento informa os valores do PRÓPRIO contrato. Nada é presumido.
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { chanMark } from '../ui/logo.js';
import { readLogo } from '../lib/image.js';
import { state, scopeId, channels as scoped, saveChannel, addChannel, emit } from '../store.js';
import { kpi, card, pageHead, badge, actions, forms, lives, field, moneyField, pctField, selectField, textareaField, banner, showErrors, formData, openDialog, closeDialog, dialogFoot, toast, initials, toneOf } from '../ui/kit.js';
import { needBusiness } from '../ui/common.js';
import { formatBRL, formatPct, parseBRL, parsePct } from '../lib/money.js';
import { makeFeeSnapshot } from '../lib/finance.js';
import { formatDate } from '../lib/dates.js';
import { required, pct as vPct, money as vMoney } from '../lib/validate.js';

const fmtC = (c) => (c / 100).toFixed(2).replace('.', ',');
const fmtP = (bp) => (bp ? String(bp / 100).replace('.', ',') : '');

export function render() {
  if (scopeId() === null) return html`<div class="stack">${pageHead('Canais e taxas', 'Taxas configuradas por estabelecimento e por contrato.')}${needBusiness('Canais e taxas')}</div>`;
  const list = scoped(); const unconf = list.filter((c) => c.active && !c.fees.configured).length;
  return html`<div class="stack">${pageHead('Canais e taxas', 'Informe as taxas do seu contrato com cada canal. O Custify não presume percentuais iguais para todos.', html`<button class="btn btn--primary" data-action="new-channel">${icon('plus', { size: 18 })}Canal personalizado</button>`)}
    ${banner('info', html`Alterar uma taxa vale só para <strong>vendas novas</strong>. As vendas antigas guardam as taxas do dia em que foram feitas. Se algum canal estiver sem taxas, o resultado das vendas dele é <em>estimado</em>.`)}
    ${unconf ? banner('estimate', html`<strong>${unconf} canal(is) ativo(s) sem taxas configuradas.</strong> Configure para um lucro mais fiel.`, 'alert') : ''}
    <div class="channels-grid">${list.map((c) => { const f = c.fees; return html`<article class="card channel-card"><div class="row row--between"><div class="row">${chanMark(c.name, toneOf(c.name))}<div><h2 class="card__title">${c.name}</h2><span class="muted">${c.kind === 'marketplace' ? 'Plataforma de pedidos' : 'Canal direto'}</span><label class="linklike chan-logo-up">${c.logo ? 'Trocar logo' : 'Enviar logo'}<input type="file" class="visually-hidden" accept="image/png,image/jpeg,image/webp" data-live="chan-logo" data-name="${c.name}" aria-label="Enviar logo do canal ${c.name}"></label>${c.logo ? html`<button type="button" class="linklike" data-action="chan-logo-rm" data-name="${c.name}">Remover logo</button>` : ''}</div></div>${c.active ? (f.configured ? badge('Taxas configuradas', 'ok') : badge('Sem taxas', 'wait')) : badge('Inativo')}</div>
      ${f.configured ? html`<dl><div><dt>Comissão</dt><dd>${formatPct(f.commissionBp)} ${f.commissionBp ? html`<span class="faint">(${f.commissionBase === 'gross' ? 'sobre o bruto' : 'após desconto'})</span>` : ''}</dd></div><div><dt>Taxa de pagamento</dt><dd>${formatPct(f.paymentBp)}</dd></div><div><dt>Valor fixo por pedido</dt><dd>${formatBRL(f.fixedCents)}</dd></div><div><dt>Mensalidade</dt><dd>${formatBRL(f.monthlyCents)}</dd></div></dl>${f.promoBp || f.promoNote ? html`<p class="muted">Promoções: ${f.promoBp ? `${formatPct(f.promoBp)} custeado por você. ` : ''}${f.promoNote}</p>` : ''}${f.notes ? html`<p class="muted">${f.notes}</p>` : ''}<p class="faint">Valores de exemplo na demonstração. ${c.history.length > 1 ? `${c.history.length} versões de contrato registradas.` : ''}</p>`
        : html`<p class="muted">Nenhuma taxa informada. Se este canal cobra comissão ou taxas, informe os valores do seu contrato.</p>`}
      <div class="row"><button class="btn btn--primary btn--sm" data-action="chan-edit" data-id="${c.id}">${icon('sliders', { size: 16 })}Configurar taxas</button><button class="btn btn--sm" data-action="chan-toggle" data-id="${c.id}">${c.active ? 'Desativar' : 'Ativar'}</button></div></article>`; })}</div></div>`;
}
actions['chan-toggle'] = (el) => { const c = state.db.channels.find((x) => x.id === el.dataset.id); saveChannel(c.id, { active: !c.active }); toast(`${c.name} ${c.active ? 'ativado' : 'desativado'}.`); emit(); };
actions['new-channel'] = () => openDialog({ title: 'Novo canal personalizado', subtitle: 'Ex.: Cardápio digital próprio, Telegram, evento…', formName: 'channel-new', body: field({ name: 'name', label: 'Nome do canal', required: true, maxlength: 40 }), footer: dialogFoot('Criar canal'), labelId: 'chn-title' });
forms['channel-new'] = (f) => { const d = formData(f); if (!showErrors(f, required(d.name) ? { name: 'Dê um nome ao canal.' } : {})) return; if (state.db.channels.some((c) => c.businessId === scopeId() && c.name.toLowerCase() === d.name.toLowerCase())) return showErrors(f, { name: 'Já existe um canal com esse nome.' }); addChannel({ businessId: scopeId(), name: d.name }); closeDialog(f); toast('Canal criado. Agora informe as taxas.'); emit(); };

let editing = null;
function feeBody(c, v) {
  const snap = makeFeeSnapshot({ grossCents: 10000, discountCents: 0, fees: { configured: true, commissionBp: parsePct(v.commission || '0') ?? 0, commissionBase: v.base, paymentBp: parsePct(v.payment || '0') ?? 0, fixedCents: parseBRL(v.fixed || '0') ?? 0, promoBp: parsePct(v.promo || '0') ?? 0 } });
  return html`<div class="form"><div class="form-grid form-grid--2">
    ${pctField({ name: 'commission', label: 'Comissão', value: v.commission, hint: 'Percentual cobrado sobre cada pedido.', attrs: 'data-live="fee-calc"' })}
    ${selectField({ name: 'base', label: 'Comissão calculada sobre', value: v.base, options: [['net', 'Valor após desconto (padrão)'], ['gross', 'Valor bruto do pedido']], attrs: 'data-live="fee-calc"' })}
    ${pctField({ name: 'payment', label: 'Taxa de pagamento', value: v.payment, hint: 'Cartão, Pix ou pagamento online.', attrs: 'data-live="fee-calc"' })}
    ${moneyField({ name: 'fixed', label: 'Valor fixo por pedido', value: v.fixed, attrs: 'data-live="fee-calc"' })}
    ${pctField({ name: 'promo', label: 'Promoções custeadas por você', value: v.promo, hint: 'Parte do valor do pedido que você paga em cupons/campanhas.', attrs: 'data-live="fee-calc"' })}
    ${moneyField({ name: 'monthly', label: 'Mensalidade do canal', value: v.monthly, hint: 'Não entra em cada venda: lance como despesa fixa em “Despesas”.' })}</div>
    ${field({ name: 'promoNote', label: 'Detalhe das promoções (opcional)', value: v.promoNote })}${textareaField({ name: 'notes', label: 'Condições especiais do contrato (opcional)', value: v.notes })}
    <div class="preview" id="fee-preview" aria-live="polite"><strong>Exemplo: pedido de R$ 100,00</strong><div class="list"><div class="list__row"><span>Taxas somadas</span><strong>${formatBRL(snap.amounts.total)}</strong></div><div class="list__row"><span>Você recebe (antes dos custos)</span><strong>${formatBRL(10000 - snap.amounts.total)}</strong></div></div></div>
    ${c.history.length ? html`<div><h3 class="card__title">Versões anteriores</h3><div class="list mt-3">${[...c.history].reverse().map((h) => html`<div class="list__row"><span>Desde ${formatDate(h.validFrom)}</span><span class="muted">Comissão ${formatPct(h.fees.commissionBp)} · pagamento ${formatPct(h.fees.paymentBp)} · fixo ${formatBRL(h.fees.fixedCents)}</span></div>`)}</div></div>` : ''}</div>`;
}
const readFee = (f) => { const g = (n) => f.elements[n]?.value ?? ''; return { commission: g('commission'), base: g('base') || 'net', payment: g('payment'), fixed: g('fixed'), promo: g('promo'), monthly: g('monthly'), promoNote: g('promoNote'), notes: g('notes') }; };
actions['chan-edit'] = (el) => {
  const c = state.db.channels.find((x) => x.id === el.dataset.id); editing = c.id; const x = c.fees;
  const v = { commission: fmtP(x.commissionBp), base: x.commissionBase, payment: fmtP(x.paymentBp), fixed: x.fixedCents ? fmtC(x.fixedCents) : '', promo: fmtP(x.promoBp), monthly: x.monthlyCents ? fmtC(x.monthlyCents) : '', promoNote: x.promoNote ?? '', notes: x.notes ?? '' };
  openDialog({ title: `Taxas — ${c.name}`, subtitle: 'Use os valores do seu contrato. A mudança vale para as próximas vendas.', size: 'wide', formName: 'fees', body: feeBody(c, v), footer: dialogFoot('Salvar taxas'), labelId: 'fee-title' });
};
lives['fee-calc'] = (el) => { const f = el.closest('form'); const c = state.db.channels.find((x) => x.id === editing); const tmp = document.createElement('div'); tmp.innerHTML = String(feeBody(c, readFee(f))); f.querySelector('#fee-preview').innerHTML = tmp.querySelector('#fee-preview').innerHTML; };
forms.fees = (f) => {
  const v = readFee(f); const e = {};
  for (const k of ['commission', 'payment', 'promo']) if (v[k] && vPct(v[k])) e[k] = vPct(v[k]);
  for (const k of ['fixed', 'monthly']) if (v[k] && vMoney(v[k], { allowZero: true })) e[k] = vMoney(v[k], { allowZero: true });
  if (!showErrors(f, e)) return;
  saveChannel(editing, { fees: { configured: true, commissionBp: parsePct(v.commission || '0'), commissionBase: v.base, paymentBp: parsePct(v.payment || '0'), fixedCents: parseBRL(v.fixed || '0'), promoBp: parsePct(v.promo || '0'), monthlyCents: parseBRL(v.monthly || '0'), promoNote: v.promoNote, notes: v.notes } });
  closeDialog(f); toast('Taxas salvas. Valem para as próximas vendas; as antigas não mudam.'); emit();
};

// A logo vale para todos os canais de mesmo nome dos seus estabelecimentos (iFood, WhatsApp...).
const setLogo = (name, logo) => { state.db.channels.filter((c) => c.name.toLowerCase() === name.toLowerCase()).forEach((c) => saveChannel(c.id, { logo })); emit(); };
lives['chan-logo'] = async (el) => { const f = el.files?.[0]; if (!f) return; try { setLogo(el.dataset.name, await readLogo(f)); toast('Logo salva.'); } catch (e) { toast(e.message, 'error'); } };
actions['chan-logo-rm'] = (el) => { setLogo(el.dataset.name, ''); toast('Logo removida.'); };
