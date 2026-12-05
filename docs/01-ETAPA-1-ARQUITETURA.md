# Custify — Etapa 1: análise, arquitetura, tecnologias, riscos e pastas

> Escrito para quem **não é programador**. Onde aparece um termo técnico, ele vem explicado em seguida.

---

## 1. O que eu analisei

### 1.1 O protótipo que veio no ZIP (`index.html`, `styles.css`, `app.js`, `sw.js`, `manifest`)

**O que é bom e foi mantido:** a ideia das telas (Painel, Vendas, Produtos, Estoque, Despesas, Relatórios, Configurações), o menu lateral azul-marinho, a paleta de cores, o tom da escrita ("o Custify não presume percentuais universais") e o aviso honesto de que era só demonstração.

**O que precisou mudar (e por quê):**

| # | Problema encontrado | Por que importa | O que foi feito |
|---|---|---|---|
| 1 | O **lucro aparece com três valores diferentes**: R$ 5.781,30 (Painel), R$ 4.970,10 (Relatórios) e R$ 3.482,10 (Vendas) | Para um sistema financeiro, números que não batem destroem a confiança | Todos os números agora saem de **uma única fórmula** testada |
| 2 | O "lucro" do protótipo é *faturamento − despesas*; ignora taxas das plataformas e custo dos produtos | Contraria as regras do projeto e mostraria lucro maior que o real | Lucro = receita − descontos − taxas − custo dos produtos − despesas − perdas |
| 3 | O texto "**Sincronizado**" está fixo na tela | Afirma algo que não existe (não há sincronização) | Troquei por "Dados de demonstração" |
| 4 | Todos os números e nomes estão **escritos dentro do código** | Impossível ligar a um banco de dados real | Dados fictícios ficam isolados em um arquivo próprio, claramente identificado |
| 5 | Textos entram na tela **sem proteção** (risco de "injeção de código", o chamado XSS) | Um nome de produto malicioso poderia executar código no navegador | Todo texto passa por proteção automática antes de aparecer |
| 6 | Fontes carregadas direto do Google | Envia o IP dos clientes ao Google (LGPD) e não funciona offline | Fonte agora fica **dentro do app** |
| 7 | Ícones feitos com símbolos de texto (▦ ↗ ◇) | Aparecem diferentes em cada aparelho; parece amador | Conjunto próprio de ícones em SVG |
| 8 | Letras de 9 a 11 px, sem foco de teclado, sem rótulos para leitor de tela | Difícil de ler no celular e inacessível | Mínimo de 12 px, foco visível, rótulos e áreas de toque de 44 px |
| 9 | Botões de "+ Nova venda" só mostravam um aviso | Era só maquete | Formulários reais com validação (ainda em memória) |
| 10 | Cache do service worker sem versão e que prende arquivos antigos | Usuário ficaria vendo versão velha | Estratégia "rede primeiro" com versão de cache |

### 1.2 As imagens e logos que você enviou depois

- **Logo oficial (PNG transparente):** usado **sem nenhuma alteração**. Só fiz recortes (símbolo sozinho, logo sem slogan, logo com slogan) para usar em menu, login e ícone do aplicativo. Os arquivos originais estão preservados em `assets/brand/`.
- **Telas de referência:** segui a identidade: cartões coloridos no topo (azul-marinho, creme, vermelho, azul-marinho), menu lateral com ícones de linha, login com botão vermelho "Entrar com Google", saudação "Boa noite, Fernando!", seletor de estabelecimento no topo, gráfico de barras + linha, lista "por aplicativo".
- **Onde me afastei da imagem, de propósito:**
  - As imagens mostram *ShopeeFood* e *Uber Eats*; o seu documento de regras lista *iFood, WhatsApp, Instagram, 99Food, Rappi, telefone e retirada*. **Segui o documento.** Qualquer canal pode ser criado à mão.
  - A imagem mostra "Plano Pro ativo até 31/12/2026" e lojas de aplicativos (Google Play / App Store). Isso **não existe ainda**; mostro "Plano de demonstração" e não inventei preços.
  - Os valores das imagens (R$ 8.742,50 etc.) são exemplos; não foram copiados para o sistema.
  - A palavra "Lucro **Líquido**" virou "Lucro **estimado**", porque o sistema só pode afirmar "líquido" quando todos os custos e taxas estiverem informados.
  - "Funciona offline" aparece com a etiqueta *em desenvolvimento*, pois o offline só chega na Etapa 5.

---

## 2. A arquitetura recomendada, em linguagem simples

Pense no Custify como um **prédio comercial**:

