# Auditoria 360º & Plano de Execução — Finance Control (10x Melhor)

> **Data da auditoria:** 06/12/2026  
> **Escopo:** Varredura completa de código (NestJS, Prisma/PostgreSQL, React/Vite/TanStack Query) + navegação real no sistema rodando localmente (`http://localhost:5173`) em **Desktop** (`1440×900` e `~1265px`) e **Mobile** (`390×844`).

---

## Diagnóstico Direto

O sistema já tem uma fundação honesta (zero `any` no TypeScript, campos de dinheiro usando `Decimal(12, 2)` no PostgreSQL e checagem de dono dos dados nas rotas autenticadas), mas **hoje apresenta bugs silenciosos que distorcem valores financeiros reais** — e, em app de finanças, perdeu a confiança no número, o usuário larga o app.

Além disso, o produto hoje funciona quase como um **caderno de cartão de crédito** vestido de controle financeiro completo, com:
- **Desktop** sofrendo com valores monetários cortados (`R$ 2.56...`), tabela da Home espremida, tabela de Recorrências colidindo/cortando botões e monotonia visual (tudo verde);
- **Mobile** escondendo os KPIs e gráficos que dão visão rápida do mês, sem `Movimentações` na barra inferior e com botões de ação menores que o tamanho mínimo confortável para o dedo (`44×44 px`).

---

## Parte 1 — Inventário Completo dos Achados

### 1.1 Integridade Financeira e Regras de Negócio
| # | Gravidade | Horizonte | Onde está | Problema encontrado |
|---|---|---|---|---|
| F1 | **Crítico** | Real agora | `frontend/src/services/dashboardService.ts:73-75` | Fatura 100% paga aparece como **ABERTA** com o valor total: `status: 'OPEN'` é fixo e `sumInstallmentsByStatus(..., 'OPEN') \|\| total` troca `0` (falsy) pelo valor total pago. |
| F2 | **Crítico** | Real agora | `frontend/src/hooks/useCreditCardsQuery.ts:133-150`, `dashboardService.ts:63-65`, `InvoicesPage.tsx:175-177` | **Limite comprometido errado:** soma apenas a fatura do mês atual (incluindo parcelas já `PAID`) e ignora parcelas `OPEN` de meses futuros. |
| F3 | **Crítico** | Real agora | `backend/src/modules/recurring-transactions/recurring-transactions.service.ts:522-551` vs `frontend/src/utils/invoiceCycle.ts:62-94` | **Divergência na regra de fechamento + bug de Fevereiro:** backend usa `day >= closingDay` e frontend usa `<=`. Além disso, o backend não limita (*clamping*) o `closingDay` ao último dia real do mês, fazendo Fevereiro colidir com Março e engolir silenciosamente a recorrência. |
| F4 | **Crítico** | Real agora | `frontend/src/utils/transactionPayload.ts:79-80`, `hooks/useTransactionForm.ts:92-98, 226-238` | **Editar Receita ou PIX/Débito/Dinheiro corrompe o registro:** o payload fixa `transactionType: 'EXPENSE'` e `paymentMethod: 'CREDIT_CARD'`. |
| F5 | **Crítico** | Real agora | `backend/src/modules/recurring-transactions/recurring-transactions.service.ts:89-235, 311-333` | **Sem `$transaction` (atomicidade) e edição incompleta em recorrências:** `create`, `update` e `remove` fazem múltiplas escritas soltas. Alterar `isActive`, `endDate`, `billingDay`, `creditCardId`, `paymentMethod` ou `notes` não propaga para ocorrências futuras; trocar de `CREDIT_CARD` para `PIX`/`DEBIT` não limpa `creditCardId`. |
| F6 | **Crítico** | Real agora | `backend/src/modules/credit-cards/credit-cards.service.ts:84-94` + `backend/prisma/schema.prisma:123, 155, 186` | **Apagar cartão deixa histórico órfão:** não verifica vínculos e o `onDelete: SetNull` deixa transações/parcelas/recorrências com `creditCardId = null` e `paymentMethod = CREDIT_CARD`. |
| F7 | **Alto** | Real agora | `backend/src/modules/transactions/transactions.service.ts:620-634` | `remove` permite excluir transação que já possui parcelas **`PAID`**, alterando histórico de faturas fechadas (contradizendo o `update`). |
| F8 | **Alto** | Real agora | `backend/src/modules/transactions/transactions.service.ts:565-615`, `categories/categories.service.ts:130-154` | Ausência de `prisma.$transaction` no `update` de transações (risco de race condition TOCTOU entre checar `OPEN` e recriar parcelas) e no `update` de categorias pai + subcategorias. |
| F9 | **Alto** | Real agora | `transactions.service.ts:137-145`, `recurring-transactions.service.ts:61-87`, `categories.service.ts:130-141` | **Validações de domínio faltantes:** aceita despesa com categoria de receita (e vice-versa), não checa `parentId === null` em `categoryId`, `RecurringTransactionsService` não valida cartão ativo (`isActive === true`), não barra `INCOME` em `CREDIT_CARD`, não valida `endDate >= startDate`, fallback de `paymentMethod` inconsistente, e `CategoriesService` permite mudar `type` de categoria com lançamentos existentes. |
| F10 | **Alto** | Real agora | `frontend/src/pages/transactions/TransactionsPage.tsx:104-119, 254-267` | **Resumo financeiro (`Entradas`, `Saídas`, `Saldo`) e busca em `/transactions` operam só nos primeiros 20 itens carregados em memória**, gerando totais errados e falhas na busca. |
| F11 | **Alto** | Real agora | `frontend/src/hooks/useTransactionForm.ts:81-90, 258-270` | Formulário lista cartões inativos (que o backend rejeita) e possui race condition no `useEffect` que zera `selectedSubcategoryId` antes de `categoriesQuery` terminar de carregar. |
| F12 | **Alto** | Real agora | `frontend/src/components/recurring/RecurringForm.tsx:71` e `RecurringPage.tsx:254` | Lista categorias de `EXPENSE` e `INCOME` misturadas; ActionSheet anuncia editar dia de cobrança, mas o formulário não possui campo `billingDay` nem controle de `isActive`. |
| F13 | **Alto** | Provável em breve | `backend/src/modules/recurring-transactions/recurring-transactions.service.ts:107, 337-427` | Materialização estática de 12 meses apenas no `create`: após 1 ano, todas as assinaturas somem silenciosamente por falta de renovação sob demanda (*lazy materialization*) ou job. |
| F14 | **Médio** | Real agora | `transactions.service.ts:264-268`, `recurring-transactions.service.ts:438-439, 553-569` | **Timezone UTC vs Brasil (UTC-3):** entre 21h e 23h59 BRT no último dia do mês/fechamento, o servidor já considera o dia/mês seguinte. |

