const LABELS: Record<string, string> = {
  lead: "Prospect", contacté: "Contacté", "en discussion": "En discussion", client: "Client",
  nouveau: "Nouveau", qualifié: "Qualifié", proposition: "Proposition", négociation: "Négociation",
  gagné: "Gagné", perdu: "Perdu", brouillon: "Brouillon", envoyé: "Envoyé", envoye: "Envoyé",
  en_attente_signature: "En attente de signature", signe: "Signé", expire: "Expiré", resilie: "Résilié",
  aucun: "Aucun", tacite: "Tacite", manuel: "Manuel",
  linkedin: "LinkedIn", manuel: "Manuel", internet: "Internet", google: "Google", google_news: "Google Actualités",
};

export function labelFor(value: string) {
  return LABELS[value.toLowerCase()] ?? (value.charAt(0).toUpperCase() + value.slice(1));
}

export function statusClass(value: string) {
  if (["client", "gagné", "envoyé"].includes(value)) return "bg-success/15 text-foreground border-success/40";
  if (value === "perdu") return "bg-destructive/10 text-destructive border-destructive/30";
  if (["contacté", "en discussion", "qualifié", "proposition", "négociation"].includes(value)) return "bg-accent text-accent-foreground border-primary/30";
  return "bg-secondary text-secondary-foreground border-border";
}