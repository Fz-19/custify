// Campo "Logo do estabelecimento": escolher imagem, ver a prévia e remover.
import { html } from '../lib/html.js';
import { icon } from './icons.js';
import { actions, lives, initials } from './kit.js';
import { state } from '../store.js';
import { readLogo } from '../lib/image.js';

let ctl = { value: '', onChange: () => {} };
const previewHtml = (v) => (v ? `<img class="biz-logo biz-logo--lg" src="${v}" alt="Prévia da logo">` : '');
function paint() {
  const box = document.getElementById('logo-preview'); if (box) { box.innerHTML = ctl.value ? previewHtml(ctl.value) : ''; box.hidden = !ctl.value; }
  const rm = document.getElementById('logo-remove'); if (rm) rm.hidden = !ctl.value;
}
/** Registra qual tela está usando o campo e devolve o HTML dele. */
export function logoPicker(value, onChange) {
  ctl = { value: value ?? '', onChange };
  return html`<div class="field logo-picker"><label for="logo-file">Logo do estabelecimento (opcional)</label>
    <div class="logo-picker__row"><div id="logo-preview" class="logo-picker__preview" ${value ? '' : 'hidden'}>${value ? html`<img class="biz-logo biz-logo--lg" src="${value}" alt="Prévia da logo">` : ''}</div>
      <div class="stack"><input class="input" type="file" id="logo-file" accept="image/png,image/jpeg,image/webp" data-live="logo-file" aria-describedby="logo-msg">
        <button type="button" class="btn btn--ghost btn--sm" id="logo-remove" data-action="logo-remove" ${value ? '' : 'hidden'}>${icon('trash', { size: 16 })}Remover logo</button></div></div>
    <div class="field__hint" id="logo-msg" role="status">PNG, JPG ou WebP, até 5 MB. Aparece no menu, nos cartões e nos comprovantes. Você pode trocar depois em Meus deliverys.</div></div>`;
}
const say = (t, err = false) => { const m = document.getElementById('logo-msg'); if (m) { m.textContent = t; m.classList.toggle('field__error', err); } };
lives['logo-file'] = async (el) => {
  const file = el.files?.[0]; if (!file) return;
  try { ctl.value = await readLogo(file); ctl.onChange(ctl.value); paint(); say('Logo pronta. Ela é reduzida automaticamente para ficar leve.'); }
  catch (e) { el.value = ''; say(e.message, true); }
};
actions['logo-remove'] = () => { ctl.value = ''; ctl.onChange(''); const f = document.getElementById('logo-file'); if (f) f.value = ''; paint(); say('Logo removida.'); };

/** Marca de um canal de venda: a logo enviada (vale para todos os canais de mesmo nome) ou as iniciais. */
export function chanMark(name, tone = 1) {
  const logo = state.db.channels.find((c) => c.name.toLowerCase() === String(name).toLowerCase() && c.logo)?.logo;
  return logo ? html`<span class="chan-badge chan-badge--logo"><img src="${logo}" alt="${name}"></span>` : html`<span class="chan-badge tone-${tone}" aria-hidden="true">${initials(name)}</span>`;
}