---

### 1.2 Segurança, Banco de Dados e Infraestrutura
| # | Gravidade | Horizonte | Onde está | Problema encontrado |
|---|---|---|---|---|
| S1 | **Alto** | Real agora | `backend/src/modules/auth/guards/firebase-auth.guard.ts:174-198` | **Race condition no 1º login (`findOrCreateUser`):** requests simultâneas de um usuário novo tentam `user.create()` juntas e quebram com Prisma `P2002` (HTTP 500). |
| S2 | **Alto** | Real agora | `backend/src/modules/auth/guards/firebase-auth.guard.ts:104-109` | `console.log` em produção imprimindo `headerPrefix` do token `Authorization` em 100% das chamadas autenticadas. |
| S3 | **Alto** | Real agora | `backend/src/main.ts:1-48` | Falta `helmet` (cabeçalhos de segurança HTTP), `@nestjs/throttler` (rate limiting) e `app.enableShutdownHooks()` (para `PrismaService.onModuleDestroy` encerrar conexões limpo no Render). |
| S4 | **Alto** | Real agora | DTOs de `transactions`, `recurring-transactions`, `credit-cards`, `categories` | Falta `@Max(9999999999.99)` em `amount` (estoura `Decimal(12,2)` gerando HTTP 500), falta `@MaxLength` em textos, falta `@IsNotEmpty()` em updates (`name`/`description`) e `enableImplicitConversion: true` transforma string `"false"` em `true` em campos `@IsBoolean()`. |
| S5 | **Médio** | Real agora | `categories.controller.ts:40,48,57` e `credit-cards.controller.ts:43,51,60` | Falta `ParseUUIDPipe` nos `@Param('id')` (ID inválido causa `P2023` -> HTTP 500 em vez de 400). |
| S6 | **Médio** | Real agora | `backend/src/common/filters/http-exception.filter.ts:45-55` + `cors-options.ts:24` | Erros conhecidos do Prisma (`P2002`, `P2003`, `P2023`, `P2025`) viram `500`; origem CORS bloqueada também vira `500` em vez de `403`. |
| S7 | **Médio** | Provável em breve | `backend/src/modules/auth/firebase-admin.service.ts:10-37` | `verifyIdToken` sem `checkRevoked: true` e inicialização do Firebase App sem proteção contra concorrência no cold start. |
| S8 | **Alto** | Real agora | `backend/prisma/schema.prisma:161` | `@@unique([recurringTransactionId, invoiceStartYear, invoiceStartMonth])`: em PostgreSQL, `NULL`s são tratados como distintos, podendo furar idempotência se algum campo vier `NULL`. |
| S9 | **Médio** | Real agora | `backend/prisma/schema.prisma:171-193` | Falta `@@unique([transactionId, installmentNumber])` em `Installment` e revisão do `onDelete: Cascade` em `Category.parent` vs `SetNull` em `Transaction.subcategory`. |
| S10 | **Médio** | Provável em breve | `backend/prisma/schema.prisma:5-8, 162-167, 188-191` | Falta `directUrl = env("DIRECT_URL")` (crítico para migrations no Supabase com pooler) e índices compostos alinhados às queries (`Installment` e `Transaction`), removendo índices simples redundantes. |

