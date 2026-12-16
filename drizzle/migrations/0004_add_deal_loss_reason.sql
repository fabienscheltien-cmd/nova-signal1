ALTER TABLE public.deals ADD COLUMN loss_reason TEXT;
COMMENT ON COLUMN public.deals.loss_reason IS 'Motif de perte obligatoire dans l’application lorsque l’étape est perdu.';