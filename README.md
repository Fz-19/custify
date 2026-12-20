# Custify — Etapa 2 (telas e design system, com dados demonstrativos)

> ⚠️ **Isto é uma demonstração.** Não há login real, banco de dados, sincronização, cobrança nem integração com iFood ou outras plataformas. Os números são fictícios. **Não use dados reais e não publique como produto pronto.**

- **Pedidos:** comanda (imprimir ou anotar sem impressora) e quadro de andamento (a fazer, pronto, aguardando entrega, em entrega).

## Como abrir (sem ser programador)
1. Instale o **Node.js** (versão 20 ou mais nova): <https://nodejs.org> (botão "LTS").
2. **Windows:** dê dois cliques em `iniciar-windows.bat`. **Mac:** dê dois cliques em `iniciar-mac.command`.
   (Se o Mac bloquear, clique com o botão direito → Abrir.)
3. O navegador abre em `http://localhost:5173`. Na tela de login, clique em **Entrar com Google** ou em **Entrar** (qualquer e-mail válido e uma senha).

> Não abra o `index.html` com duplo clique: o navegador bloqueia os módulos nesse modo. Use os atalhos acima.

Pelo terminal: `npm start` abre o app e `npm test` roda os testes dos cálculos.

## O que está pronto na Etapa 2
Login, cadastro e recuperação de senha (visuais) · Onboarding em 4 passos · Seletor de estabelecimentos e "Todos os negócios" · Painel com filtros por dia/semana/mês/30 dias/personalizado · Vendas (registrar, editar, cancelar, histórico) · Produtos com ficha técnica · Ingredientes e fornecedores com histórico de custo · Estoque com alertas · Despesas com recorrência, anexos e rateio · Canais e taxas por contrato · Relatórios com CSV e PDF · Configurações · Estados de carregamento/vazio/erro/offline · PWA instalável.

## O que NÃO existe ainda
| Falta | Etapa |
|---|---|
| Login real (Google e e-mail), banco de dados, isolamento entre usuários, auditoria no servidor | 3 |
| Gravação real de vendas, custos, despesas e estoque | 4 |
| Funcionamento offline com sincronização, exportações finais, testes ponta a ponta | 5 |
| Fonte Manrope, textos legais, planos e preços | pendente de decisão |

## Mapa do projeto e documentação
Veja `docs/01-ETAPA-1-ARQUITETURA.md` (arquitetura, stack, riscos, pastas, perguntas), `docs/02-DESIGN-SYSTEM.md` e `docs/03-REGRAS-FINANCEIRAS.md`.

## Segurança já aplicada nesta etapa
Texto sempre escapado (anti-XSS) · política de segurança de conteúdo (CSP) e demais cabeçalhos (`_headers` e `scripts/serve.mjs`) · sem scripts/estilos soltos no HTML · fonte e logo dentro do app (sem chamadas a terceiros) · CSV protegido contra injeção de fórmulas · nenhum segredo no código.

## Publicar uma versão de teste
Envie a pasta inteira (menos `docs`, `tests`, `scripts`) para uma hospedagem estática com HTTPS (ex.: Cloudflare Pages). O arquivo `_headers` já traz os cabeçalhos. Ao publicar nova versão, altere `CACHE` em `sw.js`.


## Novidades (cadastro completo do estabelecimento)
- Ao criar um estabelecimento, a pessoa configura na hora: canais e **taxas**, **motoboy** (valor por entrega), **diárias da equipe**, **ingredientes** e o **primeiro produto**, com o custo calculado enquanto digita. Cada passo é obrigatório, mas tem o botão **Configurar depois** (o Painel avisa o que falta).
- Nova tela **Equipe e entregas** (menu lateral) para editar motoboy e diárias depois.
- Na venda, a caixa **Entrega com motoboy** grava o valor da época na venda. O lucro desconta motoboy e diárias; diárias são estimativa (diária × dias por semana × dias do período, até hoje).
- Mensalidade de canal informada no cadastro vira despesa fixa mensal.
- **Equipe por nome:** cada diarista ou motoboy é cadastrado pelo nome. Na venda, escolhe-se quem fez a entrega. A tela **Comprovantes** gera o extrato de ganhos do dia (diária + entregas), com texto para copiar, link do WhatsApp e impressão/PDF. Não é registro de pagamento.
- **Logo do estabelecimento:** enviada no cadastro (opcional) ou depois em Meus deliverys. Aceita PNG, JPG ou WebP (SVG é recusado por segurança) e é reduzida para 256 px.
- **Pedidos** (tela inicial ao abrir um estabelecimento): busque e toque nos produtos da loja, escolha canal e pagamento, registre; mostra o vendido hoje, pedidos e ticket médio. O histórico, a edição e o cancelamento ficam em “Histórico de vendas”.
- **Resumo do dia**: faturamento, líquido (após taxas), ticket médio, pedidos, resultado das vendas, por canal, forma de pagamento, produto, horário e motoboy, com filtros de data, canal e status, e impressão.
