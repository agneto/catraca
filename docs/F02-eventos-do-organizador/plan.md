# Plano de implementação: F02. Eventos do organizador

**Pré-requisitos:**
- F01 na `main`: sessão, proteção de `/organizador`, layout e seed;
- nenhuma dependência nova nem variável de ambiente nova.

### Etapa 1: Base de eventos

**1. Datas e dinheiro.** Criar os utilitários compartilhados de horário de São Paulo e de valores
em reais, usados pelo formulário, pela exibição e, mais tarde, pela API de parceiros.

**2. Migração e repositório.** Criar a tabela de eventos e as consultas da seção 2 da spec,
incluindo a trava da linha do evento e as consultas de eventos à venda.

**3. Validação.** Implementar as regras de R01 e os limites dos campos com as mensagens da seção 5
da spec.

### Etapa 2: Área do organizador

**4. Lista e criação.** Substituir a página provisória de `/organizador` pela lista dos eventos do
organizador e oferecer a criação em rascunho.

**5. Página de gestão.** Montar a página de cada evento com a seção de dados e as seções
registradas por outras features, respondendo 404 para evento de outro organizador.

**6. Edição e publicação.** Gravar alterações e publicar dentro de uma transação que trava o
evento, recusando escrita em evento cancelado.

### Etapa 3: Pontos de extensão

**7. Extensões.** Oferecer o registro de seções da página de gestão e de validadores da nova
lotação, criado no ponto de composição e passado às features.
