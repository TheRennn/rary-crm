-- Compromissos devem pertencer ao usuário responsável, e não apenas ao cliente
-- (que é compartilhado por todos os usuários da empresa).
ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS responsible_id text;
ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS status text;

-- Mantém o banco compatível com as opções expostas no formulário de calendário.
ALTER TABLE public.calendar_events
  DROP CONSTRAINT IF EXISTS calendar_events_type_check;
ALTER TABLE public.calendar_events
  ADD CONSTRAINT calendar_events_type_check
  CHECK (type IN ('FOLLOW_UP', 'REUNIAO', 'TAREFA', 'VENCIMENTO', 'COMPROMISSO', 'PRAZO_ENTREGA'));

ALTER TABLE public.calendar_events
  DROP CONSTRAINT IF EXISTS calendar_events_status_check;
ALTER TABLE public.calendar_events
  ADD CONSTRAINT calendar_events_status_check
  CHECK (status IS NULL OR status IN ('PENDENTE', 'CONCLUIDO', 'ATRASADO'));

-- Os registros anteriores não guardavam quem os criou. Não inferimos o dono
-- pelo responsável do cliente, pois isso pode atribuir o compromisso errado.
-- Eles permanecem no banco, mas ocultos até serem reatribuídos manualmente.

CREATE INDEX IF NOT EXISTS idx_calendar_events_responsible_date
  ON public.calendar_events (responsible_id, date);

ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

-- Remove qualquer política antiga, inclusive as criadas manualmente no painel.
-- Policies permissivas se combinam por OR; deixar uma antiga ativa reabriria
-- acesso entre usuários mesmo com as novas regras abaixo.
DO $$
DECLARE
  existing_policy record;
BEGIN
  FOR existing_policy IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('calendar_events', 'follow_ups')
  LOOP
    EXECUTE format(
      'DROP POLICY %I ON %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  END LOOP;
END;
$$;

CREATE POLICY calendar_events_select ON public.calendar_events
  FOR SELECT TO authenticated
  USING (responsible_id = (SELECT public.user_internal_id()));

CREATE POLICY calendar_events_insert ON public.calendar_events
  FOR INSERT TO authenticated
  WITH CHECK (
    responsible_id = (SELECT public.user_internal_id())
    AND (
      client_id IS NULL
      OR client_id IN (
        SELECT id FROM public.clients
        WHERE company_id = (SELECT public.user_company_id())
      )
    )
  );

CREATE POLICY calendar_events_update ON public.calendar_events
  FOR UPDATE TO authenticated
  USING (responsible_id = (SELECT public.user_internal_id()))
  WITH CHECK (
    responsible_id = (SELECT public.user_internal_id())
    AND (
      client_id IS NULL
      OR client_id IN (
        SELECT id FROM public.clients
        WHERE company_id = (SELECT public.user_company_id())
      )
    )
  );

CREATE POLICY calendar_events_delete ON public.calendar_events
  FOR DELETE TO authenticated
  USING (responsible_id = (SELECT public.user_internal_id()));

-- Alinha a proteção do banco ao comportamento atual do CRM, que lista follow-ups
-- apenas para seu responsável. As permissões anteriores também liberavam a
-- edição e exclusão dos follow-ups vinculados a qualquer cliente da empresa.
CREATE POLICY follow_ups_select ON public.follow_ups
  FOR SELECT TO authenticated
  USING (responsible_id = (SELECT public.user_internal_id()));

CREATE POLICY follow_ups_insert ON public.follow_ups
  FOR INSERT TO authenticated
  WITH CHECK (
    responsible_id = (SELECT public.user_internal_id())
    AND (
      client_id IS NULL
      OR client_id IN (
        SELECT id FROM public.clients
        WHERE company_id = (SELECT public.user_company_id())
      )
    )
  );

CREATE POLICY follow_ups_update ON public.follow_ups
  FOR UPDATE TO authenticated
  USING (responsible_id = (SELECT public.user_internal_id()))
  WITH CHECK (
    responsible_id = (SELECT public.user_internal_id())
    AND (
      client_id IS NULL
      OR client_id IN (
        SELECT id FROM public.clients
        WHERE company_id = (SELECT public.user_company_id())
      )
    )
  );

CREATE POLICY follow_ups_delete ON public.follow_ups
  FOR DELETE TO authenticated
  USING (responsible_id = (SELECT public.user_internal_id()));
