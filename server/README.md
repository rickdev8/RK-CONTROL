# RK control — Backend API

> API REST de finanças pessoais construída com **Node.js, TypeScript, Express 5, Prisma, PostgreSQL (Supabase) e Redis**, projetada com segurança de nível de produção (OWASP), integridade monetária e inteligência artificial aplicada a dados reais.

![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?style=flat-square&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-Cache_%26_RateLimit-DC382D?style=flat-square&logo=redis&logoColor=white)

---

## Destaques de Engenharia & Segurança

- **Autenticação JWT + Refresh Token Rotation:**
  - `accessToken` JWT (`HS256`, `15m`, validação estrita de algoritmo, `iss`, `aud`, `sub` e `sid`).
  - `refreshToken` opaco (`48 bytes`) em cookie `HttpOnly` (`SameSite=Lax`, `Secure` em produção), persistido no banco apenas como hash **SHA-256**.
  - **Detecção de reuso concorrente:** reivindicação atômica dentro de `$transaction`; reutilização de token já rotacionado revoga toda a família de sessões e registra evento em `audit_logs`.
- **Proteção de Credenciais (OWASP 2024):**
  - Senhas com **Argon2id** (`m=19MiB, t=2, p=1`), equalização de tempo no login (*dummy hash*) e lockout temporário com incremento atômico contra força bruta.
  - Recuperação de senha com token single-use atômico e envio transacional via **Resend**.
- **Redis (Performance & Rate Limiting Distribuído):**
  - Cache de validação de sessões, dashboard e relatórios (com invalidação automática em mutações) e fallback transparente em memória em desenvolvimento.
  - Rate limiting em camadas via `rate-limit-redis` (global, auth, cadastro, e-mail e endpoints caros/IA).
- **Integridade Financeira & Banco de Dados:**
  - Valores monetários em `NUMERIC(14,2)` (`Prisma.Decimal`), sem erro de ponto flutuante.
  - Bloqueio pessimista (`SELECT ... FOR UPDATE`) em resgates de metas para impedir saldo negativo concorrente.
  - Suporte nativo ao **Supabase** (`DATABASE_URL` pooler + `DIRECT_URL` migrations) e script de **Row-Level Security (RLS)** (`prisma/supabase-rls.sql`).
  - Sanitização contra **CSV Formula Injection**, `helmet` com CSP estrita, `cors` por allowlist, `zod` em todas as entradas e logs estruturados (`pino`) com redação automática de segredos.
- **IA com Dados Reais & Alta Disponibilidade:**
  - Cálculos feitos no PostgreSQL/TypeScript (evitando alucinações numéricas), cache por `dataHash`, busca semântica (sinônimos financeiros + `/v1/embeddings` com similaridade de cosseno) e **pool de múltiplas chaves de IA (`LLM_API_KEYS`) com failover automático e cooldown em `429`**.

---

## Arquitetura de Pastas

```text
server/
├── prisma/
│   ├── schema.prisma        # Modelos, índices e relações
│   ├── migrations/          # Histórico de migrations SQL
│   ├── seed.ts              # Seed idempotente para desenvolvimento
│   └── supabase-rls.sql     # Políticas de Row-Level Security
├── src/
│   ├── config/              # env (Zod fail-fast), prisma, redis, logger (Pino)
│   ├── middlewares/         # auth, validate, rate-limit, error-handler
│   ├── shared/              # errors, money, schemas, pagination, email, audit, cache-keys
│   ├── modules/             # auth, users, accounts, categories, transactions,
│   │                        # budgets, goals, dashboard, notifications, insights, smart-entry
│   ├── app.ts               # Express 5 + Helmet + CORS + Probes (/health, /ready)
│   └── server.ts            # Boot + graceful shutdown (HTTP, Prisma, Redis)
├── tests/                   # Vitest + Supertest (contratos HTTP, crypto, failover IA)
├── Dockerfile               # Multi-stage (node:22-slim, non-root, HEALTHCHECK)
└── docker-compose.yml       # PostgreSQL 16 + Redis 7 para uso local
```

---

## Como Rodar Localmente

```bash
# 1. Instale as dependências
npm install

# 2. Configure as variáveis de ambiente
cp .env.example .env

# 3. Aplique as migrations e gere o Prisma Client
npx prisma migrate deploy
npx prisma generate

# 4. (Opcional) Popule dados iniciais de demonstração
npm run db:seed

# 5. Inicie em modo desenvolvimento
npm run dev
```

*(Para subir PostgreSQL e Redis locais via Docker: `docker compose up -d`.)*

---

## Endpoints Principais (`/api/v1`)

| Grupo | Rotas |
| --- | --- |
| **Probes** | `GET /health`, `GET /ready` |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password`, `GET /auth/sessions`, `DELETE /auth/sessions/:id` |
| **Usuários** | `GET /users/me`, `PATCH /users/me`, `PATCH /users/me/preferences`, `DELETE /users/me` |
| **Contas** | `GET /accounts`, `POST /accounts`, `PATCH /accounts/:id`, `DELETE /accounts/:id` |
| **Categorias** | `GET /categories` *(suporta `page` e `pageSize`)*, `POST /categories`, `PATCH /categories/:id`, `DELETE /categories/:id` |
| **Transações** | `GET /transactions` *(paginação, filtros e ordenação)*, `GET /transactions/export` *(CSV)*, `POST /transactions`, `PATCH /transactions/:id`, `DELETE /transactions/:id` |
| **Orçamentos** | `GET /budgets`, `POST /budgets`, `PATCH /budgets/:id`, `DELETE /budgets/:id` |
| **Metas** | `GET /goals`, `POST /goals`, `PATCH /goals/:id`, `POST /goals/:id/contributions`, `DELETE /goals/:id` |
| **Dashboard & Relatórios** | `GET /dashboard`, `GET /reports` |
| **Notificações** | `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all` |
| **IA & Smart Entry** | `GET /insights`, `POST /insights/refresh`, `POST /insights/:id/feedback`, `POST /insights/ask`, `POST /smart-entry/interpret-text`, `POST /smart-entry/interpret-receipt` |

---

## Scripts

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Hot-reload com `tsx watch` |
| `npm run typecheck` | Verificação estrita TypeScript |
| `npm run lint` | ESLint (`typescript-eslint`) |
| `npm test` | Testes unitários e de contrato HTTP (`vitest` + `supertest`) |
| `npm run build` | Compila TypeScript para `dist/` |
| `npm start` | Executa a build de produção (`node dist/server.js`) |

---

## Deploy (Docker / Render / Railway / Fly.io)

1. Utilize o `Dockerfile` na raiz deste repositório.
2. Configure as variáveis de ambiente listadas em `.env.example` (`NODE_ENV=production`, `COOKIE_SECURE=true`, `TRUST_PROXY=1`, `DATABASE_URL`, `DIRECT_URL`, `JWT_ACCESS_SECRET`, `REDIS_URL`, `LLM_BASE_URL`, `LLM_API_KEYS`, `LLM_MODEL`, `RESEND_API_KEY`, `CORS_ORIGINS`, `APP_URL`).
3. Execute `npm run db:migrate:deploy` no banco de produção e aplique `prisma/supabase-rls.sql` no SQL Editor do Supabase.