- **O aplicativo (PWA)** é a *recepção*: é o que o dono do delivery vê e usa, no celular ou no computador.
- **O servidor / banco de dados** é o *cofre*: guarda tudo com segurança. Só abre para quem tem a chave certa.
- **A portaria (login)** confere quem você é.
- **As regras de acesso (RLS)** são *as fechaduras de cada sala*: mesmo que alguém passe pela portaria, só entra nas salas dos próprios negócios.
- **A fila offline** é um *bloco de anotações* na recepção: se a internet cair, você continua anotando e, quando voltar, tudo é levado ao cofre sem duplicar.

```mermaid
flowchart LR
  U[Dono do delivery<br/>celular ou computador] --> PWA[Aplicativo Custify<br/>PWA instalável]
  PWA <--> DB[(IndexedDB<br/>cópia local + fila offline)]
  PWA -- HTTPS --> AUTH[Login<br/>Google + e-mail/senha]
  PWA -- HTTPS --> API[API do banco<br/>com regras de acesso RLS]
  API --> PG[(PostgreSQL<br/>dados dos negócios)]
  API --> ST[(Armazenamento privado<br/>anexos de despesas)]
  PG --> BK[Backups automáticos]
  API --> FN[Funções no servidor<br/>sincronização, exportações,<br/>cobrança futura]
```

**Por que um *PWA*?** É um site que se comporta como aplicativo: instala na tela inicial, abre em tela cheia, funciona com internet ruim e **não precisa de loja de aplicativos** (sem taxa de loja, sem espera de aprovação, uma única base de código para Android, iPhone e computador).

---

## 3. Tecnologias escolhidas e por quê

| Camada | Escolha | Por que | Alternativa avaliada |
|---|---|---|---|
| Aplicativo | **PWA em JavaScript modular, sem framework pesado**; a partir da Etapa 3, empacotado com **Vite** | Leve (abre rápido em celular simples), o protótipo já era assim, menos peças = menos falhas e menos brechas de segurança | React/Next.js: mais ecossistema, porém mais peso e complexidade para o tamanho atual. Dá para adotar depois sem refazer o visual, porque o CSS e os cálculos independem de framework |
| Cálculos financeiros | **Módulo próprio, funções puras, valores em centavos (inteiros)** | Evita erros de arredondamento de decimais; é fácil de testar | Bibliotecas de decimais: desnecessárias com inteiros |
| Banco de dados | **PostgreSQL** (relacional) | Dinheiro e estoque exigem consistência e relações claras (venda → itens → produtos) | Banco de documentos (Firebase): mais difícil garantir integridade financeira e relatórios |
| Servidor, login e arquivos | **Supabase** (PostgreSQL gerenciado + login Google/e-mail + regras de acesso por linha + armazenamento + funções) | Entrega 80% do que o projeto pede pronto, em código aberto (dá para sair dele), com região no Brasil (São Paulo) | Montar servidor próprio (Node + Postgres): mais controle, porém mais custo de manutenção e risco de segurança para um time pequeno |
| Isolamento entre clientes | **Row Level Security (RLS)** no próprio banco | A regra "você só vê os seus dados" vale mesmo que haja erro no aplicativo | Filtrar só no aplicativo: inseguro |
| Offline | **IndexedDB** + **fila de operações** (outbox) + IDs únicos + envio idempotente | Padrão da indústria para o modelo híbrido que você pediu | Cache simples do navegador: não guarda dados estruturados nem resolve conflitos |
| Hospedagem do app | **Cloudflare Pages** (ou Vercel) | Rápido, HTTPS automático, aceita os cabeçalhos de segurança do arquivo `_headers` | Qualquer hospedagem estática |
| Testes | `node:test` (cálculos), **Playwright** (telas e celular), **pgTAP** (regras de acesso do banco) | Cobre dinheiro, telas e permissões | — |
| Erros em produção | **Sentry** (sem dados pessoais) | Saber de falhas antes do cliente reclamar | — |
| Cobrança do plano | **A definir** (Asaas, Pagar.me ou Stripe) | Depende do modelo de preço e do público | Ver pergunta 3 no fim |

> ⚠️ **Verifique preços e limites atuais** dos serviços antes de contratar: eles mudam. Recursos como *backup com recuperação a qualquer ponto no tempo* costumam exigir plano pago.

**Nesta etapa 2** o app roda **sem instalar nada** (módulos nativos do navegador) para você poder abrir e testar já. O servidor de teste (`scripts/serve.mjs`) já envia os mesmos cabeçalhos de segurança que a produção terá.

---

## 4. Como os dados ficam organizados e isolados

**Regra de ouro:** *toda tabela de negócio carrega "a conta" e "o estabelecimento" a que pertence*, e o banco só entrega linhas a quem é membro daquela conta.