---

### 1.3 Arquitetura, Cache, Performance e Higiene de Código
| # | Gravidade | Horizonte | Onde está | Problema encontrado |
|---|---|---|---|---|
| A1 | **Alto** | Real agora | `frontend/src/services/dashboardService.ts:119-140`, `hooks/useCreditCardsQuery.ts:127-159` | **N+1 HTTP calls no cliente:** Dashboard e Cartões chamam `GET /credit-cards` e disparam 1 `GET /invoices` por cartão. |
| A2 | **Alto** | Real agora | `frontend/src/components/navigation/BottomNavigation.tsx:161-191` | Cadastro rápido mobile passa por fora do TanStack Query usando `window.dispatchEvent`, deixando cache desatualizado e sem suportar `parentId`. |
| A3 | **Alto** | Real agora | `useCategoriesQuery.ts`, `useCreditCardsQuery.ts`, `useInvoicesQuery.ts` | Invalidações de cache incompletas (subcategorias fantasmas após delete do pai; status de parcela desatualizado após pagar fatura; listas de transações/faturas/recorrências obsoletas após editar cartão/categoria). |
| A4 | **Alto** | Real agora | `frontend/src/App.tsx:13-30` e `AppRoutes.tsx:5-60` | Sem **React Error Boundary** global, zero **lazy-loading** de rotas e rota `/ui-preview` (com `console.log`) exposta em produção. |
| A5 | **Alto** | Real agora | `frontend/tsconfig.json:1-27` e `frontend/package.json` | Frontend sem `"strict": true`, sem ESLint e com **0 testes automatizados** (no backend faltam testes de integração reais com PostgreSQL e `/recurring-transactions` no e2e). |
| A6 | **Médio** | Real agora | `backend/.../recurring-transactions.service.ts`, `transactions.service.ts`, `invoices.service.ts` | N+1 sequencial ao materializar/propagar recorrências; `TransactionsService.findAll` traz todas as 48 parcelas sem necessidade; `getMonthlyExpensesByCategory` agrega em memória JS; `GET /users/me` duplica `GET /auth/me`; método morto `ensureTransactionBelongsToUser`. |
| A7 | **Médio** | Real agora | `frontend/src/lib/api.ts:13-15` | `axios.create` sem `timeout`. |
| A8 | **Médio** | Real agora | Páginas + utilitários + `package.json` + Git | Montagem dupla simultânea de Mobile + Desktop no DOM (`lg:hidden` + `hidden lg:block`); duplicação de `getApiErrorMessage` (8x), `matchMedia` (9x), `unwrapResponseData` (7x), `getCardLogo` (4x); `<select>` HTML nativo em `InvoiceFilters.tsx` e `PurchaseDetailsCard.tsx`; dependência morta `gsap`; componentes mortos `Modal.tsx`, `PageIntro.tsx`, `Select.tsx`; `frontend/dev-dist/` versionado no Git; God Components/Services (500–930 linhas). |

---

