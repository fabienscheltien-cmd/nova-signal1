import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useAcces } from "@/lib/useAcces";

/** N'affiche les contrats qu'aux comptes autorisés (l'accès réel est aussi refusé par la base de données). */
export function GardeContrats({ children }: { children: ReactNode }) {
  const d = useAcces();
  if (d.contrats) return <>{children}</>;
  return (
    <p className="text-sm text-muted-foreground">
      {d.erreur ? "Impossible de vérifier vos droits pour le moment. Réessayez plus tard." : "Votre compte n'a pas accès aux contrats. Demandez-le à un super administrateur."}{" "}
      <Link to="/" className="text-primary">Retour au tableau de bord</Link>
    </p>
  );
}
