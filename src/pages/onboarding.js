// Cadastro de um estabelecimento, passo a passo. Nesta versão grava só em memória (demonstração).
// Passos: negócio, região, canais, taxas de cada canal, entrega e diárias, ingredientes e primeiro produto
// (com o custo calculado na hora, conforme os ingredientes são informados), e revisão.
import { html, raw } from '../lib/html.js';
import { actions, forms, lives, field, moneyField, pctField, selectField, checkField, banner, showErrors, formData, toast } from '../ui/kit.js';
import { icon } from '../ui/icons.js';
import { logoPicker } from '../ui/logo.js';
import { BUSINESS_CATEGORIES, CHANNEL_CATALOG } from '../data/demo.js';
import { createBusiness, setActiveBusiness } from '../store.js';
import { required } from '../lib/validate.js';
import { formatBRL, formatPct, parseBRL, parsePct } from '../lib/money.js';
import { unitLabel, compatibleUnits } from '../lib/units.js';
import { recipeCost, productMarginBp } from '../lib/finance.js';

let deps = { go: (p) => { location.hash = '#/' + p; } };
export const init = (d) => { deps = d; };

const STEPS = ['Negócio', 'Região', 'Canais', 'Taxas', 'Equipe', 'Insumos', 'Produto', 'Revisão'];
const PURCHASE_UNITS = ['kg', 'g', 'l', 'ml', 'un'];
const blankStaff = () => ({ name: '', kind: 'diarista', daily: '', days: '5' });
const blankIng = () => ({ tmpId: `n${++seq}`, name: '', unit: 'kg', price: '' });
const blankLine = () => ({ tmpId: '', qty: '', unit: 'g' });
let seq = 0;
const fresh = () => ({ step: 1, logo: '', skip: {}, noMoto: false, noStaff: false, name: '', category: 'Pizzaria', city: '', channels: ['ifood', 'whatsapp', 'retirada'], fees: {}, motoboy: '', staff: [blankStaff()], ings: [blankIng(), blankIng(), blankIng()], prod: { name: '', category: '', price: '', yieldQty: '1', lossPct: '', packaging: '', lines: [blankLine(), blankLine()] } });
let draft = fresh();
const rerender = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const num = (v) => Number(String(v ?? '').replace(',', '.'));

/* ---------- leitura dos campos para o rascunho ---------- */
function capture(f) {
  const g = (n) => f.elements[n]?.value ?? '';
  if (draft.step === 1) Object.assign(draft, { name: g('name').trim(), category: g('category'), city: g('city').trim() });
  if (draft.step === 3) draft.channels = [...f.querySelectorAll('input[name=ch]:checked')].map((i) => i.value);
  if (draft.step === 4) for (const k of draft.channels) draft.fees[k] = { commission: g(`fee_${k}_commission`), payment: g(`fee_${k}_payment`), fixed: g(`fee_${k}_fixed`), monthly: g(`fee_${k}_monthly`), none: !!f.elements[`fee_${k}_none`]?.checked };
  if (draft.step === 5) { draft.noMoto = !!f.elements.noMoto?.checked; draft.noStaff = !!f.elements.noStaff?.checked; draft.motoboy = g('motoboy'); draft.staff = draft.staff.map((_, i) => ({ name: g(`st_name_${i}`), kind: g(`st_kind_${i}`) || 'diarista', daily: g(`st_daily_${i}`), days: g(`st_days_${i}`) || '5' })); }
  if (draft.step === 6) draft.ings = draft.ings.map((it, i) => ({ tmpId: it.tmpId, name: g(`in_name_${i}`), unit: g(`in_unit_${i}`) || 'kg', price: g(`in_price_${i}`) }));
  if (draft.step === 7) { const p = draft.prod; Object.assign(p, { name: g('p_name'), category: g('p_category'), price: g('p_price'), yieldQty: g('p_yield') || '1', lossPct: g('p_loss'), packaging: g('p_pack') }); p.lines = p.lines.map((_, i) => ({ tmpId: g(`l_ing_${i}`), qty: g(`l_qty_${i}`), unit: g(`l_unit_${i}`) || 'g' })); }
}
const validIngs = () => draft.ings.filter((i) => i.name.trim() && (parseBRL(i.price) ?? 0) > 0).map((i) => ({ tmpId: i.tmpId, name: i.name.trim(), unit: i.unit, priceCents: parseBRL(i.price) }));
const staffValid = () => draft.staff.filter((p) => p.name.trim() && ((parseBRL(p.daily) ?? 0) > 0 || p.kind === 'motoboy')).map((p) => ({ name: p.name.trim(), kind: p.kind, role: '', dailyCents: parseBRL(p.daily) ?? 0, daysPerWeek: Number(p.days) }));
const staffMonth = () => staffValid().reduce((s, p) => s + Math.round((p.dailyCents * p.daysPerWeek * 30) / 7), 0);