### 1.4 UX, UI e Design (Desktop e Mobile)
| # | Escopo | Onde está | Problema encontrado |
|---|---|---|---|
| U1 | Ambos | `/invoices` | `Marcar fatura como paga` executa em lote **sem modal de confirmação** e sem desfazer em lote. |
| U2 | Ambos | `/transactions` | **Saldo negativo sem sinal `-`** (`R$ 6.860,30` em vermelho sem menos na frente). |
| U3 | Ambos | `/` e `/transactions` | **Recorrências futuras (2027)** dominam o topo das listas e aparecem sob o rótulo **`Anteriores`**, escondendo lançamentos recentes reais. |
| U4 | Ambos | `/categories` | Todas as categorias exibem **`0 lançamentos`** falsamente; clicar na linha inteira não expande subcategorias (só o ícone `v`). |
| U5 | Ambos | `/settings` | Modal `Editar perfil` tem 3 campos de senha **sem `<label>` nem `placeholder`** e duplica dados da conta. |
| U6 | Ambos | `/`, `/invoices`, `/transactions`, `/credit-cards` | Controles enganosos/inconsistentes: botão `Período atual` morto na Home; CTA `+ Nova compra` na tela de entradas e saídas; PIX exibindo ícone de cartão; plural `"Em 2 cartãos"` no Desktop. |
| U7 | Ambos | `globals.css:65-93`, `BottomNavigation.tsx:197` | **Tema Claro quebrado** por fundos `#0e0f11` e classes escuras hardcoded; **monotonia cromática** (tudo pintado do mesmo verde, inclusive dívidas/alertas). |
| U8 | Desktop | `/` (Home) | `Últimas movimentações` espremida em 5 colunas na esquerda (quebrando `-` e cortando valores) com buraco vazio à direita; 4º KPI inútil (`5 lançamentos carregados`); gráfico Recharts parece vazio ao carregar (animação lenta) e trunca eixo Y; modal `+ Nova compra` cria scrollbar nativa em 900px. |
| U9 | Desktop | `/`, `/invoices`, `/credit-cards` | **Truncamento severo de valores monetários** em `~1265px` (`R$ 2.56...`, `R$ 84...`, `R$ 20.5...`); `"10% utilizado"` duplicado em Faturas; chip sobrepondo `"Crédito"` e botões de edição duplicados em Cartões. |
| U10 | Desktop | `/recurring`, `/settings`, `AppLayout.tsx` | `/recurring` **fora da sidebar desktop**, tabela com colunas colidindo, `"Dia 10/12/15"` quebrando e botão `Excluir` cortado (`Exclu`); `/settings` com card órfão na 2ª linha, `Sair da conta` cortado na dobra e card `Categorias` duplicando a sidebar. |
| U11 | Mobile | `/` e `/invoices` | Home mobile oculta os **4 KPIs** e o **gráfico por categoria**; `/invoices` oculta gráfico, tem barra `Aberto • Pago >` sem clique e CTA `Marcar fatura como paga` podendo ficar ocluído pela bottom nav; avatar `U` no topo sem ação. |
| U12 | Mobile | `BottomNavigation`, `/transactions`, `/categories`, `/recurring`, `/credit-cards` | Bottom bar sem `Movimentações` e sem item ativo em `/transactions` e `/recurring`; valores truncando em `/transactions` (`- R$ 139,...`); títulos/dias truncando em `/recurring`; chips cortados sem fade visual; botão `+` duplicado no topo; botões `...` com `24×24px` e `28×28px` (`< 44px`); flash breve de `R$ 0,00` ao abrir Cartões. |

---

### 1.5 Salto 10x de Produto (Evolução Pós-Correções)
- **P1 — Parcelômetro de 6 meses:** previsão visual de quanto da renda dos próximos 6 meses já está comprometida com parcelas + assinaturas (usando dados já existentes no banco).
- **P2 — Fluxo de Caixa real + Contas/Carteiras:** sair da bolha de cartão de crédito para acompanhar entradas, saídas à vista, faturas e saldo real por conta.
- **P3 — Orçamentos por categoria (*Budgets*) com ritmo do mês:** teto mensal por categoria comparando % gasto vs % do mês decorrido.
- **P4 — Fricção zero para lançar gastos:** atalhos de teclado no Desktop (`N`, `Ctrl/Cmd+K`, `←`/`→`), sugestões/auto-categorização por histórico e importação CSV/OFX.
- **P5 — Insights e alertas na Home:** comparativo vs média dos últimos 3 meses, alerta de fechamento/melhor dia de compra e vencimentos dos próximos 7 dias.

---

## Parte 2 — Sequência Recomendada para Ajustar 100% dos Pontos

A ordem abaixo foi montada para **nunca retrabalhar código** e **nunca quebrar produção**: primeiro blindamos banco e regras de dinheiro no backend, depois expomos contratos limpos, corrigimos o frontend (dados/cache), reformamos o design (Desktop + Mobile), fechamos higiene/testes e só então construímos o salto 10x.

