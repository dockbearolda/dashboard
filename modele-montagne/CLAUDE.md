CHARTE: Montagne
TABLETTE: non

## Charte Montagne (obligatoire)
La référence : https://claude.ai/artifact/3pKXa9Tkvxy4V4fUgwd3Cu

- Charger olda.css, olda-composants.css, barre.js et messages.js depuis le Dashboard. Mettre `class="olda-coque montagne"` sur le body.
- Écran à 3 zones, colonnes égales (`--cote` 352/320), en-têtes de 86 px.
  - « Nouveau … » en haut à gauche : toujours `<button class="olda-nouveau">` (trait pointillé, « + », même taille et même forme partout), dans l'en-tête de la colonne de gauche. Jamais un autre bouton, jamais ailleurs, jamais plein. Le contrôle refuse tout bouton « Nouveau/Nouvelle … » qui n'a pas cette classe, ou qui n'est pas le seul enfant de `.olda-cote__tete`.
  - « Ajouter … » (un article, un logo) en bas à gauche : toujours `<button class="olda-ajouter">`, seul dans `.olda-cote__pied` de la colonne de gauche, sur la même ligne que l'action finale. Le même x/y dans toutes les applis (20 px du bord, 16 px du bas), contrôlé.
  - L'action finale en bas à droite, au pied de la colonne de droite, et son résultat (`.m-resultat`) juste au-dessus. Le résultat reste à l'écran.
- Un seul bouton plein par écran. L'inspecteur ne défile pas, jamais d'accordéon.
- Typographie : 5 tailles et 3 graisses. Formes et ombres : 7 arrondis et 3 ombres. Toujours par variable, jamais en dur. Une couleur propre à l'appli se déclare une fois en jeton.
- Messages :
  - toujours par `oldaMessages`, ils s'effacent au bout de 6 s ;
  - jamais `alert`, `confirm` ou `prompt` ;
  - Supprimer demande confirmation ; Dupliquer propose « Annuler ».
- Des mots, pas des codes. Aucun texte coupé « … ». Jamais de mode sombre. 44 px minimum, 52 px sur tablette.
- `npm test` (contrôle `--montagne`) doit passer avant `npm run cf:deploy`. Mettre le contrôle à jour avec `npm run charte:maj`.
