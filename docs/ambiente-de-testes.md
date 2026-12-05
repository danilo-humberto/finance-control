# Ambiente de Testes Isolado (Local Docker)

Este documento explica como rodar e testar o sistema localmente em um banco de dados PostgreSQL completamente isolado, garantindo **risco zero** de alterar ou poluir os dados reais de produção.

---

## 1. Como a separação funciona

1. **Produção (Supabase / Render)**:
   - As credenciais de produção continuam preservadas no arquivo `backend/.env` e no painel do Render.
2. **Desenvolvimento Local (Docker — Stack Completa)**:
   - O arquivo `docker-compose.yml` na raiz sobe toda a aplicação em modo de desenvolvimento com um único comando (`docker compose up -d`):
     - `finance-test-db` (PostgreSQL `15` na porta `5434`);
     - `finance-test-auth-emulator` (Firebase Auth Emulator na porta `9099`, projeto isolado `demo-finance-control`);
     - `finance-test-backend` (NestJS em watch mode na porta `3000`, aplicando migrations e rodando o seed idempotente na inicialização);
     - `finance-test-frontend` (Vite dev server na porta `5173`, já conectado ao backend local e ao emulador).
   - Nenhuma credencial de produção (`.env`) é montada dentro dos containers.
   - Se preferir rodar backend/frontend fora do Docker, os arquivos `backend/.env.local` e `frontend/.env.local` (ignorados pelo git) também apontam para o banco (`127.0.0.1:5434`) e o emulador (`127.0.0.1:9099`).

---

## 2. Comandos do Backend

Execute a partir da pasta `backend/` (ou usando `--prefix backend`):

| Comando | Descrição |
| :--- | :--- |
| `npm run docker:db:up` | Cria e inicia o container PostgreSQL via `docker-compose.yml` na porta `5434`. |
| `npm run docker:db:down` | Para e remove o container (preservando os dados no volume Docker). |
| `npm run dev` | Inicia o backend NestJS apontando para o **banco local de teste**. |
| `npm run db:migrate:local` | Aplica as migrations do Prisma no **banco local de teste**. |
| `npm run db:seed:local` | Popula o **banco local** com dados mockados (2 cartões, categorias, subcategorias, recorrências e transações). |
| `npm run db:seed:local:reset` | Limpa e recria os dados mockados do usuário de teste no **banco local**. |
| `npm run db:studio:local` | Abre o Prisma Studio para visualizar/editar tabelas do **banco local**. |
| `npm run db:migrate:prod` | Aplica migrations no **banco de produção** (Supabase). |
| `npm run docker:db:start` | Inicia o container Docker caso tenha sido pausado ou o PC reiniciado. |
| `npm run docker:db:stop` | Pausa o container Docker para liberar memória RAM. |

---

## 3. Passo a Passo para Subir a Aplicação Completa

### Opção 1 (Recomendada): Tudo pelo Docker Compose
Na raiz do projeto:
```bash
docker compose up -d
```
Aguarde alguns segundos e acesse `http://localhost:5173`.
Para acompanhar os logs:
```bash
docker compose logs -f backend frontend
```
Para encerrar tudo (mantendo os dados no volume):
```bash
docker compose down
```

### Opção 2: Rodar Backend e Frontend manualmente fora do Docker
Com `postgres` e `firebase-auth-emulator` rodando, inicie em dois terminais:
```bash
cd backend && npm run dev
cd frontend && npm run dev
```

### Passo 3: Acessar e Testar
1. Abra `http://localhost:5173` no navegador.
2. Faça login com a conta fictícia provisionada no emulador local pelo seed (`npm run db:seed:local`):
   - **E-mail:** `dev@financecontrol.local`
   - **Senha:** `dev123456`
   - Você também pode criar outras contas locais pela própria tela de cadastro — tudo fica isolado no emulador Docker.
3. Cadastre um cartão de teste em **Cartões** (ex: *Nubank Teste*, Fechamento dia 15, Vencimento dia 20).
4. Cadastre uma categoria em **Categorias** (ex: *Assinaturas*, tipo Saída).
5. Vá em **Nova Compra**:
   - Escolha o modo **Recorrente**.
   - Preencha o valor e descrição (ex: *Netflix* - R$ 55,90).
   - Salve e confira na tela de **Faturas** que a compra foi lançada com a etiqueta `Recorrente`.
6. Teste o cancelamento da recorrência pela **Abordagem A**:
   - Exclua testando tanto "Apenas futuras" quanto "Atual e futuras".
7. Teste o botão **"Marcar fatura como paga"** na fatura.