```mermaid
flowchart TD
  subgraph O1["ONDA 1 — Confiança Financeira & Banco (Etapas 1 a 4)"]
    E1["Etapa 1: Schema Prisma & Integridade Estrutural"] --> E2["Etapa 2: Segurança, Auth Guard, DTOs & Erros"]
    E2 --> E3["Etapa 3: Regras Financeiras Atômicas no Backend"]
    E3 --> E4["Etapa 4: Contratos Agregados (Dashboard, Cards, Extrato, Categorias)"]
  end

  subgraph O2["ONDA 2 — Frontend Confiável & Cache (Etapas 5 e 6)"]
    E4 --> E5["Etapa 5: Corrigir Regras de Dinheiro & Formulários no Frontend"]
    E5 --> E6["Etapa 6: TanStack Query, ErrorBoundary, Lazy Routes & Strict TS"]
  end

  subgraph O3["ONDA 3 — Design 10x Desktop + Mobile (Etapas 7 a 9)"]
    E6 --> E7["Etapa 7: Design System, Tema Claro, Cores Semânticas & shadcn/ui"]
    E7 --> E8["Etapa 8: Reforma Visual Desktop (Home, Faturas, Cartões, Recorrências, Config)"]
    E8 --> E9["Etapa 9: Reforma Visual Mobile (KPIs, Gráficos, Bottom Nav, Touch 44px)"]
  end

  subgraph O4["ONDA 4 — Qualidade & Salto 10x de Produto (Etapas 10 a 12)"]
    E9 --> E10["Etapa 10: Limpeza, Decomposição de God Files & Testes Automatizados"]
    E10 --> E11["Etapa 11: Previsibilidade (Parcelômetro 6m + Orçamentos + Insights)"]
    E11 --> E12["Etapa 12: Fluxo de Caixa Completo + Fricção Zero (Atalhos/Importação)"]
  end
```

---

### Onda 1 — Confiança Financeira, Segurança e Banco (Obrigatória antes de mexer em UI)

#### Etapa 1 — Blindagem do Schema Prisma e Banco de Dados
- **Cobre:** `S8`, `S9`, `S10`, parte de `F6`
- **Ações:**
  1. Adicionar `directUrl = env("DIRECT_URL")` em `backend/prisma/schema.prisma`.
  2. Adicionar `@@unique([transactionId, installmentNumber])` em `Installment`.
  3. Criar índices compostos (`Installment [userId, creditCardId, invoiceYear, invoiceMonth, status]` e `Transaction [userId, transactionType, paymentMethod, purchaseDate]`) e limpar índices simples redundantes.
  4. Garantir regra de unicidade segura para recorrências sem cartão (evitando `NULL`s distintos na chave única) e revisar `onDelete` de `Category.parent` / `CreditCard`.
  5. Gerar migration limpa e testar contra PostgreSQL local.
- **Commit sugerido:** `chore(db): add directUrl, composite indexes and installment unique constraint`

#### Etapa 2 — Hardening de Segurança, Auth, Validação e Erros no Backend
- **Cobre:** `S1`, `S2`, `S3`, `S4`, `S5`, `S6`, `S7`
- **Ações:**
  1. Trocar `findUnique + create` em `FirebaseAuthGuard.findOrCreateUser` por `prisma.user.upsert` (elimina erro 500 no 1º login concorrente) e remover o `console.log` do `Authorization header`.
  2. Proteger inicialização concorrente do `FirebaseAdminService` e avaliar `checkRevoked: true`.
  3. Ativar `helmet`, `@nestjs/throttler` (rate limit) e `app.enableShutdownHooks()` em `backend/src/main.ts`.
  4. Adicionar `ParseUUIDPipe` em `CategoriesController` e `CreditCardsController`.
  5. Endurecer DTOs: `@Max(9999999999.99)` em `amount`, `@MaxLength` em strings, `@IsNotEmpty()` nos updates de `name`/`description`, e `@Transform` explícito nos `@IsBoolean()` (corrigir `"false" -> true`).
  6. Mapear códigos Prisma (`P2002`, `P2003`, `P2023`, `P2025`) no `HttpExceptionFilter` (400/404/409 em vez de 500) e retornar `403` para origem CORS bloqueada.
- **Commit sugerido:** `security(api): harden auth guard, dto validation, helmet, throttling and prisma errors`

#### Etapa 3 — Integridade Financeira e Atomicidade no Backend
- **Cobre:** `F3`, `F5`, `F6`, `F7`, `F8`, `F9`, `F13`, `F14`, parte de `A6`
- **Ações:**
  1. **Unificar a regra de fechamento de fatura** (decidir explicitamente se compra no dia exato do fechamento entra na fatura atual ou próxima, aplicar clamping de último dia do mês para corrigir Fevereiro e espelhar no `invoiceCycle.ts`).
  2. Padronizar cálculo de data atual considerando fuso horário de negócio (ex.: `America/Sao_Paulo` ou timezone explícito do usuário) para eliminar o bug das 21h–23h59 BRT.
  3. Envolver `RecurringTransactionsService` (`create`, `update`, `remove`), `TransactionsService.update` e `CategoriesService.update` em `prisma.$transaction`.
  4. Corrigir `RecurringTransactionsService.update`: propagar alterações de `isActive`, `endDate`, `billingDay`, `creditCardId`, `paymentMethod` e `notes` para ocorrências futuras em aberto, limpando `creditCardId` ao sair de `CREDIT_CARD`, e otimizar queries em lote (fim do N+1 sequencial).
  5. Implementar **materialização sob demanda (*lazy materialization*)** das recorrências quando meses futuros além da janela inicial forem consultados (resolve o sumiço após 12 meses).
  6. Bloquear exclusão de `CreditCard` com vínculos ativos (retornar `409 Conflict` orientando desativar) e bloquear exclusão de `Transaction` com parcela `PAID`.
  7. Validar domínio em transações, recorrências e categorias: `category.type === transactionType`, `category.parentId === null`, cartão ativo em recorrências, bloquear `INCOME` com `CREDIT_CARD`, `endDate >= startDate`, e bloquear troca de `type` de categoria com lançamentos.