```
Conta (workspace)            ← criada no cadastro; quem paga o plano
 ├─ Membros (usuário + papel)  ← hoje: proprietário; futuro: gerente, operador, leitura
 └─ Estabelecimentos           ← "Pizzaria do Guga", "Hamburgueria Brasa"…
     ├─ Canais e contratos de taxas (com data de vigência: histórico)
     ├─ Fornecedores
     ├─ Ingredientes  └─ Histórico de custo
     ├─ Produtos      └─ Ficha técnica (linhas, rendimento, perda, embalagem)
     ├─ Vendas        └─ Itens  (com SNAPSHOT de taxas e custos)
     ├─ Estoque (movimentações: entrada, saída, perda, ajuste, consumo, estorno)
     └─ Despesas      └─ Rateios entre estabelecimentos · Anexos
Auditoria (somente acrescenta, nunca apaga) · Fila de sincronização (chaves de idempotência)
```

Exemplo de regra de acesso (RLS), para mostrar a ideia:

```sql
alter table sales enable row level security;

create policy "membros da conta veem as vendas da conta"
  on sales for select
  using (public.is_account_member(account_id));

create policy "membros com permissão criam vendas"
  on sales for insert
  with check (public.can_write(account_id, 'sales'));
```

Outras decisões de dados:

- **Dinheiro em centavos inteiros** e percentuais em pontos-base (12,5% = 1250). Nunca decimais.
- **Snapshot por venda:** a venda guarda *as taxas e os custos do momento*. Mudar a taxa do iFood hoje não altera vendas antigas.
- **Nada é apagado de verdade** nas tabelas financeiras (cancelamento e "soft delete"), e toda alteração gera um registro de auditoria com *quem, quando, o quê (antes → depois)*.
- **Horários:** o servidor guarda em UTC e cada estabelecimento tem seu fuso; o "fim do dia" nos relatórios respeita esse fuso.
- **Anexos de despesas:** armazenamento privado, acesso por link temporário.

---

## 5. Como vai funcionar o modo offline (Etapa 5)

1. O app mantém uma **cópia local** (IndexedDB) do que já foi sincronizado e mostra "atualizado em…".
2. Sem internet, cada venda/despesa vira uma **operação na fila**, com um **ID único** gerado no aparelho.
3. Quando a conexão volta, a fila é enviada. O servidor guarda o ID de cada operação; **se o mesmo envio chegar duas vezes, ele é reconhecido e não duplica** (idempotência).
4. **Conflitos** (mesma venda alterada em dois aparelhos): cada registro tem um número de versão. Se a versão mudou, o servidor **não sobrescreve**: guarda as duas e o app mostra uma tela "Qual versão manter?". Nada é perdido em silêncio.
5. Registros financeiros funcionam por *eventos* (criar, editar, cancelar), o que reduz conflitos.
6. No iPhone, o sistema pode limpar dados de sites pouco usados; por isso o app pedirá armazenamento persistente e orientará a **instalar na tela inicial**.

---

## 6. Segurança e LGPD

- Senhas e login ficam com o serviço de autenticação; **nenhuma chave secreta vai para o aplicativo** (só a chave pública, que sozinha não dá acesso).
- **Isolamento no servidor (RLS)** + testes automáticos que tentam "ler dados de outra conta" e precisam falhar.
- **Política de segurança do navegador (CSP)** e demais cabeçalhos já ativos: o app só executa código do próprio site. Por isso o código não usa estilos ou scripts "soltos" no HTML.
- Entradas validadas no aplicativo **e** no banco (restrições `CHECK`, tipos e limites).
- Exportação CSV protegida contra "injeção de fórmula" em planilhas.
- Limite de tentativas de login, confirmação de e-mail, e **autenticação em dois fatores** prevista.
- Logs de auditoria imutáveis; backups automáticos com teste periódico de restauração.
- **LGPD:** termos e política de privacidade antes do lançamento, consentimento, direito de exportar e excluir dados, e contrato de tratamento de dados com os fornecedores.
- O que foi implementado **agora**: proteção de texto (XSS), CSP, validação de formulários, CSV seguro. O que **ainda não existe**: login real, banco, RLS, backup (Etapa 3 em diante).

---

## 7. Riscos e como reduzi-los

| Risco | Gravidade | O que fazer |
|---|---|---|
| Erro de cálculo financeiro | Alta | Fórmulas em um só lugar, valores em centavos, **30 testes automáticos** já escritos; revisão de um contador antes do lançamento |
| Vazamento entre clientes | Alta | RLS + testes de permissão obrigatórios antes de cada versão |
| Conflitos e duplicações no offline | Média/Alta | IDs únicos, idempotência, tela de resolução de conflitos, testes de simulação |
| Resultado "bonito, mas errado" porque faltam custos ou taxas | Média | O sistema **avisa quando o resultado é estimado** e mostra quantas vendas estão sem custo/taxa |
| Safari/iPhone apagando dados locais | Média | Orientar instalação do PWA; manter o servidor como fonte da verdade |
| Dependência de um fornecedor (Supabase) | Média | É PostgreSQL padrão e código aberto; os dados podem ser exportados e hospedados em outro lugar |
| Plataformas (iFood etc.) **não oferecem integração oficial pública simples** | Média | O sistema **não finge integrar**: tudo é configurado e lançado manualmente. Integração real só se houver API oficial e contrato |
| LGPD | Média | Documentos legais, consentimento, exclusão de dados, minimização |
| Custos de ingredientes desatualizados | Média | Alerta de "preço sem atualização há mais de 30 dias" |
| Desempenho em celulares simples | Média | App leve, sem framework pesado, tabelas paginadas |
| Escopo grande demais | Média | Entrega por etapas, cada uma testável |
| Cobrança e planos indefinidos | Baixa/Média | Decisão pendente (pergunta 3); nada de preço inventado |

