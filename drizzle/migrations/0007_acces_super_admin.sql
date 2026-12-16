-- Accès : deux super administrateurs définissent les utilisateurs, leurs mots de passe et leur périmètre
-- (« crm » seul, ou « crm_contrats »). Aucun mot de passe n'est stocké ici : ils sont créés côté serveur
-- (API d'administration Supabase) par une fonction qui vérifie le rôle super_admin.
-- Par défaut, un compte absent de cette table n'a accès à rien (refus par défaut).
CREATE TABLE public.app_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('super_admin', 'user')),
  acces text NOT NULL DEFAULT 'crm' CHECK (acces IN ('crm', 'crm_contrats')),
  actif boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT super_admin_acces_complet CHECK (role <> 'super_admin' OR (acces = 'crm_contrats' AND actif))
);
GRANT SELECT ON public.app_users TO authenticated;
GRANT ALL ON public.app_users TO service_role;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_users WHERE user_id = auth.uid() AND role = 'super_admin' AND actif);
$$;
CREATE OR REPLACE FUNCTION public.has_contract_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_users WHERE user_id = auth.uid() AND actif AND (role = 'super_admin' OR acces = 'crm_contrats'));
$$;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM public, anon;
REVOKE ALL ON FUNCTION public.has_contract_access() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_contract_access() TO authenticated, service_role;

-- Lecture : sa propre ligne, ou toutes si super admin. Aucune écriture côté client : tout passe par le serveur.
CREATE POLICY "read own access" ON public.app_users FOR SELECT TO authenticated
USING (user_id = (select auth.uid()) OR public.is_super_admin());

-- Les deux super administrateurs : comptes existants, puis comptes créés plus tard avec ces adresses.
INSERT INTO public.app_users (user_id, email, role, acces)
SELECT id, email, 'super_admin', 'crm_contrats' FROM auth.users
WHERE lower(email) IN ('fabien.scheltien@nova-serenity.fr', 'aurelie.godin@nova-serenity.fr')
ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin', acces = 'crm_contrats', actif = true;

CREATE OR REPLACE FUNCTION public.attribuer_super_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) IN ('fabien.scheltien@nova-serenity.fr', 'aurelie.godin@nova-serenity.fr') THEN
    INSERT INTO public.app_users (user_id, email, role, acces) VALUES (NEW.id, NEW.email, 'super_admin', 'crm_contrats')
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.attribuer_super_admin() FROM public, anon, authenticated;
CREATE TRIGGER attribuer_super_admin AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.attribuer_super_admin();

-- Les contrats ne sont accessibles qu'aux comptes dont le périmètre inclut « contrats ».
DROP POLICY "own contracts" ON public.contracts;
CREATE POLICY "own contracts" ON public.contracts FOR ALL TO authenticated
USING (owner_id = (select auth.uid()) AND public.has_contract_access())
WITH CHECK (owner_id = (select auth.uid()) AND public.has_contract_access()
  AND (company_id IS NULL OR company_id IN (SELECT id FROM public.companies WHERE owner_id = (select auth.uid())))
  AND (contact_id IS NULL OR contact_id IN (SELECT id FROM public.contacts WHERE owner_id = (select auth.uid())))
  AND (opportunity_id IS NULL OR opportunity_id IN (SELECT id FROM public.deals WHERE owner_id = (select auth.uid())))
  AND (parent_id IS NULL OR parent_id IN (SELECT id FROM public.contracts WHERE owner_id = (select auth.uid()))));

DROP POLICY "read own contract events" ON public.contract_events;
DROP POLICY "insert own contract events" ON public.contract_events;
CREATE POLICY "read own contract events" ON public.contract_events FOR SELECT TO authenticated
USING (owner_id = (select auth.uid()) AND public.has_contract_access());
CREATE POLICY "insert own contract events" ON public.contract_events FOR INSERT TO authenticated
WITH CHECK (owner_id = (select auth.uid()) AND public.has_contract_access()
  AND contract_id IN (SELECT id FROM public.contracts WHERE owner_id = (select auth.uid())));

DROP POLICY "own milestones" ON public.contract_milestones_done;
CREATE POLICY "own milestones" ON public.contract_milestones_done FOR ALL TO authenticated
USING (owner_id = (select auth.uid()) AND public.has_contract_access())
WITH CHECK (owner_id = (select auth.uid()) AND public.has_contract_access());
