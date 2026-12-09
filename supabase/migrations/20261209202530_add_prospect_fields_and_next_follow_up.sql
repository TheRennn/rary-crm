-- Campos opcionais para cadastro e prospecção de clientes.
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS next_interaction_at timestamptz;

-- Os códigos são sequenciais dentro da empresa, não globalmente.
-- Isso evita que empresas diferentes disputem o mesmo CLT-000001.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.clients'::regclass AND conname = 'clients_code_key'
  ) THEN
    ALTER TABLE public.clients DROP CONSTRAINT clients_code_key;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.clients'::regclass AND conname = 'clients_company_code_key'
  ) THEN
    ALTER TABLE public.clients
      ADD CONSTRAINT clients_company_code_key UNIQUE (company_id, code);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_clients_next_interaction_at
  ON public.clients (next_interaction_at)
  WHERE next_interaction_at IS NOT NULL;