/** Calcula o custo do produto do rascunho com os ingredientes informados até agora. */
function productCalc() {
  const p = draft.prod; const ings = validIngs(); const byId = Object.fromEntries(ings.map((i) => [i.tmpId, { priceCents: i.priceCents, unit: i.unit }]));
  const lines = p.lines.filter((l) => l.tmpId && num(l.qty) > 0).map((l) => ({ ingredientId: l.tmpId, qty: num(l.qty), unit: l.unit }));
  const lossBp = Math.min(parsePct(p.lossPct || '0') ?? 0, 9900);
  const recipe = { lines, yieldQty: num(p.yieldQty) > 0 ? num(p.yieldQty) : 1, lossBp, packagingCents: parseBRL(p.packaging || '0') ?? 0 };
  const rc = recipeCost(recipe, byId); const price = parseBRL(p.price) ?? 0;
  return { ings, recipe, rc, price, margin: price && lines.length ? productMarginBp(price, rc.costCents) : null, nameOf: (id) => ings.find((i) => i.tmpId === id)?.name ?? '' };
}
function previewHtml() {
  const c = productCalc();
  if (!c.recipe.lines.length) return html`<strong>Custo e margem do produto</strong><p class="muted">Escolha os ingredientes e as quantidades. O custo aparece aqui na hora.</p>`;
  return html`<strong>Custo e margem do produto</strong><div class="list">
    ${c.rc.lines.map((l) => html`<div class="list__row"><span>${c.nameOf(l.ingredientId)}</span><strong>${formatBRL(Math.round(l.costCents))}</strong></div>`)}
    ${c.recipe.lossBp ? html`<div class="list__row"><span>Perda de ${formatPct(c.recipe.lossBp)} somada ao custo</span><span></span></div>` : ''}
    ${c.recipe.packagingCents ? html`<div class="list__row"><span>Embalagem por unidade</span><strong>${formatBRL(c.recipe.packagingCents)}</strong></div>` : ''}
    <div class="list__row total"><span>Custo por unidade${c.recipe.yieldQty > 1 ? ` (receita rende ${String(c.recipe.yieldQty).replace('.', ',')})` : ''}</span><strong>${formatBRL(c.rc.costCents)}</strong></div>
    ${c.price ? html`<div class="list__row"><span>Preço de venda</span><strong>${formatBRL(c.price)}</strong></div><div class="list__row"><span>Sobra por unidade (antes de taxas e outras despesas)</span><strong>${formatBRL(c.price - c.rc.costCents)} · margem ${formatPct(c.margin)}</strong></div>` : ''}
    ${c.rc.incomplete ? html`<span class="field__hint">${icon('alert', { size: 14 })} Há ingrediente sem preço ou com unidade incompatível: o custo está incompleto.</span>` : ''}</div>`;
}

