import { useQuery } from "@tanstack/react-query";

import { chargerMonAcces, estSuperAdmin, peutVoirContrats, type MonAcces } from "@/lib/acces";
import { useAuth } from "@/lib/useAuth";

/**
 * Droits de la personne connectée.
 * - `bloque` : compte connecté mais sans droits (ou désactivé) → écran d'accès refusé.
 * - `erreur` : la lecture des droits a échoué (réseau, migration non appliquée…). On ne bloque pas le CRM
 *   dans ce cas, mais les contrats et l'administration restent masqués (refus par défaut).
 */
export function useAcces() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const q = useQuery({ queryKey: ["mon-acces", userId], enabled: Boolean(userId), queryFn: () => chargerMonAcces(userId as string), staleTime: 60_000, retry: 1 });
  const acces: MonAcces | null = q.data ?? null;
  return {
    chargement: Boolean(userId) && q.isPending,
    erreur: q.isError,
    acces,
    bloque: q.isSuccess && !(acces && acces.actif),
    contrats: peutVoirContrats(acces),
    superAdmin: estSuperAdmin(acces),
  };
}
