// Login, criação de conta e recuperação de senha. NESTA VERSÃO é só visual: nada é enviado nem validado em servidor.
import { html } from '../lib/html.js';
import { icon } from '../ui/icons.js';
import { actions, forms, field, banner, showErrors, formData, toast } from '../ui/kit.js';
import { clearAll, resetDemo } from '../store.js';
import { email, required, minLength, passwordStrength } from '../lib/validate.js';

let deps = { go: (p) => { location.hash = '#/' + p; }, session: { signedIn: false } };
export const init = (d) => { deps = d; };

const brand = () => html`<section class="auth__brand"><img class="auth__logo" src="assets/brand/custify-logo-slogan.png" alt="Custify — gestão inteligente de delivery">
  <h2 class="auth__tagline">Controle seus custos.<br>Aumente seus <em>lucros.</em></h2>
  <ul class="auth__bullets"><li>${icon('chart', { size: 26 })}Relatórios completos por período, produto e canal</li><li>${icon('calculator', { size: 26 })}Controle de custos, taxas e despesas</li><li>${icon('box', { size: 26 })}Gestão de estoque com alerta de reposição</li><li>${icon('store', { size: 26 })}Vários deliverys em um só lugar</li><li>${icon('cloud', { size: 26 })}Funciona offline e sincroniza depois<span class="soon">em desenvolvimento</span></li></ul></section>`;
const demoNote = () => banner('demo', html`<strong>Demonstração.</strong> O acesso ainda não está conectado: você entra com dados fictícios e nada é enviado.`, 'info');
const shell = (inner) => html`<div class="auth">${brand()}<section class="auth__panel"><div class="auth__form">${demoNote()}${inner}</div></section></div>`;

const googleBtn = (label) => html`<button type="button" class="btn btn--google btn--block" data-action="google"><span class="g-mark" aria-hidden="true">G</span>${label}</button>`;

export function login() {
  return shell(html`<h1>Entrar no Custify</h1>
    <div class="start-box"><strong>Testar agora</strong>
      <div class="start-box__row"><button type="button" class="btn btn--primary" data-action="start-empty">Começar do zero</button><button type="button" class="btn" data-action="start-example">Ver com dados de exemplo</button></div></div>
    ${googleBtn('Entrar com Google')}<div class="auth__or">ou use seu e-mail</div>
    <form class="form" data-form="login" novalidate>
      <div class="banner banner--error" data-error-general hidden></div>
      ${field({ name: 'email', label: 'E-mail', type: 'email', required: true, autocomplete: 'email', inputmode: 'email', placeholder: 'voce@seunegocio.com.br' })}
      <div class="field"><label for="f-password">Senha <span class="req" aria-hidden="true">*</span></label><div class="pw-wrap"><input class="input" id="f-password" name="password" type="password" autocomplete="current-password" aria-required="true" aria-describedby="f-password-err"><button type="button" class="icon-btn" data-action="toggle-pw" aria-label="Mostrar senha">${icon('eye')}</button></div><div class="field__error" id="f-password-err" data-error-for="password" hidden></div></div>
      <button type="submit" class="btn btn--primary btn--block">Entrar</button>
    </form>
    <div class="row row--between"><a href="#/recuperar-senha">Esqueci minha senha</a><a href="#/cadastro">Criar conta</a></div>`);
}
export function signup() {
  return shell(html`<h1>Criar sua conta</h1><p class="muted">Leva um minuto. Depois você cadastra seu primeiro delivery.</p>
    ${googleBtn('Cadastrar com Google')}<div class="auth__or">ou crie com e-mail</div>
    <form class="form" data-form="signup" novalidate>
      ${field({ name: 'name', label: 'Seu nome', required: true, autocomplete: 'name' })}
      ${field({ name: 'email', label: 'E-mail', type: 'email', required: true, autocomplete: 'email', inputmode: 'email' })}
      <div class="field"><label for="f-password">Senha <span class="req" aria-hidden="true">*</span></label><div class="pw-wrap"><input class="input" id="f-password" name="password" type="password" autocomplete="new-password" aria-required="true" aria-describedby="f-password-err f-password-hint" data-live-input="pw-strength"><button type="button" class="icon-btn" data-action="toggle-pw" aria-label="Mostrar senha">${icon('eye')}</button></div><div class="strength" id="strength" data-level="0" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="field__hint" id="f-password-hint">Use 8 ou mais caracteres. Misture letras, números e símbolos para uma senha forte.</div><div class="field__error" id="f-password-err" data-error-for="password" hidden></div></div>
      <label class="check"><input type="checkbox" name="terms"><span>Li e aceito os Termos de Uso e a Política de Privacidade <span class="field__hint">(os textos legais serão publicados antes do lançamento)</span></span></label>
      <div class="field__error" data-error-for="terms" hidden></div>
      <button type="submit" class="btn btn--primary btn--block">Criar conta</button>
    </form><p class="auth__switch">Já tem conta? <a href="#/entrar">Entrar</a></p>`);
}
export function reset() {
  return shell(html`<h1>Recuperar senha</h1><p class="muted">Informe o e-mail da sua conta. Se ele existir, você receberá um link para criar uma nova senha.</p>
    <form class="form" data-form="reset" novalidate>
      <div class="banner banner--ok" id="reset-ok" hidden>${icon('check', { size: 18 })}<div>Se existir uma conta com este e-mail, enviaremos as instruções. <strong>(Demonstração: nenhum e-mail foi enviado.)</strong></div></div>
      ${field({ name: 'email', label: 'E-mail', type: 'email', required: true, autocomplete: 'email', inputmode: 'email' })}
      <button type="submit" class="btn btn--primary btn--block">Enviar link de recuperação</button></form><p class="auth__switch"><a href="#/entrar">Voltar para entrar</a></p>`);
}

