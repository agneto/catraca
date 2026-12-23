# Plano de implementação: F03. Vitrine, compra e gateway de pagamento

**Pré-requisitos:**
- F01 e F02 na `main`: sessão, `exigirParticipante`, layout, eventos, `travarEvento()` e o
  ponto de extensão de lotação;
- nenhuma dependência nova;
- uma variável de ambiente nova, `GATEWAY_DELAY_SCALE`, que só os gates definem.

### Etapa 1: Ingressos e vagas

**1. Migração e repositório.** Criar as tabelas de ingressos e de pedidos ao gateway e as
consultas da seção 6 da spec, incluindo a contagem de vagas ocupadas (pendentes + confirmados)
de um evento e de vários de uma vez.

**2. Código do ingresso.** Gerar códigos de 8 caracteres sem letras e dígitos que se confundem,
com índice único e nova tentativa em caso de colisão.

**3. Vagas.** Calcular vagas ocupadas e disponíveis (R05) e registrar no ponto de extensão de F02
a regra de que a lotação não fica menor que as vagas ocupadas (R03).

### Etapa 2: Compra e gateway

**4. Gateway simulado.** Implementar a tabela do brief por final de cartão, o sorteio do atraso
dentro das faixas, a gravação do pedido de cobrança e o laço que entrega as respostas vencidas.

**5. Resposta do gateway.** Aplicar a resposta só a ingresso ainda pendente, para que nenhuma
resposta tardia desfaça um cancelamento.

**6. Serviço de compra.** Validar o cartão, travar o evento, contar as vagas, inserir o ingresso
pendente com o preço do evento e pedir a cobrança, tudo numa transação, sem esperar a resposta.

### Etapa 3: Interface

**7. Vitrine.** Substituir a página provisória de `/` pelos eventos à venda, com vagas
disponíveis, a forma de comprar de cada papel e "Ingressos esgotados" quando não houver vaga.

**8. Compra e "Meus ingressos".** Receber a compra do participante, redirecionar para
"Meus ingressos" e listar evento, data, status e código de cada ingresso da conta.

### Etapa 4: Composição e testes

**9. Composição.** Criar o gateway no ponto de entrada, ligar o laço de entrega na subida e
pará-lo no desligamento; nos testes, criar o gateway com a escala dos gates.

**10. Testes.** Cobrir os critérios F03-AC01 a AC08 e os cross-feature CF02, CF03 e CF04, com as
rajadas de compras simultâneas em rodadas repetidas.
