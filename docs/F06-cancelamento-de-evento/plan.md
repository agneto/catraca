# Plano de implementação: F06. Cancelamento de evento

**Pré-requisitos:**
- F01 a F05 na `main` (wave 5 depende de todas);
- nenhuma dependência nova nem variável de ambiente nova.

### Etapa 1: A transição

**1. Repositório.** Escrever a transição do evento para cancelado e o efeito nos ingressos
(confirmados para estornados, pendentes para cancelados) numa única passagem.

**2. Regra.** Travar o evento, recusar o que não estiver publicado e aplicar a transição na mesma
transação.

### Etapa 2: Página de gestão

**3. Seção.** Registrar a seção de cancelamento no ponto de extensão de F02, com o botão só em
evento publicado.

**4. Rota.** Receber a ação do dono, redirecionar para a página de gestão no sucesso e mostrar a
recusa na seção.

**5. Composição.** Registrar a feature no ponto de composição.

### Etapa 3: Testes

**6. Testes.** Cobrir F06-AC01 a AC04 e os cross-feature CF10 a CF13, incluindo a resposta tardia
do gateway e compras simultâneas ao cancelamento.
