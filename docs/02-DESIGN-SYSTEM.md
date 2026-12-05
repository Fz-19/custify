# Design system do Custify (Etapa 2)

## Identidade
- **Logo:** arquivos oficiais enviados, sem alteração. Recortes em `assets/brand/` (`custify-simbolo.png`, `custify-logo.png`, `custify-logo-slogan.png`). O logo tem texto claro: use **sempre sobre fundo azul-marinho**.
- **Cores** (em `src/styles/tokens.css`):
  | Papel | Cor |
  |---|---|
  | Azul-marinho (menu, cartões de destaque) | `#071426` (e variações `--navy-*`) |
  | Azul (seleção, gráfico) | `#7EB1E8` |
  | Creme (despesas, avisos de estimativa) | `#FCF1DB` |
  | Vermelho (lucro, alertas, ações críticas) | `#EE2305` |
  - Para **texto sobre fundo vermelho** usei `#D61F04` (um tom mais escuro) e para texto vermelho sobre branco `#B01A03`, porque o `#EE2305` puro não atinge o contraste mínimo de leitura (4,5:1) em letras pequenas. O vermelho de marca continua no logo e em detalhes.
  - O azul `#7EB1E8` **não é usado para texto sobre branco** (contraste baixo); links e textos azuis usam `#1D5496`.
- **Tipografia:** DM Sans (embutida no app). *Manrope* (títulos) está prevista na pilha de fontes, mas **não pôde ser incluída** por falta de acesso à internet neste ambiente; basta colocar o arquivo em `assets/fonts/` e declarar no `tokens.css`.
- **Ícones:** conjunto próprio em SVG (`src/ui/icons.js`).

## Telas de referência → onde estão
| Referência | Implementação |
|---|---|
| Login com Google vermelho, e-mail, criar conta | `pages/auth.js` |
| Cartões Vendas (marinho) / Despesas (creme) / Lucro (vermelho) / Margem (marinho) | `pages/dashboard.js` + `.kpi--*` |
| Seletor de estabelecimento no topo | `main.js` (menu do seletor, com "Todos os negócios") |
| Gráfico barras + linha / "Por aplicativo" | `ui/chart.js`, painel |
| Grade de acesso rápido no celular | `.quick` (só no celular) |
| Menu lateral com Ajuda e Sair | `main.js` |

## Componentes (`src/ui/kit.js` + `src/styles/components.css`)
Botões (primário, acento, perigo, fantasma), cartões, KPIs, selos de status, tabelas que viram cartões no celular, abas, segmentos, campos com erro, diálogos (janela no computador, folha inferior no celular), menus, avisos (demonstração, estimativa, erro, offline), estados (carregando, vazio, erro), linha do tempo de auditoria, barras e gráfico.

## Responsivo
- Começa pelo celular. **Menu lateral a partir de 1024 px**; abaixo disso, barra inferior com 4 atalhos + "Mais".
- Tabelas viram listas de cartões abaixo de 720 px. Nenhuma tela rola na horizontal (verificado em 390 px).

## Acessibilidade
Link "Ir para o conteúdo", marcos de página, foco visível, `aria-current` no menu, rótulos em todos os campos, erros ligados aos campos (`aria-describedby`/`aria-invalid`), diálogos nativos que prendem o foco e fecham com Esc, áreas de toque ≥ 44 px, texto ≥ 12 px, respeito a "reduzir movimento", linhas de tabela navegáveis por teclado.

## Estados de tela
Em **Configurações → Estados de tela** você pode simular: carregando, sem dados, erro e sem conexão.

## O que é demonstração
Tudo em `src/data/demo.js` é fictício. Os dados ficam só na memória e voltam ao início ao recarregar. Não existe login, banco ou sincronização reais, e o app não afirma isso em nenhum lugar.
