/* LA FENÊTRE « ENREGISTRER », la même dans toutes les applis OLDA (09/12/2026, Charlie : « lors de l'enregistrement du gabarit ou de son
 * téléchargement, ce soit sur TOUTES les apps la même chose […] parfaitement normalisé […] un enregistrement haut de gamme, que tout soit
 * parfaitement clair et bien pensé » ; « on choisit le dossier où on veut l'enregistrer »). Une ligne suffit pour la poser :
 *
 *   <script src="https://olda-dashboard.dockbear.workers.dev/enregistrer.js" defer></script>
 *
 * Source unique : ce fichier, dans le dépôt du Dashboard (comme messages.js). Tout vit dans un Shadow DOM.
 *
 *   oldaEnregistrer({ titre, quoi, fichiers, sousDossier, appli, depot }) → Promise<{ ou, dossier, chemin, fichiers } | null>
 *     titre        en tête de la fenêtre (« Enregistrer le gabarit ») ; par défaut « Enregistrer »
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
 *   oldaEnregistrer.nom(t) → le nom de fichier rendu sûr (caractères interdits par Windows retirés, espaces resserrés)
 *
 * Toujours la même fenêtre : les fichiers qui partent (leur nom entier, jamais coupé, leur poids), le dossier où ils vont (la Dropbox si
 * l'appli a un « depot », sinon le dernier choisi pour cette appli, « Choisir un autre dossier » le change ; il se garde sur le poste), et ce qui sera remplacé. Enregistrer écrit
 * les fichiers un par un, coche chacun, puis ferme. Chrome / Edge sur ordinateur écrivent dans le dossier (File System Access) ;
 * ailleurs, les fichiers se téléchargent et la fenêtre le dit avant.
 */
