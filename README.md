OK

## Charte Montagne (05/12/2026)

La charte officielle de toutes les applis OLDA : https://claude.ai/artifact/3pKXa9Tkvxy4V4fUgwd3Cu

- `olda.css` contient tous les jetons Montagne : 4 arrondis (sous 7 noms), 3 ombres, les écarts, les colonnes égales `--cote` 352/320 et le mouvement.
- `olda-composants.css` contient la typographie `body.montagne` et les composants `m-…` (étapes, segmenté, tuiles, menu, fenêtre, message, récap de l’envoi `m-recap` — BAT · Devis · Lien client · EBP, toujours dans cet ordre —, résultat).
- `controle-charte.mjs --montagne` est le contrôle. Chaque appli le copie avec `npm run charte:maj` et le lance dans `npm test`.
- `.olda-nouveau` (olda-composants.css) est LE bouton « Nouveau … » : en haut à gauche, trait pointillé, identique partout. Le contrôle refuse un bouton « Nouveau/Nouvelle … » sans cette classe.
- `.olda-ajouter` est en haut à gauche aussi, en tête du corps de la colonne de gauche, au-dessus de la liste. Le contrôle le refuse au pied.
- On démarre direct, on nomme à l'enregistrement : client, projet, ONE SHOT ou PRO, réf. facture et note se demandent dans la fenêtre de l'action finale, jamais dans une colonne. En haut à droite : Réglages seulement.
- `modele-montagne/` est le point de départ d'une nouvelle appli.
- **Les 5 tailles de texte (07/12/2026)** : 12 · 14 · 16 · 20 · 26, toujours écrites `var(--fs-mini|note|texte|titre|grand)`, dans toutes les applis. Le contrôle refuse px, rem, em, %, pt, mots-clés, `clamp()` et les alias maison (`--t-corps`, `--f-petit`…). `olda-composants.css` donne aussi une taille de la charte aux éléments nus (bouton, champ, `h1`–`h6`, `small`, `code`) : plus rien ne garde le 13,33 px du navigateur. Exceptions (papier imprimé, PDF, cote de dessin, grand chiffre de chargement, prix de Devis textile) : `charte-ok` avec la raison. Les pages vues par les clients (lien devis, mix, validation BAT, Tarif Laser) restent en px — elles ne chargent pas olda.css — mais sur ces 5 mêmes valeurs.
- `selection.js` (`window.oldaSelection`, 07/12/2026) est LE menu clic droit et LA sélection multiple de toute liste ou colonne (clients, projets, articles, références, logos, apps, consignes…). Même menu partout : actions propres, puis Sélectionner, puis Archiver (ou Remettre) et Supprimer en dernier. ⌘/Ctrl + clic, Maj + clic, ⌘/Ctrl + A, la case ronde ; Échap vide ; la barre de sélection en bas porte Archiver et Supprimer pour le groupe. Supprimer passe TOUJOURS par la confirmation (« Supprimer ces 3 clients ? Êtes-vous sûr ? »), Archiver jamais (toast avec Annuler). Une appli ne fait plus son propre menu : `oldaSelection.liste(conteneur, { items, id, nom, mot, actions, archiver, desarchiver, supprimer })` — l'API est en tête du fichier. Pour ce qui ne se coche pas (un projet, une carte, une ligne de grille) : `oldaSelection.clicDroit(conteneur, { items, actions })`, le même menu sans sélection (Montagne V3, 12/12/2026 : chaque action du menu existe aussi sans clic droit). Branché ici sur les Notifications, les apps du Dashboard et les fiches clients (fiches.js le charge tout seul dans BAT Studio et Trotec Maker).
- `article.js` (`window.oldaArticle`, 07/12/2026) est L'AJOUT D'UN ARTICLE PAR SA RÉFÉRENCE, dans toute appli qui ajoute une référence via l'API (TopTex). Toujours le même flux : 1) recherche (on tape la référence, Entrée) ; 2) sélection (la référence trouvée se dit en clair sous le champ) ; 3) la couleur en menu déroulant JUSTE EN DESSOUS, ouvert d'office — pastille + nom, recherche au-delà de douze coloris, ↑ ↓ Entrée Échap — un clic met l'article à jour tout de suite ; 4) repli : une référence inconnue de l'API est gardée telle que tapée et sa couleur s'écrit à la main. `oldaArticle.champ(hote, { chercher, onChange })` ; le menu seul : `oldaArticle.couleur(hote, { couleurs, valeur, onChoix })` — l'API est en tête du fichier. Branché sur la Demande de BAT ; BAT Studio suit le même flux avec son catalogue à photos (le menu Couleur s'ouvre sous son champ après l'import). Devis textile suit le même flux avec son catalogue en tuiles : une référence absente s'importe (BAT Studio l'ajoute à son catalogue, `POST /api/catalogue/reference`), puis le menu Couleur s'ouvre sous son champ. **Contrôlé** : `controle-charte.mjs --montagne` refuse une appli qui appelle `/api/toptex/product` ou `/api/catalogue/reference` sans `oldaArticle` (exception justifiée : `charte-ok` avec la raison).