- **Commit sugerido:** `fix(finance): enforce atomic transactions, invoice cycle clamping and domain integrity`

#### Etapa 4 — Endpoints Agregados e Otimização de Consultas no Backend
- **Cobre:** `F2`, `F10`, `A1`, `A6`, `U3`, `U4`
- **Ações:**
  1. Criar `GET /dashboard/summary?month=&year=` retornando KPIs reais do mês (Total aberto, Limite comprometido real, Próxima fatura, Gasto total do mês com % vs mês anterior, Saldo do mês, Faturas atuais com `status` e `openAmount` corretos, e resumo por categoria agregado no banco).
  2. Enriquecer `GET /credit-cards` para retornar `usedLimit` e `availableLimit` reais (soma de **todas** as parcelas `OPEN` do cartão, atuais e futuras, excluindo `PAID` e `CANCELED`) — elimina N+1 de `GET /invoices` no cliente.
  3. Evoluir `GET /transactions`: adicionar filtro `search`, filtro `includeFuture` (padrão `false` para não poluir com 2027), retornar `summary: { income, expense, balance }` calculado sobre todo o filtro no banco, e remover `include: { installments: true }` pesado da listagem resumida (ou projetar só contagem/resumo).
  4. Enriquecer `GET /categories` com a **contagem real de lançamentos** (`_count` / agregação SQL) para corrigir `0 lançamentos`.
  5. Remover duplicidade de `GET /users/me` vs `GET /auth/me` (ou delegar ao mesmo handler) e apagar o método morto `ensureTransactionBelongsToUser`.
- **Commit sugerido:** `feat(api): add dashboard summary, real credit limit calculation and server-side transaction search`

---

### Onda 2 — Frontend Confiável, Cache e Arquitetura Limpa

#### Etapa 5 — Correção de Regras Financeiras e Formulários no Frontend
- **Cobre:** `F1`, `F2`, `F4`, `F10`, `F11`, `F12`, `U1`, `U2`, `U3`, `U4` (contagem), `U5`
- **Ações:**
  1. Plugar Dashboard e Cartões nos novos endpoints da Etapa 4 (removendo `openAmount || total`, `status: 'OPEN'` hardcoded e o N+1 no `dashboardService.ts` / `useCreditCardsQuery.ts`).
  2. Corrigir `buildTransactionPayload` e `useTransactionForm`: preservar `transactionType` e `paymentMethod` na edição (nunca transformar Receita/PIX em despesa de cartão), permitir escolher tipo/meio no fluxo de lançamento, filtrar apenas cartões ativos (`isActive !== false`) e eliminar a race condition que zera `selectedSubcategoryId`.
  3. Corrigir `TransactionsPage`: usar busca e `summary` vindos do backend, exibir o sinal **`-`** em Saldo negativo, ocultar lançamentos futuros por padrão com filtro/aba clara para "Futuros / Agendados" (fim do `09/2027` em `Anteriores`).
  4. Corrigir `RecurringForm`: filtrar categorias pelo `transactionType` e adicionar campos de `billingDay` e `isActive`.
  5. Adicionar **modal de confirmação** antes de `Marcar fatura como paga` em `/invoices` (+ opção de reabrir fatura em lote).
  6. Corrigir modal `Editar perfil` em `/settings`: adicionar `<Label>` e `placeholder` nos 3 campos de senha e remover duplicação dos dados da conta.
- **Commit sugerido:** `fix(web): fix financial calculations, transaction editing, recurring form and batch invoice confirmation`

#### Etapa 6 — TanStack Query, Resiliência, Bundle e Rigor de Tipos
- **Cobre:** `A2`, `A3`, `A4`, `A5` (TS strict), `A7`, parte de `A8`
- **Ações:**
  1. Migrar o cadastro rápido de `BottomNavigation.tsx` para usar os hooks de mutation do TanStack Query (removendo `window.dispatchEvent`) e suportar `parentId` em categoria.
  2. Completar todas as invalidações em `useCategoriesQuery`, `useCreditCardsQuery` e `useInvoicesQuery` (ex.: pagar/reabrir parcela invalida `transactions.all` e `dashboard.all`; excluir categoria pai limpa subcategorias do cache).
  3. Adicionar `timeout` no Axios (`frontend/src/lib/api.ts`).
  4. Criar **Error Boundary** global em `App.tsx` com tela de recuperação amigável.
  5. Aplicar `React.lazy` + `Suspense` nas rotas de `AppRoutes.tsx` e restringir `/ui-preview` somente a `import.meta.env.DEV` (removendo `console.log`).
  6. Criar hook único `useIsDesktop()` para acabar com a montagem dupla simultânea de Mobile + Desktop no DOM, centralizar `getApiErrorMessage`, `unwrapResponseData` e `getCardLogo`, e ativar `"strict": true` em `frontend/tsconfig.json`.
