// Comprovantes: extrato de ganhos de uma pessoa da equipe em um dia (diária + entregas), para enviar à pessoa.
// Não é um registro de pagamento: mostra quanto a pessoa ganhou no dia, calculado a partir do que está gravado nas vendas.
import { html, raw } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, scopeId, activeBusiness, opsOf } from '../store.js';
import { pageHead, card, banner, actions, lives, emptyState, badge, toast, money } from '../ui/kit.js';
import { needBusiness } from '../ui/common.js';
import { dayStatement } from '../lib/finance.js';
import { formatBRL } from '../lib/money.js';
import { formatDate, toISODate } from '../lib/dates.js';

const view = { personId: '', date: '', worked: true, note: '', bizId: '' };
const nameOf = (p) => p.name ?? p.role;
const today = () => toISODate(new Date());

function current() {
  const b = activeBusiness(); const staff = opsOf(b).staff;
  if (view.bizId !== b.id) Object.assign(view, { bizId: b.id, personId: '', note: '' });
  if (!view.date) view.date = today();
  const person = staff.find((p) => p.id === view.personId) ?? staff[0]; if (person && person.id !== view.personId) { view.personId = person.id; view.worked = (person.dailyCents ?? 0) > 0; }
  const st = person ? dayStatement({ person, date: view.date, sales: state.db.sales.filter((s) => s.businessId === b.id), worked: view.worked }) : null;
  return { b, staff, person, st };
}

function shareText({ b, person, st }) {
  const lines = ['COMPROVANTE DE GANHOS DO DIA', b.name, `Data: ${formatDate(view.date)}`, `Nome: ${nameOf(person)} (${person.kind === 'motoboy' ? 'Motoboy' : 'Diarista'})`];
  if (person.role) lines.push(`Função: ${person.role}`);
  lines.push('');
  if (st.dailyCents) lines.push(`Diária: ${formatBRL(st.dailyCents)}`);
  if (person.kind === 'motoboy') { lines.push(`Entregas: ${st.deliveries.length}${st.deliveries.length ? ` (${formatBRL(st.deliveriesCents)})` : ''}`); for (const d of st.deliveries) lines.push(`  Pedido #${d.number} às ${d.at.slice(11, 16)}: ${formatBRL(d.cents)}`); }
  lines.push('', `TOTAL: ${formatBRL(st.totalCents)}`);
  if (view.note.trim()) lines.push('', `Observações: ${view.note.trim()}`);
  lines.push('', 'Emitido pelo Custify');
  return lines.join('\n');
}

function boxHtml(c) {
  const { b, person, st } = c; const text = shareText(c);
  return html`<section class="card receipt" aria-label="Comprovante">
    <div class="card__body stack">
      <div class="receipt__head"><div class="row">${b.logo ? html`<img class="biz-logo biz-logo--lg" src="${b.logo}" alt="">` : ''}<div><span class="eyebrow">Comprovante de ganhos do dia</span><h2 class="card__title">${b.name}</h2></div></div><strong>${formatDate(view.date)}</strong></div>
      <dl class="kv"><dt>Nome</dt><dd>${nameOf(person)} ${badge(person.kind === 'motoboy' ? 'Motoboy' : 'Diarista', 'info')}</dd>${person.role ? html`<dt>Função</dt><dd>${person.role}</dd>` : ''}</dl>
      <div class="list">
        ${st.dailyCents ? html`<div class="list__row"><span>Diária</span>${money(st.dailyCents)}</div>` : html`<div class="list__row"><span>Diária</span><span class="muted">${(person.dailyCents ?? 0) > 0 ? 'Não trabalhou neste dia' : 'Sem diária'}</span></div>`}
        ${person.kind === 'motoboy' ? html`${st.deliveries.length ? st.deliveries.map((d) => html`<div class="list__row"><span>Entrega · pedido #${d.number}<span class="sub">${d.at.slice(11, 16)}</span></span>${money(d.cents)}</div>`) : html`<div class="list__row"><span>Entregas</span><span class="muted">Nenhuma entrega registrada para ${nameOf(person)} neste dia</span></div>`}
          <div class="list__row"><span>Total de entregas<span class="sub">${st.deliveries.length} ${st.deliveries.length === 1 ? 'entrega' : 'entregas'}</span></span>${money(st.deliveriesCents)}</div>` : ''}
        <div class="list__row total"><span>Total ganho no dia</span>${money(st.totalCents)}</div></div>
      ${view.note.trim() ? html`<div><h3 class="card__title">Observações</h3><p class="receipt__note">${view.note.trim()}</p></div>` : ''}
      <p class="field__hint">Emitido pelo Custify em ${new Date().toLocaleString('pt-BR')}. Este comprovante mostra o que foi ganho no dia; ele não registra o pagamento.</p>
    </div>
    <div class="card__foot no-print row"><button class="btn" data-action="comp-copy">${icon('copy', { size: 18 })}Copiar texto</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">${icon('link', { size: 18 })}Enviar por WhatsApp</a><button class="btn btn--primary" data-action="comp-print">${icon('printer', { size: 18 })}Imprimir / salvar PDF</button></div></section>`;
}

