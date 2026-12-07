# RK control — Web App

> **Seu dinheiro, mais claro.** Plataforma web moderna de gestão financeira pessoal com dashboard em tempo real, entrada inteligente, metas, orçamentos e assistente financeiro com IA.

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

---

## Principais Funcionalidades

- **Visão Geral (Dashboard):** saldo consolidado, fluxo mensal (entradas vs. saídas), gastos por categoria, movimentações recentes e índice de saúde financeira (`0–100`).
- **Transações com Paginação Server-Side:** listagem de 10 registros por página com busca (debounce), filtros avançados (tipo, categoria, conta, período, faixa de valor), ordenação e exportação CSV autenticada.
- **Entrada Inteligente:** criação rápida via linguagem natural, mensagem bancária, foto de comprovante ou preenchimento manual.
- **Orçamentos e Metas:** tetos mensais por categoria com alertas automáticos de limite e metas com barra de progresso e aportes.
- **Insights de IA & Perguntas em Linguagem Natural:** análises geradas a partir dos dados reais do usuário, feedback persistido (`Útil` / `Não útil`) e chat financeiro com busca semântica.
- **Configurações Completas:** upload de foto de perfil (compressão client-side em Canvas), edição de nome/moeda, tema claro/escuro persistido, troca de senha, gerenciamento de sessões ativas e exclusão de conta.
- **Autenticação Segura:** `accessToken` mantido exclusivamente em memória (sem `localStorage`/`sessionStorage`), refresh automático single-flight via cookie `HttpOnly`, proxy same-origin (`/api/v1/*`) e fluxo completo de recuperação de senha (`?reset=<token>`).

---

## Stack & Arquitetura

| Camada | Tecnologias |
| --- | --- |
| **Framework** | Next.js 16 (App Router, Turbopack), React 19 |
| **Linguagem** | TypeScript (modo `strict`) |
| **Estilização & UI** | Tailwind CSS v4, CSS custom tokens (Light/Dark), Lucide Icons |
| **Gráficos** | Recharts |
| **Segurança Web** | Proxy `/api/v1` via Next.js Rewrites, headers HTTP (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`) |

---

## Como Rodar Localmente

### Pré-requisitos
- Node.js `>= 20`
- API do **RK control** rodando (por padrão em `http://127.0.0.1:3333`)

### Passos
```bash
# 1. Instale as dependências
npm install

# 2. Configure as variáveis de ambiente
cp .env.example .env.local

# 3. Suba o ambiente de desenvolvimento
npm run dev
```

Acesse `http://localhost:3000/entrar`.

---

## Variáveis de Ambiente

| Variável | Descrição | Exemplo |
| --- | --- | --- |
| `BACKEND_URL` | URL base da API do RK control (sem barra no final) usada pelo rewrite `/api/v1/:path*` | `https://rk-control-api.onrender.com` |

---

## Scripts

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor Next.js em modo desenvolvimento |
| `npm run build` | Valida TypeScript e gera build otimizada de produção |
| `npm start` | Sobe a aplicação compilada |

---

## Deploy (Vercel)

1. Importe este repositório na **Vercel**.
2. Adicione a variável de ambiente `BACKEND_URL` apontando para a URL pública da API.
3. Faça o deploy — o Next.js encaminhará automaticamente `/api/v1/*` para o backend mantendo cookies `HttpOnly` same-origin.
