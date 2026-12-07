-- ============================================================================
-- Supabase Row-Level Security (RLS) — defesa em profundidade
-- A role `postgres` / `service_role` (usada pelo Prisma) ignora RLS
-- (BYPASSRLS) por padrão. Habilitar RLS garante que a API pública do
-- Supabase (PostgREST / anon key) nunca exponha dados de usuários.
-- ============================================================================

ALTER TABLE users               ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions            ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts            ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories          ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE budgets             ENABLE ROW LEVEL SECURITY;
ALTER TABLE goals               ENABLE ROW LEVEL SECURITY;
ALTER TABLE goal_contributions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications       ENABLE ROW LEVEL SECURITY;
ALTER TABLE insights            ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE _prisma_migrations  ENABLE ROW LEVEL SECURITY;

-- Nenhuma política pública para anon/authenticated: bloqueia acesso direto
-- via PostgREST/anon key; toda leitura/escrita passa exclusivamente pela API.
DROP POLICY IF EXISTS "users_self_select" ON users;
DROP POLICY IF EXISTS "accounts_owner_all" ON accounts;
DROP POLICY IF EXISTS "categories_owner_all" ON categories;
DROP POLICY IF EXISTS "transactions_owner_all" ON transactions;
DROP POLICY IF EXISTS "budgets_owner_all" ON budgets;
DROP POLICY IF EXISTS "goals_owner_all" ON goals;
DROP POLICY IF EXISTS "goal_contributions_owner_all" ON goal_contributions;
DROP POLICY IF EXISTS "notifications_owner_all" ON notifications;
