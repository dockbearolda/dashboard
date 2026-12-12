CHARTE: Montagne
TABLETTE: non

## Charte Montagne (obligatoire)
La référence : https://claude.ai/artifact/3pKXa9Tkvxy4V4fUgwd3Cu

- Charger olda.css, olda-composants.css, barre.js et messages.js depuis le Dashboard. Mettre `class="olda-coque montagne"` sur le body.
- La barre OLDA (`<header class="ob-barre">`) ne porte que le nom de l'appli, son fil (`oldaFil.poser`) et la roue des réglages. Dans le Dashboard, barre.js la masque et l'onglet montre le fil : un outil propre à l'appli va dans ses colonnes, jamais dans la barre (sinon elle reste affichée).
- Écran à 3 zones, colonnes égales (`--cote` 352/320), en-têtes de 86 px.
  - « Nouveau … » en haut à gauche : toujours `<button class="olda-nouveau">` (trait pointillé, « + », même taille et même forme partout), dans l'en-tête de la colonne de gauche. Jamais un autre bouton, jamais ailleurs, jamais plein. Le contrôle refuse tout bouton « Nouveau/Nouvelle … » qui n'a pas cette classe, ou qui n'est pas le seul enfant de `.olda-cote__tete`.
  - « Ajouter … » (un article, un logo) en haut à gauche : toujours `<button class="olda-ajouter">`, en tête de `.olda-cote__corps` de la colonne de gauche (sous son étape s'il y en a une), au-dessus de la liste. Jamais au pied, contrôlé.
  - L'action finale en bas à droite, au pied de la colonne de droite, et son résultat (`.m-resultat`) juste au-dessus. Le résultat reste à l'écran.
  - En haut à droite : Réglages seulement. Les sorties (PDF, Imprimer, Image, Dossier…) vivent avec l'action finale.
- On démarre direct, on nomme à l'enregistrement : l'appli s'ouvre sur le travail, sans « Pour qui ? ». Le client, le projet, le type de client (ONE SHOT ou PRO), la réf. facture et la note ne s'écrivent jamais dans une colonne : la fenêtre de l'action finale les demande à chaque fois, remplie de ce qui est connu (les choix d'abord, puis client et projet, puis les champs « facultatif »). Annuler : rien ne part.
- Ajouter un article par sa référence (API TopTex, ou BAT Studio pour son catalogue) : toujours `oldaArticle.champ` (article.js du Dashboard) — recherche, couleur en menu déroulant juste en dessous ouvert d'office, repli si la référence est absente de l'API. Contrôlé.
- Un seul bouton plein par écran. L'inspecteur ne défile pas, jamais d'accordéon. Dans une fenêtre longue, des volets qui se déplient sont permis (une carte par partie, son résumé, une seule ouverte, jamais `<details>` : charte.html).
- Typographie : 5 tailles et 3 graisses. Formes et ombres : 4 arrondis (pilule, 20, 12, 8, sous 7 noms) et 3 ombres. Toujours par variable, jamais en dur. Une couleur propre à l'appli se déclare une fois en jeton.
- Messages :
  - toujours par `oldaMessages`, ils s'effacent au bout de 6 s ;
  - jamais `alert`, `confirm` ou `prompt` ;
  - Supprimer demande confirmation ; Dupliquer propose « Annuler ».
- Clic droit (V3) : un clic droit sur un élément (carte, ligne, bulle) ouvre ses actions, par `selection.js` du Dashboard (`oldaSelection.liste` pour ce qui se coche, `oldaSelection.clicDroit` pour le reste). Chaque action existe aussi sans clic droit ; Supprimer en dernier, avec confirmation.
- Des mots, pas des codes. Aucun texte coupé « … ». Jamais de mode sombre. 44 px minimum, 52 px sur tablette.
- Mise à jour toute seule : `worker.js` répond à `GET /version` (liaison `version_metadata`) ; barre.js charge `mise-a-jour.js` du Dashboard, qui recharge l'appli des collègues après chaque publication. Garder cette route.
- `npm test` (contrôle `--montagne`) doit passer avant `npm run cf:deploy`. Mettre le contrôle à jour avec `npm run charte:maj`.
