# Contrato: F01. Contas e acesso

O que o avaliador exercita para aprovar a F01. Cada item tem um comando ou efeito observável
e um resultado esperado. Um item só passa com evidência (saída de comando, resposta HTTP).

## 1. Pré-requisitos de ambiente

| Pré-requisito | Como conferir |
|---|---|
| Docker com Compose v2 | `docker compose version` |
| Produto no ar a partir do commit avaliado | `./scripts/up.sh` termina sem erro e `curl -s $WEB/health` → `{"status":"ok"}` |
| `curl` com cookie jar | `curl --version` |

Variáveis usadas abaixo: `WEB=http://localhost:3000`. Cada "sessão" é um arquivo de
cookies diferente (`-c`/`-b`).

## 2. Gates

| Gate | Comando | Esperado |
|---|---|---|
| G1 | `./scripts/gates.sh` | termina com `Gates: OK` (arquitetura, typecheck, build e testes) |

## 3. Manifesto de cobertura

| Critério (PRD) | Itens |
|---|---|
| F01-AC01 | C01, C02, C03 |
| F01-AC02 | C04, C05, C06 |
| F01-AC03 | C07, C08, C09 |
| F01-AC04 | C10 |

Os critérios cross-feature em que F01 é a provedora (CF01, CF02 e CF07) ficam nos contratos
das consumidoras: F02, F03 e F05.

## 4. Itens verificáveis

### Superfície: interface web (HTML)

**C01. Cadastro de participante já loga**
- Dado um visitante sem cookies,
- quando envia `POST /cadastro` com nome, e-mail novo e senha de 8+ caracteres,
- então recebe `303` para `/` com `Set-Cookie: catraca_sessao=...`, e `GET /` com esse cookie mostra o nome dele e o botão "Sair".

```bash
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -c c01.txt \
  -d "nome=Carla Teste&email=carla.c01@example.com&senha=senha-c01-ok" $WEB/cadastro
curl -s -b c01.txt $WEB/ | grep -E "Carla Teste|Sair"
```

**C02. E-mail único, sem diferenciar maiúsculas**
- Dado que `carla.c01@example.com` já existe (C01),
- quando outro cadastro usa `CARLA.C01@EXAMPLE.COM`,
- então a resposta é `409` com "Já existe uma conta com este e-mail".

```bash
curl -s -w "\n%{http_code}\n" -d "nome=Outra&email=CARLA.C01@EXAMPLE.COM&senha=outra-senha-1" $WEB/cadastro | grep -E "Já existe uma conta com este e-mail|^409$"
```

**C03. Validação do cadastro**
- Dado um visitante,
- quando envia nome vazio, e-mail `nao-e-email` ou senha `curta`,
- então cada caso responde `422` com a mensagem do campo ("Informe o nome", "Informe um e-mail válido", "A senha deve ter pelo menos 8 caracteres"), nenhuma conta é criada e os campos nome e e-mail voltam preenchidos.

**C04. Login das contas da seed e destino por papel**
- Dadas as credenciais do README,
- quando cada conta envia `POST /entrar`,
- então a resposta é `303`:
  - organizadora A e organizador B vão para `/organizador`;
  - o participante vai para `/`;
  - a página de destino mostra o nome da conta.

```bash
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -c a.txt \
  -d "email=organizadora.a@catraca.dev&senha=catraca-org-a" $WEB/entrar
curl -s -b a.txt $WEB/organizador | grep "Ana Organizadora"
```

**C05. Credenciais inválidas não dizem qual campo errou**
- Dado um e-mail da seed com a senha errada, e depois um e-mail inexistente,
- quando cada um envia `POST /entrar`,
- então ambos respondem `401` com exatamente "E-mail ou senha inválidos" e nenhum cookie de sessão.

**C06. Logout encerra a sessão**
- Dado o participante logado (cookie em `p.txt`),
- quando envia `POST /sair` com esse cookie,
- então recebe `303` para `/`. Reusar o cookie antigo em `GET /` mostra "Entrar" de novo: a sessão foi apagada no banco, não só no navegador.

```bash
curl -s -c p.txt -o /dev/null -d "email=participante@catraca.dev&senha=catraca-participante" $WEB/entrar
cp p.txt p-antigo.txt
curl -s -b p.txt -o /dev/null -w "%{http_code}\n" -X POST $WEB/sair
curl -s -b p-antigo.txt $WEB/ | grep -c "Entrar"
```

**C07. Visitante não entra na área de organizador**
- Dado um visitante sem cookies,
- quando abre `/organizador` e `/organizador/eventos/qualquer`,
- então recebe `303` para `/entrar?voltar=...`, e o corpo não contém nada da área.

**C08. Participante recebe "Acesso restrito"**
- Dado o participante logado,
- quando abre `/organizador` e `/organizador/eventos/qualquer`,
- então recebe `403` com "Acesso restrito", sem o nome de nenhum organizador nem lista de eventos.

**C09. Organizador entra na área**
- Dado o organizador A logado,
- quando abre `/organizador`,
- então recebe `200`, com "Área do organizador" e o nome dele.

### Superfície: ambiente e seed

**C10. Seed idempotente**
- Dado o produto no ar,
- quando o ambiente é derrubado e sobe de novo (`./scripts/down.sh && ./scripts/up.sh`),
- então a subida termina sem erro, as três contas continuam entrando com as credenciais do README, e o banco tem exatamente uma conta para cada e-mail da seed.

```bash
./scripts/down.sh && ./scripts/up.sh
docker compose exec -T db psql -U catraca -d catraca -tAc \
  "select lower(email), count(*) from users where email like '%@catraca.dev' group by 1 order by 1"
```