- **Commit sugerido:** `refactor(web): unify react-query mutations, add error boundary, lazy routes and strict typescript`

---

### Onda 3 — Reforma de Design e UX (Desktop + Mobile)

> **Regra do projeto (`AGENTS.md`):** antes de codar as telas reformuladas nas Etapas 8 e 9, validar a direção visual (proposta/hierarquia) para evitar retrabalho.

#### Etapa 7 — Design System, Tema Claro, Cores Semânticas e `shadcn/ui`
- **Cobre:** `U7`, parte de `A8` (selects nativos e tokens), `U9` (tipografia monetária)
- **Ações:**
  1. Corrigir `frontend/src/styles/globals.css` (`html`, `body`, `#root` usando `rgb(var(--color-bg-primary))` em vez de `#0e0f11` fixo) e `BottomNavigation.tsx` para suportar Tema Claro sem vazamentos escuros.
  2. Definir **semântica de cores** (quebrar o "tudo verde"): verde para receitas/pago/CTA primário, âmbar para alertas (limite > 70% / fechamento próximo), vermelho suave para saídas/saldo negativo/limite > 90%, e neutro/slate para ícones informativos.
  3. Criar utilitário/classe padrão para valores monetários (`tabular-nums whitespace-nowrap shrink-0` + escala fluida responsiva) garantindo **zero truncamento de dinheiro**.
  4. Substituir os `<select>` HTML nativos restantes (`InvoiceFilters.tsx` e `PurchaseDetailsCard.tsx`) por `RadixSelect`.
- **Commit sugerido:** `style(ui): fix light theme tokens, semantic colors, tabular currency typography and radix selects`

#### Etapa 8 — Polimento Completo do Desktop (`1265px` a `1440px+`)
- **Cobre:** `U6`, `U8`, `U9`, `U10`, `U4` (clique na linha)
- **Ações:**
  1. **Sidebar (`AppLayout.tsx`):** incluir `Recorrências` na navegação lateral com destaque ativo.
  2. **Home (`/`):** ativar seletor de mês (`Período atual`); trocar o 4º KPI inútil por **Gasto do mês (% vs anterior)** ou **Saldo do mês**; colocar `Últimas movimentações` em largura total (`col-span-full`) ou preencher a coluna direita com próximos vencimentos; ajustar gráfico Recharts (animação instantânea/rápida, eixo Y sem cortar `Assinaturas e Serviços`, cores reais das categorias).
  3. **Faturas (`/invoices`):** eliminar truncamento do total em 1265px, remover `"10% utilizado"` duplicado e colorir barras por categoria.
  4. **Cartões (`/credit-cards`):** corrigir `"Em 2 cartãos"` -> `"cartões"`, impedir truncamento dos 4 KPIs e limites, corrigir chip sobrepondo `"Crédito"` e remover botões duplicados no painel `Detalhes`.
  5. **Recorrências (`/recurring`):** ajustar larguras/grid da tabela para eliminar colisões de texto, quebra de `"Dia 10/12/15"` e corte do botão `Excluir`.
  6. **Movimentações, Categorias e Configurações:** trocar `+ Nova compra` por `+ Novo lançamento`; corrigir ícone de PIX; tornar toda a linha da categoria clicável para expandir subcategorias; ajustar altura/padding do modal de lançamento para não gerar scrollbar feia em 900px; reorganizar grid de `/settings` (sem card órfão, sem duplicar Categorias da sidebar e com `Sair da conta` bem posicionado).
- **Commit sugerido:** `feat(desktop): refine dashboard layout, recurring table, currency sizing and navigation`

