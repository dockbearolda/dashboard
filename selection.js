/* LA SÉLECTION ET LE MENU COMMUNS (07/12/2026, Charlie : « normaliser le menu clic droit, la sélection multiple, l'archivage
 * et la suppression sur tout le Dashboard »). UN standard pour tout ce qui se gère dans une liste ou une colonne : clients,
 * projets, articles, références textiles, logos, apps, consignes… Source unique : ce fichier, dans le dépôt du Dashboard
 * (comme messages.js). Il s'appuie sur messages.js (la confirmation, les toasts).
 *
 *   <script src="https://olda-dashboard.dockbear.workers.dev/selection.js" defer></script>
 *
 * LE STANDARD
 *   Clic droit sur un élément (ou appui long au doigt, ou la touche Menu / Maj+F10) : le même menu partout, dans cet ordre —
 *     1. les actions propres à l'élément (Ouvrir, Copier, Déplacer vers…) ;
 *     2. Sélectionner (ou Tout sélectionner / Tout désélectionner quand une sélection est en cours) ;
 *     3. Archiver (ou « Remettre » pour un élément archivé), puis Supprimer, en rouge, toujours en dernier.
 *   Sélection multiple : ⌘/Ctrl + clic coche ou décoche, Maj + clic coche une plage, ⌘/Ctrl + A coche toute la liste,
 *   la case ronde (au coin de l'élément, au survol ou dès qu'une sélection est en cours) coche aussi. Pendant une sélection,
 *   un simple clic coche ou décoche. Échap la vide. Le clic droit sur un élément coché agit sur toute la sélection.
 *   La barre de sélection (en bas, au centre) dit combien sont cochés et porte Archiver et Supprimer pour tout le groupe.
 *   Supprimer demande TOUJOURS confirmation (« Supprimer ces 3 clients ? Êtes-vous sûr ? »), le nombre et les noms dedans ;
 *   la touche Suppr y mène aussi. Archiver ne demande rien : c'est réversible, le toast porte « Annuler ».
 *
 * L'API
 *   const s = oldaSelection.liste(conteneur, {
 *     items:      '[data-cle]',                 les éléments gérables, dans le conteneur (sélecteur CSS)
 *     id:         (noeud) => noeud.dataset.cle, l'identifiant d'un élément
 *     nom:        (id, noeud) => 'Dupont',      son nom, dit dans le menu et la confirmation
 *     mot:        (ids) => ({ un: 'client', plusieurs: 'clients', feminin: false }),   ce que c'est (ou l'objet directement)
 *     actions:    (ids, noeuds) => [{ label, fn, danger, sous }, '-', …],   les actions propres ; pour plusieurs ids,
 *                 ne rendre que celles qui valent pour le groupe. Une ligne du menu, au complet :
 *                 { label, fn, danger, sous, icone, raccourci, pastille, coche, desactive, pourquoi, titreSurvol } —
 *                 sous : [items] ou async () => [items], ouvert à côté (au doigt : à la place, avec Retour) ;
 *                 icone : un nom (copier, couleur…), un <svg>, ou false (sinon déduite du premier mot) ;
 *                 raccourci : 'Mod+Shift+C', 'Suppr', 'Echap' (Mod = ⌘ sur Mac, Ctrl sur PC) — seulement s'il marche ;
 *                 pastille : un fond CSS (couleur, dégradé) ; coche : true / false (le choix en cours) ;
 *                 desactive : la ligne grisée, `pourquoi` dit pourquoi au survol. { titre } : un intertitre.
 *     archiver:   async (ids) => …,             facultatif : range (l'appli met son écran à jour tout de suite)
 *     desarchiver: async (ids) => …,            facultatif : l'inverse (« Annuler » du toast, « Remettre » du menu)
 *     remettre:   'Remettre dans ma vue',       facultatif : le mot du menu pour un élément archivé
 *     archive:    (id, noeud) => bool,          facultatif : l'élément est-il aux archives ?
 *     supprimer:  async (ids) => …,             facultatif : TOUJOURS après la confirmation
 *     definitif:  (ids) => 'Le texte…',         facultatif : ce que la suppression entraîne (dit dans la confirmation)
 *     actif:      () => bool,                   facultatif : faux pendant une édition, un glisser…
 *     archivable: (id, noeud) => bool,          facultatif : cet élément-là peut-il s'archiver ? (sinon : pas d'Archiver pour lui)
 *     silencieux: true | ['supprimer', …],      facultatif : l'appli dit elle-même le résultat (son toast « Annuler » à elle),
 *                                               pour tous les gestes ou seulement ceux nommés (archiver, remettre, supprimer)
 *   })
 *   s.vider()  s.ids()  s.ouvrirMenu(noeud, { x, y, droite, source })  s.archiver(ids)  s.supprimer(ids)  s.remettre(ids)
 *   oldaSelection.menu(items, { x, y, droite, source })   le même menu, pour un élément hors liste ; `source` : le bouton qui l'ouvre
 *                 (le focus y revient, et un deuxième clic dessus referme le menu)
 *   oldaSelection.clicDroit(conteneur, { items, actions, champs, actif })   LE CLIC DROIT SEUL (12/12/2026, charte Montagne V3) :
 *                 pour ce qui ne se coche pas (un projet, un lien, une ligne de grille, la carte d'un logo). Les mêmes gestes
 *                 (clic droit, appui long, touche Menu / Maj+F10), le même menu, sans case ni barre de sélection.
 *                 items : sélecteur CSS des éléments ; actions : (noeud) => [items du menu] ; champs : true pour que le
 *                 clic droit sur un champ de l'élément ouvre aussi son menu (pas dans le champ qu'on écrit, ni sur un texte
 *                 surligné : là, le menu du navigateur) ; actif : () => bool. Rend { ouvrirMenu(noeud, { x, y }) }.
 *   La règle (charte.html, V3) : chaque action du menu existe aussi sans clic droit (un bouton, un clic, l'inspecteur).
 *   oldaSelection.ouvert()                                 un menu est à l'écran (l'appli attend sa fermeture pour redessiner)
 *   Évènement 'olda:menu-ferme' sur window à la fermeture du menu.
 */