---

## 8. Estrutura de pastas

**Hoje (Etapa 2)** — o que existe no ZIP:

```
custify/
├─ index.html                 página única do app
├─ manifest.webmanifest       identidade para instalar como aplicativo
├─ sw.js                      service worker (guarda os arquivos para abrir offline)
├─ _headers                   cabeçalhos de segurança para a hospedagem
├─ package.json               comandos: npm start / npm test
├─ iniciar-windows.bat · iniciar-mac.command   abrem o app com dois cliques
├─ assets/
│  ├─ brand/                  logo oficial (original + recortes)
│  ├─ icons/                  ícones do app (192, 512, maskable, favicon)
│  └─ fonts/                  DM Sans (licença OFL)
├─ src/
│  ├─ main.js                 menu, rotas, eventos
│  ├─ store.js                dados em memória + auditoria (vira banco na Etapa 3)
│  ├─ data/demo.js            ⚠ dados FICTÍCIOS (isolados de propósito)
│  ├─ lib/                    regras puras e testadas
│  │  ├─ money.js  units.js  dates.js  finance.js  csv.js  validate.js  html.js
│  ├─ ui/                     peças reutilizáveis: icons, kit (botões, campos, diálogos), chart, common
│  ├─ pages/                  uma tela por arquivo: auth, onboarding, dashboard, sales,
│  │                          products, ingredients, inventory, expenses, channels,
│  │                          reports, businesses, settings
│  └─ styles/                 tokens, base, layout, components, pages, print
├─ tests/finance.test.js      30 testes dos cálculos
├─ scripts/serve.mjs          servidor local com cabeçalhos de segurança
└─ docs/                      esta documentação
```

**Alvo (Etapas 3 a 5)** — o que será acrescentado:

```
├─ supabase/
│  ├─ migrations/             tabelas, restrições, RLS, gatilhos de auditoria
│  ├─ functions/              sincronização idempotente, exportações, webhooks de cobrança
│  └─ tests/                  testes de permissão (pgTAP)
├─ src/
│  ├─ services/               api.js, auth.js, sync.js (fila/outbox), offline-db.js
│  └─ data/demo.js            continua só para o modo demonstração
├─ e2e/                       testes de telas (Playwright)
└─ .github/workflows/         testes automáticos a cada alteração
```

---

## 9. Plano das etapas

| Etapa | Entrega | "Pronto" quando |
|---|---|---|
| **1** ✅ | Este documento | Você aprova stack e perguntas abaixo |
| **2** ✅ | Design system + todas as telas responsivas com dados demonstrativos, cálculos testados | Telas navegáveis no celular e no computador; 30 testes passando |
| **3** | Login real (Google + e-mail), banco, RLS, onboarding gravando de verdade, auditoria no servidor | Testes de permissão passam: um usuário **nunca** lê dados de outro |
| **4** | Cadastros, vendas, custos, despesas e estoque gravando no banco com as regras financeiras | Mesmos números da Etapa 2, agora vindos do banco |
| **5** | Offline + sincronização, relatórios/exportações finais, testes ponta a ponta, preparação para produção | Simulação de queda de internet sem perda nem duplicação |

---

## 10. Decisões que preciso de você

Assumi o padrão indicado e sigo assim **a menos que você diga o contrário**.

1. **Banco e login: Supabase (PostgreSQL)?** *Padrão: sim, região São Paulo.*
2. **Framework:** manter JavaScript modular sem framework, ou prefere **React**? *Padrão: manter.* (Trocar custa mais quanto mais tarde.)
3. **Cobrança dos planos:** Asaas, Pagar.me, Stripe ou ainda não? *Padrão: adiar; nenhum preço é exibido.*
4. **Equipe/usuários múltiplos:** entram já na versão 1 ou depois? *Padrão: depois (a estrutura já prevê papéis).*
5. **Imposto:** o lucro deve considerar impostos sobre vendas (Simples, MEI)? *Padrão: não na v1; lançar como despesa "Impostos".*
6. **Nome de domínio e e-mail de suporte** para os textos legais.
