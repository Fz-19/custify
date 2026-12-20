# ADR-001: Back-end do Custify (login, banco de dados e isolamento)

**Status:** Proposto. Falta a decisão do dono do produto (veja "Decisões pendentes").
**Data:** 20/12/2026
**Quem decide:** dono do produto (você)

## Contexto
O protótipo roda só no navegador, com dados de demonstração. Para vender o Custify é preciso: login real, banco de dados relacional, dados de cada cliente isolados dos outros e histórico de alterações. Regras do projeto: dinheiro em centavos, taxas e custos gravados em cada venda (snapshot), venda cancelada não é receita, nada de segredos no front-end, funcionar offline com sincronização (Etapa 5).

## Opções
| | A. Supabase (Postgres + Auth + RLS) | B. Node próprio + Postgres | C. Firebase |
|---|---|---|---|
| Esforço para começar | Baixo | Alto | Baixo |
| Banco relacional (joins, relatórios) | Sim | Sim | Não (documentos) |
| Isolamento por usuário no próprio banco | Sim (RLS) | Manual, no código | Regras próprias, limitado |
| Região no Brasil (LGPD, latência) | Sim, São Paulo | Depende da hospedagem | Parcial |
| Custo inicial | Plano gratuito e depois por uso | Servidor fixo + manutenção | Por uso, difícil de prever |
| Dependência do fornecedor | Média (Postgres padrão, dá para sair) | Baixa | Alta |

**Recomendação: A (Supabase, região São Paulo).** É Postgres padrão, então os relatórios financeiros ficam simples e dá para migrar depois. O isolamento é aplicado pelo banco, não só pela tela.

## Decisão proposta
Supabase em São Paulo. Manter o front-end atual (JS sem etapa de build) e trocar `store.js` por uma camada de dados que fala com o Supabase. O `finance.js` continua igual (funções puras, já testadas).

## Modelo de dados (resumo)
- `accounts` (cliente que paga) 1—N `businesses` (estabelecimentos) 1—N `channels`, `products`, `ingredients`, `sales`, `expenses`, `staff`.
- `members(account_id, user_id, role)`: quem pode ver o quê. Papéis: dono, gerente, operador.
- `sales` + `sale_items`: gravam preço, custo unitário e taxas **no momento da venda**. Nunca recalcular a partir do cadastro atual.
- `sale_events` e `audit_log`: só inserir, nunca editar nem apagar.
- Valores: `integer` em centavos; percentuais em pontos-base. Sem `float`.
- Datas: `timestamptz` em UTC, mais o fuso do estabelecimento (`America/Campo_Grande` etc.). Hoje o protótipo guarda hora local sem fuso; isso precisa mudar na migração, ou um pedido das 23h30 cai no dia errado.
- `sales.number` sequencial **por estabelecimento**, gerado no banco com tabela de contadores (evita número repetido com dois aparelhos).

## Isolamento e segurança
- RLS ligada em todas as tabelas: toda linha tem `account_id` e a política exige `account_id` do usuário logado em `members`.
- Regras de venda (quantidade inteira ≥ 1, desconto entre 0 e o bruto, valor de entrega ≥ 0, canal e produto do mesmo estabelecimento) ficam em função no banco. O protótipo já tem a versão em JavaScript (`validateSaleInput`).
- Chave pública no front-end é a `anon`; a chave de serviço nunca sai do servidor.
- Logos e fotos: bucket privado com limite de tamanho e tipo; o app já reduz e converte a imagem antes de enviar.
- Testes obrigatórios antes de liberar: usuário A não lê, não altera e não conta linhas do usuário B (para cada tabela).

## Offline (Etapa 5)
Fila local de operações com `client_id` (UUID) em cada venda para não duplicar quando o aparelho reenvia. Conflito: vence a última alteração, mas venda cancelada nunca volta a ser ativa sozinha.

## Consequências
- Fica mais fácil: relatórios, vários usuários por conta, auditoria.
- Fica mais difícil: precisamos migrar o protótipo (fuso, ids, numeração) e cuidar de custos conforme o volume.
- Rever quando: passar de milhares de vendas por dia por conta, ou quando pedirem nota fiscal.

## Decisões pendentes (preciso de você)
1. Pode usar Supabase em São Paulo?
2. Continuar em JavaScript simples ou migrar para um framework (React)?
3. Quem cobra a assinatura: Asaas, Pagar.me ou Stripe?
4. Equipe com vários usuários já na primeira versão, ou só o dono?
5. Impostos entram no lucro na versão 1?

## Próximos passos
1. [ ] Você responde as 5 decisões.
2. [ ] Criar o projeto, as tabelas e as políticas RLS.
3. [ ] Escrever os testes de isolamento antes de ligar o login.
4. [ ] Trocar `store.js` por chamadas ao banco, mantendo `finance.js`.
