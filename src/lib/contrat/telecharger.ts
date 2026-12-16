/** Télécharge un texte (ex. fichier .ics) depuis le navigateur. */
export function telecharger(nom: string, contenu: string, type = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