#### Etapa 9 — Polimento Completo do Mobile (`390×844` / PWA)
- **Cobre:** `U11`, `U12`
- **Ações:**
  1. **Home Mobile (`/`):** trazer de volta KPIs essenciais em carrossel horizontal (*snap scroll*) + resumo compacto de top categorias (barras CSS leves e nítidas); dar ação ao avatar `U` (abrir perfil/configurações).
  2. **Bottom Navigation:** incluir acesso direto a `Movimentações` (ex.: `Início | Extrato | + | Cartões | Mais` com Faturas acessível por aba/atalho claro) e corrigir estado ativo em todas as rotas (`/transactions`, `/recurring`).
  3. **Faturas Mobile (`/invoices`):** incluir gráfico compacto por categoria, dar ação real (ou remover `>`) na faixa `Aberto • Pago` e adicionar `padding-bottom` seguro para o CTA `Marcar fatura como paga` nunca ficar atrás da bottom nav.
  4. **Movimentações, Categorias, Cartões e Recorrências Mobile:** impedir truncamento de valores (`- R$ 139,...`), aumentar botões `...` para mínimo **`44×44 px`**, adicionar indicador visual (fade) nos chips roláveis, remover botão `+` redundante no topo, ajustar truncamento em Recorrências e corrigir skeleton inicial em Cartões (fim do flash `R$ 0,00` / `0 cartões`).
- **Commit sugerido:** `feat(mobile): add compact KPIs and category breakdown, fix bottom nav, touch targets and layout`

---

### Onda 4 — Qualidade Sustentável e Salto 10x de Produto

#### Etapa 10 — Limpeza de Código Morto, Refatoração e Testes Automatizados
- **Cobre:** `A5` (ESLint + Testes), restante de `A8`
- **Ações:**
  1. Remover `gsap` do `frontend/package.json`, apagar `Modal.tsx`, `PageIntro.tsx`, `Select.tsx` sem uso e remover `frontend/dev-dist/` do rastreamento Git (adicionando ao `.gitignore`).
  2. Quebrar os maiores *God Files* em módulos coesos (`InvoicesDesktopView.tsx`, `InvoicesPage.tsx`, `TransactionsPage.tsx`, `TransactionsService`, `RecurringTransactionsService`).
  3. Configurar **ESLint** + **Vitest** no frontend e escrever testes unitários para regras financeiras (`invoiceCycle`, `transactionPayload`, formatação de saldo/moeda).
  4. Adicionar **testes de integração reais** no backend contra PostgreSQL (cobrindo atomicidade `$transaction`, fechamento em Fevereiro, limite comprometido, `ParseUUIDPipe`, overflow `Decimal`, 1º login concorrente e `/recurring-transactions` no e2e).
- **Commit sugerido:** `test: add frontend unit tests, backend postgres integration tests and remove dead code`

#### Etapa 11 — Salto 10x (Parte 1): Previsibilidade e Controle Ativo
- **Cobre:** `P1`, `P3`, `P5`
- **Ações:**
  1. **Parcelômetro de 6 meses** (backend + widget no Dashboard/Faturas): projetar gastos já comprometidos mês a mês separando Parcelas + Assinaturas.
  2. **Orçamentos por categoria (*Budgets*):** tabela de orçamento mensal por categoria + barra de ritmo (gasto atual vs avanço do mês) com alertas visuais (80% / 100%).
  3. **Insights automáticos na Home:** comparativo com média dos últimos 3 meses, alerta de fatura fechando/vencendo e melhor dia de compra por cartão.
- **Commit sugerido:** `feat(analytics): add 6-month commitment forecast, category budgets and dashboard insights`

#### Etapa 12 — Salto 10x (Parte 2): Fluxo de Caixa Completo e Fricção Zero
- **Cobre:** `P2`, `P4`
- **Ações:**
  1. **Contas / Carteiras:** cadastro simples (Conta Corrente, Dinheiro, Reserva) + saldo consolidado e fluxo de caixa real (Entradas x Saídas à vista x Faturas).
  2. **Fricção Zero:** atalhos de teclado globais no Desktop (`N` novo lançamento, `Ctrl/Cmd+K` command palette, `←`/`→` navegar meses) e auto-sugestão de categoria/cartão baseada nas últimas compras com descrição semelhante.
  3. **Importação de extrato/fatura (CSV/OFX):** upload com preview, detecção de duplicadas e categorização assistida antes de confirmar.
- **Commit sugerido:** `feat(cashflow): add accounts, quick-add shortcuts, smart suggestions and CSV/OFX import`

---

## Checklist de Cobertura (100% Verificado)
- Integridade Financeira (`F1`–`F14`): **14/14 cobertos** (Etapas 1, 3, 4, 5)
- Segurança, Banco e Infra (`S1`–`S10`): **10/10 cobertos** (Etapas 1, 2)
- Arquitetura, Cache, Performance e Higiene (`A1`–`A8`): **8/8 cobertos** (Etapas 3, 4, 6, 7, 10)
- UX, UI e Design Desktop + Mobile (`U1`–`U12`): **12/12 cobertos** (Etapas 4, 5, 7, 8, 9)
- Salto 10x de Produto (`P1`–`P5`): **5/5 cobertos** (Etapas 11, 12)
