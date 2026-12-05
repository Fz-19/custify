# Regras financeiras do Custify

Todas estas regras estão em **`src/lib/finance.js`** e são verificadas por **`tests/finance.test.js`**. Valores em **centavos inteiros**.

## Glossário (o que cada número significa)

| Termo | Significado |
|---|---|
| **Faturamento bruto** | Soma de (quantidade × preço) dos itens das vendas concluídas. Antes de descontos e taxas. |
| **Descontos** | Valor abatido do pedido. Nunca passa do bruto. |
| **Receita após descontos** | Bruto − descontos. É a base da margem. |
| **Taxas e comissões** | Comissão % + taxa de pagamento % + valor fixo por pedido + promoções custeadas por você. Vêm do **seu contrato**, informado por canal. |
| **Custo dos produtos vendidos** | Para cada item, custo unitário **gravado na venda** × quantidade. |
| **Despesas** | Fixas e variáveis. Contam pela **data de vencimento**. Separadas em *pagas* e *pendentes*. |
| **Perdas de estoque** | Valor das perdas registradas manualmente (além da perda já prevista na ficha). |
| **Lucro estimado** | Receita após descontos − taxas − custo dos produtos − despesas do período − perdas. |
| **Margem** | Lucro estimado ÷ receita após descontos. |
| **Recebido / a receber** | Parte das vendas já repassada / ainda pendente, **líquida de taxas**. |
| **Saldo estimado** | Recebido − despesas pagas no período. Não inclui saldo inicial do banco. |

> **Lucro não é saldo bancário.** O painel mostra os dois separados, de propósito.

## Regras

1. **Taxas nunca são presumidas.** Canal sem taxa informada conta como zero **e o sistema avisa que o resultado é estimado**.
2. **Snapshot por venda.** Cada venda guarda as taxas (percentuais e valores) e o custo unitário do dia. Mudar taxa de canal ou preço de ingrediente **não recalcula vendas antigas**. Só muda se o usuário marcar, ao editar, "recalcular com valores de hoje" (e isso fica no histórico).
3. **Venda cancelada não é receita.** Fica registrada (com motivo e histórico) mas não entra em nenhum total; o estoque consumido é estornado.
4. **Custo da ficha técnica** = (soma dos ingredientes ÷ (1 − perda%)) ÷ rendimento + embalagem extra.
   *Exemplo:* farinha 300 g a R$ 5,00/kg = R$ 1,50; queijo 200 g a R$ 40,00/kg = R$ 8,00; perda 5% → 9,50 ÷ 0,95 = R$ 10,00; + embalagem R$ 1,50 = **R$ 11,50** por unidade.
5. **Atualizar preço de ingrediente** atualiza o *custo atual* das fichas, **sem tocar** nas vendas passadas.
6. **Mensalidade de canal não entra em cada venda.** Ela é lançada como despesa fixa. (Evita contar duas vezes.)
7. **Compra de ingrediente não é despesa.** Ela aumenta o estoque e vira custo quando o produto é vendido. (Evita contar duas vezes.)
8. **Baixa de estoque é automática** pelas vendas (via ficha técnica). Saída manual é só para usos fora das vendas.
9. **Rateio de despesa** entre estabelecimentos distribui os centavos sem perder nem criar nenhum. No painel consolidado a despesa é contada **uma vez**; consolidado = soma dos estabelecimentos.
10. **Comissão pode ser sobre o valor após desconto (padrão) ou sobre o bruto**, conforme o contrato.
11. **Arredondamento:** meio centavo sobe, calculado só com números inteiros.
12. **Aviso de estimativa:** aparece quando há vendas de produtos sem custo ou de canais sem taxa.

## Competência × caixa

- **Lucro** usa a data de *vencimento* da despesa (competência).
- **Saldo/caixa** usa a data de *pagamento*.
Por isso lucro e saldo podem diferir no mesmo período, e isso é esperado.
