CREATE SEQUENCE public.contract_reference_seq START 1;
GRANT USAGE, SELECT ON SEQUENCE public.contract_reference_seq TO authenticated;
GRANT ALL ON SEQUENCE public.contract_reference_seq TO service_role;

CREATE TABLE public.contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  reference text NOT NULL UNIQUE DEFAULT ('CTR-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.contract_reference_seq')::text, 4, '0')),
  title text NOT NULL,
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  opportunity_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  amount numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'EUR',
  status text NOT NULL DEFAULT 'brouillon',
  start_date date,
  end_date date,
  notice_period_days integer NOT NULL DEFAULT 30,
  renewal text NOT NULL DEFAULT 'aucun',
  signed_at timestamptz,
  file_url text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contracts TO authenticated;
GRANT ALL ON public.contracts TO service_role;
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own contracts" ON public.contracts FOR ALL TO authenticated
USING (owner_id = (select auth.uid()))
WITH CHECK (owner_id = (select auth.uid())
  AND (company_id IS NULL OR company_id IN (SELECT id FROM public.companies WHERE owner_id = (select auth.uid())))
  AND (contact_id IS NULL OR contact_id IN (SELECT id FROM public.contacts WHERE owner_id = (select auth.uid())))
  AND (opportunity_id IS NULL OR opportunity_id IN (SELECT id FROM public.deals WHERE owner_id = (select auth.uid()))));
CREATE INDEX contracts_owner_created_idx ON public.contracts (owner_id, created_at DESC);
CREATE INDEX contracts_company_id_idx ON public.contracts (company_id);
CREATE INDEX contracts_contact_id_idx ON public.contracts (contact_id);
CREATE INDEX contracts_opportunity_id_idx ON public.contracts (opportunity_id);
CREATE INDEX contracts_owner_status_end_idx ON public.contracts (owner_id, status, end_date);

CREATE TABLE public.contract_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.contract_events TO authenticated;
GRANT ALL ON public.contract_events TO service_role;
ALTER TABLE public.contract_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own contract events" ON public.contract_events FOR SELECT TO authenticated
USING (owner_id = (select auth.uid()));
CREATE POLICY "insert own contract events" ON public.contract_events FOR INSERT TO authenticated
WITH CHECK (owner_id = (select auth.uid()) AND contract_id IN (SELECT id FROM public.contracts WHERE owner_id = (select auth.uid())));
CREATE INDEX contract_events_contract_created_idx ON public.contract_events (contract_id, created_at DESC);
CREATE INDEX contract_events_owner_idx ON public.contract_events (owner_id);

CREATE OR REPLACE FUNCTION public.record_contract_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.contract_events (owner_id, contract_id, status)
    VALUES (NEW.owner_id, NEW.id, NEW.status);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.record_contract_event() FROM public, anon;
CREATE TRIGGER record_contract_event AFTER INSERT OR UPDATE OF status ON public.contracts
FOR EACH ROW EXECUTE FUNCTION public.record_contract_event();

CREATE OR REPLACE FUNCTION public.create_contract_tasks()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'en_attente_signature' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.tasks (owner_id, contact_id, opportunity_id, title, due_date)
    VALUES (NEW.owner_id, NEW.contact_id, NEW.opportunity_id, 'Relancer la signature du contrat ' || NEW.reference, CURRENT_DATE + 7);
  END IF;
  IF TG_OP = 'INSERT' AND NEW.end_date IS NOT NULL AND NEW.renewal IN ('tacite', 'manuel') THEN
    INSERT INTO public.tasks (owner_id, contact_id, opportunity_id, title, due_date)
    VALUES (NEW.owner_id, NEW.contact_id, NEW.opportunity_id, 'Préparer le renouvellement du contrat ' || NEW.reference, NEW.end_date - NEW.notice_period_days - 30);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.create_contract_tasks() FROM public, anon;
CREATE TRIGGER create_contract_tasks AFTER INSERT OR UPDATE OF status ON public.contracts
FOR EACH ROW EXECUTE FUNCTION public.create_contract_tasks();