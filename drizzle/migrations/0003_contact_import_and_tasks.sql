CREATE TABLE public.tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL DEFAULT auth.uid(),
 contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
 opportunity_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
 title text NOT NULL,
 due_date date NOT NULL DEFAULT current_date,
 done boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tasks_owner_due_idx ON public.tasks(owner_id, done, due_date, id);
CREATE INDEX tasks_contact_idx ON public.tasks(contact_id, done, due_date);
CREATE INDEX tasks_opportunity_idx ON public.tasks(opportunity_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT ALL ON public.tasks TO service_role;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own tasks" ON public.tasks FOR SELECT TO authenticated USING (owner_id = (select auth.uid()));
CREATE POLICY "insert own tasks" ON public.tasks FOR INSERT TO authenticated WITH CHECK (owner_id = (select auth.uid()) AND (contact_id IS NULL OR contact_id IN (SELECT id FROM public.contacts WHERE owner_id = (select auth.uid()))) AND (opportunity_id IS NULL OR opportunity_id IN (SELECT id FROM public.deals WHERE owner_id = (select auth.uid()))));
CREATE POLICY "update own tasks" ON public.tasks FOR UPDATE TO authenticated USING (owner_id = (select auth.uid())) WITH CHECK (owner_id = (select auth.uid()) AND (contact_id IS NULL OR contact_id IN (SELECT id FROM public.contacts WHERE owner_id = (select auth.uid()))) AND (opportunity_id IS NULL OR opportunity_id IN (SELECT id FROM public.deals WHERE owner_id = (select auth.uid()))));
CREATE POLICY "delete own tasks" ON public.tasks FOR DELETE TO authenticated USING (owner_id = (select auth.uid()));
ALTER POLICY "own interactions" ON public.contact_interactions WITH CHECK (owner_id = (select auth.uid()) AND contact_id IN (SELECT id FROM public.contacts WHERE owner_id = (select auth.uid())));
CREATE OR REPLACE FUNCTION public.refresh_last_contacted() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
 IF TG_OP <> 'INSERT' THEN
 UPDATE public.contacts SET last_contacted_at = (SELECT max(occurred_at) FROM public.contact_interactions WHERE contact_id = OLD.contact_id) WHERE id = OLD.contact_id;
 END IF;
 IF TG_OP <> 'DELETE' THEN
 UPDATE public.contacts SET last_contacted_at = (SELECT max(occurred_at) FROM public.contact_interactions WHERE contact_id = NEW.contact_id) WHERE id = NEW.contact_id;
 END IF;
 RETURN NULL;
END; $$;
CREATE TRIGGER refresh_contact_last_exchange AFTER INSERT OR UPDATE OR DELETE ON public.contact_interactions FOR EACH ROW EXECUTE FUNCTION public.refresh_last_contacted();
UPDATE public.contacts c SET last_contacted_at = (SELECT max(occurred_at) FROM public.contact_interactions i WHERE i.contact_id = c.id) WHERE EXISTS (SELECT 1 FROM public.contact_interactions i WHERE i.contact_id = c.id);
CREATE OR REPLACE FUNCTION public.import_contacts(rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r jsonb; mail text; added integer := 0; skipped integer := 0;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF jsonb_typeof(rows) <> 'array' OR jsonb_array_length(rows) > 500 THEN RAISE EXCEPTION 'Import limited to 500 rows'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
 FOR r IN SELECT value FROM jsonb_array_elements(rows) LOOP
 IF coalesce(trim(r->>'full_name'), '') = '' THEN RAISE EXCEPTION 'Name required'; END IF;
 mail := nullif(lower(trim(r->>'email')), '');
 IF mail IS NOT NULL AND mail !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Invalid email'; END IF;
 IF mail IS NOT NULL AND EXISTS (SELECT 1 FROM public.contacts WHERE owner_id = auth.uid() AND lower(trim(email)) = mail) THEN
 skipped := skipped + 1;
 ELSE
 INSERT INTO public.contacts(full_name, email, title, phone, linkedin_url) VALUES(trim(r->>'full_name'), mail, nullif(trim(r->>'title'), ''), nullif(trim(r->>'phone'), ''), nullif(trim(r->>'linkedin_url'), ''));
 added := added + 1;
 END IF;
 END LOOP;
 RETURN jsonb_build_object('added', added, 'skipped', skipped);
END; $$;
REVOKE EXECUTE ON FUNCTION public.import_contacts(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.import_contacts(jsonb) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.refresh_last_contacted() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.refresh_last_contacted() TO authenticated, service_role;