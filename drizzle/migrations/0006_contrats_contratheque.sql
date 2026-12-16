-- Reprise du périmètre « Contrathèque » : identité d'un contrat = client + site + activité,
-- avenants rattachés à leur contrat, historique des versions, indexation, preuves et points à vérifier.
-- Les colonnes existantes (amount, notice_period_days, renewal, start_date, end_date) restent utilisées par le CRM ;
-- les nouvelles colonnes sont NULLABLES pour ne jamais inventer une valeur absente du contrat (montant, préavis).
ALTER TABLE public.contracts
  ADD COLUMN client_nom text,
  ADD COLUMN site text,
  ADD COLUMN activite text CHECK (activite IS NULL OR activite IN ('Accueil', 'Conciergerie', 'Hospitalité')),
  ADD COLUMN cle text,
  ADD COLUMN montant_ht numeric,
  ADD COLUMN periodicite text CHECK (periodicite IS NULL OR periodicite IN ('mensuel', 'trimestriel', 'annuel', 'ponctuel')),
  ADD COLUMN duree_mois integer,
  ADD COLUMN reconduction_tacite boolean,
  ADD COLUMN duree_reconduction_mois integer,
  ADD COLUMN preavis_denonciation_jours integer,
  ADD COLUMN date_limite_denonciation date,
  ADD COLUMN indice text,
  ADD COLUMN formule text,
  ADD COLUMN date_revision date,
  ADD COLUMN indice_reference text,
  ADD COLUMN preuves jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN points_a_verifier jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN type_document text NOT NULL DEFAULT 'contrat' CHECK (type_document IN ('contrat', 'avenant')),
  ADD COLUMN numero_avenant integer,
  ADD COLUMN contrat_parent text,
  ADD COLUMN parent_id uuid REFERENCES public.contracts(id) ON DELETE SET NULL,
  ADD COLUMN groupe_origine uuid,
  ADD COLUMN fichier_origine text,
  ADD COLUMN courant boolean NOT NULL DEFAULT true;

-- Le parent d'un avenant doit appartenir au même utilisateur.
DROP POLICY "own contracts" ON public.contracts;
CREATE POLICY "own contracts" ON public.contracts FOR ALL TO authenticated
USING (owner_id = (select auth.uid()))
WITH CHECK (owner_id = (select auth.uid())
  AND (company_id IS NULL OR company_id IN (SELECT id FROM public.companies WHERE owner_id = (select auth.uid())))
  AND (contact_id IS NULL OR contact_id IN (SELECT id FROM public.contacts WHERE owner_id = (select auth.uid())))
  AND (opportunity_id IS NULL OR opportunity_id IN (SELECT id FROM public.deals WHERE owner_id = (select auth.uid())))
  AND (parent_id IS NULL OR parent_id IN (SELECT id FROM public.contracts WHERE owner_id = (select auth.uid()))));

CREATE INDEX contracts_owner_cle_courant_idx ON public.contracts (owner_id, cle) WHERE courant;
CREATE INDEX contracts_groupe_origine_idx ON public.contracts (groupe_origine) WHERE groupe_origine IS NOT NULL;
CREATE INDEX contracts_parent_id_idx ON public.contracts (parent_id);

-- Jalons que l'utilisateur a marqués « traités » (bandeau « À traiter »).
CREATE TABLE public.contract_milestones_done (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  identifiant text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, identifiant)
);
GRANT SELECT, INSERT, DELETE ON public.contract_milestones_done TO authenticated;
GRANT ALL ON public.contract_milestones_done TO service_role;
ALTER TABLE public.contract_milestones_done ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own milestones" ON public.contract_milestones_done FOR ALL TO authenticated
USING (owner_id = (select auth.uid()))
WITH CHECK (owner_id = (select auth.uid()));