/* ---------- telas de cada passo ---------- */
const REQUIRED = { 4: 'as taxas de cada canal', 5: 'o custo do motoboy e das diárias', 6: 'os ingredientes e seus preços', 7: 'o custo do primeiro produto' };
const mandatory = (s) => banner('estimate', html`<strong>Configuração obrigatória.</strong> Informe ${REQUIRED[s]} agora para o Custify calcular o seu lucro real desde a primeira venda. Se não souber agora, use <strong>Configurar depois</strong> (o lucro ficará marcado como estimado).`, 'alert');
function stepBody(s) {
  if (s === 1) return html`<h1>Vamos cadastrar seu delivery</h1><p class="muted">Você poderá adicionar outros estabelecimentos depois.</p><div class="form">
      ${field({ name: 'name', label: 'Nome do estabelecimento', required: true, value: draft.name, placeholder: 'Ex.: Pizzaria do Guga', maxlength: 80 })}
      ${selectField({ name: 'category', label: 'Categoria', options: BUSINESS_CATEGORIES.map((c) => [c, c]), value: draft.category, required: true })}
      ${field({ name: 'city', label: 'Cidade e estado (opcional)', value: draft.city, placeholder: 'Ex.: Campo Grande, MS' })}${logoPicker(draft.logo, (v) => { draft.logo = v; })}</div>`;
  if (s === 2) return html`<h1>Moeda e região</h1><p class="muted">O Custify usa o padrão brasileiro. Esta configuração é fixa por enquanto.</p><div class="form-grid form-grid--2">
      <div class="field"><label for="x-cur">Moeda</label><select class="select" id="x-cur" disabled><option>Real brasileiro (R$)</option></select></div>
      <div class="field"><label for="x-tz">Fuso horário</label><select class="select" id="x-tz" disabled><option>Brasília (UTC−3)</option></select><div class="field__hint">Define onde “termina” o dia nos relatórios.</div></div>
      <div class="field"><label for="x-fmt">Formato de data</label><select class="select" id="x-fmt" disabled><option>DD/MM/AAAA</option></select></div></div>`;
  if (s === 3) return html`<h1>Onde você vende?</h1><p class="muted">Marque os canais que você usa. No próximo passo você informa as taxas de cada um, conforme o seu contrato.</p>
      <div class="pill-row">${CHANNEL_CATALOG.map((c) => html`<label class="chip-check"><input type="checkbox" name="ch" value="${c.key}" ${draft.channels.includes(c.key) ? raw('checked') : ''}><span>${c.name}</span></label>`)}</div>
      <p class="field__hint mt-3">Canais personalizados podem ser criados depois, em “Canais e taxas”.</p>`;
  if (s === 4) return html`<h1>Taxas de cada canal</h1><p class="muted">Informe o que cada canal cobra de você, conforme o seu contrato. O Custify não presume percentuais.</p>${mandatory(4)}
      ${draft.channels.length ? html`<div class="stack">${draft.channels.map((k) => { const c = CHANNEL_CATALOG.find((x) => x.key === k); const f = draft.fees[k] ?? {}; return html`<fieldset class="fieldset"><legend>${c.name}</legend>
        <div class="form-grid form-grid--2">${pctField({ name: `fee_${k}_commission`, label: 'Comissão', value: f.commission ?? '', hint: 'Percentual sobre o pedido.' })}${pctField({ name: `fee_${k}_payment`, label: 'Taxa de pagamento', value: f.payment ?? '', hint: 'Cartão, Pix online etc.' })}
        ${moneyField({ name: `fee_${k}_fixed`, label: 'Valor fixo por pedido', value: f.fixed ?? '' })}${moneyField({ name: `fee_${k}_monthly`, label: 'Mensalidade', value: f.monthly ?? '', hint: 'Vira uma despesa fixa mensal em “Despesas”.' })}</div>
        ${checkField({ name: `fee_${k}_none`, label: 'Este canal não cobra taxas', checked: !!f.none })}</fieldset>`; })}</div>`
        : banner('info', 'Você não marcou nenhum canal. Volte e escolha onde vende, ou continue e configure depois.')}`;
  if (s === 5) return html`<h1>Entrega e equipe</h1><p class="muted">Custos do dia a dia que entram no lucro.</p>${mandatory(5)}
      <fieldset class="fieldset"><legend>Motoboy</legend>${moneyField({ name: 'motoboy', label: 'Valor pago ao motoboy por entrega', value: draft.motoboy, hint: 'Em cada venda você marca se houve entrega. Se o motoboy recebe diária, cadastre abaixo.' })}${checkField({ name: 'noMoto', label: 'Não pago motoboy por entrega', checked: draft.noMoto })}</fieldset>
      <fieldset class="fieldset"><legend>Equipe (diaristas e motoboys)</legend><p class="field__hint">Cadastre cada pessoa pelo nome. Assim você emite o comprovante de ganhos do dia de cada uma.</p><div class="lines mt-3">${draft.staff.map((p, i) => html`<div class="line-item line-item--staff">
        ${field({ name: `st_name_${i}`, label: 'Nome da pessoa', value: p.name, placeholder: 'Ex.: João' })}${selectField({ name: `st_kind_${i}`, label: 'Tipo', value: p.kind, options: [['diarista', 'Diarista'], ['motoboy', 'Motoboy']] })}${moneyField({ name: `st_daily_${i}`, label: 'Diária', value: p.daily, hint: p.kind === 'motoboy' ? 'Pode ficar em branco (recebe por entrega).' : '' })}
        ${selectField({ name: `st_days_${i}`, label: 'Dias por semana', value: p.days, options: [1, 2, 3, 4, 5, 6, 7].map((n) => [String(n), String(n)]) })}
        ${draft.staff.length > 1 ? html`<button type="button" class="icon-btn rm" data-action="onb-rm-staff" data-i="${i}" aria-label="Remover pessoa ${i + 1}">${icon('trash')}</button>` : ''}</div>`)}</div>
        <div class="mt-3">${checkField({ name: 'noStaff', label: 'Não tenho pessoas que recebem por diária', checked: draft.noStaff })}</div><div class="mt-3"><button type="button" class="btn btn--sm" data-action="onb-add-staff">${icon('plus', { size: 16 })}Adicionar pessoa</button></div>
        ${staffMonth() ? html`<p class="field__hint mt-3">Custo estimado da equipe: cerca de <strong>${formatBRL(staffMonth())}</strong> por mês.</p>` : ''}</fieldset>`;
  if (s === 6) return html`<h1>Seus ingredientes</h1><p class="muted">Informe o que você compra e quanto paga. Com isso o Custify calcula o custo de cada produto. Inclua também embalagens (em “un”).</p>${mandatory(6)}
      <div class="lines">${draft.ings.map((it, i) => html`<div class="line-item">
        ${field({ name: `in_name_${i}`, label: 'Ingrediente', value: it.name, placeholder: 'Ex.: Farinha de trigo', maxlength: 80 })}
        ${selectField({ name: `in_unit_${i}`, label: 'Comprado por', value: it.unit, options: PURCHASE_UNITS.map((u) => [u, unitLabel(u)]), attrs: 'data-live="onb-unit"' })}
        ${moneyField({ name: `in_price_${i}`, label: `Preço por ${unitLabel(it.unit)}`, value: it.price })}
        ${draft.ings.length > 1 ? html`<button type="button" class="icon-btn rm" data-action="onb-rm-ing" data-i="${i}" aria-label="Remover ingrediente ${i + 1}">${icon('trash')}</button>` : ''}</div>`)}</div>
      <div class="mt-3"><button type="button" class="btn btn--sm" data-action="onb-add-ing">${icon('plus', { size: 16 })}Adicionar ingrediente</button></div>
      <p class="field__hint mt-3">Exemplo: farinha a R$ 5,00 o kg, escolha “Quilo (kg)” e digite 5,00. Mais tarde você atualiza o preço quando ele mudar; as vendas antigas não são alteradas.</p>`;
  if (s === 7) { const ings = validIngs(); const p = draft.prod;
    if (!ings.length) return html`<h1>Seu primeiro produto</h1>${banner('info', 'Para calcular o custo de um produto, informe antes ao menos um ingrediente com preço (passo anterior). Se pulou aquele passo, tudo bem: monte os produtos depois, em “Produtos”.')}`;
    return html`<h1>Seu primeiro produto</h1><p class="muted">Monte a ficha técnica: escolha os ingredientes e as quantidades que vão em <strong>uma receita</strong>. O custo aparece logo abaixo, na hora.</p>${mandatory(7)}
      <div class="form"><div class="form-grid form-grid--2">${field({ name: 'p_name', label: 'Nome do produto', value: p.name, placeholder: 'Ex.: Pizza de calabresa', maxlength: 90, cls: 'span-2' })}${field({ name: 'p_category', label: 'Categoria', value: p.category, placeholder: 'Ex.: Pizzas' })}${moneyField({ name: 'p_price', label: 'Preço de venda', value: p.price, attrs: 'data-live="onb-calc"' })}</div>
      <fieldset class="fieldset"><legend>Ficha técnica</legend><div class="lines">${p.lines.map((l, i) => { const ing = ings.find((x) => x.tmpId === l.tmpId); return html`<div class="line-item">
        ${selectField({ name: `l_ing_${i}`, label: 'Ingrediente', value: l.tmpId, placeholder: 'Escolha', options: ings.map((x) => [x.tmpId, `${x.name} — ${formatBRL(x.priceCents)}/${unitLabel(x.unit)}`]), attrs: `data-live="onb-line-ing" data-i="${i}"` })}
        ${field({ name: `l_qty_${i}`, label: 'Quantidade', value: l.qty, inputmode: 'decimal', attrs: 'data-live="onb-calc"' })}
        ${selectField({ name: `l_unit_${i}`, label: 'Unidade', value: l.unit, options: (ing ? compatibleUnits(ing.unit) : ['g', 'kg', 'ml', 'l', 'un']).map((u) => [u, unitLabel(u)]), attrs: 'data-live="onb-calc"' })}
        ${p.lines.length > 1 ? html`<button type="button" class="icon-btn rm" data-action="onb-rm-line" data-i="${i}" aria-label="Remover ingrediente ${i + 1}">${icon('trash')}</button>` : ''}</div>`; })}</div>
        <div class="mt-3"><button type="button" class="btn btn--sm" data-action="onb-add-line">${icon('plus', { size: 16 })}Adicionar ingrediente à receita</button></div>
        <div class="form-grid form-grid--3 mt-4">${field({ name: 'p_yield', label: 'Rendimento (unidades)', value: p.yieldQty, inputmode: 'decimal', hint: 'Quantas unidades a receita rende.', attrs: 'data-live="onb-calc"' })}${pctField({ name: 'p_loss', label: 'Perda / desperdício', value: p.lossPct, attrs: 'data-live="onb-calc"' })}${moneyField({ name: 'p_pack', label: 'Embalagem por unidade', value: p.packaging, attrs: 'data-live="onb-calc"' })}</div></fieldset>
      <div class="preview" id="onb-preview" aria-live="polite">${previewHtml()}</div></div>`; }
  // revisão
  const chNames = draft.channels.map((k) => CHANNEL_CATALOG.find((c) => c.key === k)?.name);
  const feeTxt = (k) => { const f = draft.fees[k]; if (!f) return 'a configurar'; if (f.none) return 'sem taxas'; const parts = []; if (parsePct(f.commission || '') > 0) parts.push(`comissão ${formatPct(parsePct(f.commission))}`); if (parsePct(f.payment || '') > 0) parts.push(`pagamento ${formatPct(parsePct(f.payment))}`); if ((parseBRL(f.fixed) ?? 0) > 0) parts.push(`${formatBRL(parseBRL(f.fixed))} por pedido`); if ((parseBRL(f.monthly) ?? 0) > 0) parts.push(`mensalidade ${formatBRL(parseBRL(f.monthly))}`); return parts.join(' · ') || 'a configurar'; };
  const c = productCalc(); const motoboy = parseBRL(draft.motoboy) ?? 0; const st = staffValid();
  return html`<h1>Tudo certo?</h1><p class="muted">Confira antes de criar. Tudo pode ser editado depois.</p><dl class="kv">
    <dt>Nome</dt><dd>${draft.name}</dd><dt>Categoria</dt><dd>${draft.category}</dd><dt>Logo</dt><dd>${draft.logo ? html`<img class="biz-logo biz-logo--lg" src="${draft.logo}" alt="Logo escolhida">` : 'Sem logo (você pode adicionar depois)'}</dd><dt>Cidade</dt><dd>${draft.city || '—'}</dd>
    <dt>Canais e taxas</dt><dd>${chNames.length ? html`<ul class="plain">${draft.channels.map((k) => html`<li><strong>${CHANNEL_CATALOG.find((x) => x.key === k).name}:</strong> ${feeTxt(k)}</li>`)}</ul>` : 'Nenhum'}</dd>
    <dt>Motoboy</dt><dd>${motoboy ? `${formatBRL(motoboy)} por entrega` : 'Não informado'}</dd>
    <dt>Diárias</dt><dd>${st.length ? html`${st.map((p) => html`${p.name} (${p.kind === 'motoboy' ? 'motoboy' : 'diarista'}): ${p.dailyCents ? `${formatBRL(p.dailyCents)} × ${p.daysPerWeek} dias/semana` : 'só por entrega'}<br>`)}<em>Cerca de ${formatBRL(staffMonth())} por mês</em>` : 'Ninguém cadastrado'}</dd>
    <dt>Ingredientes</dt><dd>${validIngs().length ? validIngs().map((i) => i.name).join(', ') : 'Nenhum'}</dd>
    <dt>Primeiro produto</dt><dd>${draft.prod.name && c.recipe.lines.length ? html`${draft.prod.name}: custo ${formatBRL(c.rc.costCents)}${c.price ? ` · preço ${formatBRL(c.price)} · margem ${formatPct(c.margin)}` : ''}` : 'Nenhum (você pode criar depois em Produtos)'}</dd></dl>
    ${pendingTxt().length ? banner('estimate', html`<strong>Você escolheu configurar depois:</strong> ${pendingTxt().join(', ')}. O Painel vai lembrar você, e o lucro aparece como estimado até lá.`, 'alert') : banner('info', 'Tudo configurado. Você pode editar qualquer item depois.')}`;
}

