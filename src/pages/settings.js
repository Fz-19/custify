// Configurações: perfil, estabelecimentos, canais, equipe, preferências, backup/sincronização, plano e ajuda.
import { html } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { state, emit, resetDemo, clearAll } from '../store.js';
import { pageHead, card, badge, banner, actions, forms, field, selectField, checkField, showErrors, formData, toast, money } from '../ui/kit.js';
import { email, required } from '../lib/validate.js';

const TABS = [['perfil', 'Perfil'], ['estabelecimentos', 'Estabelecimentos'], ['canais', 'Canais e taxas'], ['equipe', 'Equipe'], ['preferencias', 'Preferências'], ['backup', 'Backup e sincronização'], ['plano', 'Plano'], ['ajuda', 'Ajuda'], ['estados', 'Estados de tela']];

const perfil = () => html`<form class="form" data-form="profile" novalidate>${field({ name: 'name', label: 'Nome', required: true, value: state.db.user.name })}${field({ name: 'email', label: 'E-mail', type: 'email', required: true, value: state.db.user.email, hint: 'Na versão conectada, trocar o e-mail exigirá confirmação.' })}
  <div class="field"><span class="label">Senha</span><button type="button" class="btn" disabled>Alterar senha (disponível com o login real)</button></div><div><button class="btn btn--primary" type="submit">Salvar perfil</button></div></form>`;
const estabelecimentos = () => html`<div class="list">${state.db.businesses.map((b) => html`<div class="list__row"><span><strong>${b.name}</strong><span class="sub">${b.category}${b.city ? ' · ' + b.city : ''}</span></span><a class="btn btn--sm" href="#/deliverys">Gerenciar</a></div>`)}</div><div class="mt-4"><a class="btn btn--primary" href="#/comecar">${icon('plus', { size: 18 })}Adicionar estabelecimento</a></div>`;
const canais = () => html`<p>As taxas são configuradas por estabelecimento e por contrato, na tela própria.</p><div class="mt-4"><a class="btn btn--primary" href="#/canais">Abrir Canais e taxas</a></div>`;
const equipe = () => html`${banner('info', html`<strong>Em breve.</strong> Convidar sócios e funcionários com permissões (proprietário, gerente, operador e somente leitura) faz parte do plano de evolução. Hoje a conta tem um único usuário.`)}<div class="list mt-4"><div class="list__row"><span><strong>${state.db.user.name}</strong><span class="sub">${state.db.user.email}</span></span>${badge('Proprietário', 'info')}</div></div><div class="mt-4"><button class="btn" disabled>Convidar pessoa (em breve)</button></div>`;
const preferencias = () => html`<form class="form" data-form="prefs"><div class="form-grid form-grid--2"><div class="field"><span class="label">Idioma</span><div class="input" aria-disabled="true">Português (Brasil)</div></div><div class="field"><span class="label">Moeda</span><div class="input" aria-disabled="true">Real brasileiro (R$)</div></div>
  ${selectField({ name: 'alertDays', label: 'Avisar contas que vencem em', value: '7', options: [['3', '3 dias'], ['5', '5 dias'], ['7', '7 dias']] })}${selectField({ name: 'lowStock', label: 'Considerar estoque baixo quando', value: 'min', options: [['min', 'Abaixo do mínimo definido em cada item']] })}</div><div><button class="btn btn--primary" type="submit">Salvar preferências</button></div></form>`;
const backup = () => html`${banner('estimate', html`<strong>Em desenvolvimento (Etapas 3 e 5).</strong> Esta tela mostra como o recurso vai funcionar. Hoje nada é salvo em nuvem, nada é sincronizado e não há backup automático.`, 'alert')}
  <div class="grid grid--3 mt-4"><div class="card card__body"><h3 class="card__title">Sincronização</h3><p class="muted mt-3">Vendas e despesas feitas sem internet ficam em uma fila neste aparelho e são enviadas quando a conexão volta, sem duplicar.</p><p class="mt-3"><strong>Fila de pendências:</strong> 0 · ${badge('Não aplicável na demonstração', 'wait')}</p></div>
  <div class="card card__body"><h3 class="card__title">Conflitos</h3><p class="muted mt-3">Se a mesma venda for alterada em dois aparelhos, o Custify mostra as duas versões e você escolhe. Nada é sobrescrito em silêncio.</p></div>
  <div class="card card__body"><h3 class="card__title">Backup</h3><p class="muted mt-3">Backups automáticos do banco de dados e exportação dos seus dados a qualquer momento.</p><div class="mt-3"><button class="btn" data-action="export-json">${icon('download', { size: 18 })}Exportar dados da demonstração (JSON)</button></div></div></div>`;