(() => {
  if (window.oldaEnregistrer) return;

  const CSS = `
  :host{ all:initial; }
  *{ box-sizing:border-box; margin:0; padding:0; -webkit-font-smoothing:antialiased; }
  .racine{
    --encre:var(--ink,#202930); --encre-2:var(--muted,#4e5d69); --discret:var(--faint,#63717d); --filet:var(--line,#d6dde3); --surface:var(--surface,#fff); --survol:var(--hover,#f1f4f6); --fond-doux:var(--surface-doux,#f8fafb);
    --ardoise:var(--duck,#4a6274); --ardoise-survol:var(--duck-hover,#42596a); --focus:rgba(var(--duck-focus-rgb,107,129,145),.45); --rouge:var(--danger,#c5221f); --vert:var(--ok,#137333);   /* Montagne V2 : les jetons d'olda.css */
    --ressort:cubic-bezier(.34,1.56,.64,1);
    font-family:'Inter','Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;
    font-variant-numeric:tabular-nums; color:var(--encre);
  }
  button{ font:inherit; color:inherit; cursor:pointer; -webkit-tap-highlight-color:transparent; }
  dialog{ border:0; padding:0; margin:auto; background:var(--surface); color:var(--encre);
    width:min(560px, calc(100% - 32px)); max-height:calc(100dvh - 32px);
    border-radius:var(--radius-feuille, 24px); box-shadow:0 24px 60px rgba(32,41,48,.28); overflow:hidden; }
  dialog[open]{ display:flex; flex-direction:column; animation:entre .35s var(--ressort); }
  dialog::backdrop{ background:rgba(32,41,48,.36); }
  @keyframes entre{ from{ opacity:0; transform:translateY(24px) scale(.98); } }
  @media (max-width:560px){
    dialog{ width:100%; max-width:100%; margin:auto 0 0; border-radius:var(--radius-feuille, 24px) var(--radius-feuille, 24px) 0 0; max-height:92dvh; }
    @keyframes entre{ from{ transform:translateY(100%); } }
  }
  .tete{ display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:16px 8px 4px 20px; }
  .tete h2{ font-size:var(--fs-titre, 20px); font-weight:700; line-height:1.3; }
  .tete p{ margin-top:2px; font-size:var(--fs-texte, 16px); line-height:1.4; color:var(--encre-2); overflow-wrap:anywhere; }
  .fermer{ flex:none; width:44px; height:44px; border:0; border-radius:50%; background:none; color:var(--encre-2); display:grid; place-items:center; }
  .fermer:hover{ background:var(--survol); }
  .fermer svg{ width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; }
  .corps{ overflow-y:auto; overscroll-behavior:contain; padding:12px 20px 20px; display:grid; gap:20px; }
  .bloc{ display:grid; gap:8px; }
  .bloc > b{ font-size:var(--fs-note, 14px); font-weight:600; color:var(--discret); }
  .fichiers{ display:grid; gap:2px; border:1px solid var(--filet); border-radius:var(--radius-champ, 12px); overflow:hidden; }
  .fichier{ display:grid; grid-template-columns:40px 1fr 24px; align-items:center; gap:12px; padding:10px 12px; background:var(--surface); }
  .fichier + .fichier{ border-top:1px solid var(--filet); }
  .type{ width:40px; height:40px; border-radius:var(--radius-petit, 8px); background:var(--fond-doux); color:var(--ardoise);
    display:grid; place-items:center; font-size:var(--fs-mini, 12px); font-weight:700; letter-spacing:.02em; }
  .fichier span{ display:grid; gap:2px; min-width:0; }
  .fichier strong{ font-size:var(--fs-note, 14px); font-weight:600; line-height:1.35; overflow-wrap:anywhere; }
  .fichier small{ font-size:var(--fs-mini, 12px); color:var(--encre-2); line-height:1.35; }
  .fichier small .remplace{ color:#b06000; font-weight:600; }
  .etat{ width:24px; height:24px; display:grid; place-items:center; }
  .etat svg{ width:20px; height:20px; fill:none; stroke:var(--vert); stroke-width:2.4; stroke-linecap:round; stroke-linejoin:round; }
  .dossier{ display:grid; grid-template-columns:40px 1fr; align-items:center; gap:12px; padding:12px; border-radius:var(--radius-champ, 12px); background:var(--fond-doux); }
  .dossier .type svg{ width:22px; height:22px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linejoin:round; }
  .dossier strong{ display:block; font-size:var(--fs-texte, 16px); font-weight:600; line-height:1.35; overflow-wrap:anywhere; }
  .dossier small{ display:block; font-size:var(--fs-note, 14px); color:var(--encre-2); line-height:1.4; }
  .choix{ display:flex; flex-wrap:wrap; gap:8px; }
  .erreur{ font-size:var(--fs-note, 14px); line-height:1.4; color:var(--rouge); }
  .pied{ display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px; padding:12px 20px calc(12px + env(safe-area-inset-bottom,0px)); border-top:1px solid var(--filet); }
  .btn[hidden]{ display:none; }
  .btn{ min-height:44px; padding:0 18px; border-radius:var(--pilule, 999px); border:1px solid transparent;
    display:inline-flex; align-items:center; justify-content:center; gap:8px; font-size:var(--fs-texte, 16px); font-weight:600; white-space:nowrap;
    transition:background-color .2s, transform .2s var(--ressort), opacity .2s; }
  .btn:active{ transform:scale(.96); }
  .btn:focus-visible,.fermer:focus-visible{ outline:3px solid var(--focus); outline-offset:2px; }
  .btn[disabled]{ opacity:.55; cursor:default; transform:none; }
  .btn.principal{ background:var(--ardoise); color:#fff; }
  .btn.principal:hover:not([disabled]){ background:var(--ardoise-survol); }
  .btn.second{ background:transparent; color:var(--ardoise); border-color:var(--filet); }
  .btn.second:hover:not([disabled]){ background:var(--survol); }
  @media (prefers-reduced-motion:reduce){ dialog[open]{ animation:none; } }
  `;
  const CROIX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';
  const COCHE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const DOSSIER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2.2h8.4A1.5 1.5 0 0 1 21 8.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg>';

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

  function oldaEnregistrer({ titre = 'Enregistrer', quoi = '', fichiers = [], sousDossier = '', appli = location.host, depot = null } = {}) {
    const liste = (fichiers || []).filter((f) => f && f.octets != null).map((f) => ({ nom: nom(f.nom), note: f.note || '', blob: octetsDe(f.octets) }));
    if (!liste.length) return Promise.resolve(null);
    const sous = sousDossier ? nom(sousDossier) : '', cle = 'appli:' + appli, ecrire = peutEcrire();
    monter();
    return new Promise((fin) => {
      let h = null, auDepot = !!depot, occupe = false, fini = false;
      const d = el('dialog'); d.setAttribute('aria-labelledby', 'oe-titre');
      const tete = el('div', 'tete'), tt = el('div');
      const h2 = el('h2', null, titre); h2.id = 'oe-titre'; tt.append(h2);
      if (quoi) tt.append(el('p', null, quoi));
      const x = el('button', 'fermer'); x.type = 'button'; x.setAttribute('aria-label', 'Fermer sans enregistrer'); x.innerHTML = CROIX;
      tete.append(tt, x);

      // les fichiers qui partent
      const corps = el('div', 'corps');
      const bf = el('section', 'bloc'); bf.setAttribute('aria-label', 'Les fichiers');
      bf.append(el('b', null, liste.length > 1 ? `${liste.length} fichiers` : '1 fichier'));
      const lf = el('div', 'fichiers');
      const lignes = liste.map((f) => {
        const r = el('div', 'fichier'), t = el('span', 'type', ext(f.nom)), s = el('span'), e = el('span', 'etat');
        const info = el('small', null, [f.note, poids(f.blob.size)].filter(Boolean).join(' · '));
        s.append(el('strong', null, f.nom), info); r.append(t, s, e); lf.append(r);
        return { info, e, f };
      });
      bf.append(lf);

      // le dossier où ils vont
      const bd = el('section', 'bloc'); bd.setAttribute('aria-label', 'Le dossier');
      bd.append(el('b', null, 'Dossier'));
      const cadre = el('div', 'dossier'), ico = el('span', 'type'); ico.innerHTML = DOSSIER;
      const txt = el('span'), dNom = el('strong'), dAide = el('small');
      txt.append(dNom, dAide); cadre.append(ico, txt);
      const choix = el('div', 'choix'), choisir = el('button', 'btn second'), revenir = el('button', 'btn second', depot ? `Revenir à ${depot.ou}` : '');
      choisir.type = revenir.type = 'button'; choix.append(choisir, revenir);
      const err = el('p', 'erreur'); err.hidden = true; err.setAttribute('role', 'alert');
      bd.append(cadre); if (ecrire || depot) bd.append(choix); bd.append(err);
      corps.append(bf, bd);

      const pied = el('div', 'pied');
      const annuler = el('button', 'btn second', 'Annuler'); annuler.type = 'button';
      const ok = el('button', 'btn principal'); ok.type = 'button';
      pied.append(annuler, ok);
      d.append(tete, corps, pied);
      racine.append(d);

      const dire = (t) => { err.textContent = t; err.hidden = !t; };
      const cheminDepot = () => [depot.ou, ...(depot.chemin || [])].join(' / ');
      async function montrer() {
        revenir.hidden = !depot || auDepot; choisir.hidden = !ecrire && !auDepot;
        ok.textContent = auDepot || ecrire ? 'Enregistrer' : 'Télécharger';
        if (auDepot) {
          dNom.textContent = cheminDepot();
          dAide.textContent = depot.aide || 'Le dossier est créé s’il n’existe pas.';
          choisir.textContent = ecrire ? 'Choisir un autre dossier' : 'Télécharger sur ce poste';
        } else if (!ecrire) {
          dNom.textContent = 'Téléchargements';
          dAide.textContent = 'Ce navigateur ne sait pas écrire dans un dossier : les fichiers vont dans Téléchargements. Chrome sur ordinateur permet de choisir le dossier.';
          return;
        } else {
          dNom.textContent = h ? (sous ? `${h.name} / ${sous}` : h.name) : 'Aucun dossier choisi';
          dAide.textContent = h ? (sous ? `Le dossier « ${sous} » est créé dans « ${h.name} » s’il n’existe pas.` : 'Les fichiers vont directement dans ce dossier.')
            : 'Choisis où ranger ces fichiers. Le dossier est retenu pour la prochaine fois.';
          choisir.textContent = h ? 'Choisir un autre dossier' : 'Choisir le dossier';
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
      const fermer = (r) => { if (fini) return; fini = true; d.close(); d.remove(); fin(r); };

      async function enregistrer() {
        if (occupe) return;
        if (!auDepot && !ecrire) { telecharger(liste); fermer({ ou: 'telechargement', dossier: 'Téléchargements', chemin: 'Téléchargements', fichiers: liste.map((f) => f.nom) }); return; }
        if (!auDepot && !h && !await choisirDossier()) return;
        if (!auDepot && !await permis(h, true)) { dire('Chrome n’a pas donné l’accès à ce dossier : clique « Enregistrer » et choisis « Autoriser », ou choisis un autre dossier.'); return; }
        occupe = true; ok.disabled = choisir.disabled = revenir.disabled = annuler.disabled = true; ok.textContent = 'Enregistrement…'; dire('');
        try {
          const dd = auDepot ? null : await sousDe(h, sous, true);
          if (!auDepot && !dd) throw new Error(`Le dossier « ${sous} » ne peut pas être créé dans « ${h.name} ».`);
          for (const l of lignes) {
            if (auDepot) await depot.envoyer(l.f.nom, l.f.blob);
            else { const w = await (await dd.getFileHandle(l.f.nom, { create: true })).createWritable(); await w.write(l.f.blob); await w.close(); }
            l.e.innerHTML = COCHE; l.e.setAttribute('aria-label', 'Enregistré');
          }
          const chemin = auDepot ? cheminDepot() : sous ? `${h.name} / ${sous}` : h.name;
          setTimeout(() => fermer({ ou: auDepot ? 'depot' : 'dossier', dossier: auDepot ? depot.ou : h.name, chemin, fichiers: liste.map((f) => f.nom) }), 450);   // le temps de voir les coches
        } catch (e) {
          occupe = false; ok.disabled = choisir.disabled = revenir.disabled = annuler.disabled = false; ok.textContent = 'Réessayer';
          dire(`Pas enregistré : ${e?.message || 'le dossier ne répond pas'}. Rien n’a été perdu, réessaie ou choisis un autre dossier.`);
        }
      }

      x.onclick = annuler.onclick = () => { if (!occupe) fermer(null); };
      d.addEventListener('cancel', (e) => { e.preventDefault(); if (!occupe) fermer(null); });
      choisir.onclick = () => { if (occupe) return; if (ecrire) choisirDossier(); else { auDepot = false; dire(''); montrer(); } };
      revenir.onclick = () => { if (!occupe) { auDepot = true; dire(''); montrer(); } };
      ok.onclick = enregistrer;
      (async () => {
        if (ecrire) { h = await lire(cle); }
        await montrer();
        d.showModal(); ok.focus();
      })();
    });
  }
  oldaEnregistrer.nom = nom;
  oldaEnregistrer.ouverte = () => !!racine?.querySelector('dialog[open]');
  window.oldaEnregistrer = oldaEnregistrer;
})();