const pendingTxt = () => { const o = []; if (draft.skip[4]) o.push('taxas dos canais'); if (draft.skip[5]) o.push('motoboy e diárias'); if (draft.skip[6]) o.push('ingredientes'); if (draft.skip[7]) o.push('primeiro produto'); return o; };

export function render() {
  const s = draft.step;
  return html`<div class="onb"><img class="onb__logo" src="assets/brand/custify-simbolo.png" alt="Custify"><div class="onb__card card"><div class="card__body">
    <p class="steps__now only-mobile">Etapa ${s} de ${STEPS.length}: <strong>${STEPS[s - 1]}</strong></p>
    <ol class="steps" aria-label="Etapas">${STEPS.map((l, i) => html`<li class="${i + 1 < s ? 'done' : i + 1 === s ? 'current' : ''}" ${i + 1 === s ? raw('aria-current="step"') : ''}><i></i><span class="steps__n">${i + 1}.</span><span class="steps__l"> ${l}</span></li>`)}</ol>
    <form data-form="onb" novalidate class="stack">${stepBody(s)}<div class="row row--between">${s > 1 ? html`<button type="button" class="btn" data-action="onb-back">Voltar</button>` : html`<a class="btn" href="#/painel">Pular por agora</a>`}
      <span class="row">${[4, 5, 6, 7].includes(s) ? html`<button type="button" class="btn" data-action="onb-skip">Configurar depois</button>` : ''}<button type="submit" class="btn btn--primary">${s === STEPS.length ? 'Criar estabelecimento' : 'Continuar'}</button></span></div></form></div></div></div>`;
}