const plano = () => html`<div class="plan-box"><div class="row">${icon('crown', { size: 26 })}<div><strong>Plano de demonstração</strong><p class="muted">Você está usando uma versão de demonstração, sem cobrança.</p></div></div><p class="mt-3">Os planos, limites e valores ainda serão definidos antes do lançamento comercial.</p></div>`;
const ajuda = () => html`<h3 class="card__title">Entenda os números</h3><dl class="kv mt-3">
  <dt>Faturamento bruto</dt><dd>Soma dos itens vendidos, antes de descontos e taxas. Vendas canceladas não entram.</dd>
  <dt>Descontos</dt><dd>Valor abatido do pedido (cupons, cortesias).</dd>
  <dt>Taxas e comissões</dt><dd>O que o canal ou o meio de pagamento cobra, conforme o contrato que você informou. Fica gravado em cada venda.</dd>
  <dt>Custo dos produtos vendidos</dt><dd>Custo da ficha técnica no dia da venda: ingredientes, perdas, rendimento e embalagem.</dd>
  <dt>Despesas</dt><dd>Aluguel, folha, energia, marketing etc. Contadas pelo vencimento. Pagas e pendentes aparecem separadas.</dd>
  <dt>Lucro estimado</dt><dd>Faturamento − descontos − taxas − custo dos produtos − despesas − perdas. É uma estimativa: se faltar custo ou taxa, o painel avisa.</dd>
  <dt>Recebido / a receber</dt><dd>Dinheiro das vendas já repassado ou ainda pendente, líquido de taxas.</dd>
  <dt>Saldo estimado</dt><dd>Recebido menos despesas pagas no período. <strong>Lucro não é saldo bancário</strong>: o saldo real depende do que está na sua conta.</dd></dl>`;
const estados = () => html`<p class="muted">Use estes botões para ver como as telas se comportam em cada situação. Isso é só para demonstração.</p><div class="pill-row mt-4"><button class="btn" data-action="demo-state" data-s="carregando">Carregando</button><button class="btn" data-action="demo-state" data-s="vazio">Sem dados</button><button class="btn" data-action="demo-state" data-s="erro">Erro</button><button class="btn" data-action="demo-offline">${state.offline ? 'Voltar online' : 'Simular sem conexão'}</button><button class="btn btn--danger" data-action="demo-reset">Carregar dados de exemplo</button><button class="btn" data-action="demo-clear">Apagar tudo e começar do zero</button></div>`;
const PANELS = { perfil, estabelecimentos, canais, equipe, preferencias, backup, plano, ajuda, estados };

export function render(sub) {
  const cur = PANELS[sub] ? sub : 'perfil';
  return html`<div class="stack">${pageHead('Configurações', 'Perfil, estabelecimentos, preferências, backup e plano.')}
    <div class="tabs" role="tablist" aria-label="Seções">${TABS.map(([k, l]) => html`<a class="tab" role="tab" aria-selected="${k === cur}" href="#/configuracoes/${k}">${l}</a>`)}</div>
    <section class="card"><div class="card__body">${PANELS[cur]()}</div></section></div>`;
}
forms.profile = (f) => { const d = formData(f); const e = { name: required(d.name, 'Digite seu nome.'), email: email(d.email) }; Object.keys(e).forEach((k) => !e[k] && delete e[k]); if (!showErrors(f, e)) return; Object.assign(state.db.user, { name: d.name, email: d.email }); toast('Perfil atualizado (apenas nesta demonstração).'); emit(); };
forms.prefs = () => toast('Preferências salvas (apenas nesta demonstração).');
actions['demo-state'] = (el) => { state.demoState = el.dataset.s; location.hash = '#/painel'; emit(); };
actions['demo-offline'] = () => { state.offline = !state.offline; emit(); };
actions['demo-reset'] = () => { resetDemo(); toast('Dados de exemplo carregados: 2 estabelecimentos com 70 dias de vendas.', 'info'); };
actions['demo-clear'] = () => { clearAll(); location.hash = '#/comecar'; toast('Tudo apagado. Cadastre seu primeiro estabelecimento.', 'info'); };
actions['export-json'] = () => { const blob = new Blob([JSON.stringify({ aviso: 'Dados fictícios de demonstração do Custify', ...state.db }, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'custify-demonstracao.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