forms.login = (f) => {
  const d = formData(f);
  const errors = { email: email(d.email), password: required(d.password, 'Digite sua senha.') };
  Object.keys(errors).forEach((k) => !errors[k] && delete errors[k]);
  if (!showErrors(f, errors)) return;
  deps.session.signedIn = true; deps.go('painel'); toast('Modo demonstração: nenhum login real foi feito.', 'info');
};
forms.signup = (f) => {
  const d = formData(f);
  const errors = { name: required(d.name, 'Digite seu nome.'), email: email(d.email), password: minLength(d.password ?? '', 8, 'A senha precisa ter pelo menos 8 caracteres.'), terms: f.elements.terms.checked ? '' : 'Para continuar, aceite os termos.' };
  Object.keys(errors).forEach((k) => !errors[k] && delete errors[k]);
  if (!showErrors(f, errors)) return;
  deps.session.signedIn = true; deps.go('comecar'); toast('Conta de demonstração criada (nada foi salvo).', 'info');
};
forms.reset = (f) => {
  const errors = { email: email(formData(f).email) }; if (!errors.email) delete errors.email;
  if (!showErrors(f, errors)) return;
  document.getElementById('reset-ok').hidden = false;
};
actions['start-empty'] = () => { clearAll(); deps.session.signedIn = true; deps.go('comecar'); toast('Tudo vazio. Cadastre seu primeiro estabelecimento.', 'info'); };
actions['start-example'] = () => { resetDemo(); deps.session.signedIn = true; deps.go('painel'); toast('Dados de exemplo carregados.', 'info'); };
actions.google = () => { deps.session.signedIn = true; deps.go('painel'); toast('Modo demonstração: o login com Google ainda não está conectado.', 'info'); };
actions['toggle-pw'] = (el) => { const inp = el.parentElement.querySelector('input'); const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; el.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha'); el.innerHTML = String(icon(show ? 'eyeOff' : 'eye')); };
import { lives } from '../ui/kit.js';
lives['pw-strength'] = (el) => { document.getElementById('strength')?.setAttribute('data-level', String(passwordStrength(el.value))); };