export function render() {
  if (scopeId() === null) return needBusiness('Comprovantes');
  const c = current();
  if (!c.staff.length) return html`<div class="stack">${pageHead('Comprovantes', 'Extrato de ganhos do dia de cada pessoa da equipe.')}<div class="card">${emptyState({ ico: 'users', title: 'Cadastre a equipe primeiro', text: 'Para emitir o comprovante, cadastre cada diarista e motoboy pelo nome em “Equipe e entregas”.', action: html`<a class="btn btn--primary" href="#/operacao">Ir para Equipe e entregas</a>` })}</div></div>`;
  const dailyOk = (c.person.dailyCents ?? 0) > 0;
  return html`<div class="stack">${pageHead('Comprovantes', `Extrato de ganhos do dia de cada pessoa de ${c.b.name}, para enviar a ela.`)}
    <section class="card no-print"><div class="card__body"><div class="form"><div class="form-grid form-grid--2">
      <div class="field"><label for="comp-person">Pessoa</label><select class="select" id="comp-person" data-live="comp-person">${c.staff.map((p) => html`<option value="${p.id}" ${p.id === c.person.id ? raw('selected') : ''}>${nameOf(p)} (${p.kind === 'motoboy' ? 'motoboy' : 'diarista'})</option>`)}</select></div>
      <div class="field"><label for="comp-date">Dia</label><input class="input" id="comp-date" type="date" value="${view.date}" max="${today()}" data-live="comp"></div></div>
      ${dailyOk ? html`<label class="check"><input type="checkbox" id="comp-worked" ${view.worked ? raw('checked') : ''} data-live="comp"><span>Trabalhou neste dia (conta a diária de ${formatBRL(c.person.dailyCents)})</span></label>` : ''}
      <div class="field"><label for="comp-note">Observações, o que a pessoa fez no dia (opcional)</label><textarea class="textarea" id="comp-note" data-live-input="comp" placeholder="Ex.: Ajudou na cozinha e na limpeza; 40 pizzas montadas.">${view.note}</textarea></div></div></div></section>
    <div id="comp-box">${boxHtml(c)}</div></div>`;
}

const refresh = () => { const box = document.getElementById('comp-box'); if (box) box.innerHTML = String(boxHtml(current())); };
const readControls = () => { const d = document.getElementById('comp-date'); if (d?.value) view.date = d.value; const w = document.getElementById('comp-worked'); if (w) view.worked = w.checked; view.note = document.getElementById('comp-note')?.value ?? view.note; };
lives.comp = () => { readControls(); refresh(); };
lives['comp-person'] = (el) => { view.personId = el.value; const p = opsOf(activeBusiness()).staff.find((x) => x.id === el.value); view.worked = (p?.dailyCents ?? 0) > 0; readControls(); window.dispatchEvent(new HashChangeEvent('hashchange')); };
actions['comp-print'] = () => window.print();
actions['comp-copy'] = async () => { const text = shareText(current()); try { await navigator.clipboard.writeText(text); toast('Texto copiado. É só colar na conversa.'); } catch { toast('Não foi possível copiar automaticamente. Use “Enviar por WhatsApp” ou imprima.', 'info'); } };
