# Plano de implementação: F01. Contas e acesso

**Pré-requisitos:**
- o harness da `main`: Docker, `./scripts/up.sh`, `./scripts/gates.sh`;
- dependências já no `package.json`: Fastify 5, `@fastify/formbody`, `@fastify/cookie`, `pg`;
- nenhuma variável de ambiente nova obrigatória.

### Etapa 1: Infraestrutura de páginas

**1. Utilitários compartilhados.** Criar o template HTML com escape automático, o gerador de
ids e tokens e o layout comum com navegação por papel, conforme as seções 2 e 4 da spec.

**2. Registro no app.** Registrar no ponto de composição o parser de formulários e o de
cookies, para que todas as rotas recebam corpo e cookies já interpretados.

### Etapa 2: Contas e sessão

**3. Migração de contas.** Criar as tabelas de usuários e sessões com as restrições da seção 6
da spec.

**4. Senha e repositório.** Implementar o hash e a verificação de senha e as consultas de
usuários e sessões.

**5. Sessão por cookie.** Carregar o usuário da sessão em toda requisição e oferecer as
operações de abrir e encerrar sessão.

**6. Cadastro, login e logout.** Implementar as rotas e os formulários, com as mensagens e os
status da seção 5 da spec.

### Etapa 3: Proteção e seed

**7. Proteção por papel.** Fechar a área de organizador por prefixo e oferecer o pré-handler de
rotas de participante, com as páginas provisórias de `/` e `/organizador`.

**8. Seed idempotente.** Criar ou atualizar as três contas da seed e chamá-la na subida do
servidor, logo depois das migrações.

**9. Documentação.** Registrar as credenciais da seed no README e conferir o `AGENTS.md`.