(() => {
  if (window.oldaSelection) return;

  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const toast = (t, o) => window.oldaMessages?.toast(t, o);
  const confirmer = (o) => (window.oldaMessages?.confirmer ? window.oldaMessages.confirmer(o)
    : Promise.resolve(window.confirm(`${o.titre}\n\n${o.texte}`)));   // charte-ok : secours si messages.js n'a pas chargé
  const editable = (n) => !!n?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
  const COCHE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  // ---------- Les styles de la page : l'élément coché, la case ----------
  function stylerPage() {
    if (document.getElementById('olda-selection')) return;
    const s = document.createElement('style');
    s.id = 'olda-selection';
    s.textContent = `
:where([data-olda-item]){position:relative}
[data-olda-item].olda-choisi,.olda-cible{outline:2px solid var(--duck,#4a6274);outline-offset:0}
.olda-sel-mode [data-olda-item]{-webkit-user-select:none;user-select:none;cursor:pointer}
.olda-coche{position:absolute;z-index:3;top:-8px;left:-8px;width:24px;height:24px;box-sizing:border-box;display:none;place-items:center;
  border:2px solid var(--line-strong,#b8c3cc);border-radius:var(--pilule,999px);background:var(--surface,#fff);color:var(--sur-plein,#fff);
  box-shadow:var(--shadow,0 1px 2px rgba(32,41,48,.12));cursor:pointer;transition:background-color var(--dur-1,.12s),border-color var(--dur-1,.12s)}
.olda-coche::before{content:"";position:absolute;inset:-10px}
.olda-coche svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;opacity:0}
.olda-sel-mode .olda-coche{display:grid}
@media (hover:hover) and (pointer:fine){[data-olda-item]:hover>.olda-coche{display:grid}}
.olda-choisi>.olda-coche{display:grid;background:var(--duck,#4a6274);border-color:var(--duck,#4a6274)}
.olda-choisi>.olda-coche svg{opacity:1}
@media (prefers-reduced-motion:reduce){.olda-coche{transition:none}}`;
    document.head.appendChild(s);
  }

  // ---------- Le Shadow DOM : le menu et la barre de sélection ----------
  const CSS = `
  :host{ all:initial; }
  *{ box-sizing:border-box; margin:0; padding:0; -webkit-font-smoothing:antialiased; }
  .racine{ font-family:var(--font,'Inter','Segoe UI',system-ui,sans-serif); color:var(--ink,#202930); font-variant-numeric:tabular-nums; }
  button{ font:inherit; color:inherit; cursor:pointer; -webkit-tap-highlight-color:transparent; }
  .menu{ position:fixed; z-index:2147482500; min-width:240px; max-width:min(360px, calc(100vw - 16px)); max-height:calc(100vh - 16px); overflow-y:auto; overscroll-behavior:contain;
    padding:6px; background:var(--surface,#fff); border:1px solid var(--line-soft,#e4e9ed); border-radius:var(--radius-menu,16px); box-shadow:var(--shadow-pop,0 24px 60px rgba(32,41,48,.28));
    animation:entre var(--dur-2,.2s) var(--ease,ease-out); }
  @keyframes entre{ from{ opacity:0; transform:translateY(-4px); } }
  .menu button{ display:flex; align-items:center; gap:10px; width:100%; min-height:var(--cible,44px); padding:0 12px; border:0; border-radius:var(--radius-champ,12px);
    background:transparent; font-size:var(--fs-texte, 16px); font-weight:var(--graisse-texte,400); line-height:1.25; text-align:left; overflow-wrap:anywhere; }
  .menu button:hover{ background:var(--hover,rgba(74,98,116,.07)); }
  .menu button:focus-visible{ outline:none; background:var(--hover,rgba(74,98,116,.07)); box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45)); }
  .menu button.danger{ color:var(--danger,#c5221f); }
  .menu button.danger:hover{ background:var(--danger-bg,#fce8e6); }
  .menu hr{ border:0; border-top:1px solid var(--line-soft,#e4e9ed); margin:6px 0; }
  .menu .titre{ padding:8px 12px 6px; font-size:var(--fs-note, 14px); font-weight:var(--graisse-note,600); color:var(--muted,#4e5d69); }
  .menu .attente{ padding:10px 12px; font-size:var(--fs-texte, 16px); color:var(--muted,#4e5d69); }
  .menu .ic{ flex:none; display:grid; place-items:center; width:20px; height:20px; color:var(--muted,#4e5d69); }
  .menu.sans-ic .ic{ display:none; }
  .menu .ic svg{ width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
  .menu button.danger .ic{ color:inherit; }
  .menu .pt{ width:16px; height:16px; border-radius:var(--pilule,999px); box-shadow:inset 0 0 0 1px rgba(32,41,48,.2); }
  .menu .ic.on .pt{ box-shadow:0 0 0 2px var(--surface,#fff), 0 0 0 4px var(--ink,#202930); }
  .menu .lb{ flex:1; min-width:0; }
  .menu .kbd{ flex:none; margin-left:12px; font:inherit; font-size:var(--fs-note, 14px); color:var(--faint,#7b8893); letter-spacing:.02em; white-space:nowrap; }
  .menu .chev{ flex:none; display:grid; place-items:center; margin-left:8px; color:var(--faint,#7b8893); }
  .menu .chev svg{ width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
  .menu button[aria-checked="true"]{ font-weight:var(--graisse-note,600); }
  .menu button[aria-expanded="true"]{ background:var(--hover,rgba(74,98,116,.07)); }
  .menu button:disabled{ cursor:default; opacity:.45; }
  .menu button:disabled:hover{ background:transparent; }
  .menu.sous{ min-width:220px; animation-name:cote; }
  @keyframes cote{ from{ opacity:0; transform:translateX(-4px); } }

  .barre{ position:fixed; z-index:2147481000; left:50%; bottom:calc(16px + env(safe-area-inset-bottom,0px)); transform:translate(-50%, 0);
    display:flex; align-items:center; gap:4px; max-width:calc(100vw - 32px); padding:4px 4px 4px 18px;
    background:var(--surface,#fff); border:1px solid var(--line-soft,#e4e9ed); border-radius:var(--pilule,999px); box-shadow:var(--shadow-pop,0 24px 60px rgba(32,41,48,.28));
    transition:opacity var(--dur-2,.2s) var(--ease,ease), transform var(--dur-2,.2s) var(--ease,ease); }
  .barre[hidden]{ display:flex; opacity:0; transform:translate(-50%, 16px); pointer-events:none; visibility:hidden; }
  .barre .n{ margin-right:8px; font-size:var(--fs-texte, 16px); font-weight:var(--graisse-note,600); white-space:nowrap; }
  .barre button{ display:inline-flex; align-items:center; gap:6px; min-height:var(--cible,44px); padding:0 14px; border:0; border-radius:var(--pilule,999px);
    background:transparent; color:var(--duck,#4a6274); font-size:var(--fs-note, 14px); font-weight:var(--graisse-note,600); white-space:nowrap; }
  .barre button:hover{ background:var(--hover,rgba(74,98,116,.07)); }
  .barre button.danger{ color:var(--danger,#c5221f); }
  .barre button.danger:hover{ background:var(--danger-bg,#fce8e6); }
  .barre button.x{ width:var(--cible,44px); padding:0; justify-content:center; color:var(--muted,#4e5d69); }
  .barre button:focus-visible{ outline:none; box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45)); }
  .barre svg{ width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; flex:none; }
  @media (prefers-reduced-motion:reduce){ .menu{ animation:none; } .barre{ transition:none; } }
  `;
  const ICONE = {
    archiver: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/></svg>',
    supprimer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    remettre: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',
    croix: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    // Les icônes du menu (même trait que celles de la barre) : déduites du mot de la ligne, ou nommées par `icone`.
    ouvrir: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    copier: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
    couper: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.2 15.8L18 4M15.8 15.8L6 4"/></svg>',
    coller: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6v3H9z"/><path d="M15 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/></svg>',
    dupliquer: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M14 11v6M11 14h6M4 16V6a2 2 0 0 1 2-2h10"/></svg>',
    renommer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
    selection: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M8.5 12.2l2.4 2.4 4.6-4.8"/></svg>',
    deplacer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M11 13h6M14 10l3 3-3 3"/></svg>',
    telecharger: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    imprimer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="2"/><path d="M7 14h10v6H7z"/></svg>',
    envoyer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/></svg>',
    lien: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    associer: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/><path d="M11 7h4a2 2 0 0 1 2 2v4"/></svg>',
    dissocier: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>',
    couleur: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.8-1.9 0-.5-.2-.9-.5-1.3-.3-.3-.5-.8-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.4-4-7.8-9-7.8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="7.5" r="1"/></svg>',
    ajouter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    // 31/12/2026 : les lignes du planning restées sans icône (cotes, valider, relancer…), le dessin des boutons de ses bulles.
    valider: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    cotes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0z"/><path d="M14.5 12.5l2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/></svg>',
    relancer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5"/></svg>',
    livrer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 17H3V6h11v11H9.5M14 10h4l3 3.5V17h-1.5M15.5 17H14"/><circle cx="7.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/></svg>',
    regler: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/></svg>',
    deplier: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9l5-5 5 5M7 15l5 5 5-5"/></svg>',
  };
  let ombre = null;
  function monter() {
    if (ombre) return;
    const hote = document.createElement('olda-selection');
    const sh = hote.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style><div class="racine"></div>`;
    ombre = sh.querySelector('.racine');
    hote.addEventListener('contextmenu', (e) => e.preventDefault());   // un clic droit sur notre menu : pas celui du navigateur par-dessus
    (document.body || document.documentElement).appendChild(hote);
  }

  // ---------- LE MENU (un seul à la fois, pour toutes les listes) ----------
  // LE CLIC DROIT DE RÉFÉRENCE (15/12/2026, Charlie : « un clic droit de qualité, qui permet de tout faire, la référence
  // de tout l'écosystème OLDA ») : une icône devant chaque ligne (déduite du mot : Copier, Supprimer…, ou `icone`), le
  // raccourci clavier au bout (`raccourci: 'Mod+C'` : ⌘C sur Mac, Ctrl+C sur PC), une pastille de couleur (`pastille`),
  // le choix en cours coché (`coche`), une ligne grisée (`desactive`, `pourquoi` au survol), et les sous-menus qui
  // s'ouvrent À CÔTÉ au survol ou à → (au doigt : à la place, avec « Retour »). Au clavier : ↑ ↓ → ← Entrée Échap,
  // et la première lettre d'une ligne y mène.
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const TOUCHE = { Mod: MAC ? '⌘' : 'Ctrl', Shift: MAC ? '⇧' : 'Maj', Alt: MAC ? '⌥' : 'Alt', Suppr: MAC ? '⌫' : 'Suppr', Entree: '↵', Echap: 'Échap' };
  const touches = (r) => String(r).split('+').map((k) => TOUCHE[k] ?? k).join(MAC ? '' : '+');
  const squelette = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  // L'icône d'une ligne, d'après son premier mot : toutes les applis l'ont sans rien changer.
  const ICONE_DU_MOT = [
    [/^(supprimer|retirer|effacer)/, 'supprimer'], [/^archiver/, 'archiver'], [/^(remettre|restaurer|annuler)/, 'remettre'],
    [/^copier (le )?lien/, 'lien'], [/^copier/, 'copier'], [/^couper/, 'couper'], [/^coller/, 'coller'], [/^dupliquer/, 'dupliquer'],
    [/^(renommer|modifier|editer)/, 'renommer'], [/^tout deselectionner/, 'croix'], [/^(tout )?selectionner/, 'selection'],
    [/^(deplacer|ranger)/, 'deplacer'], [/^(telecharger|enregistrer)/, 'telecharger'], [/^imprimer/, 'imprimer'],
    [/^(envoyer|renvoyer|partager)/, 'envoyer'], [/^dissocier/, 'dissocier'], [/^(associer|grouper)/, 'associer'],
    [/^couleur/, 'couleur'], [/^(ajouter|nouveau|nouvelle|mettre)/, 'ajouter'], [/^(ouvrir|voir|afficher)/, 'ouvrir'],
    [/^(valider|termine)/, 'valider'], [/^(re)?prendre les cotes/, 'cotes'], [/^relancer/, 'relancer'], [/^(livrer|lancer la livraison)/, 'livrer'],
    [/^ne plus/, 'croix'], [/^regler/, 'regler'], [/^(replier|deplier)/, 'deplier'],
  ];
  const iconeDe = (it) => {
    if (it.icone === false) return '';
    if (it.icone) return it.icone.startsWith('<') ? it.icone : ICONE[it.icone] || '';
    const mot = squelette(it.label);
    return ICONE[ICONE_DU_MOT.find(([re]) => re.test(mot))?.[1]] || '';
  };
  const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  const cascade = () => matchMedia('(pointer: fine)').matches && innerWidth >= 640;

  // `pile` : le menu, puis ses sous-menus ouverts à côté (un par niveau).
  let pile = [], menuSource = null, menuFin = null, survol = 0, frappe = '', frappeT = 0;
  const panneauDe = (n) => pile.find((p) => p.contains(n)) || null;
  const actifDans = () => pile[0]?.getRootNode().activeElement || null;
  function fermerMenu() {
    if (!pile.length) return;
    const s = menuSource, fin = menuFin;
    clearTimeout(survol);
    for (const p of pile) p.remove();
    pile = []; menu = null; menuSource = null; menuFin = null; bouton = null; cible = null;
    const actif = document.activeElement;
    if (s?.isConnected && (!actif || actif === document.body || actif.tagName === 'OLDA-SELECTION')) s.focus({ preventScroll: true });
    fin?.();
    dispatchEvent(new CustomEvent('olda:menu-ferme'));
  }
  // Ferme les sous-menus au-delà du niveau `k` (0 : seul le menu reste).
  function fermerAuDela(k) {
    while (pile.length > k + 1) {
      const p = pile.pop();
      p._proprio?.setAttribute('aria-expanded', 'false');
      p.remove();
    }
  }
  let menu = null;   // le menu de tête (pile[0]) : `ouvert()`, les gestes
  function remplirMenu(panneau, items) {
    panneau.replaceChildren();
    panneau._items = items;
    const reels = items.filter((it) => it && it !== '-' && !it.titre);
    const avecIcone = reels.some((it) => it.pastille || it.coche != null || iconeDe(it));
    panneau.classList.toggle('sans-ic', !avecIcone);
    let avant = null;
    for (const it of items) {
      if (it === '-') { if (avant && avant !== '-') { panneau.append(el('hr')); avant = '-'; } continue; }
      if (!it) continue;
      if (it.titre) { panneau.append(el('p', 'titre', it.titre)); avant = it; continue; }
      const b = el('button', it.danger ? 'danger' : ''); b.type = 'button';
      b.setAttribute('role', it.coche != null ? 'menuitemradio' : 'menuitem');
      if (it.coche != null) b.setAttribute('aria-checked', String(!!it.coche));
      const ic = el('span', 'ic');
      if (it.pastille) { const p = el('i', 'pt'); p.style.background = it.pastille; ic.append(p); if (it.coche) ic.classList.add('on'); }
      else if (it.coche) ic.innerHTML = COCHE;
      else ic.innerHTML = iconeDe(it);
      b.append(ic, el('span', 'lb', it.label));
      if (it.sous) { b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); const c = el('span', 'chev'); c.innerHTML = CHEVRON; b.append(c); }
      else if (it.raccourci) { const k = el('kbd', 'kbd', touches(it.raccourci)); b.append(k); b.setAttribute('aria-keyshortcuts', String(it.raccourci).replace('Mod', MAC ? 'Meta' : 'Control')); }
      if (it.desactive) { b.disabled = true; if (it.pourquoi) b.title = it.pourquoi; }
      else if (it.titreSurvol) b.title = it.titreSurvol;
      b._it = it;
      b.addEventListener('mouseenter', () => {
        if (b.disabled) return;
        b.focus({ preventScroll: true });
        clearTimeout(survol);
        if (!cascade()) return;
        const k = pile.indexOf(panneau);
        survol = setTimeout(() => {
          if (it.sous) { if (pile[k + 1]?._proprio !== b) ouvrirCote(it, b, k); }
          else fermerAuDela(k);
        }, it.sous ? 120 : 220);
      });
      b.addEventListener('click', () => {
        if (b.disabled) return;
        if (it.retour) { remplirMenu(panneau, it.retour); placer(panneau); premier(panneau); return; }
        if (it.sous) return cascade() ? ouvrirCote(it, b, pile.indexOf(panneau), true) : ouvrirALaPlace(it, panneau);
        fermerMenu(); it.fn?.();
      });
      panneau.append(b); avant = it;
    }
    if (panneau.lastElementChild?.tagName === 'HR') panneau.lastElementChild.remove();
  }
  const lignes = (p) => [...p.querySelectorAll('button:not(:disabled)')];
  const premier = (p) => (p.querySelector('button[aria-checked="true"]:not(:disabled)') || lignes(p)[0])?.focus({ preventScroll: true });
  function placer(p) {
    const { x, y, droite } = p._ou, r = p.getBoundingClientRect(), m = 8;
    let l = droite ? x - r.width : x, t = y;
    if (l + r.width > innerWidth - m) l = innerWidth - r.width - m;
    if (t + r.height > innerHeight - m) t = Math.max(m, (droite ? y - 8 - 44 : y) - r.height);
    p.style.left = Math.max(m, l) + 'px'; p.style.top = Math.max(m, t) + 'px';
  }
  async function itemsDe(it) { return typeof it.sous === 'function' ? await it.sous() : it.sous; }
  // AU DOIGT OU À L'ÉTROIT : le sous-menu prend la place du menu, avec « Retour » en tête.
  async function ouvrirALaPlace(it, panneau) {
    const items0 = panneau._items;
    panneau.replaceChildren(el('p', 'attente', 'Un instant…'));
    let items;
    try { items = await itemsDe(it); } catch (e) { if (pile.includes(panneau)) fermerMenu(); return toast(e.message || 'Réseau indisponible, réessaie.', { erreur: true }); }
    if (!pile.includes(panneau)) return;
    remplirMenu(panneau, [{ label: '‹ Retour', icone: false, retour: items0 }, '-', ...items]);
    placer(panneau); premier(panneau);
  }
  // À LA SOURIS : le sous-menu s'ouvre à côté de sa ligne (à droite, ou à gauche s'il n'y a pas la place).
  async function ouvrirCote(it, b, k, focus = false) {
    fermerAuDela(k);
    const p = el('div', 'menu sous'); p.setAttribute('role', 'menu'); p.setAttribute('aria-label', it.label);
    p._proprio = b;
    b.setAttribute('aria-expanded', 'true');
    ombre.append(p); pile.push(p);
    const poser = () => {
      const rb = b.getBoundingClientRect(), rp = pile[k].getBoundingClientRect(), r = p.getBoundingClientRect(), m = 8;
      let l = rp.right - 4;
      if (l + r.width > innerWidth - m) l = Math.max(m, rp.left - r.width + 4);
      const t = Math.min(Math.max(m, rb.top - 7), innerHeight - r.height - m);
      p.style.left = l + 'px'; p.style.top = Math.max(m, t) + 'px';
    };
    let items = Array.isArray(it.sous) ? it.sous : null;
    if (!items) {
      p.append(el('p', 'attente', 'Un instant…')); poser();
      try { items = await itemsDe(it); } catch (e) { fermerMenu(); return toast(e.message || 'Réseau indisponible, réessaie.', { erreur: true }); }
      if (!pile.includes(p)) return;
    }
    remplirMenu(p, items); poser();
    if (focus) premier(p);
  }
  function ouvrirMenu(items, ou = {}, fin = null) {
    fermerMenu();
    if (!items.some((it) => it && it !== '-' && !it.titre)) { fin?.(); return; }
    monter();
    menu = el('div', 'menu'); menu.setAttribute('role', 'menu');
    menu._ou = { x: ou.x ?? innerWidth / 2, y: ou.y ?? innerHeight / 2, droite: !!ou.droite };
    menuSource = ou.source || null; menuFin = fin; cible = ou.cible || menuSource;
    elan = performance.now() - defile < SUITE;
    ombre.append(menu); pile = [menu];
    remplirMenu(menu, items); placer(menu); lignes(menu)[0]?.focus({ preventScroll: true });
  }
  const dansMenu = (e) => { const ch = e.composedPath(); return pile.some((p) => ch.includes(p)); };
  // Recliquer le bouton qui a ouvert le menu le referme : l'appui le ferme ici, et le clic qui suit ne le rouvre pas (`menuDuBouton`).
  let bouton = null, reclic = null;
  document.addEventListener('pointerdown', (e) => {
    reclic = null;
    if (!pile.length || dansMenu(e)) return;
    if (e.button === 0 && bouton?.contains(e.target)) reclic = bouton;
    fermerMenu();
  }, true);
  document.addEventListener('click', () => { if (reclic) setTimeout(() => { reclic = null; }); }, true);
  function menuDuBouton(items, ou) {
    if (reclic && reclic === ou?.source) return;
    ouvrirMenu(items, ou);
    if (pile.length) bouton = menuSource;
  }
  addEventListener('resize', fermerMenu);
  addEventListener('blur', fermerMenu);
  // Un défilement ferme le menu quand il emporte l'élément visé : pas celui d'une autre colonne, ni l'élan déjà lancé quand le menu
  // s'est ouvert (au pavé tactile, il dure une seconde après le geste).
  const SUITE = 150;   // ms entre deux « scroll » d'un même geste
  let defile = -Infinity, elan = false, cible = null;
  document.addEventListener('scroll', (e) => {
    const t = performance.now(), suite = t - defile < SUITE;
    defile = t;
    if (!pile.length || dansMenu(e)) return;
    if (elan && suite) return;
    elan = false;
    const ailleurs = e.target !== document && cible?.getRootNode() === document && !e.target.contains(cible);
    if (!ailleurs) fermerMenu();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (!pile.length) return;
    const actif = actifDans(), p = panneauDe(actif) || pile[pile.length - 1], k = pile.indexOf(p);
    const garder = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Tab') { garder(); fermerMenu(); return; }
    if (e.key === 'Escape' || (e.key === 'ArrowLeft' && k > 0)) {
      garder();
      if (k > 0) { const b = p._proprio; fermerAuDela(k - 1); b?.focus({ preventScroll: true }); } else if (e.key === 'Escape') fermerMenu();
      return;
    }
    const bs = lignes(p), i = bs.indexOf(actif);
    const aller = (j) => { garder(); bs[(j + bs.length) % bs.length]?.focus(); };
    if (e.key === 'ArrowDown') aller(i + 1);
    else if (e.key === 'ArrowUp') aller(i < 0 ? -1 : i - 1);
    else if (e.key === 'Home') aller(0);
    else if (e.key === 'End') aller(-1);
    else if (e.key === 'ArrowRight' && actif?._it?.sous) { garder(); if (cascade()) ouvrirCote(actif._it, actif, k, true); else actif.click(); }
    else if (e.key.length === 1 && /\S/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // La première lettre (ou les premières, tapées vite) mène à la ligne.
      garder();
      clearTimeout(frappeT); frappeT = setTimeout(() => { frappe = ''; }, 600);
      frappe += squelette(e.key);
      const ordre = [...bs.slice(i + (frappe.length === 1 ? 1 : 0)), ...bs.slice(0, i + (frappe.length === 1 ? 1 : 0))];
      ordre.find((b) => squelette(b._it?.label).replace(/^[‹\s]+/, '').startsWith(frappe))?.focus();
    }
  }, true);

  // ---------- LA BARRE DE SÉLECTION (une seule : celle de la liste qui a une sélection) ----------
  let barre = null, barreDe = null;
  function majBarre(l) {
    monter();
    if (!barre) {
      barre = el('div', 'barre'); barre.setAttribute('role', 'toolbar'); barre.hidden = true;
      ombre.append(barre);
    }
    if (l.taille() === 0) { if (barreDe === l) { barre.hidden = true; barreDe = null; } return; }
    barreDe = l;
    const ids = l.ids(), m = l.mot(ids);
    const bouton = (label, icone, fn, cls = '') => { const b = el('button', cls); b.type = 'button'; b.innerHTML = ICONE[icone] || ''; b.append(label); b.onclick = fn; return b; };
    const n = el('span', 'n', `${ids.length} ${ids.length > 1 ? m.plusieurs : m.un} ${accord(m, ids.length, 'sélectionné')}`);
    n.setAttribute('aria-live', 'polite');
    const kids = [n];
    const { aRanger, aRemettre } = l.repartir(ids);
    if (aRanger.length) kids.push(bouton('Archiver', 'archiver', () => l.archiver(aRanger)));
    if (aRemettre.length) kids.push(bouton(l.motRemettre, 'remettre', () => l.remettre(aRemettre)));
    if (l.peutSupprimer) kids.push(bouton('Supprimer', 'supprimer', () => l.supprimer(ids), 'danger'));
    const x = bouton('', 'croix', () => l.vider(), 'x'); x.setAttribute('aria-label', 'Tout désélectionner'); x.title = 'Tout désélectionner (Échap)';
    kids.push(x);
    barre.setAttribute('aria-label', 'Sélection');
    barre.replaceChildren(...kids);
    barre.hidden = false;
  }

  // ---------- Les mots : « 3 clients sélectionnés », « 2 consignes archivées » ----------
  function accord(m, n, mot) { return mot + (m.feminin ? 'e' : '') + (n > 1 ? 's' : ''); }
  function enumerer(noms) {
    const montres = noms.slice(0, 5).map((x) => `« ${x} »`);
    const reste = noms.length - montres.length;
    if (reste > 0) return `${montres.join(', ')} et ${reste} autre${reste > 1 ? 's' : ''}`;
    return montres.length > 1 ? `${montres.slice(0, -1).join(', ')} et ${montres[montres.length - 1]}` : montres[0] || '';
  }

  // ---------- LES GESTES qui ouvrent le menu d'un élément : clic droit, appui long au doigt, touche Menu ----------
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  const texteChoisi = (n) => { try { return n.selectionStart != null && n.selectionStart !== n.selectionEnd; } catch { return false; } };
  function gestes(conteneur, { itemDe, actif, ouvrir, champs = false, avant = () => {} }) {
    let appuiLong = null, appuiPris = false, ecrit = null;
    // Après un appui long, le clic qui suit le lâcher n'ouvre rien d'autre.
    conteneur.addEventListener('click', (e) => { if (appuiPris) { appuiPris = false; stop(e); } }, true);
    // Le champ qu'on était en train d'écrire avant le clic droit (le clic droit, lui, y met le focus).
    conteneur.addEventListener('pointerdown', (e) => { if (e.button === 2) ecrit = document.activeElement; }, true);
    conteneur.addEventListener('contextmenu', (e) => {
      if (!actif()) return;
      const t = e.target, n = itemDe(t);
      if (!n) return;
      // Dans un champ : le menu du navigateur (Coller, Copier), sauf champs:true et un champ qu'on n'écrivait pas.
      if (editable(t) && (!champs || t === ecrit || texteChoisi(t))) return;
      const sel = getSelection?.();
      if (String(sel || '').trim() && n.contains(sel.anchorNode)) return;   // un texte surligné : le menu du navigateur (Copier)
      stop(e);
      avant();
      ouvrir(n, { x: e.clientX, y: e.clientY });
    });
    // Au doigt (pas de clic droit) : un appui long ouvre le même menu.
    conteneur.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || !actif()) return;
      const n = itemDe(e.target); if (!n || editable(e.target)) return;
      clearTimeout(appuiLong?.t);
      const x = e.clientX, y = e.clientY;
      appuiLong = { x, y, t: setTimeout(() => { appuiLong = null; appuiPris = true; avant(); ouvrir(n, { x, y }); }, 550) };
    });
    const annulerAppui = (e) => { if (appuiLong && (e.type !== 'pointermove' || Math.hypot(e.clientX - appuiLong.x, e.clientY - appuiLong.y) > 10)) { clearTimeout(appuiLong.t); appuiLong = null; } };
    for (const t of ['pointermove', 'pointerup', 'pointercancel']) conteneur.addEventListener(t, annulerAppui);
    // La touche Menu (ou Maj+F10) sur un élément qui a le focus.
    conteneur.addEventListener('keydown', (e) => {
      if (!(e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) || !actif() || editable(e.target)) return;
      const n = itemDe(e.target); if (!n) return;
      e.preventDefault();
      avant();
      const r = n.getBoundingClientRect();
      ouvrir(n, { x: r.left + 16, y: r.top + 16, source: e.target });
    });
  }

  // ---------- LE CLIC DROIT SEUL (12/12/2026, Charlie : « le clic droit partout, c'est plus simple pour tout le monde ») ----------
  // Pour ce qui ne se coche pas : le menu de l'élément, rien d'autre (pas de Sélectionner, pas de barre).
  const FOCUS = 'button, a[href], input, select, textarea, [tabindex]';
  function clicDroit(conteneur, o = {}) {
    stylerPage();
    const opt = { items: '[data-cle]', actions: () => [], ...o };
    const actif = () => conteneur.isConnected && (!opt.actif || opt.actif());
    const itemDe = (c) => { const n = c?.closest?.(opt.items); return n && conteneur.contains(n) ? n : null; };
    function ouvrir(n, ou = {}) {
      n.classList.add('olda-cible');
      const source = ou.source || (n.matches(FOCUS) ? n : n.querySelector(FOCUS));
      ouvrirMenu(opt.actions(n) || [], { ...ou, source, cible: n }, () => n.classList.remove('olda-cible'));
    }
    gestes(conteneur, { itemDe, actif, ouvrir, champs: !!opt.champs });
    return {
      ouvrirMenu(n, ou) { if (!n) return; const r = n.getBoundingClientRect(); ouvrir(n, ou || { x: r.left + 16, y: r.top + 16 }); },
    };
  }

  // ---------- UNE LISTE ----------
  const listes = new Set();
  let derniere = null;   // la liste où l'on a cliqué en dernier : c'est elle que ⌘A, Échap et Suppr visent
  function liste(conteneur, o = {}) {
    stylerPage();
    const opt = { items: '[data-cle]', id: (n) => n.dataset.cle, ...o };
    const choisis = new Set();
    let ancre = null;
    const actif = () => conteneur.isConnected && (!opt.actif || opt.actif());
    const tous = () => [...conteneur.querySelectorAll(opt.items)].filter((n) => opt.id(n) && !n.closest('[hidden]'));
    const noeud = (id) => tous().find((n) => opt.id(n) === id) || null;
    const itemDe = (cible) => { const n = cible?.closest?.(opt.items); return n && conteneur.contains(n) && opt.id(n) ? n : null; };
    const nom = (id) => {
      const n = noeud(id);
      if (opt.nom) return opt.nom(id, n) || 'Sans nom';
      return (n?.getAttribute('aria-label') || n?.textContent || '').trim().split('\n')[0].trim() || 'Sans nom';
    };
    const mot = (ids) => {
      const m = typeof opt.mot === 'function' ? opt.mot(ids) : opt.mot;
      return { un: 'élément', plusieurs: 'éléments', feminin: false, ...(m || {}) };
    };
    const ordonnes = () => tous().map(opt.id).filter((id) => choisis.has(id));
    const estArchive = (id) => !!opt.archive?.(id, noeud(id));
    const muet = (geste) => opt.silencieux === true || (Array.isArray(opt.silencieux) && opt.silencieux.includes(geste));
    const repartir = (ids) => ({
      aRanger: opt.archiver ? ids.filter((id) => !estArchive(id) && (!opt.archivable || opt.archivable(id, noeud(id)))) : [],
      aRemettre: opt.desarchiver ? ids.filter(estArchive) : [],
    });

    // La case et le contour : posés à chaque dessin de l'appli (elle redessine souvent ; la sélection, elle, tient par id).
    let prevu = false;
    function decorer() {
      prevu = false;
      const presents = new Set();
      for (const n of tous()) {
        const id = opt.id(n); presents.add(id);
        if (!('oldaItem' in n.dataset)) n.dataset.oldaItem = '';
        let c = [...n.children].find((k) => k.classList.contains('olda-coche'));
        if (!c) {
          c = el('span', 'olda-coche'); c.innerHTML = COCHE; c.setAttribute('role', 'checkbox');
          n.append(c);
        }
        const oui = choisis.has(id);
        n.classList.toggle('olda-choisi', oui);
        c.setAttribute('aria-checked', String(oui));
        c.setAttribute('aria-label', `Sélectionner ${nom(id)}`);
      }
      let change = false;
      for (const id of [...choisis]) if (!presents.has(id) && conteneur.isConnected) { choisis.delete(id); change = true; }
      conteneur.classList.toggle('olda-sel-mode', choisis.size > 0);
      if (change || barreDe === api || choisis.size) majBarre(api);
    }
    const planifier = () => { if (!prevu) { prevu = true; queueMicrotask(decorer); } };
    const obs = new MutationObserver(planifier);
    obs.observe(conteneur, { childList: true, subtree: true });

    // Une seule sélection à la fois dans la page : cocher ici vide les autres listes.
    function changer() { derniere = api; for (const l of listes) if (l !== api) l.vider(); planifier(); }
    function basculer(id) { if (choisis.has(id)) choisis.delete(id); else choisis.add(id); ancre = id; changer(); }
    function plage(id) {
      const l = tous().map(opt.id), a = l.indexOf(ancre), b = l.indexOf(id);
      if (a < 0 || b < 0) return basculer(id);
      for (const x of l.slice(Math.min(a, b), Math.max(a, b) + 1)) choisis.add(x);
      changer();
    }
    function toutChoisir() { for (const n of tous()) choisis.add(opt.id(n)); changer(); }
    function vider() { if (!choisis.size) return; choisis.clear(); ancre = null; planifier(); }

    // --- les gestes ---
    // Clic droit, appui long, touche Menu : d'abord (le clic qui suit un appui long ne coche rien).
    gestes(conteneur, { itemDe, actif, ouvrir: (n, ou) => ouvrirMenuDe(n, ou), avant: () => { derniere = api; } });
    conteneur.addEventListener('pointerdown', () => { derniere = api; }, true);
    conteneur.addEventListener('mousedown', (e) => { if (e.shiftKey && choisis.size && itemDe(e.target)) e.preventDefault(); }, true);   // pas de texte surligné
    conteneur.addEventListener('click', (e) => {
      if (!actif() || e.button) return;
      const n = itemDe(e.target);
      if (!n) {
        // Un clic dans le vide de la liste (pas sur un bouton) vide la sélection.
        if (choisis.size && !e.target.closest('button, a, input, select, textarea, [role="button"]')) vider();
        return;
      }
      const id = opt.id(n);
      if (e.target.closest('.olda-coche') || e.metaKey || e.ctrlKey) { stop(e); basculer(id); return; }
      if (e.shiftKey && choisis.size) { stop(e); plage(id); return; }
      if (choisis.size) { stop(e); basculer(id); }
    }, true);
    // --- le menu de l'élément (ou de la sélection, si l'élément en fait partie) ---
    function itemsPour(ids) {
      const n = ids.length, m = mot(ids), noeuds = ids.map(noeud);
      const propres = opt.actions ? opt.actions(ids, noeuds) || [] : [];
      const tete = n > 1 ? [{ titre: `${n} ${m.plusieurs} ${accord(m, n, 'sélectionné')}` }] : [];
      const choix = [];
      if (!choisis.size) choix.push({ label: 'Sélectionner', fn: () => { choisis.add(ids[0]); ancre = ids[0]; changer(); } });
      else {
        if (choisis.size < tous().length) choix.push({ label: 'Tout sélectionner', raccourci: 'Mod+A', fn: toutChoisir });
        choix.push({ label: 'Tout désélectionner', raccourci: 'Echap', fn: vider });
      }
      const fin = [];
      const { aRanger, aRemettre } = repartir(ids);
      const combien = (l) => (n > 1 && l.length > 1 ? ` (${l.length})` : '');
      if (aRemettre.length) fin.push({ label: api.motRemettre + combien(aRemettre), fn: () => remettre(aRemettre) });
      if (aRanger.length) fin.push({ label: 'Archiver' + combien(aRanger), fn: () => archiver(aRanger) });
      if (opt.supprimer) fin.push({ label: 'Supprimer' + combien(ids), danger: true, raccourci: choisis.size ? 'Suppr' : null, fn: () => supprimer(ids) });
      return [...tete, ...propres, '-', ...choix, '-', ...fin];
    }
    function ouvrirMenuDe(n, ou = {}) {
      const id = opt.id(n);
      let ids;
      if (choisis.has(id)) ids = ordonnes();
      else { vider(); ids = [id]; }
      const cibles = choisis.size ? [] : [n];
      for (const c of cibles) c.classList.add('olda-cible');
      ouvrirMenu(itemsPour(ids), { ...ou, source: ou.source || n.querySelector('button, a, [tabindex]') || null, cible: n },
        () => { for (const c of cibles) c.classList.remove('olda-cible'); });
    }

    // --- les trois gestes standard ---
    const quoi = (ids) => (ids.length === 1 ? `« ${nom(ids[0])} »` : `${ids.length} ${mot(ids).plusieurs}`);
    async function archiver(ids) {
      if (!opt.archiver || !ids.length) return;
      const m = mot(ids), dit = `${quoi(ids)} ${accord(m, ids.length, 'archivé')}.`;
      for (const id of ids) choisis.delete(id);
      planifier();
      try {
        await opt.archiver(ids);
        if (!muet('archiver')) toast(dit, opt.desarchiver ? { action: { label: 'Annuler', onClick: () => Promise.resolve(opt.desarchiver(ids)).catch((e) => toast(e.message || 'Réseau indisponible, réessaie.', { erreur: true })) } } : {});
      } catch (e) { toast(`Rien n’a été archivé : ${e.message || 'réseau indisponible'}.`, { erreur: true }); }
    }
    async function remettre(ids) {
      if (!opt.desarchiver || !ids.length) return;
      for (const id of ids) choisis.delete(id);
      planifier();
      const m = mot(ids), dit = `${quoi(ids)} ${m.feminin ? accord(m, ids.length, 'remis') : 'remis'} en place.`;
      try { await opt.desarchiver(ids); if (!muet('remettre')) toast(dit); }
      catch (e) { toast(e.message || 'Réseau indisponible, réessaie.', { erreur: true }); }
    }
    async function supprimer(ids) {
      if (!opt.supprimer || !ids.length) return;
      const n = ids.length, m = mot(ids), noms = ids.map(nom);
      const titre = n === 1 ? `Supprimer « ${noms[0]} » ?` : `Supprimer ces ${n} ${m.plusieurs} ?`;
      const detail = opt.definitif ? opt.definitif(ids) : 'La suppression est définitive.';
      const texte = ['Êtes-vous sûr ?', n > 1 ? `${enumerer(noms)} : ${n} ${m.plusieurs} en tout.` : '', detail].filter(Boolean).join('\n');
      const ok = await confirmer({ titre, texte, ok: n > 1 ? `Supprimer les ${n}` : 'Supprimer', danger: true });
      if (!ok) return;
      for (const id of ids) choisis.delete(id);
      planifier();
      try {
        await opt.supprimer(ids);
        if (!muet('supprimer')) toast(`${quoi(ids)} ${accord(m, n, 'supprimé')}.`);
      } catch (e) { toast(`Rien n’a été supprimé : ${e.message || 'réseau indisponible'}.`, { erreur: true }); }
    }

    const api = {
      vider, ids: ordonnes, taille: () => choisis.size, mot, repartir,
      motRemettre: opt.remettre || 'Remettre',
      peutSupprimer: !!opt.supprimer,
      ouvrirMenu: (n, ou) => { const x = typeof n === 'string' ? noeud(n) : n; if (x) ouvrirMenuDe(x, ou); },
      archiver, supprimer, remettre, toutChoisir,
      rafraichir: planifier,
      detruire() { obs.disconnect(); vider(); listes.delete(api); if (barreDe === api) { barre.hidden = true; barreDe = null; } },
      _actif: actif,
    };
    listes.add(api);
    planifier();
    return api;
  }

  // ---------- Le clavier : ⌘/Ctrl+A, Échap, Suppr — pour la dernière liste touchée ----------
  document.addEventListener('keydown', (e) => {
    if (menu || window.oldaMessages?.ouverte?.() || e.defaultPrevented) return;
    const l = derniere;
    if (!l || !listes.has(l) || !l._actif() || editable(e.composedPath()[0])) return;
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'a') { e.preventDefault(); l.toutChoisir(); return; }
    if (!l.taille()) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); l.vider(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && l.peutSupprimer) { e.preventDefault(); l.supprimer(l.ids()); }
  });

  window.oldaSelection = {
    liste,
    menu: menuDuBouton,
    clicDroit,
    fermer: fermerMenu,
    ouvert: () => !!menu,
  };
})();
