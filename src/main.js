// Ponto de entrada: monta o layout, controla as rotas (#/painel, #/vendas...) e os eventos de clique.
import { html, raw } from './lib/html.js';
import { icon } from './ui/icons.js';
import { state, subscribe, emit, activeBusiness, setActiveBusiness, summary, ingredients as _i, ingredientBalance } from './store.js';
import { actions, forms, lives, demoBanner, toast, openDialog, closeDialog, errorState, loadingState, emptyState, initials, bizMark } from './ui/kit.js';
import { payables } from './lib/finance.js';
import { toISODate } from './lib/dates.js';
import { stockStatus } from './lib/finance.js';
import './ui/common.js';
import * as auth from './pages/auth.js';
import * as onboarding from './pages/onboarding.js';
import * as dashboard from './pages/dashboard.js';
import * as sales from './pages/sales.js';
import * as products from './pages/products.js';
import * as ingredients from './pages/ingredients.js';
import * as inventory from './pages/inventory.js';
import * as expenses from './pages/expenses.js';
import * as channels from './pages/channels.js';
import * as reports from './pages/reports.js';
import * as businesses from './pages/businesses.js';
import * as settings from './pages/settings.js';
import * as operation from './pages/operation.js';
import * as receipts from './pages/receipts.js';
import * as today from './pages/today.js';
import * as dailySummary from './pages/daily-summary.js';

const NAV = [
  ['hoje', 'Pedidos', 'cart'], ['resumo-dia', 'Resumo do dia', 'calendar'], ['painel', 'Painel', 'home'], ['vendas', 'Histórico de vendas', 'history'], ['produtos', 'Produtos', 'box'], ['ingredientes', 'Ingredientes', 'layers'], ['estoque', 'Estoque', 'truck'],
  ['despesas', 'Despesas', 'receipt'], ['canais', 'Canais e taxas', 'percent'], ['operacao', 'Equipe e entregas', 'users'], ['comprovantes', 'Comprovantes', 'file'], ['relatorios', 'Relatórios', 'chart'], ['deliverys', 'Meus deliverys', 'store'], ['configuracoes', 'Configurações', 'sliders'],
];
const PAGES = { hoje: today, 'resumo-dia': dailySummary, painel: dashboard, vendas: sales, produtos: products, ingredientes: ingredients, estoque: inventory, despesas: expenses, canais: channels, operacao: operation, comprovantes: receipts, relatorios: reports, deliverys: businesses, configuracoes: settings };
const PUBLIC = { entrar: auth.login, cadastro: auth.signup, 'recuperar-senha': auth.reset };
const ui = { menu: null };
export const session = { get signedIn() { try { return sessionStorage.getItem('custify.demo.session') === '1'; } catch { return false; } }, set signedIn(v) { try { v ? sessionStorage.setItem('custify.demo.session', '1') : sessionStorage.removeItem('custify.demo.session'); } catch { /* ignora */ } } };

