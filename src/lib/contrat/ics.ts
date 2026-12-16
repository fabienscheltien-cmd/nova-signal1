// Fichier .ics (iCalendar, RFC 5545) : s'ouvre dans Outlook, Google Agenda, Apple Calendrier.
import { ajouterJours } from "./dates";
import type { Alerte } from "./alertes";

export const RAPPEL_HEURES = 15; // la veille à 9 h pour un événement « journée entière » (qui démarre à 0 h)
export const CATEGORIE = "Nova Signal – Contrats";

const echapper = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r\n/g, "\n").replace(/\n/g, "\\n");

/** Pliage RFC 5545 : 75 octets maximum par ligne, sans couper un caractère UTF-8. */
export function plier(ligne: string) {
  const octets = new TextEncoder();
  const lignes: string[] = [];
  let courante = ""; let taille = 0;
  for (const ch of ligne) {
    const n = octets.encode(ch).length;
    const limite = lignes.length === 0 ? 75 : 74;
    if (taille + n > limite) { lignes.push(courante); courante = ""; taille = 0; }
    courante += ch; taille += n;
  }
  lignes.push(courante);
  return lignes.join("\r\n ");
}

const compact = (iso: string) => iso.replace(/-/g, "");

/** Contenu d'un fichier .ics ; un seul VEVENT par UID. */
export function genererIcs(alertes: Alerte[], maintenant = new Date(), nomCalendrier = "Nova Signal – Contrats") {
  const horodatage = maintenant.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const sequence = Math.floor(maintenant.getTime() / 60000); // croît à chaque génération → l'agenda met à jour au lieu de dupliquer
  const lignes = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nova Signal//Contrats//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${echapper(nomCalendrier)}`];
  const vus = new Set<string>();
  for (const a of [...alertes].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.uid < y.uid ? -1 : 1))) {
    if (vus.has(a.uid)) continue;
    vus.add(a.uid);
    lignes.push("BEGIN:VEVENT", `UID:${a.uid}`, `DTSTAMP:${horodatage}`, `LAST-MODIFIED:${horodatage}`, `SEQUENCE:${sequence}`,
      `DTSTART;VALUE=DATE:${compact(a.date)}`, `DTEND;VALUE=DATE:${compact(ajouterJours(a.date, 1))}`,
      `SUMMARY:${echapper(a.titre)}`, `DESCRIPTION:${echapper(a.description)}`, `CATEGORIES:${CATEGORIE}`, "TRANSP:TRANSPARENT",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${echapper(a.titre)}`, `TRIGGER:-PT${RAPPEL_HEURES}H`, "END:VALARM", "END:VEVENT");
  }
  lignes.push("END:VCALENDAR");
  return `${lignes.map(plier).join("\r\n")}\r\n`;
}

/** Alertes à exporter : seulement celles d'aujourd'hui ou à venir. */
export const alertesAVenir = (alertes: Alerte[], aujourdhui: string) => alertes.filter((a) => a.date >= aujourdhui);