/* ---------- validação por passo ---------- */
function validate(f) {
  const d = formData(f); const e = {};
  if (draft.step === 1 && required(d.name)) e.name = 'Dê um nome ao seu estabelecimento.';
  if (draft.step === 4) for (const k of draft.channels) { const x = draft.fees[k]; const filled = x && (x.none || ['commission', 'payment', 'fixed', 'monthly'].some((n) => (x[n] ?? '').trim())); if (!filled) { e[`fee_${k}_commission`] = 'Informe as taxas deste canal ou marque “Este canal não cobra taxas”.'; continue; }
    for (const n of ['commission', 'payment']) if (x[n] && parsePct(x[n]) === null) e[`fee_${k}_${n}`] = 'Digite um percentual entre 0 e 100, como 12,5.';
    for (const n of ['fixed', 'monthly']) if (x[n] && parseBRL(x[n]) === null) e[`fee_${k}_${n}`] = 'Digite um valor em reais, como 1,50.'; }
  if (draft.step === 5) { if (draft.motoboy && parseBRL(draft.motoboy) === null) e.motoboy = 'Digite um valor em reais, como 6,00.'; else if (!draft.motoboy && !draft.noMoto) e.motoboy = 'Informe o valor por entrega ou marque “Não pago motoboy por entrega”.';
    if (!draft.staff.some((p) => p.name.trim() || p.daily.trim()) && !draft.noStaff) e.st_name_0 = 'Cadastre ao menos uma pessoa ou marque “Não tenho pessoas que recebem por diária”.';
    draft.staff.forEach((p, i) => { const any = p.name.trim() || p.daily.trim(); if (!any) return; if (!p.name.trim()) e[`st_name_${i}`] = 'Informe o nome da pessoa.'; if (p.daily.trim() && parseBRL(p.daily) === null) e[`st_daily_${i}`] = 'Digite um valor em reais, como 80,00.'; else if (!p.daily.trim() && p.kind !== 'motoboy') e[`st_daily_${i}`] = 'Informe o valor da diária.'; }); }
  if (draft.step === 6 && !validIngs().length) e.in_name_0 = 'Informe ao menos um ingrediente com o preço pago.';
  if (draft.step === 6) draft.ings.forEach((it, i) => { const any = it.name.trim() || it.price.trim(); if (!any) return; if (!it.name.trim()) e[`in_name_${i}`] = 'Informe o nome.'; if ((parseBRL(it.price) ?? 0) <= 0) e[`in_price_${i}`] = 'Informe o preço pago.'; });
  if (draft.step === 7 && validIngs().length) { const p = draft.prod;
    { if (!p.name.trim()) e.p_name = 'Dê um nome ao produto.'; if ((parseBRL(p.price) ?? 0) <= 0) e.p_price = 'Informe o preço de venda.';
      if (!p.lines.some((l) => l.tmpId && num(l.qty) > 0)) e._general = 'Escolha ao menos um ingrediente e a quantidade, ou use “Configurar depois”.';
      if (p.lossPct && (parsePct(p.lossPct) === null || parsePct(p.lossPct) >= 10000)) e.p_loss = 'Digite um percentual menor que 100.';
      if (num(p.yieldQty) <= 0) e.p_yield = 'O rendimento deve ser maior que zero.'; } }
  return e;
}
const feeNumbers = () => Object.fromEntries(draft.channels.map((k) => { const x = draft.fees[k]; if (!x) return [k, null]; const commissionBp = x.none ? 0 : parsePct(x.commission || '0') ?? 0; const paymentBp = x.none ? 0 : parsePct(x.payment || '0') ?? 0; const fixedCents = x.none ? 0 : parseBRL(x.fixed || '0') ?? 0; const monthlyCents = x.none ? 0 : parseBRL(x.monthly || '0') ?? 0;
  const configured = x.none || commissionBp > 0 || paymentBp > 0 || fixedCents > 0 || monthlyCents > 0; return [k, configured ? { configured: true, commissionBp, commissionBase: 'net', paymentBp, fixedCents, promoBp: 0, monthlyCents } : null]; }).filter(([, v]) => v));