export const go = (path) => { if (location.hash === '#/' + path) render(); else location.hash = '#/' + path; };
const parseRoute = () => { const [name = '', sub = ''] = location.hash.replace(/^#\/?/, '').split('/'); return { name, sub }; };
const app = document.getElementById('app');

/* ---------- alertas (sino) ---------- */
function alerts() {
  const today = toISODate(new Date()); const out = []; const scope = state.activeBusinessId === 'all' ? null : state.activeBusinessId;
  const p = payables(state.db.expenses, scope, today);
  if (p.overdueCents > 0) out.push({ tone: 'bad', ico: 'alert', text: 'Há contas vencidas e ainda não pagas.', go: 'despesas' });
  if (p.dueSoonCents > 0) out.push({ tone: 'wait', ico: 'clock', text: 'Contas vencem nos próximos 7 dias.', go: 'despesas' });
  const low = state.db.ingredients.filter((i) => (!scope || i.businessId === scope) && stockStatus(ingredientBalance(i), i.minQty) !== 'ok').length;
  if (low) out.push({ tone: 'wait', ico: 'truck', text: `${low} ${low === 1 ? 'item está' : 'itens estão'} com estoque baixo.`, go: 'estoque' });
  const noCost = state.db.products.filter((x) => (!scope || x.businessId === scope) && x.status === 'active' && x.costMode === 'none').length;
  if (noCost) out.push({ tone: 'info', ico: 'calculator', text: `${noCost} produto(s) sem custo informado: o lucro fica estimado.`, go: 'produtos' });
  return out;
}

/* ---------- peças do layout ---------- */
const navLinks = (cur, items = NAV) => items.map(([k, l, ico]) => html`<a href="#/${k}" ${cur === k ? raw('aria-current="page"') : ''}>${icon(ico)}<span>${l}</span></a>`);
function sidebar(cur) {
  return html`<a class="sidebar__logo" href="#/painel" aria-label="Custify — ir para o painel"><img src="assets/brand/custify-logo.png" alt="Custify" width="148"></a>
    <nav class="nav" aria-label="Navegação principal">${navLinks(cur)}</nav>
    <div class="sidebar__foot"><div class="plan-chip">${icon('crown')}<div><strong>Plano de demonstração</strong><span>Planos ainda não definidos</span></div></div>
      <div class="sidebar__links"><a href="#/configuracoes/ajuda">${icon('help', { size: 18 })}Ajuda</a><button type="button" data-action="logout">${icon('logout', { size: 18 })}Sair</button></div></div>`;
}
function bizMenu() {
  const act = state.activeBusinessId;
  return html`<div class="menu" role="menu" aria-label="Escolher estabelecimento"><div class="menu__title">Visualizar</div>
    <button class="menu__item" role="menuitemradio" aria-checked="${act === 'all'}" data-action="set-business" data-id="all"><span class="biz-dot">${icon('layers', { size: 18 })}</span><span><strong>Todos os negócios</strong><small>Painel consolidado</small></span></button>
    <div class="menu__sep"></div><div class="menu__title">Meus estabelecimentos</div>
    ${state.db.businesses.map((b) => html`<button class="menu__item" role="menuitemradio" aria-checked="${act === b.id}" data-action="set-business" data-id="${b.id}">${bizMark(b)}<span><strong>${b.name}</strong><small>${b.category}</small></span></button>`)}
    <div class="menu__sep"></div><a class="menu__item" role="menuitem" href="#/deliverys">${icon('sliders', { size: 18 })}Gerenciar deliverys</a><a class="menu__item" role="menuitem" href="#/comecar">${icon('plus', { size: 18 })}Adicionar estabelecimento</a></div>`;
}
function topbar() {
  const b = activeBusiness(); const al = alerts(); const label = b ? b.name : 'Todos os negócios';
  return html`<a class="topbar__brand" href="#/painel" aria-label="Custify"><img src="assets/brand/custify-simbolo.png" alt=""></a>
    <div class="menu-wrap"><button class="biz-switch" data-action="menu" data-menu="biz" aria-haspopup="menu" aria-expanded="${ui.menu === 'biz'}">${icon(b ? 'store' : 'layers', { size: 18 })}<span class="name">${label}</span>${icon('chevronDown', { size: 16 })}</button>${ui.menu === 'biz' ? bizMenu() : ''}</div>
    <div class="topbar__spacer"></div>
    <div class="topbar__actions">
      ${state.offline ? html`<span class="sync-chip sync-chip--offline" role="status">${icon('cloudOff', { size: 16 })}<span class="label-long">Sem conexão — modo demonstração</span><span class="label-short">Offline</span></span>` : html`<span class="sync-chip" title="Nenhum dado está sendo enviado a servidor algum nesta versão">${icon('info', { size: 16 })}<span class="label-long">Dados de demonstração</span><span class="label-short">Demo</span></span>`}
      <div class="menu-wrap"><button class="icon-btn" data-action="menu" data-menu="bell" aria-label="Alertas${al.length ? ` (${al.length})` : ''}" aria-haspopup="menu" aria-expanded="${ui.menu === 'bell'}">${icon('bell')}${al.length ? html`<span class="dot"></span>` : ''}</button>
        ${ui.menu === 'bell' ? html`<div class="menu menu--right" role="menu"><div class="menu__title">Alertas</div>${al.length ? al.map((a) => html`<a class="menu__item" role="menuitem" href="#/${a.go}">${icon(a.ico, { size: 18 })}<span>${a.text}</span></a>`) : html`<div class="menu__item">${icon('check', { size: 18 })}Tudo em dia por aqui.</div>`}</div>` : ''}</div>
      <div class="menu-wrap"><button class="icon-btn" data-action="menu" data-menu="user" aria-label="Menu do usuário" aria-haspopup="menu" aria-expanded="${ui.menu === 'user'}"><span class="avatar">${initials(state.db.user.name)}</span></button>
        ${ui.menu === 'user' ? html`<div class="menu menu--right" role="menu"><div class="menu__item"><span><strong>${state.db.user.name}</strong><small>${state.db.user.email}</small></span></div><div class="menu__sep"></div><a class="menu__item" role="menuitem" href="#/configuracoes/perfil">${icon('user', { size: 18 })}Meu perfil</a><a class="menu__item" role="menuitem" href="#/configuracoes/ajuda">${icon('help', { size: 18 })}Ajuda</a><button class="menu__item" role="menuitem" data-action="logout">${icon('logout', { size: 18 })}Sair</button></div>` : ''}</div>
    </div>`;
}
function bottomnav(cur) {
  const items = [['hoje', 'Pedidos', 'cart'], ['painel', 'Painel', 'home'], ['vendas', 'Histórico', 'history'], ['despesas', 'Despesas', 'receipt']];
  return html`${items.map(([k, l, ico]) => html`<a href="#/${k}" ${cur === k ? raw('aria-current="page"') : ''}>${icon(ico, { size: 22 })}<span>${l}</span></a>`)}<button type="button" data-action="more" ${['resumo-dia', 'relatorios', 'produtos', 'ingredientes', 'estoque', 'canais', 'operacao', 'comprovantes', 'deliverys', 'configuracoes'].includes(cur) ? raw('aria-current="page"') : ''}>${icon('more', { size: 22 })}<span>Mais</span></button>`;
}
function pageBody(mod, sub) {
  if (state.demoState === 'carregando') return loadingState();
  if (state.demoState === 'erro') return errorState();
  if (state.demoState === 'vazio') return html`<div class="card">${emptyState({ ico: 'file', title: 'Nada por aqui ainda', text: 'Quando houver registros neste período, eles aparecem nesta tela. Estado de vazio exibido para demonstração.', action: html`<button class="btn" data-action="clear-demo-state">Voltar ao normal</button>` })}</div>`;
  try { return mod.render(sub); } catch (e) { console.error(e); return errorState('Ocorreu um erro ao montar esta tela.'); }
}

let lastRoute = '';
export function render() {
  const { name, sub } = parseRoute(); const y = window.scrollY;
  if (!name) { return go(session.signedIn ? (state.activeBusinessId === 'all' ? 'painel' : 'hoje') : 'entrar'); }
  if (PUBLIC[name]) { app.innerHTML = String(PUBLIC[name]()); document.title = 'Custify | Gestão inteligente de delivery'; return afterRender(name, y); }
  if (!session.signedIn) return go('entrar');
  if (name === 'comecar') { app.innerHTML = String(onboarding.render(sub)); document.title = 'Primeiros passos | Custify'; return afterRender(name, y); }
  if (!state.db.businesses.length && !['deliverys', 'configuracoes'].includes(name)) return go('comecar'); // sem estabelecimento, o único caminho útil é cadastrar o primeiro
  const mod = PAGES[name]; if (!mod) return go('painel');
  const label = NAV.find((n) => n[0] === name)?.[1] ?? 'Custify';
  app.innerHTML = String(html`<a class="skip-link" href="#main">Ir para o conteúdo</a>
    <div class="app"><aside class="sidebar" aria-label="Menu lateral">${sidebar(name)}</aside>
      <div class="main"><header class="topbar" id="topbar">${topbar()}</header>
        <main class="content" id="main" tabindex="-1"><div class="stack">${demoBanner()}${state.offline ? html`<div class="banner banner--offline" role="status">${icon('cloudOff', { size: 18 })}<div><strong>Você está sem conexão.</strong> Na versão conectada, o que você registrar ficará neste aparelho e será enviado quando a internet voltar. Nesta demonstração nada é enviado.</div></div>` : ''}${pageBody(mod, sub)}</div></main></div>
      <nav class="bottomnav" aria-label="Navegação principal">${bottomnav(name)}</nav></div>`);
  document.title = `${label} | Custify`;
  afterRender(name, y);
}
function afterRender(name, y) {
  const changed = lastRoute !== location.hash; lastRoute = location.hash;
  if (changed) { window.scrollTo(0, 0); (document.querySelector('#main h1') ?? document.getElementById('main'))?.setAttribute('tabindex', '-1'); document.querySelector('#main h1')?.focus({ preventScroll: true }); } else window.scrollTo(0, y);
  PAGES[name]?.afterRender?.();
}
function renderTopbar() { const el = document.getElementById('topbar'); if (el) el.innerHTML = String(topbar()); }

/* ---------- ações globais ---------- */
actions['close-dialog'] = (el) => closeDialog(el);
actions.retry = () => { state.demoState = null; emit(); toast('Dados atualizados.', 'info'); };
actions['clear-demo-state'] = () => { state.demoState = null; emit(); };
actions.menu = (el, e) => { const m = el.dataset.menu; ui.menu = ui.menu === m ? null : m; renderTopbar(); e.stopPropagation(); };
actions['set-business'] = (el) => { ui.menu = null; setActiveBusiness(el.dataset.id); if (el.dataset.id !== 'all') go('hoje'); };
actions.logout = () => { session.signedIn = false; ui.menu = null; go('entrar'); toast('Você saiu da demonstração.', 'info'); };
actions.more = () => {
  const items = NAV.filter(([k]) => !['hoje', 'painel', 'vendas', 'despesas'].includes(k));
  const dlg = openDialog({ title: 'Mais opções', body: html`<nav class="list" aria-label="Mais opções">${items.map(([k, l, ico]) => html`<a class="menu__item" href="#/${k}" data-action="close-dialog">${icon(ico, { size: 20 })}${l}</a>`)}<a class="menu__item" href="#/configuracoes/ajuda" data-action="close-dialog">${icon('help', { size: 20 })}Ajuda</a><button class="menu__item" data-action="logout">${icon('logout', { size: 20 })}Sair</button></nav>` });
  dlg.addEventListener('click', (e) => { if (e.target.closest('a,button[data-action="logout"]')) dlg.close(); });
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el && actions[el.dataset.action]) { if (el.tagName === 'A' && !el.getAttribute('href')) e.preventDefault(); actions[el.dataset.action](el, e); return; }
  if (ui.menu && !e.target.closest('.menu-wrap')) { ui.menu = null; renderTopbar(); }
});
document.addEventListener('change', (e) => { const el = e.target.closest('[data-action-change]'); if (el) actions[el.dataset.actionChange]?.(el, e); const lv = e.target.closest('[data-live]'); if (lv) lives[lv.dataset.live]?.(lv, e); });
document.addEventListener('input', (e) => { const lv = e.target.closest('[data-live]'); if (lv) lives[lv.dataset.live]?.(lv, e); const lf = e.target.closest('[data-live-input]'); if (lf) lives[lf.dataset.liveInput]?.(lf, e); });
document.addEventListener('submit', (e) => { const f = e.target.closest('[data-form]'); if (f) { e.preventDefault(); try { forms[f.dataset.form]?.(f, e); } catch (err) { toast(err?.message || 'Não foi possível salvar. Confira os dados e tente de novo.', 'error'); } } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.menu) { ui.menu = null; renderTopbar(); } });
window.addEventListener('hashchange', () => { ui.menu = null; render(); });
window.addEventListener('online', () => { state.offline = false; toast('Conexão restabelecida.', 'info'); emit(); });
window.addEventListener('offline', () => { state.offline = true; emit(); });
subscribe(() => render());

if ('serviceWorker' in navigator && location.protocol !== 'file:') window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
auth.init({ go, session });
onboarding.init({ go });
render();
