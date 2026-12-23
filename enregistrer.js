/* LA FENÊTRE « TÉLÉCHARGER » ET SON REÇU, les mêmes dans toutes les applis OLDA (09/12/2026, Charlie : « lors de l'enregistrement du gabarit ou de son
 * téléchargement, ce soit sur TOUTES les apps la même chose […] parfaitement normalisé […] un enregistrement haut de gamme, que tout soit
 * parfaitement clair et bien pensé » ; « on choisit le dossier où on veut l'enregistrer »). Une ligne suffit pour la poser :
 *
 *   <script src="https://olda-dashboard.dockbear.workers.dev/enregistrer.js" defer></script>
 *
 * Source unique : ce fichier, dans le dépôt du Dashboard (comme messages.js). Tout vit dans un Shadow DOM.
 *
 * 23/12/2026 (Charlie : « à la fin le téléchargement n'est pas clair, c'est pas uniforme ») : UN SEUL MOT, « Télécharger », sur le bouton de
 * l'appli, dans la fenêtre et à la fin (« Enregistrer » = garder son travail dans l'appli) ; et LE REÇU (.m-recu, olda-composants.css), qui
 * reste au-dessus du bouton. Un titre d'appli qui commence encore par « Enregistrer » ou « Exporter » se lit « Télécharger ».
 *
 * RENOMMER (23/12/2026, Charlie : « qu'on puisse renommer l'intégralité de ce qu'on télécharge ultra rapidement ») : la fenêtre s'ouvre sur le
 * nom, déjà sélectionné : on tape, Entrée, c'est parti. L'extension ne bouge pas ; un nom vidé reprend celui de l'appli. Plusieurs fichiers :
 * « Nom commun » change d'un coup le début qu'ils partagent (et le sous-dossier qui le porte), chacun se corrige aussi à part. Les noms
 * choisis reviennent dans `fichiers`, dans l'ordre reçu : l'appli qui redit un nom ensuite prend celui-là.
 *
 *   oldaEnregistrer({ titre, quoi, fichiers, sousDossier, appli, depot, recu }) → Promise<{ ou, dossier, chemin, fichiers } | null>
 *     titre        en tête de la fenêtre (« Télécharger le gabarit ») ; par défaut « Télécharger »
 *     quoi         la ligne sous le titre (« GAB-19 MO240 Porte-clés »)
 *     fichiers     [{ nom, octets, note }] : nom = le nom du fichier (rendu sûr pour Windows), octets = Uint8Array | ArrayBuffer | Blob,
 *                  note = une précision courte (« Roland · en premier »)
 *     sousDossier  un dossier créé dans le dossier choisi (« GAB-19 MO240 Porte-clés ») ; '' : les fichiers vont directement dedans
 *     appli        la clé du dernier dossier choisi (par défaut l'adresse de l'appli) : chaque appli retrouve le sien
 *     depot        facultatif, la Dropbox d'office (10/12/2026, Charlie : « on doit choisir où on le télécharge, mais par défaut ça doit être
 *                  dans le Dashboard à la racine de la Dropbox, parfaitement classé ») : { ou: 'Dropbox', chemin: ['DASHBOARD', 'GABARIT OLDA',
 *                  'GAB-19 …'], aide, envoyer: async (nom, blob) => … } (envoyer lève une erreur si le fichier n'est pas arrivé). La fenêtre
 *                  s'ouvre toujours dessus ; « Choisir un autre dossier » ne vaut que pour cette fois
 *   → { ou: 'dossier', dossier: 'Gabarits', chemin: 'Gabarits / GAB-19 …', fichiers: [noms] } une fois écrits ;
 *     { ou: 'depot', dossier: 'Dropbox', chemin: 'Dropbox / DASHBOARD / …', fichiers } une fois déposés ;
 *     { ou: 'telechargement', dossier: 'Téléchargements', chemin: 'Téléchargements', fichiers } dans un navigateur sans accès aux dossiers ;
 *     null : Annuler (rien ne part).
 *     recu         facultatif, l'élément (ou son sélecteur) où écrire le reçu : téléchargé (à quelle heure, quoi, où, Ouvrir, Copier le nom)
 *                  ou annulé. L'appli le cache (hidden) dès que le travail change : le fichier n'est plus à jour
 *   oldaEnregistrer.recu(cible, { etat: 'ok' | 'annule' | 'erreur', fichiers, chemin, texte, encore }) → le même reçu, à la main : surtout
 *     'erreur' quand le fichier n'a pas pu être préparé (texte = la raison, encore = ce que fait « Réessayer »)
 *   oldaEnregistrer.nom(t) → le nom de fichier rendu sûr (caractères interdits par Windows retirés, espaces resserrés)
 *
 * Toujours la même fenêtre : les fichiers qui partent (leur nom entier, jamais coupé, qui se change ; leur poids), le dossier où ils vont (la Dropbox si
 * l'appli a un « depot », sinon le dernier choisi pour cette appli, « Changer » le change ; il se garde sur le poste), et ce qui sera remplacé. Télécharger écrit
 * les fichiers un par un, coche chacun, puis ferme. Chrome / Edge sur ordinateur écrivent dans le dossier (File System Access) ;
 * ailleurs, les fichiers se téléchargent et la fenêtre le dit avant.
 */
