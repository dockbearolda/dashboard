/* LA DEMANDE DE BAT (06/12/2026, Charlie) — la fenêtre où Mélina (ou Loïc) demande un BAT à Charlie, le plus simple possible :
 * le client (cherché parmi les bulles du planning et les derniers clients), puis UN OU PLUSIEURS produits : chacun sa VRAIE
 * référence, sa VRAIE couleur (les coloris du fournisseur) et ses emplacements (Avant, Arrière, Cœur, Manche…) avec le logo
 * IMPORTÉ et la note de chacun. Charlie n'a plus qu'à poser les logos sur le BAT déjà prérempli et à vérifier les tailles.
 *
 *   oldaDemandeBat.ouvrir({ chercher(ref) → produit, envoyer(demande) → Promise, planning, recents })  → Promise<true | null>
 *     planning : [{ id, client, projet, zone }] (les bulles du planning) ; recents : [nom de client] (les derniers BAT).
 *
 * La fenêtre reste ouverte pendant l'envoi (« Envoi… »), se ferme quand c'est fini, et garde tout si l'envoi échoue.
 * `demande` = { client, projet, bulle (la bulle du planning trouvée, ou null), texte,
 *               articles: [{ ref, produit, couleur, emplacements: [{ nom, fichier (File | null), note }] }] }.
 * Charte Montagne : une seule action pleine, en bas à droite ; les erreurs par oldaMessages ; jamais de mode sombre.
 */
