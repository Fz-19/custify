// Comanda do pedido: imprimir (impressora comum ou térmica de 80 mm) ou anotar à mão, para quem não tem impressora.
import { html } from '../lib/html.js';
import { icon } from './icons.js';
import { state, opsOf } from '../store.js';
import { openDialog, closeDialog, actions, forms, toast } from './kit.js';
import { formatBRL } from '../lib/money.js';

const two = (n) => String(n).padStart(2, '0');
const when = (iso) => { const d = new Date(iso); return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`; };
function data(sale) {
  const biz = state.db.businesses.find((b) => b.id === sale.businessId); const ch = state.db.channels.find((c) => c.id === sale.channelId);
  const moto = opsOf(biz).staff.find((p) => p.id === sale.motoboyId);
  return { biz, channel: ch?.name ?? '', moto: moto?.name ?? '' };
}
export function comandaText(sale) {
  const { biz, channel, moto } = data(sale); const L = [];
  L.push(biz.name.toUpperCase(), `PEDIDO #${sale.number}`, when(sale.at), `Canal: ${channel}`, sale.delivery ? `ENTREGA${moto ? ' · ' + moto : ''}` : 'RETIRADA / BALCÃO');
  if (sale.delivery) L.push(`Taxa de entrega: ${formatBRL(sale.deliveryCostCents ?? 0)}`);
  if (sale.customer) L.push(`Cliente: ${sale.customer}`);
  L.push('--------------------------------', ...sale.items.map((i) => `${i.qty}x ${i.name}`));
  if (sale.notes) L.push('--------------------------------', `OBS: ${sale.notes}`);
  L.push('--------------------------------', `Pagamento: ${sale.paymentMethod}`, `Total: ${formatBRL(sale.items.reduce((s, i) => s + i.qty * i.unitPriceCents, 0) - sale.discountCents)}`);
  return L.join('\n');
}
export const comandaHtml = (sale) => {
  const { biz, channel, moto } = data(sale);
  return html`<div class="comanda"><div class="comanda__biz">${biz.name}</div><div class="comanda__num">Pedido #${sale.number}</div>
    <div class="comanda__meta">${when(sale.at)} · ${channel}</div><div class="comanda__tag">${sale.delivery ? 'ENTREGA' + (moto ? ' · ' + moto : '') : 'RETIRADA / BALCÃO'}</div>
    ${sale.customer ? html`<div class="comanda__meta">Cliente: <strong>${sale.customer}</strong></div>` : ''}
    <ul class="comanda__items">${sale.items.map((i) => html`<li><strong>${i.qty}×</strong> ${i.name}</li>`)}</ul>
    ${sale.notes ? html`<div class="comanda__obs"><strong>OBS:</strong> ${sale.notes}</div>` : ''}
    ${sale.delivery ? html`<div class="comanda__meta">Taxa de entrega: <strong>${formatBRL(sale.deliveryCostCents ?? 0)}</strong></div>` : ''}<div class="comanda__meta">Pagamento: ${sale.paymentMethod}</div></div>`;
};
export function printComanda(sale) {
  const el = document.createElement('div'); el.id = 'comanda-print'; el.innerHTML = String(comandaHtml(sale)); document.body.append(el);
  document.body.classList.add('print-comanda');
  const done = () => { document.body.classList.remove('print-comanda'); el.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done); window.print(); setTimeout(() => { if (document.getElementById('comanda-print')) done(); }, 60000);
}
export function openComanda(sale) {
  const wa = `https://wa.me/?text=${encodeURIComponent(comandaText(sale))}`;
  const dlg = openDialog({ title: `Pedido #${sale.number} registrado`, subtitle: 'Comanda para a cozinha', formName: 'comanda-close', size: 'sm',
    body: html`<div id="comanda-box" data-sale="${sale.id}">${comandaHtml(sale)}</div>
      <div class="comanda-actions no-print"><button type="button" class="btn btn--primary" data-action="comanda-print" data-id="${sale.id}">${icon('file', { size: 18 })}Imprimir comanda</button>
        <button type="button" class="btn" data-action="comanda-note">${icon('edit', { size: 18 })}Anotar comanda (sem impressora)</button>
        <button type="button" class="btn" data-action="comanda-copy" data-id="${sale.id}">Copiar texto</button><a class="btn" href="${wa}" target="_blank" rel="noopener">Enviar por WhatsApp</a></div>
      <p class="field__hint" id="comanda-note-hint" hidden>Escreva isto no seu bloco ou papel: número do pedido, itens e observações. A letra grande ajuda a copiar.</p>`,
    footer: html`<button type="submit" class="btn btn--primary">Fechar</button>` });
  return dlg;
}
forms['comanda-close'] = (f) => closeDialog(f);
const find = (id) => state.db.sales.find((x) => x.id === id);
actions['comanda-open'] = (el) => { const s = find(el.dataset.id); if (s) openComanda(s); };
actions['comanda-print'] = (el) => { const s = find(el.dataset.id); if (s) printComanda(s); };
actions['comanda-note'] = (el) => { const d = el.closest('dialog'); const on = d.querySelector('#comanda-box').classList.toggle('comanda--note'); d.querySelector('#comanda-note-hint').hidden = !on; };
actions['comanda-copy'] = async (el) => { const s = find(el.dataset.id); if (!s) return; try { await navigator.clipboard.writeText(comandaText(s)); toast('Comanda copiada.'); } catch { toast('Não consegui copiar. Use “Anotar comanda”.', 'error'); } };