(() => {
  if (window.oldaEnregistrer) return;

  const CSS = `
  :host{ all:initial; }
  *{ box-sizing:border-box; margin:0; padding:0; -webkit-font-smoothing:antialiased; }
  .racine{
    --encre:var(--ink,#202930); --encre-2:var(--muted,#4e5d69); --filet:var(--line,#d6dde3); --fond:var(--surface,#fff); --survol:var(--hover,#f1f4f6); --fond-doux:var(--surface-doux,#f8fafb);
    --ardoise:var(--duck,#4a6274); --ardoise-survol:var(--duck-hover,#42596a); --focus:rgba(var(--duck-focus-rgb,107,129,145),.45); --rouge:var(--danger,#c5221f); --vert:var(--ok,#137333);   /* Montagne V2 : les jetons d'olda.css */
    --ressort:cubic-bezier(.34,1.56,.64,1);
    font-family:'Inter','Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;
    font-variant-numeric:tabular-nums; color:var(--encre);
  }
  button{ font:inherit; color:inherit; cursor:pointer; -webkit-tap-highlight-color:transparent; }
  dialog{ border:0; padding:0; margin:auto; background:var(--fond); color:var(--encre);
    width:min(480px, calc(100% - 32px)); max-height:calc(100dvh - 32px);
    border-radius:var(--radius-feuille, 24px); box-shadow:0 24px 60px rgba(32,41,48,.28); overflow:hidden; }
  dialog[open]{ display:flex; flex-direction:column; animation:entre .35s var(--ressort); }
  dialog::backdrop{ background:rgba(32,41,48,.36); }
  @keyframes entre{ from{ opacity:0; transform:translateY(24px) scale(.98); } }
  @media (max-width:560px){
    dialog{ width:100%; max-width:100%; margin:auto 0 0; border-radius:var(--radius-feuille, 24px) var(--radius-feuille, 24px) 0 0; max-height:92dvh; }
    @keyframes entre{ from{ transform:translateY(100%); } }
  }
  .tete{ padding:20px 20px 16px; }
  .tete h2{ font-size:var(--fs-titre, 20px); font-weight:700; line-height:1.3; }
  .tete p{ margin-top:2px; font-size:var(--fs-texte, 16px); line-height:1.4; color:var(--encre-2); overflow-wrap:anywhere; }
  .corps{ overflow-y:auto; overscroll-behavior:contain; padding:0 20px 20px; display:grid; gap:8px; }
  .bloc{ display:grid; gap:8px; }
  .fichiers{ display:grid; }
  .fichier{ display:grid; grid-template-columns:44px 1fr 24px; align-items:center; gap:12px; padding:10px 0; border-top:1px solid var(--filet); }
  .type{ width:44px; height:44px; border-radius:var(--radius-petit, 8px); background:var(--fond-doux); color:var(--ardoise);
    display:grid; place-items:center; font-size:var(--fs-mini, 12px); font-weight:700; letter-spacing:.02em; }
  .fichier span{ display:grid; gap:2px; min-width:0; }
  .champ{ display:flex; align-items:center; gap:2px; min-height:44px; padding:0 12px; border:1px solid var(--filet); border-radius:var(--radius-petit, 8px); background:var(--fond); cursor:text;
    font-size:var(--fs-note, 14px); font-weight:600; line-height:1.35; }
  .champ:hover{ background:var(--fond-doux); }
  .champ:focus-within{ border-color:var(--ardoise); box-shadow:0 0 0 3px var(--focus); background:var(--fond); }
  .champ textarea{ flex:1; min-width:0; field-sizing:content; resize:none; border:0; outline:0; padding:10px 0; background:transparent; color:inherit; font:inherit; overflow-wrap:anywhere; }
  .champ i{ flex:none; font-style:normal; font-weight:400; color:var(--encre-2); }
  .commun{ display:grid; gap:4px; padding-bottom:12px; font-size:var(--fs-mini, 12px); color:var(--encre-2); }
  .commun .champ{ color:var(--encre); }
  .fichier small{ font-size:var(--fs-mini, 12px); color:var(--encre-2); line-height:1.35; }
  .fichier small .remplace{ color:#b06000; font-weight:600; }
  .etat{ width:24px; height:24px; display:grid; place-items:center; }
  .etat svg{ width:20px; height:20px; fill:none; stroke:var(--vert); stroke-width:2.4; stroke-linecap:round; stroke-linejoin:round; }
  .dossier{ display:flex; flex-wrap:wrap; align-items:center; gap:4px 12px; padding:8px 8px 8px 16px; border:1px solid var(--filet); border-radius:var(--radius-champ, 12px); background:var(--fond-doux); }
  .dossier span{ flex:1 1 200px; min-width:0; }
  .dossier small[hidden]{ display:none; }
  .dossier strong{ display:block; font-size:var(--fs-texte, 16px); font-weight:600; line-height:1.35; overflow-wrap:anywhere; }
  .dossier small{ display:block; font-size:var(--fs-mini, 12px); color:var(--encre-2); line-height:1.4; }
  .erreur{ font-size:var(--fs-note, 14px); line-height:1.4; color:var(--rouge); }
  .pied{ display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px; padding:12px 20px calc(12px + env(safe-area-inset-bottom,0px)); border-top:1px solid var(--filet); }
  .btn[hidden]{ display:none; }
  .btn{ min-height:44px; padding:0 18px; border-radius:var(--pilule, 999px); border:1px solid transparent;
    display:inline-flex; align-items:center; justify-content:center; gap:8px; font-size:var(--fs-texte, 16px); font-weight:600; white-space:nowrap;
    transition:background-color .2s, transform .2s var(--ressort), opacity .2s; }
  .btn:active{ transform:scale(.96); }
  .btn:focus-visible{ outline:3px solid var(--focus); outline-offset:2px; }
  .btn[disabled]{ opacity:.55; cursor:default; transform:none; }
  .btn.principal{ background:var(--ardoise); color:#fff; }
  .btn.principal:hover:not([disabled]){ background:var(--ardoise-survol); }
  .btn.second{ background:transparent; color:var(--ardoise); border-color:var(--filet); }
  .btn.second:hover:not([disabled]){ background:var(--survol); }
  .btn.texte{ background:transparent; color:var(--ardoise); padding:0 12px; }
  .btn.texte:hover:not([disabled]){ background:var(--survol); }
  .btn svg{ width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
  @media (prefers-reduced-motion:reduce){ dialog[open]{ animation:none; } }
  `;
  const COCHE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const FLECHE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>';

  const peutEcrire = () => 'showDirectoryPicker' in window && window.self === window.top;
  // un nom que Windows accepte : sans \ / : * ? " < > |, ni espaces doublés, ni point ou espace à la fin
  const nom = (t) => String(t ?? '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '') || 'Fichier';
  const poids = (n) => (n < 1024 ? `${n} o` : n < 1024 * 1024 ? `${Math.round(n / 1024)} Ko` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`);
  const octetsDe = (o) => (o instanceof Blob ? o : new Blob([o]));
  const ext = (n) => (/\.([a-z0-9]{1,5})$/i.exec(n)?.[1] || 'fichier').toUpperCase();
  const typeMime = (n) => ({ PDF: 'application/pdf', SVG: 'image/svg+xml', PNG: 'image/png', JPG: 'image/jpeg', JPEG: 'image/jpeg', CSV: 'text/csv', JSON: 'application/json' })[ext(n)] || 'application/octet-stream';

  // ---------- Le dernier dossier de chaque appli, gardé sur ce poste (IndexedDB : un accès à un dossier ne s'écrit pas ailleurs) ----------
  const base = () => new Promise((ok, ko) => {
    const r = indexedDB.open('olda-enregistrer', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('dossiers');
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
  async function lire(cle) {
    try { const d = await base(); return await new Promise((ok) => { const q = d.transaction('dossiers').objectStore('dossiers').get(cle); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); }
    catch { return null; }
  }
  async function garder(cle, h) {
    try { const d = await base(); await new Promise((ok) => { const t = d.transaction('dossiers', 'readwrite'); t.objectStore('dossiers').put(h, cle); t.oncomplete = ok; t.onerror = ok; }); }
    catch { /* pas de mémoire : on redemandera le dossier la prochaine fois */ }
  }
  const permis = async (h, demander) => {
    try {
      let p = await h.queryPermission({ mode: 'readwrite' });
      if (p === 'prompt' && demander) p = await h.requestPermission({ mode: 'readwrite' });
      return p === 'granted';
    } catch { return false; }
  };
  async function existe(d, n) { try { await d.getFileHandle(n); return true; } catch { return false; } }
  async function sousDe(h, sous, creer) {
    if (!sous) return h;
    try { return await h.getDirectoryHandle(sous, { create: creer }); } catch { return null; }
  }

  // le début que tous les noms partagent, arrêté à une séparation (« GAB-19 MO240 Porte-clés ») ; '' s'il est trop court pour servir
  function communDe(noms) {
    if (noms.length < 2) return '';
    let n = 0; const [a] = noms;
    while (n < a.length && noms.every((x) => x[n] === a[n])) n++;
    const net = (t) => t.replace(/[\s\-_·.,(]+$/, '');
    const bord = noms.every((x) => x.length === n || /[\s\-_·.,(]/.test(x[n]));   // un mot entier finit là
    const c = net(bord ? a.slice(0, n) : a.slice(0, n).replace(/[^\s\-_·.,(]+$/, ''));
    return c.length >= 3 ? c : '';
  }

  let racine = null;
  function monter() {
    if (racine) return;
    const hote = document.createElement('olda-enregistrer');
    const sh = hote.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style><div class="racine"></div>`;
    racine = sh.querySelector('.racine');
    (document.body || document.documentElement).appendChild(hote);
  }
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };

  function telecharger(liste) {
    for (const f of liste) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f.blob.type ? f.blob : new Blob([f.blob], { type: typeMime(f.nom) }));
      a.download = f.nom; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    }
  }

  // ---------- LE REÇU : il reste au-dessus du bouton, dans la page de l'appli (.m-recu, olda-composants.css) ----------
  // ce que Chrome montre lui-même dans un onglet ; un SVG (il peut porter du script) ou un CSV, non
  const MONTRABLES = ['PDF', 'PNG', 'JPG', 'JPEG'];
  function recu(cible, { etat = 'ok', fichiers = [], chemin = '', texte = '', encore = null } = {}) {
    const r = typeof cible === 'string' ? document.querySelector(cible) : cible;
    if (!r) return;
    const n = fichiers.length, heure = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    r.className = 'm-recu' + (etat === 'annule' ? '' : ` m-recu--${etat}`);
    r.setAttribute('role', etat === 'erreur' ? 'alert' : 'status');
    const signe = el('span', 'm-recu__signe'), ic = el('span', `olda-i olda-i--${{ ok: 'valider', erreur: 'fermer' }[etat] || 'annuler'}`);
    signe.setAttribute('aria-hidden', 'true'); signe.append(ic);
    const t = el('p', 'm-recu__texte');
    if (etat === 'ok') {
      for (const f of fichiers.slice(0, 3)) t.append(el('strong', null, f.nom));
      if (n > 3) t.append(el('strong', null, `et ${n - 3} ${n > 4 ? 'autres fichiers' : 'autre fichier'}`));
      t.append(`Dans le dossier ${chemin}`);
    } else t.append(texte || (etat === 'annule' ? 'Aucun fichier n’est parti.' : 'Ton travail est intact.'));
    const gestes = el('div', 'm-recu__gestes');
    const geste = (mot, fn, icone) => {
      const b = el('button', 'olda-btn olda-btn--texte', icone ? null : mot); b.type = 'button'; b.onclick = () => fn(b);
      if (icone) { b.classList.add('m-recu__icone'); b.title = mot; b.setAttribute('aria-label', mot); b.append(el('span', `olda-i olda-i--${icone}`)); }
      gestes.append(b);
    };
    if (etat === 'ok' && n === 1 && fichiers[0].blob && MONTRABLES.includes(ext(fichiers[0].nom))) geste('Ouvrir', () => {
      const url = URL.createObjectURL(new Blob([fichiers[0].blob], { type: typeMime(fichiers[0].nom) }));
      window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
    if (etat === 'ok' && n) {
      const mot = n > 1 ? 'Copier les noms' : 'Copier le nom';
      geste(mot, async (b) => {
        const ok = await Promise.resolve(navigator.clipboard?.writeText(fichiers.map((f) => f.nom).join('\n')) ?? Promise.reject()).then(() => true, () => false);
        const dire = (m, i) => { b.title = m; b.setAttribute('aria-label', m); b.firstChild.className = `olda-i olda-i--${i}`; };
        dire(ok ? 'Copié' : 'Copie refusée', ok ? 'valider' : 'fermer'); setTimeout(() => dire(mot, 'copier'), 2000);
      }, 'copier');
    }
    if (etat === 'erreur' && encore) geste('Réessayer', encore);
    r.replaceChildren(signe, el('span', 'm-recu__titre', { ok: n > 1 ? `${n} fichiers téléchargés à ${heure}` : `Téléchargé à ${heure}`, annule: 'Téléchargement annulé', erreur: 'Pas téléchargé' }[etat]), gestes, t);
    r.hidden = false;
  }

  function oldaEnregistrer({ titre = 'Télécharger', quoi = '', fichiers = [], sousDossier = '', appli = location.host, depot = null, recu: ouRecu = null } = {}) {
    const liste = (fichiers || []).filter((f) => f && f.octets != null).map((f) => ({ nom: nom(f.nom), note: f.note || '', blob: octetsDe(f.octets) }));
    if (!liste.length) return Promise.resolve(null);
    let sous = sousDossier ? nom(sousDossier) : ''; const cle = 'appli:' + appli, ecrire = peutEcrire();
    monter();
    return new Promise((fin) => {
      let h = null, auDepot = !!depot, occupe = false, fini = false;
      const d = el('dialog'); d.setAttribute('aria-labelledby', 'oe-titre');
      const tete = el('div', 'tete'), tt = el('div');
      const h2 = el('h2', null, titre.replace(/^(Enregistrer|Exporter)(?=\s|$)/, 'Télécharger')); h2.id = 'oe-titre'; tt.append(h2);
      if (quoi) tt.append(el('p', null, quoi));
      tete.append(tt);

      // les fichiers qui partent
      const corps = el('div', 'corps');
      const bf = el('section', 'bloc'); bf.setAttribute('aria-label', 'Les fichiers');
      const lf = el('div', 'fichiers');
      // un nom qui se change : tout le nom se lit (la zone grandit), Entrée télécharge
      function champ(valeur, mot, suite = '') {
        const boite = el('label', 'champ'), zone = el('textarea');
        zone.rows = 1; zone.maxLength = 180; zone.value = zone.placeholder = valeur; zone.spellcheck = false; zone.setAttribute('aria-label', mot);
        zone.addEventListener('focus', () => zone.select());
        zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); enregistrer(); } });
        zone.addEventListener('input', () => { if (/[\r\n]/.test(zone.value)) zone.value = zone.value.replace(/[\r\n]+/g, ' '); });
        boite.append(zone); if (suite) boite.append(el('i', null, suite));
        return { boite, zone };
      }
      const lignes = liste.map((f) => {
        const r = el('div', 'fichier'), t = el('span', 'type', ext(f.nom)), s = el('span'), e = el('span', 'etat');
        const info = el('small', null, [f.note, poids(f.blob.size)].filter(Boolean).join(' · '));
        const suite = /\.[a-z0-9]{1,5}$/i.exec(f.nom)?.[0] || '', origine = suite ? f.nom.slice(0, -suite.length) : f.nom;
        const c = champ(origine, `Nom du fichier ${f.nom}`, suite);
        s.append(c.boite, info); r.append(t, s, e); lf.append(r);
        return { info, e, f, c, suite, origine };
      });
      // le nom tapé, rendu sûr ; vidé : celui de l'appli ; l'extension retapée ne se double pas
      const base = (l) => { const t = l.c.zone.value.trim(), s = l.suite.toLowerCase(); return nom((s && t.toLowerCase().endsWith(s) ? t.slice(0, -s.length) : t).trim() || l.origine); };
      const relire = () => { for (const l of lignes) l.f.nom = base(l) + l.suite; };
      // plusieurs fichiers : le début qu'ils partagent, changé d'un coup
      const communOrigine = communDe(lignes.map((l) => l.origine)), sousOrigine = sous;
      let commun = communOrigine, tout = null;
      if (commun) {
        const b = el('div', 'commun'); tout = champ(commun, 'Nom commun à tous les fichiers');
        b.append(el('span', null, `Nom commun aux ${lignes.length} fichiers`), tout.boite); bf.append(b);
        tout.zone.addEventListener('input', () => {
          const neuf = tout.zone.value.trim() || communOrigine;
          for (const l of lignes) if (l.c.zone.value.startsWith(commun)) l.c.zone.value = neuf + l.c.zone.value.slice(commun.length);
          if (sousOrigine.startsWith(communOrigine)) sous = nom(neuf + sousOrigine.slice(communOrigine.length));
          commun = neuf;
        });
      }
      const champs = [tout, ...lignes.map((l) => l.c)].filter(Boolean);
      let attente = 0;
      bf.addEventListener('input', () => { relire(); dire(''); clearTimeout(attente); attente = setTimeout(() => { if (!fini && !occupe) montrer(); }, 150); });
      bf.append(lf);

      // le dossier où ils vont
      const bd = el('section', 'bloc'); bd.setAttribute('aria-label', 'Le dossier');
      const cadre = el('div', 'dossier');
      const txt = el('span'), dNom = el('strong'), dAide = el('small');
      txt.append(el('small', null, 'Dans le dossier'), dNom, dAide); cadre.append(txt);
      const choisir = el('button', 'btn texte'), revenir = el('button', 'btn texte', depot ? `Revenir à ${depot.ou}` : '');
      choisir.type = revenir.type = 'button'; if (ecrire || depot) cadre.append(revenir, choisir);
      const err = el('p', 'erreur'); err.hidden = true; err.setAttribute('role', 'alert');
      bd.append(cadre, err);
      corps.append(bf, bd);

      const pied = el('div', 'pied');
      const annuler = el('button', 'btn second', 'Annuler'); annuler.type = 'button';
      const ok = el('button', 'btn principal'); ok.type = 'button';
      pied.append(annuler, ok);
      d.append(tete, corps, pied);
      racine.append(d);

      const pret = () => { ok.innerHTML = FLECHE + '<span>Télécharger</span>'; };
      const dire = (t) => { err.textContent = t; err.hidden = !t; };
      const cheminDepot = () => [depot.ou, ...(depot.chemin || [])].join(' / ');
      async function montrer() {
        revenir.hidden = !depot || auDepot; choisir.hidden = !ecrire && !auDepot;
        pret(); dAide.hidden = false;
        if (auDepot) {
          dNom.textContent = cheminDepot();
          dAide.textContent = depot.aide || ''; dAide.hidden = !depot.aide;
          choisir.textContent = ecrire ? 'Changer' : 'Sur ce poste';
        } else if (!ecrire) {
          dNom.textContent = 'Téléchargements';
          dAide.textContent = 'Chrome sur ordinateur permet de choisir un autre dossier.';
          return;
        } else {
          dNom.textContent = h ? (sous ? `${h.name} / ${sous}` : h.name) : 'Aucun dossier choisi';
          dAide.textContent = 'Il est retenu pour la prochaine fois.'; dAide.hidden = !!h;
          choisir.textContent = h ? 'Changer' : 'Choisir';
        }
        // ce qui sera remplacé : seulement si le poste a déjà le droit de lire ce dossier (sans rien demander)
        let deja = 0;
        const dd = !auDepot && h && await permis(h, false) ? await sousDe(h, sous, false) : null;
        for (const l of lignes) {
          const r = dd && await existe(dd, l.f.nom);
          if (r) deja++;
          l.info.replaceChildren(document.createTextNode([l.f.note, poids(l.f.blob.size)].filter(Boolean).join(' · ')));
          if (r) { l.info.append(' · '); l.info.append(el('span', 'remplace', 'déjà dans ce dossier : sera remplacé')); }
        }
      }
      async function choisirDossier() {
        try {
          const nouveau = await window.showDirectoryPicker({ id: ('olda-' + appli).replace(/[^a-z0-9_-]/gi, '-').slice(0, 32), mode: 'readwrite', ...(h ? { startIn: h } : {}) });
          h = nouveau; auDepot = false; await garder(cle, h); dire(''); await montrer();
          return true;
        } catch (e) {
          // jamais en silence (10/12/2026, Charlie : « je fais enregistrer et il ne se passe rien ») : Chrome rend la même AbortError
          // quand on ferme son choix et quand il refuse le dossier
          dire(e?.name === 'AbortError' ? 'Aucun dossier choisi. Chrome refuse « Téléchargements », « Bureau » et « Documents » : prends un dossier à l’intérieur.'
            : 'Ce dossier ne peut pas être utilisé : choisis-en un autre.');
          return false;
        }
      }
      const fermer = (r) => {
        if (fini) return;
        fini = true; d.close(); d.remove();
        if (ouRecu) recu(ouRecu, r ? { fichiers: liste, chemin: r.chemin } : { etat: 'annule' });
        fin(r);
      };

      async function enregistrer() {
        if (occupe) return;
        clearTimeout(attente); relire();
        const vus = new Set(), double = lignes.find((l) => vus.size === vus.add(l.f.nom.toLowerCase()).size);
        if (double) { dire(`Deux fichiers s’appellent « ${double.f.nom} » : change l’un des deux.`); double.c.zone.focus(); return; }
        if (!auDepot && !ecrire) { telecharger(liste); fermer({ ou: 'telechargement', dossier: 'Téléchargements', chemin: 'Téléchargements', fichiers: liste.map((f) => f.nom) }); return; }
        if (!auDepot && !h && !await choisirDossier()) return;
        if (!auDepot && !await permis(h, true)) { dire('Chrome n’a pas donné l’accès à ce dossier : clique « Télécharger » et choisis « Autoriser », ou choisis un autre dossier.'); return; }
        occupe = true; ok.disabled = choisir.disabled = revenir.disabled = annuler.disabled = true; for (const c of champs) c.zone.disabled = true; ok.textContent = 'Téléchargement…'; dire('');
        try {
          const dd = auDepot ? null : await sousDe(h, sous, true);
          if (!auDepot && !dd) throw new Error(`Le dossier « ${sous} » ne peut pas être créé dans « ${h.name} ».`);
          for (const [i, l] of lignes.entries()) {
            if (lignes.length > 1) ok.textContent = `Téléchargement ${i + 1} sur ${lignes.length}…`;
            if (auDepot) await depot.envoyer(l.f.nom, l.f.blob);
            else { const w = await (await dd.getFileHandle(l.f.nom, { create: true })).createWritable(); await w.write(l.f.blob); await w.close(); }
            l.e.innerHTML = COCHE; l.e.setAttribute('aria-label', 'Téléchargé');
          }
          const chemin = auDepot ? cheminDepot() : sous ? `${h.name} / ${sous}` : h.name;
          setTimeout(() => fermer({ ou: auDepot ? 'depot' : 'dossier', dossier: auDepot ? depot.ou : h.name, chemin, fichiers: liste.map((f) => f.nom) }), 450);   // le temps de voir les coches
        } catch (e) {
          occupe = false; ok.disabled = choisir.disabled = revenir.disabled = annuler.disabled = false; for (const c of champs) c.zone.disabled = false; ok.textContent = 'Réessayer';
          dire(`Pas téléchargé : ${e?.message || 'le dossier ne répond pas'}. Rien n’a été perdu, réessaie ou choisis un autre dossier.`);
        }
      }

      // ce qu'on tape ici reste ici : pas de raccourci de l'appli (F, Suppr…), pas d'image collée derrière la fenêtre
      for (const t of ['keydown', 'keyup', 'keypress', 'paste', 'copy', 'cut']) d.addEventListener(t, (e) => e.stopPropagation());
      annuler.onclick = () => { if (!occupe) fermer(null); };
      d.addEventListener('cancel', (e) => { e.preventDefault(); if (!occupe) fermer(null); });
      choisir.onclick = () => { if (occupe) return; if (ecrire) choisirDossier(); else { auDepot = false; dire(''); montrer(); } };
      revenir.onclick = () => { if (!occupe) { auDepot = true; dire(''); montrer(); } };
      ok.onclick = enregistrer;
      (async () => {
        if (ecrire) { h = await lire(cle); }
        await montrer();
        d.showModal(); champs[0].zone.focus(); champs[0].zone.select();   // le nom, déjà sélectionné : taper le remplace, Entrée télécharge
      })();
    });
  }
  oldaEnregistrer.nom = nom;
  oldaEnregistrer.recu = recu;
  oldaEnregistrer.ouverte = () => !!racine?.querySelector('dialog[open]');
  window.oldaEnregistrer = oldaEnregistrer;
})();