(() => {
  if (window.oldaDemandeBat) return;
  const MAX = 1000;   // BAT Studio garde 1000 signes de texte (server/notifs.mjs)
  const MAX_OCTETS = 60 * 1024 * 1024;   // un fichier de plus de 60 Mo est refusé par BAT Studio
  const EMPLACEMENTS = ['Avant', 'Arrière', 'Cœur', 'Manche gauche', 'Manche droite', 'Autre'];
  const FORMATS = ['pdf', 'ai', 'eps', 'svg', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'psd'];
  const ZONES = { opportunite: 'Opportunités', prt: 'PRT', test: 'Test', dtf: 'DTF', presse: 'Pressage', termine: 'Terminé', archive: 'Archives' };

  const CSS = `
  .db-fenetre { width: min(560px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); padding: 0; border: 0; margin: auto; color: var(--ink); font-family: var(--font); }
  .db-fenetre[open] { display: flex; flex-direction: column; }
  .db-fenetre::backdrop { background: var(--voile); }
  .db-form { display: flex; flex-direction: column; min-height: 0; }
  .db-corps { display: flex; flex-direction: column; gap: var(--pas-4); overflow-y: auto; overscroll-behavior: contain; padding: var(--pas-2) var(--marge-bulle) var(--marge-bulle); color: var(--ink); }
  .db-grille { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--pas-3); }
  .db-champ { position: relative; display: flex; flex-direction: column; min-width: 0; gap: var(--pas-1); }
  .db-champ .olda-libelle { margin: 0; }
  .db-etat { margin: 0; font-size: var(--fs-note); color: var(--muted); overflow-wrap: anywhere; }
  .db-etat.db-err { color: var(--danger); }
  .db-etat.db-ok { color: var(--ok); }
  .db-sugg { position: absolute; z-index: 2; top: 100%; left: 0; right: 0; margin-top: var(--pas-1); padding: var(--pas-1); background: var(--surface); border: 1px solid var(--line-soft); border-radius: var(--radius-menu); box-shadow: var(--shadow-pop); }
  .db-sugg[hidden] { display: none; }
  .db-sugg button { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--pas-2); width: 100%; min-height: var(--cible); padding: var(--pas-1) 12px; border: 0; border-radius: var(--radius-champ); background: transparent; color: var(--ink); font: var(--graisse-texte) var(--fs-texte)/1.3 var(--font); text-align: left; cursor: pointer; }
  .db-sugg button:hover, .db-sugg button[aria-selected="true"] { background: var(--hover); }
  .db-sugg small { font-size: var(--fs-note); color: var(--muted); }
  .db-prods { display: flex; flex-direction: column; gap: var(--pas-4); }
  .db-prod { display: flex; flex-direction: column; gap: var(--pas-3); }
  .db-prod + .db-prod { padding-top: var(--pas-4); border-top: 1px solid var(--line-soft); }
  .db-prod-tete { display: flex; align-items: center; justify-content: space-between; gap: var(--pas-2); min-height: var(--cible); }
  .db-titre { margin: 0; font: var(--graisse-forte) var(--fs-texte)/1.3 var(--font); }
  .db-couleurs { display: flex; flex-wrap: wrap; gap: var(--pas-1); }
  .db-couleur { display: grid; place-items: center; width: var(--ctrl-serre); height: var(--ctrl-serre); padding: 0; border: 2px solid transparent; border-radius: 50%; background: none; cursor: pointer; }
  .db-couleur span { display: block; width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--line-strong); }
  .db-couleur[aria-pressed="true"] { border-color: var(--duck); }
  .db-couleur:focus-visible, .db-puce:focus-visible, .db-x:focus-visible, .db-sugg button:focus-visible { outline: none; box-shadow: var(--ring); }
  .db-puces { display: flex; flex-wrap: wrap; gap: var(--pas-2); }
  .db-puce { display: inline-flex; align-items: center; min-height: var(--cible); padding: 0 14px; border: 1px dashed var(--line-strong); border-radius: var(--pilule); background: transparent; color: var(--duck); font: var(--graisse-note) var(--fs-note)/1 var(--font); cursor: pointer; }
  .db-puce:hover { background: var(--hover); }
  .db-emps { display: flex; flex-direction: column; gap: var(--pas-3); }
  .db-emp { display: flex; flex-direction: column; gap: var(--pas-2); padding: var(--pas-3); border: 1px solid var(--line); border-radius: var(--radius-ligne); background: var(--surface-doux); }
  .db-emp.db-depose { border-color: var(--duck); background: var(--duck-voile); }
  .db-emp-tete { display: flex; align-items: center; justify-content: space-between; gap: var(--pas-2); }
  .db-emp-nom { margin: 0; font: var(--graisse-forte) var(--fs-texte)/1.3 var(--font); overflow-wrap: anywhere; }
  .db-x { flex: none; width: var(--cible); height: var(--cible); margin: calc(var(--pas-2) * -1); border: 0; border-radius: 50%; background: none; color: var(--muted); font-size: var(--fs-titre); line-height: 1; cursor: pointer; }
  .db-x:hover { background: var(--hover); }
  .db-logo { display: flex; align-items: center; gap: var(--pas-2); min-width: 0; }
  .db-logo-nom { flex: 1; min-width: 0; font-size: var(--fs-note); overflow-wrap: anywhere; }
  .db-logo .db-x { margin: 0; }
  .db-ajout { align-self: flex-start; }
  @media (max-width: 560px) { .db-grille { grid-template-columns: minmax(0, 1fr); } }
  `;

  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  let nb = 0;
  const style = () => { if (!document.getElementById('db-style')) { const s = el('style'); s.id = 'db-style'; s.textContent = CSS; document.head.append(s); } };
  const ext = (nom) => (nom.includes('.') ? nom.slice(nom.lastIndexOf('.') + 1).toLowerCase() : '');
  // Deux noms sont le même à la casse, aux accents et à la ponctuation près.
  const cle = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  function champ(label, { multi = false, placeholder = '' } = {}) {
    const id = 'db-' + (++nb);
    const w = el('div', 'db-champ');
    const l = el('label', 'olda-libelle', label); l.htmlFor = id;
    const i = el(multi ? 'textarea' : 'input', 'olda-champ'); i.id = id; i.autocomplete = 'off'; i.spellcheck = multi;
    if (!multi) i.type = 'text';
    if (placeholder) i.placeholder = placeholder;
    w.append(l, i);
    return { w, i };
  }

  // La demande, écrite pour se lire d'un coup d'œil sur la carte (une ligne ; BAT Studio retire les retours à la ligne).
  function ecrire(articles) {
    return articles.map(a => {
      const tete = [a.ref && `${a.ref}${a.produit ? ` (${a.produit})` : ''}`, a.couleur].filter(Boolean).join(', ');
      const blocs = a.emplacements.map(e => `${e.nom.toUpperCase()} : ${[e.fichier ? `logo ${e.fichier.name}` : 'visuel à créer', e.note].filter(Boolean).join(' — ')}`);
      return [tete, ...blocs].filter(Boolean).join(' ; ');
    }).filter(Boolean).join(' | ');
  }

  function ouvrir({ chercher, envoyer, planning = [], recents = [] } = {}) {
    style();
    return new Promise(resoudre => {
      const d = el('dialog', 'm-fenetre db-fenetre'); d.setAttribute('aria-label', 'Demander un BAT à Charlie');
      const f = el('form', 'db-form'); f.noValidate = true;
      const tete = el('header', 'm-fenetre__tete'); tete.append(el('h2', 'm-fenetre__titre', 'Demander un BAT à Charlie'));
      const fermer = el('button', 'olda-rond'); fermer.type = 'button'; fermer.setAttribute('aria-label', 'Fermer');
      fermer.append(Object.assign(el('span', 'olda-i olda-i--fermer'), { ariaHidden: 'true' }));
      tete.append(fermer);
      const corps = el('div', 'db-corps');

      // ---- Le client : on tape, la fenêtre cherche dans le planning puis parmi les derniers clients. Même nom au planning = sa bulle.
      const client = champ('Client'), projet = champ('Projet (facultatif)');
      const sugg = el('div', 'db-sugg'); sugg.hidden = true; sugg.setAttribute('role', 'listbox');
      client.w.append(sugg);
      const etatClient = el('p', 'db-etat'); etatClient.hidden = true;
      const g1 = el('div', 'db-grille'); g1.append(client.w, projet.w);
      let choisie = null;   // la bulle du planning rattachée à la demande
      const bulleDe = () => {
        const c = cle(client.i.value), p = cle(projet.i.value);
        if (!c) return null;
        const memes = planning.filter(x => cle(x.client) === c);
        return memes.find(x => p && cle(x.projet) === p) || (!p ? (memes.find(x => !x.projet) || memes[0]) : null) || null;
      };
      const majBulle = () => {
        choisie = bulleDe();
        etatClient.hidden = !choisie; etatClient.className = 'db-etat db-ok';
        if (choisie) etatClient.textContent = `Déjà dans le planning (${ZONES[choisie.zone] || choisie.zone}) : la demande s’y rattache.`;
      };
      const choix = () => {
        const q = cle(client.i.value), vus = new Set(), out = [];
        for (const x of planning) { const k = cle(x.client) + '|' + cle(x.projet); if (!vus.has(k) && (!q || cle(x.client).includes(q))) { vus.add(k); out.push({ nom: x.client, projet: x.projet, info: ZONES[x.zone] || x.zone }); } }
        for (const n of recents) { const k = cle(n) + '|'; if (!vus.has(k) && !out.some(o => cle(o.nom) === cle(n)) && (!q || cle(n).includes(q))) { vus.add(k); out.push({ nom: n, projet: '', info: 'Dernier client' }); } }
        return out.slice(0, 6);
      };
      let actif = -1;
      const peindreSugg = () => {
        const l = client.i.value.trim() && cle(client.i.value) === cle(choix()[0]?.nom) && choix().length === 1 && !choix()[0].projet ? [] : choix();
        sugg.replaceChildren(); actif = -1;
        for (const [i, o] of l.entries()) {
          const b = el('button'); b.type = 'button'; b.setAttribute('role', 'option'); b.append(el('span', '', o.nom), el('small', '', [o.projet, o.info].filter(Boolean).join(' · ')));
          b.onmousedown = e => { e.preventDefault(); client.i.value = o.nom; if (o.projet) projet.i.value = o.projet; sugg.hidden = true; majBulle(); };
          sugg.append(b);
        }
        sugg.hidden = !l.length;
      };
      client.i.addEventListener('input', () => { peindreSugg(); majBulle(); });
      client.i.addEventListener('focus', peindreSugg);
      client.i.addEventListener('blur', () => { sugg.hidden = true; });
      client.i.addEventListener('keydown', e => {
        const bs = [...sugg.querySelectorAll('button')];
        if (sugg.hidden || !bs.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); actif = (actif + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs.forEach((b, i) => b.setAttribute('aria-selected', String(i === actif))); }
        else if (e.key === 'Enter' && actif >= 0) { e.preventDefault(); bs[actif].onmousedown(e); }
        else if (e.key === 'Escape') { e.stopPropagation(); sugg.hidden = true; }
      });
      projet.i.addEventListener('input', majBulle);

      // ---- Les produits : chacun sa référence, sa couleur, ses emplacements.
      const prods = [];   // { ref, produit, couleur, emps: [{ nom, fichier, note }], racine }
      const listeProds = el('div', 'db-prods');
      function ajouterProd() {
        const P = { produit: null, couleur: '', cherche: 0, emps: [] };
        const racine = el('section', 'db-prod');
        const h = el('div', 'db-prod-tete'); const nom = el('h3', 'db-titre'); h.append(nom);
        const retirer = el('button', 'db-x', '×'); retirer.type = 'button'; retirer.setAttribute('aria-label', 'Retirer ce produit'); h.append(retirer);
        const ref = champ('Référence du produit', { placeholder: 'Ex. NS300' });
        const etat = el('p', 'db-etat'); etat.hidden = true;
        const couleurs = el('div', 'db-couleurs'); couleurs.setAttribute('role', 'group'); couleurs.setAttribute('aria-label', 'Couleur');
        const dire = (t, k) => { etat.hidden = !t; etat.textContent = t || ''; etat.className = 'db-etat' + (k ? ' db-' + k : ''); };
        function choisirCouleur(c, b) {
          P.couleur = c.label;
          couleurs.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
          dire(`${P.produit.designation || P.produit.name} · couleur : ${c.label}`);
        }
        async function trouver() {
          const r = ref.i.value.trim(), n = ++P.cherche;
          P.produit = null; P.couleur = ''; couleurs.replaceChildren();
          if (!r) return dire('');
          if (!chercher) return;
          dire('Je cherche la référence…');
          try {
            const p = await chercher(r);
            if (n !== P.cherche) return;
            P.produit = p; ref.i.value = p.ref || r;
            dire(`${p.designation || p.name} · choisis la couleur`);
            for (const c of p.colors || []) {
              const b = el('button', 'db-couleur'); b.type = 'button'; b.title = c.label; b.setAttribute('aria-label', c.label); b.setAttribute('aria-pressed', 'false');
              const s = el('span'); s.style.background = c.hex; b.append(s); b.onclick = () => choisirCouleur(c, b); couleurs.append(b);
            }
          } catch (e) { if (n === P.cherche) dire(e.message || 'Référence introuvable.', 'err'); }
        }
        ref.i.addEventListener('change', trouver);
        ref.i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); trouver(); } });

        const liste = el('div', 'db-emps'), puces = el('div', 'db-puces');
        function ajouterEmp(nomE) {
          const e = { nom: nomE, fichier: null, note: null };
          const rac = el('div', 'db-emp');
          const hh = el('div', 'db-emp-tete'); hh.append(el('h4', 'db-emp-nom', nomE));
          const x = el('button', 'db-x', '×'); x.type = 'button'; x.setAttribute('aria-label', `Retirer l’emplacement ${nomE}`); hh.append(x);
          const ligne = el('div', 'db-logo');
          const sel = el('input'); sel.type = 'file'; sel.hidden = true; sel.accept = FORMATS.map(t => '.' + t).join(',');
          const imp = el('button', 'olda-btn olda-btn--secondaire', 'Importer un logo'); imp.type = 'button';
          const nomF = el('span', 'db-logo-nom'); const ret = el('button', 'db-x', '×'); ret.type = 'button'; ret.hidden = true; ret.setAttribute('aria-label', 'Retirer le logo');
          const poser = (fic) => {
            if (!fic) { e.fichier = null; nomF.textContent = ''; ret.hidden = true; imp.textContent = 'Importer un logo'; return; }
            if (!FORMATS.includes(ext(fic.name))) return window.oldaMessages?.toast('Format refusé : PDF, vectoriel ou image seulement.', { erreur: true });
            if (fic.size > MAX_OCTETS) return window.oldaMessages?.toast('Fichier trop lourd (plus de 60 Mo).', { erreur: true });
            e.fichier = fic; nomF.textContent = fic.name; ret.hidden = false; imp.textContent = 'Changer';
          };
          imp.onclick = () => sel.click();
          sel.onchange = () => { poser(sel.files[0] || null); sel.value = ''; };
          ret.onclick = () => poser(null);
          rac.addEventListener('dragover', ev => { if (ev.dataTransfer?.types?.includes('Files')) { ev.preventDefault(); rac.classList.add('db-depose'); } });
          rac.addEventListener('dragleave', () => rac.classList.remove('db-depose'));
          rac.addEventListener('drop', ev => { ev.preventDefault(); rac.classList.remove('db-depose'); poser(ev.dataTransfer.files[0] || null); });
          ligne.append(imp, nomF, ret, sel);
          const nt = champ('Ta demande', { multi: true, placeholder: 'Ex. « Saint Martin », dessous « Caraïbe Love » centré. Pas de logo : décris le visuel.' });
          e.note = nt.i;
          rac.append(hh, ligne, nt.w);
          P.emps.push(e); liste.append(rac);
          x.onclick = () => { P.emps.splice(P.emps.indexOf(e), 1); rac.remove(); };
          nt.i.focus();
        }
        for (const n of EMPLACEMENTS) { const b = el('button', 'db-puce', '+ ' + n); b.type = 'button'; b.onclick = () => ajouterEmp(n); puces.append(b); }
        const zone = el('div', 'db-champ'); zone.append(el('span', 'olda-libelle', 'Emplacements'), puces, liste);
        racine.append(h, ref.w, etat, couleurs, zone);
        P.ref = ref.i; P.racine = racine; P.nom = nom; P.retirer = retirer;
        retirer.onclick = () => { prods.splice(prods.indexOf(P), 1); racine.remove(); numeroter(); };
        prods.push(P); listeProds.append(racine); numeroter();
        ref.i.focus();
      }
      // « Produit 2 » n'a de sens que s'il y en a plusieurs ; un seul produit ne se retire pas.
      function numeroter() { prods.forEach((P, i) => { P.nom.textContent = prods.length > 1 ? `Produit ${i + 1}` : 'Produit'; P.retirer.hidden = prods.length < 2; }); }
      const plus = el('button', 'db-puce db-ajout', '+ Ajouter un autre produit'); plus.type = 'button'; plus.onclick = ajouterProd;
      corps.append(g1, etatClient, listeProds, plus);

      // ---- Le pied : annuler, et l'unique action pleine, en bas à droite.
      const pied = el('footer', 'm-fenetre__pied');
      const non = el('button', 'olda-btn olda-btn--secondaire', 'Annuler'); non.type = 'button';
      const oui = el('button', 'olda-btn olda-btn--primaire', 'Envoyer à Charlie'); oui.type = 'submit';
      pied.append(non, oui);
      f.append(tete, corps, pied); d.append(f); document.body.append(d);
      ajouterProd();

      const lire = () => {
        const articles = prods.map(P => ({ ref: P.ref.value.trim(), produit: P.produit ? (P.produit.designation || P.produit.name) : '', couleur: P.couleur,
          emplacements: P.emps.map(e => ({ nom: e.nom, fichier: e.fichier, note: e.note.value.replace(/\s+/g, ' ').trim() })) }));
        return { client: client.i.value.trim(), projet: projet.i.value.trim(), bulle: choisie, articles, texte: ecrire(articles) };
      };
      let rendu = false, enCours = false;
      const finir = v => { if (rendu) return; rendu = true; d.close(); d.remove(); resoudre(v); };
      const sortir = () => { if (!enCours) finir(null); };
      fermer.onclick = non.onclick = sortir;
      d.addEventListener('cancel', e => { e.preventDefault(); sortir(); });
      d.addEventListener('click', e => { if (e.target === d) sortir(); });
      f.onsubmit = async e => {
        e.preventDefault();
        if (enCours) return;
        const erreur = (t, i) => { i?.focus(); window.oldaMessages?.toast(t, { erreur: true }); };
        const v = lire();
        if (!v.client) return erreur('Il me faut le nom du client.', client.i);
        for (const [i, a] of v.articles.entries()) {
          const qui = v.articles.length > 1 ? ` du produit ${i + 1}` : '';
          if (!a.ref) { if (v.articles.length > 1 || a.emplacements.length) return erreur(`Il manque la référence${qui}.`, prods[i].ref); continue; }
          if (!prods[i].produit) return erreur(`La référence${qui} n’est pas trouvée : vérifie-la, ou efface-la.`, prods[i].ref);
          if (!a.couleur) return erreur(`Choisis la couleur${qui}.`);
        }
        v.articles = v.articles.filter(a => a.ref);
        v.texte = ecrire(v.articles);
        if (v.texte.length > MAX) return erreur(`Un peu long : ${v.texte.length - MAX} signes de trop. Raccourcis les demandes.`);
        enCours = true; oui.disabled = non.disabled = true; oui.textContent = 'Envoi…';
        try { await envoyer?.(v); finir(true); }
        catch (err) { enCours = false; oui.disabled = non.disabled = false; oui.textContent = 'Envoyer à Charlie'; window.oldaMessages?.toast(err.message || 'Envoi impossible, réessaie.', { erreur: true }); }
      };
      d.showModal(); client.i.focus();
    });
  }

  window.oldaDemandeBat = { ouvrir };
})();