## La recherche de l'appli (15/12/2026)

Charlie : « tout le monde se plaint de la recherche, c'est un énorme merdier ; la seule que je valide est une recherche
intelligente comme dans Fast White, mais par rapport à l'appli : les BAT dans BAT Studio, les cotes dans Cotes… ».
**Chaque appli cherche SES objets, avec le même menu partout** : `oldaTrouver.ici` (`recherche.js`).
- Le menu de Fast White : au clic, les récents ; à chaque lettre, les meilleurs (le moteur commun : « ns 300 », une faute,
  les mots dans n'importe quel ordre, « brazier dos ») ; le premier désigné d'office, ↑ ↓ Entrée, Échap ; vignette, état en
  pastille ; en pied, le compte et « Dans toutes les apps » (clients, projets, devis : l'ancienne recherche commune, ⌥ Entrée).
- Dans le Dashboard, c'est **le champ du haut** qui tape : le menu de l'appli pend juste sous lui, par-dessus le cadre
  (barre.js annonce `ici`, le Dashboard envoie le texte, les touches et où pendre : `chercher {q, ouvert, x, y, w}`,
  `chercher-touche`, `chercher-fermer` ; l'appli répond `chercher-fini` ou `chercher-partout {q}`). Le panneau du Dashboard
  ne s'ouvre plus par-dessus. Seule (onglet du navigateur), l'appli l'ouvre sous son propre champ ; ⌘K y va.
- Brancher une appli : charger `recherche.js`, puis
  `oldaTrouver.ici({ champ, quoi, placeholder, elements: () => [{ id, titre, sous, ref, mots, image, icone, etat, maj, priorite }], ouvrir(e), recents?() })`.
  Sans `champ` visible, un champ caché est créé : la recherche vaut sur tous les écrans de l'appli (BAT Studio, même dans la feuille).
- Branché : **BAT Studio** (les BAT et leurs clients : nom, client, code du BAT, référence d'article, facture EBP),
  **Cotes DTF** (chaque cote, chaque client, chaque t-shirt de la grille), **Consommables**, **Gabarits laser**,
  **Stock textile** (références, rayons, mots-clés) et **Planning** (les commandes). Dans le Stock et le Planning, le champ
  garde son rôle de filtre : le menu s'y ajoute et sert à ouvrir. Une appli pas encore branchée garde l'ancien
  comportement (sa recherche de page, ou la recherche commune).
- Fast White garde son propre menu (la recherche des logos du poste se fait côté serveur) : il ne doit pas porter
  `data-ob-recherche`, sinon le Dashboard prend son champ et son menu se cache.

## Notifications et Réponses clients retirées (15/12/2026)

Charlie : « on supprime Notifications, personne n'y va, on supprime Réponses clients. Les réponses doivent apparaître
dans les bulles directement ». Partis : le compteur « Notifications » sous le prénom et sa page (`consignes.js`, `suivi.html`,
`suivi.js`, plus posés par `barre.js` dans les applis), la page Réponses (`reponses.html`, `reponses.js`, son manifeste).
Les réponses des clients se lisent sur les bulles du planning. `sw.js` reste quelques semaines pour désinscrire l'ancien
service worker des téléphones (et leur abonnement push), puis se retire. Côté BAT Studio, l'envoi des push
(`server/reponses.mjs`, `/api/consignes/push/*`) n'a plus de destinataire.

## Le nom proposé d'un projet : l'article, puis le logo (08/12/2026)

Charlie : « dans projet mettre le nom de la désignation de l'article, et quelque chose de simple genre casquette ours,
tshirt voiture ». Le champ Projet vide se remplit du **mot de l'article** tiré de sa désignation (« T-shirt bio unisexe »
→ « Tshirt », « Casquette 5 panneaux » → « Casquette »), puis du **sujet du logo** lu par l'IA, en 1 à 3 mots sans couleur :
« Casquette Ours », « Tshirt Voiture », « Polo Peugeot ». On le garde ou on le corrige.
- Un champ de `oldaMessages.demander` avec `article` (la désignation), et `image` s'il y a un logo :
  `{ nom: 'projet', label: 'Projet', article: 'T-shirt bio unisexe', image: fichier }`.
- `window.oldaNomProjet(désignation, sujet)` → `'Casquette Ours'` ; `window.oldaMotArticle(désignation)` → `'Casquette'`.
- Même règle que BAT Studio (`src/js/producttype.js`, `nomProjetPropose`) : les garder pareilles.

## Le nom d'un projet d'après son logo (07/12/2026)

L'IA gratuite de Cloudflare (Workers AI, par BAT Studio : `POST /api/ia/nommer`, même compteur du jour que ses autres
appels IA, plafond sous les 10 000 neurones offerts) propose le nom du projet en regardant son logo : marque reconnue
(« Peugeot lion bleu »), sinon le texte lu (« Boulangerie Martin »), sinon ce qu'on voit et sa couleur (« Voiture bleue »).
Le nom se pose dans le champ tant qu'il est vide ; on le garde ou on le corrige. Rien ne vient (quota, réseau) : champ vide.
- **BAT Studio** : « Enregistrer le BAT » sans nom de projet lit le premier logo posé.
- **Toute autre appli** : un champ de `oldaMessages.demander` avec `image` (`{ nom: 'projet', label: 'Projet', image: fichier }`),
  ou `window.oldaNommer(image)` → `'Voiture bleue' | null` (File, Blob, data URI, adresse, `<img>`, `<canvas>`). Passe par le
  relais `/olda-bat/` de l'appli, comme la recherche commune.

## Le téléphone du client (07/12/2026)

- Toute fenêtre qui nomme un enregistrement (client, devis, BAT…) demande le téléphone : `{ nom: 'telephone', type: 'telephone', label: 'Téléphone' }` dans `oldaMessages.demander`. **Obligatoire, « 0 » accepté** (le client n'en a pas donné). Rendu au format `0690123456` ; « Ouvrir WhatsApp » sous le champ ouvre la discussion (grisé pour 0).
- Le numéro d'un client déjà connu revient pré-rempli ; à la validation il part dans sa fiche de la base commune (`olda-base`, `POST /contacts`) et remplace l'ancien.
- `window.oldaTelephone` (messages.js) : `normaliser`, `whatsapp(numéro, texte)`, `message`, `enregistrer` — pour les applis qui ont leur propre fenêtre (BAT Studio, Planning) et leurs boutons WhatsApp. Même règle que `olda-base/src/telephone.js`.

## Télécharger un fichier : la même fenêtre et le même reçu partout (09/12 et 23/12/2026)

Charlie : « lors de l'enregistrement ou du téléchargement, sur TOUTES les apps la même chose, parfaitement normalisé ; on choisit le
dossier où on veut l'enregistrer ». Une ligne : `<script src="https://olda-dashboard.dockbear.workers.dev/enregistrer.js" defer></script>`.

- **Un seul mot (23/12/2026)** : « Télécharger le devis », « Télécharger le logo »… sur le bouton, dans la fenêtre et à la fin, avec `olda-i--telecharger`,
  en bas à droite. « Enregistrer » ne sert qu'à garder son travail dans l'appli ; jamais « Exporter », « Générer » ni un nom sans verbe.
- **Le reçu** : `recu: '#mon-recu'` (un `<div id="mon-recu" hidden></div>` au-dessus du bouton) → « Téléchargé à 14:24 », le fichier, le dossier, « Ouvrir »,
  « Copier le nom » ; gris si on annule. Fichier impossible à préparer : `oldaEnregistrer.recu(cible, { etat: 'erreur', texte, encore })`. L'appli le
  cache dès que le travail change. Ne jamais confirmer par `oldaMessages.toast` : il n'affiche rien. Branché : Devis textile, Tarif Laser,
  Consommables, BAT Studio.
- `oldaEnregistrer({ titre, quoi, fichiers: [{ nom, octets, note }], sousDossier, appli, depot, recu })` → `{ ou, dossier, chemin, fichiers }` ou `null` (Annuler : rien ne part).
- `depot` (10/12/2026, Charlie : « on doit choisir où, mais par défaut dans le Dashboard à la racine de la Dropbox, parfaitement classé ») :
  `{ ou: 'Dropbox', chemin: ['DASHBOARD', 'GABARIT OLDA', 'GAB-19 …'], aide, envoyer: async (nom, blob) => … }`. La fenêtre s'ouvre toujours
  sur la Dropbox ; « Changer » ne vaut que pour cette fois. Sans `depot`, rien ne change. Branché : Gabarit OLDA.
- **Renommer (23/12/2026)** : la fenêtre s'ouvre sur le nom déjà sélectionné : on tape, Entrée, c'est parti. L'extension ne bouge pas. Plusieurs
  fichiers : « Nom commun » change leur début d'un coup. L'appli n'a rien à faire, sauf si elle redit un nom après : prendre `res.fichiers[i]`.
- Un dossier refusé par Chrome (Téléchargements, Bureau, Documents) ou un choix fermé : la fenêtre le dit, jamais de clic sans réponse.
- La fenêtre montre **les fichiers** (nom entier, poids, ce qui sera remplacé), **le dossier** (le dernier choisi pour cette appli, retenu sur le poste ;
  « Changer »), puis **Télécharger** écrit chaque fichier et le coche. Chrome / Edge sur ordinateur ; ailleurs, dans Téléchargements.
- **Plus jamais de `a.download` ni de dossier caché dans une appli** : tout fichier qui part sur le poste passe par cette fenêtre. Le dépôt
  automatique d'un projet client dans sa Dropbox (BAT Studio, `-02_PRODUCTION`) reste à part : c'est le classement du projet, pas un enregistrement.
- Branchées : Gabarit OLDA et Trotec Maker (gabarits-laser). À suivre, une par une : BAT Studio, Logo Maker, Consommables, Tarif laser.

## Les noms des apps (07/12/2026)

Un seul nom par app, écrit pareil partout : la carte du Dashboard (`shortcuts.json`), le menu OLDA, l'onglet (`Nom · OLDA`), l'en-tête, la recherche, le suivi et le README.

**Base Clients & Projets · BAT Studio · Commande mix · Stock textile · Devis textile · Collections · Nuancier · Logo Maker · Cotes DTF · Pressage · Fast White · Chiffrage · Tarif Laser · Trotec Maker · Gabarit OLDA · Consommables · Planning · Dashboard**

Les anciens noms (« Gabarits Laser », « Gabarit Trotec », « Planche DTF », « Catalogue OLDA », « Devis rapide », « Logo maker », « Tarif laser »…) sont refusés par `controle-charte.mjs` (règle « ancien nom d'appli », dans toutes les apps). Les adresses, les Workers et les dépôts gardent leur nom technique (`laser.myolda.com`, `catalogue-olda`, `devis-rapide`…) : ils ne se voient pas et des liens clients en dépendent.

## La mise à jour toute seule (07/12/2026)

Une publication arrive sur les postes sans fermer l'appli. Chaque Worker répond à `GET /version` (`{ id }`, liaison
`version_metadata`) ; `mise-a-jour.js` (posé par `barre.js` dans chaque appli, chargé par `index.html` ici) compare toutes les
2 min et au retour sur la fenêtre. Quelqu'un est devant : toast « Mettre à jour », jamais de rechargement imposé. Fenêtre
cachée depuis 5 min : rechargement silencieux. Hors du Dashboard, une appli suit aussi la version du Dashboard (bulle, barre,
messages) : rechargement silencieux seulement. Devis textile et Collections lisent `/devis/version` et `/catalogue/version`.
Une nouvelle appli garde la route `/version` de `modele-montagne/worker.js`.

**Tout actualiser (07/12/2026)** : le bouton ↻↺ en tête des actions de la barre d'onglets recharge tout de suite le Dashboard
entier — le planning et chaque onglet repartent dans leur dernière version (tout est servi en no-cache / max-age=0). Les onglets
ouverts et les retouches non publiées sont gardés ; ce qui est en cours de saisie dans une appli est perdu.

## Les applis démarrent vite (07/12/2026)

Dans le Dashboard (index.html) :
- une appli se montre dès son `hub-ready` (barre.js, exécuté après le code de l'appli) au lieu d'attendre `load` (images, polices, appels) ;
- **survol** d'une carte (120 ms) ou appui : l'appli se charge cachée avant le clic (`reserve`, une seule à la fois) et devient l'onglet au clic ;
- **onglets gardés** : rouverts avec le Dashboard, ils se chargent l'un après l'autre en arrière-plan (`prechauffer`) ;
- `preconnect` vers le planning, le Worker du Dashboard et les onglets gardés, posé dans `<head>`.

## Notifications : partout et pour tous, la bulle fait foi (07/12/2026)

- **Archiver / Supprimer valent pour toute l'équipe** et ne reviennent plus (BAT Studio `server/controle.mjs`, vue `_tous` de
  `vue.json`). Une consigne disparaît des Notifications de tous ; un projet emporte aussi sa bulle du planning (Archives, ou
  supprimée). « Annuler » / « Remettre » ramène la bulle dans sa section.
- **La bulle fait foi** (Charlie : « on supprime sur le planning et ça s'auto-gère ») : toute notification, et tout projet de
  « Mes projets », dont la bulle n'est pas ou plus dans le planning (supprimée, archivée) disparaît tout seul. Terminé compte encore
  (le client à prévenir). Sans bulle par nature, rien ne bouge : Trotec Maker, chiffrage, question sur un devis, tâches. La bulle revient
  (« Annuler ») : ses notifications aussi. Le nettoyage de la bascule se fait donc dans le planning (clic droit Supprimer).

## Base Clients & Projets (07/12/2026)

`clients/` (olda.myolda.com/clients/) : tous les clients (en MAJUSCULES) et leurs projets (en minuscules), avec prix, statut,
secteur (DTF · Trotec · Sous-traitance · Autre), téléphone `0690123456`, WhatsApp direct, notes et les liens vers le projet et
ses pièces (BAT, devis du même nom). Recherche transversale, filtre par secteur et par client ; l'adresse garde les filtres
(`?client=…&secteur=trotec&q=…`). Modifier (en bas à droite) ouvre la fenêtre commune : secteur, téléphone, prix, notes.
- L'entrée est **fixe**, en tête de la barre des apps (index.html, `BASE`) : ni masquable, ni déplaçable.
- Les données : la base commune (olda-base) par le relais `/base/` de worker.js (liaison `BASE`, olda.myolda.com seulement) :
  `GET /base/index`, `GET|PATCH /base/clients/<id>`, `PATCH /base/elements/<source>/<ref>` (écritures avec l'en-tête `X-Olda: 1`).
- **Les remarques du client** (07/12/2026) : ce qu'il écrit en répondant à un BAT ou à un devis arrive dans sa fiche de la
  base commune (olda-base, `remarques`) et s'affiche à droite, entre Contact et Projet : les deux plus récentes en entier
  (du projet choisi, sinon de tout le client), ambre = à modifier ou question, vert = validé, rouge = refusé.
- **Le récap d'un projet BAT Studio** : `m-recap` de la charte (BAT · Devis · Lien · Lien devis), comme BAT Studio et
  Devis textile. Un clic montre le PDF ou copie le lien ; pointillé = pas encore là. Les logos en vignettes dessous.
- **Le récap d'un projet des autres applis (Trotec Maker…)** (07/12/2026) : BAT · Découpe · Devis · Lien, puis tous ses
  fichiers (nom entier, taille), lus dans la base commune (`GET /base/elements/<source>/<ref>/fichiers`, `GET /base/fichiers/<id>`,
  lecture seule). Chaque appli y envoie les fichiers qu'elle fait pour un client ; le lien client est le champ `lien` de l'élément.
- **Le BAT tout de suite (17/12/2026)** — Charlie : « si on a besoin de voir le BAT d'un client, ça doit être ultra rapide ».
  - L'écran se dessine avec ce que le poste a gardé (`bc_index_v2` : l'index, sans l'annuaire ; `bc_dossiers_v1` : le dossier
    des 400 derniers projets BAT Studio lus), sans attendre le réseau. Ensuite `GET /base/index?v=<version>` : la base répond
    `{ inchange }` en quelques octets, ou le nouvel index, posé sans perdre le client choisi, la recherche ni le focus.
  - La recherche cherche dans toutes les listes (Pro, One Shot, À classer), chacune sous son nom à gauche ; choisir une liste
    pendant la recherche la restreint. Un seul client répond : son dernier projet s'ouvre. Taper n'importe où écrit dans la
    recherche ; ↑ ↓ passent d'un projet à l'autre.
  - Le BAT du projet choisi est en haut de la fiche : le PDF dans le lecteur de Chrome, la première page entière, un squelette à
    sa taille pendant qu'il arrive (rien ne bouge). Un clic, Entrée ou Espace : **le BAT en grand** dans l'appli (`<dialog>`),
    ← → pour le projet d'à côté (ses voisins sont lus d'avance), Échap pour fermer ; « Nouvel onglet » et « Ouvrir dans BAT
    Studio » restent à un clic. Pour les autres applis, le PDF « BAT » de ses fichiers dans la base commune.
  - La logique sans la page (recherche, ordre du centre, flèches, ce que le poste garde) est dans `clients/logique.js`
    (`window.oldaBaseLogique`), testée par `tests/base-clients.test.mjs`.
  - Limite connue : sur un écran 1440×900, avec une fiche longue, l'aperçu ne fait que ~135 px de haut ; la vue en grand est à
    une touche.

**Planning v2 dans la barre (09/12/2026)** : le planning qui envoie son état (`planning-etat`) reçoit `planning-barre {on}` et efface sa synchro, sa recherche et son « Nouveau » ; la barre du Dashboard montre alors « Synchronisé il y a N min » (icône seule sous 1180 px) et « + Nouveau » (touche N), qui lui renvoient `planning-synchro` / `planning-nouveau`. Un planning plus ancien ne change rien. Les familles de la colonne (Textile, Laser, Atelier, Sites) se plient d'un appui ; pliée, une famille dit combien d'apps elle garde ; Textile et Laser ouvertes au départ, retenu par poste (`olda_familles_repliees`) ; l'appli ouverte reste visible et le rail d'icônes montre tout.

## La dernière appli utilisée en haut (09/12/2026)

Charlie : « classe du haut en bas les apps par la dernière utilisée en haut ». Chaque ouverture (carte, ⌘K, bulle, lien d'une
appli) date l'appli, sur ce poste et par profil (`olda_utilisees`). Dans la barre, la famille utilisée le plus récemment passe en
tête et, dans chaque famille, la dernière ouverte est en haut. Une appli jamais ouverte garde l'ordre de la personne. La barre se
range quand la souris la quitte (la bulle cliquée ne file pas sous le curseur). Glisser une bulle (ou Alt + flèches) reste permis.
