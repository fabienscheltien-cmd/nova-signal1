# Suivi client : audio, fiche d'identité, relances (spécification validée)

Réponses de l'utilisateur, telles que données ; les points marqués (hypothèse) restent à confirmer.

## 1. Capture de l'audio
- Deux entrées : bouton « Enregistrer » dans la fiche client (micro du navigateur, sur téléphone), ou dépôt d'un fichier audio existant (mp3, m4a, wav).
- Demande : « l'outil doit faire une analyse précise ». → chaque information extraite garde sa **citation** (extrait de la transcription + position dans l'audio) et un niveau de certitude ; une information incertaine est marquée « à vérifier », jamais présentée comme sûre.
- Pas d'enregistrement automatique sans geste de l'utilisateur (limite du navigateur, et consentement des personnes enregistrées).
- L'enregistrement des appels téléphoniques eux-mêmes n'est pas retenu (non réalisable depuis une page web).

## 2. Fiche d'identité alimentée par la synthèse IA
Quatre familles : personnel (loisirs, vacances, famille), professionnel (poste, rôle dans la décision, interlocuteurs), besoins et projets (besoins, budget évoqué, échéances, objections), engagements pris (promesses → relances).
- Chaque échange est horodaté (date de la visite saisie ou déduite, date de dépôt de l'audio) et résumé.
- À l'ouverture d'une fiche : encart « derniers échanges » (date, points clés, engagements en cours).
- Questions posées à l'IA sur un client, avec réponse appuyée sur les échanges enregistrés (citations).
- Données personnelles (famille, enfants) : information des personnes, suppression à la demande, durée de conservation à fixer (hypothèse : 3 ans après le dernier contact).

## 3. Relances automatiques (délais paramétrables)
Quatre règles retenues, chacune activable et avec son délai modifiable (global, puis par client) :
1. Nouveau client sans premier contact après X jours (hypothèse : 3).
2. Dernier échange trop ancien : aucun appel ou visite depuis X jours (hypothèse : 30).
3. Après chaque visite ou appel : relance J+3 ou J+7, ou tirée des engagements détectés dans l'audio.
4. Opportunité sans activité depuis X jours, ou sans prochaine étape planifiée (hypothèse : 14).

## 4. Alertes
Dans l'application (bandeau « À traiter », page Relances, boutons Fait / Reporter) ; agenda Outlook (.ics, rappel la veille à 9 h, un événement par relance) ; e-mail de synthèse via Outlook (quotidien ou hebdomadaire, à choisir).

## 5. Points techniques à vérifier avant de coder
- Transcription : l'application appelle déjà la passerelle IA de Lovable (`ai.gateway.lovable.dev`, modèle Gemini) pour les e-mails. À tester : l'envoi d'audio à cette passerelle (entrée audio) et son coût en crédits. Si indisponible, il faudra un autre service de transcription.
- Stockage de l'audio dans le bucket privé existant ; vérifier les droits d'accès (étape « stockage privé » de la feuille de route, non cochée).
- Les tables `contact_interactions` (audio_path, raw_transcript, summary, insights) et `contacts.memory` existent déjà.

## Choix de la transcription (décision du 2026-12-16)

- Service retenu : Groq, API Whisper (formule gratuite, petit volume), appelée côté serveur uniquement.
- Secret : `GROQ_API_KEY` dans les secrets serveur ; jamais dans le code, le dépôt ou le chat.
- Sortie demandée : `verbose_json` (segments horodatés), langue `fr`.
- Contraintes : fichier ≤ 25 Mo en gratuit → découpage en tranches avec décalage des horodatages ; minimum facturé 10 s par requête.
- À vérifier avant usage réel : plafond quotidien d'audio (sources contradictoires, voir la console Groq), conditions de traitement des données du plan gratuit.
- Consentement / RGPD : reporté à la demande de l'utilisateur ; à traiter avant d'enregistrer de vrais clients.
- Alternatives notées : Deepgram (crédit unique 200 $), AssemblyAI (crédit unique 50 $), Gemini (gratuité audio non vérifiée).
