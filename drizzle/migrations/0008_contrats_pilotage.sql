-- Pilotage du contrat : KPI, indicateurs, pénalités, niveaux de service, obligations… relevés par l'analyse IA (avec citation).
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS pilotage jsonb;