forms.onb = (f) => {
  capture(f);
  if (!showErrors(f, validate(f))) return;
  delete draft.skip[draft.step];
  if (draft.step < STEPS.length) { draft.step++; return rerender(); }
  const c = productCalc(); const hasProduct = draft.prod.name.trim() && c.recipe.lines.length && c.price > 0;
  const b = createBusiness({ name: draft.name, category: draft.category, city: draft.city, logo: draft.logo, channelKeys: draft.channels, fees: feeNumbers(),
    ops: { configured: !draft.skip[5], motoboyPerDeliveryCents: parseBRL(draft.motoboy) ?? 0, staff: staffValid() }, ingredients: validIngs(),
    product: hasProduct ? { name: draft.prod.name.trim(), category: draft.prod.category.trim(), priceCents: c.price, lines: c.recipe.lines.map((l) => ({ tmpId: l.ingredientId, qty: l.qty, unit: l.unit })), yieldQty: c.recipe.yieldQty, lossBp: c.recipe.lossBp, packagingCents: c.recipe.packagingCents } : null });
  setActiveBusiness(b.id); draft = fresh();
  deps.go('painel'); toast(`“${b.name}” criado (apenas nesta demonstração).`);
};
const withCapture = (el, fn) => { const f = el.closest('form'); capture(f); fn(); rerender(); };
actions['onb-back'] = (el) => { capture(el.closest('form')); draft.step = Math.max(1, draft.step - 1); rerender(); };
actions['onb-skip'] = (el) => { capture(el.closest('form')); draft.skip[draft.step] = true; draft.step++; rerender(); };
actions['onb-add-staff'] = (el) => withCapture(el, () => draft.staff.push(blankStaff()));
actions['onb-rm-staff'] = (el) => withCapture(el, () => draft.staff.splice(Number(el.dataset.i), 1));
actions['onb-add-ing'] = (el) => withCapture(el, () => draft.ings.push(blankIng()));
actions['onb-rm-ing'] = (el) => withCapture(el, () => draft.ings.splice(Number(el.dataset.i), 1));
actions['onb-add-line'] = (el) => withCapture(el, () => draft.prod.lines.push(blankLine()));
actions['onb-rm-line'] = (el) => withCapture(el, () => draft.prod.lines.splice(Number(el.dataset.i), 1));
lives['onb-unit'] = (el) => withCapture(el, () => {});
lives['onb-line-ing'] = (el) => withCapture(el, () => { const ing = validIngs().find((x) => x.tmpId === el.value); const l = draft.prod.lines[Number(el.dataset.i)]; if (ing && l) l.unit = ing.unit === 'kg' ? 'g' : ing.unit === 'l' ? 'ml' : ing.unit; });
lives['onb-calc'] = (el) => { const f = el.closest('form'); capture(f); const box = f.querySelector('#onb-preview'); if (box) box.innerHTML = String(previewHtml()); };
