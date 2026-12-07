OK

## Charte Montagne (05/12/2026)

La charte officielle de toutes les applis OLDA : https://claude.ai/artifact/3pKXa9Tkvxy4V4fUgwd3Cu

- `olda.css` contient tous les jetons Montagne : 7 arrondis, 3 ombres, les écarts, les colonnes égales `--cote` 352/320 et le mouvement.
- `olda-composants.css` contient la typographie `body.montagne` et les composants `m-…` (étapes, segmenté, tuiles, menu, fenêtre, message, récap de l’envoi `m-recap` — BAT · Devis · Lien client · EBP, toujours dans cet ordre —, résultat).
- `controle-charte.mjs --montagne` est le contrôle. Chaque appli le copie avec `npm run charte:maj` et le lance dans `npm test`.
- `.olda-nouveau` (olda-composants.css) est LE bouton « Nouveau … » : en haut à gauche, trait pointillé, identique partout. Le contrôle refuse un bouton « Nouveau/Nouvelle … » sans cette classe.
- `.olda-ajouter` est en haut à gauche aussi, en tête du corps de la colonne de gauche, au-dessus de la liste. Le contrôle le refuse au pied.
- On démarre direct, on nomme à l'enregistrement : client, projet, ONE SHOT ou PRO, réf. facture et note se demandent dans la fenêtre de l'action finale, jamais dans une colonne. En haut à droite : Réglages seulement.
- `modele-montagne/` est le point de départ d'une nouvelle appli.
- `selection.js` (`window.oldaSelection`, 07/12/2026) est LE menu clic droit et LA sélection multiple de toute liste ou colonne (clients, projets, articles, références, logos, apps, consignes…). Même menu partout : actions propres, puis Sélectionner, puis Archiver (ou Remettre) et Supprimer en dernier. ⌘/Ctrl + clic, Maj + clic, ⌘/Ctrl + A, la case ronde ; Échap vide ; la barre de sélection en bas porte Archiver et Supprimer pour le groupe. Supprimer passe TOUJOURS par la confirmation (« Supprimer ces 3 clients ? Êtes-vous sûr ? »), Archiver jamais (toast avec Annuler). Une appli ne fait plus son propre menu : `oldaSelection.liste(conteneur, { items, id, nom, mot, actions, archiver, desarchiver, supprimer })` — l'API est en tête du fichier. Branché ici sur les Notifications, les apps du Dashboard et les fiches clients (fiches.js le charge tout seul dans BAT Studio et Trotec Maker).
