/* LA DEMANDE DE BAT (06/12/2026, Charlie) — la fenêtre où Mélina (ou Loïc) demande un BAT à Charlie, le plus simple possible :
 * le client, le projet, la VRAIE référence du produit et sa VRAIE couleur (choisie dans les coloris du fournisseur),
 * puis un emplacement par endroit à marquer (Avant, Arrière, Cœur, Manche…) avec son logo IMPORTÉ et sa note.
 *
 *   oldaDemandeBat.ouvrir({ chercher(ref) → produit, envoyer(demande) → Promise })  → Promise<true | null>
 *
 * Rien ne part d'ici sans `envoyer` : la fenêtre reste ouverte pendant l'envoi (« Envoi… »), se ferme quand c'est fini,
 * et garde tout ce qui a été saisi si l'envoi échoue. suivi.js fait l'envoi : la bulle du planning, les logos, la notification.
 * `demande` = { client, projet, ref, produit, couleur, emplacements: [{ nom, fichier (File | null), note }], texte }.
 * Charte Montagne : une seule action pleine, en bas à droite ; les erreurs par oldaMessages ; jamais de mode sombre.
 */
(() => {
  if (window.oldaDemandeBat) return;
  const MAX = 1000;   // BAT Studio garde 1000 signes de texte (server/notifs.mjs)
  const MAX_OCTETS = 60 * 1024 * 1024;   // un fichier de plus de 60 Mo est refusé par BAT Studio
  const EMPLACEMENTS = ['Avant', 'Arrière', 'Cœur', 'Manche gauche', 'Manche droite', 'Autre'];
  const FORMATS = ['pdf', 'ai', 'eps', 'svg', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'psd'];

  const CSS = `
  .db-fenetre { width: min(560px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); padding: 0; border: 0; margin: auto; color: var(--ink); font-family: var(--font); }
  .db-fenetre[open] { display: flex; flex-direction: column; }
  .db-fenetre::backdrop { background: var(--voile); }
  .db-form { display: flex; flex-direction: column; min-height: 0; }
  .db-corps { display: flex; flex-direction: column; gap: var(--pas-4); overflow-y: auto; overscroll-behavior: contain; padding: var(--pas-2) var(--marge-bulle) var(--marge-bulle); color: var(--ink); }
  .db-grille { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--pas-3); }
  .db-champ { display: flex; flex-direction: column; min-width: 0; gap: var(--pas-1); }
  .db-champ .olda-libelle { margin: 0; }
  .db-produit { display: flex; flex-direction: column; gap: var(--pas-2); }
  .db-etat { margin: 0; font-size: var(--fs-note); color: var(--muted); overflow-wrap: anywhere; }
  .db-etat.db-err { color: var(--danger); }
  .db-couleurs { display: flex; flex-wrap: wrap; gap: var(--pas-1); }
  .db-couleur { display: grid; place-items: center; width: var(--ctrl-serre); height: var(--ctrl-serre); padding: 0; border: 2px solid transparent; border-radius: 50%; background: none; cursor: pointer; }
  .db-couleur span { display: block; width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--line-strong); }
  .db-couleur[aria-pressed="true"] { border-color: var(--duck); }
  .db-couleur:focus-visible, .db-puce:focus-visible, .db-x:focus-visible { outline: none; box-shadow: var(--ring); }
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
  .db-info { margin: 0; font-size: var(--fs-note); color: var(--danger); }
  @media (max-width: 560px) { .db-grille { grid-template-columns: minmax(0, 1fr); } }
  `;

  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  let nb = 0;
  const style = () => { if (!document.getElementById('db-style')) { const s = el('style'); s.id = 'db-style'; s.textContent = CSS; document.head.append(s); } };
  const ext = (nom) => (nom.includes('.') ? nom.slice(nom.lastIndexOf('.') + 1).toLowerCase() : '');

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

  // La demande, écrite pour se lire d'un coup d'œil sur la carte (une ligne, « | » entre les blocs ; BAT Studio retire les retours).
  function ecrire({ ref, produit, couleur, emplacements }) {
    const p = [ref && `Réf. ${ref}${produit ? ` (${produit})` : ''}`, couleur && `couleur ${couleur}`].filter(Boolean).join(', ');
    const blocs = emplacements.map(e => `${e.nom.toUpperCase()} : ${[e.fichier ? `logo ${e.fichier.name}` : 'visuel à créer', e.note].filter(Boolean).join(' — ')}`);
    return [p, ...blocs].filter(Boolean).join(' | ');
  }

  function ouvrir({ chercher, envoyer } = {}) {
    style();
    return new Promise(resoudre => {
      const d = el('dialog', 'm-fenetre db-fenetre'); d.setAttribute('aria-label', 'Demander un BAT à Charlie');
      const f = el('form', 'db-form'); f.noValidate = true;
      const tete = el('header', 'm-fenetre__tete'); tete.append(el('h2', 'm-fenetre__titre', 'Demander un BAT à Charlie'));
      const fermer = el('button', 'olda-rond'); fermer.type = 'button'; fermer.setAttribute('aria-label', 'Fermer');
      fermer.append(Object.assign(el('span', 'olda-i olda-i--fermer'), { ariaHidden: 'true' }));
      tete.append(fermer);
      const corps = el('div', 'db-corps');

      // Le client et le projet.
      const client = champ('Client'), projet = champ('Projet (facultatif)');
      const g1 = el('div', 'db-grille'); g1.append(client.w, projet.w);

      // Le produit : la référence cherchée chez le fournisseur, puis la couleur à toucher.
      const ref = champ('Référence du produit', { placeholder: 'Ex. NS300' });
      const etat = el('p', 'db-etat'); etat.hidden = true;
      const couleurs = el('div', 'db-couleurs'); couleurs.setAttribute('role', 'group'); couleurs.setAttribute('aria-label', 'Couleur');
      const prod = el('div', 'db-produit'); prod.append(ref.w, etat, couleurs);
      let produit = null, couleur = '', cherche = 0;
      const dire = (t, err) => { etat.hidden = !t; etat.textContent = t || ''; etat.classList.toggle('db-err', !!err); };
      function choisir(c, b) {
        couleur = c.label;
        couleurs.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        dire(`${produit.designation || produit.name} · couleur : ${c.label}`);
      }
      async function trouver() {
        const r = ref.i.value.trim(), n = ++cherche;
        produit = null; couleur = ''; couleurs.replaceChildren();
        if (!r) return dire('');
        if (!chercher) return;
        dire('Je cherche la référence…');
        try {
          const p = await chercher(r);
          if (n !== cherche) return;
          produit = p; ref.i.value = p.ref || r;
          dire(`${p.designation || p.name} · choisis la couleur`);
          for (const c of p.colors || []) {
            const b = el('button', 'db-couleur'); b.type = 'button'; b.title = c.label; b.setAttribute('aria-label', c.label); b.setAttribute('aria-pressed', 'false');
            const s = el('span'); s.style.background = c.hex; b.append(s); b.onclick = () => choisir(c, b); couleurs.append(b);
          }
        } catch (e) { if (n === cherche) dire(e.message || 'Référence introuvable.', true); }
      }
      ref.i.addEventListener('change', trouver);
      ref.i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); trouver(); } });

      // Les emplacements : une bulle chacun, ajoutée d'un clic ; le logo s'importe (bouton ou glisser-déposer).
      const emps = [];   // { nom, fichier, note }
      const liste = el('div', 'db-emps');
      const puces = el('div', 'db-puces');
      function ajouterEmp(nom) {
        const e = { nom, fichier: null, note: null };
        const racine = el('div', 'db-emp');
        const h = el('div', 'db-emp-tete'); h.append(el('h3', 'db-emp-nom', nom));
        const x = el('button', 'db-x', '×'); x.type = 'button'; x.setAttribute('aria-label', `Retirer l’emplacement ${nom}`); h.append(x);
        const ligne = el('div', 'db-logo');
        const choix = el('input'); choix.type = 'file'; choix.hidden = true; choix.accept = FORMATS.map(t => '.' + t).join(',');
        const imp = el('button', 'olda-btn olda-btn--secondaire', 'Importer un logo'); imp.type = 'button';
        const nomF = el('span', 'db-logo-nom'); const retire = el('button', 'db-x', '×'); retire.type = 'button'; retire.hidden = true; retire.setAttribute('aria-label', 'Retirer le logo');
        const poser = (fic) => {
          if (!fic) { e.fichier = null; nomF.textContent = ''; retire.hidden = true; imp.textContent = 'Importer un logo'; return; }
          if (!FORMATS.includes(ext(fic.name))) return window.oldaMessages?.toast('Format refusé : PDF, vectoriel ou image seulement.', { erreur: true });
          if (fic.size > MAX_OCTETS) return window.oldaMessages?.toast('Fichier trop lourd (plus de 60 Mo).', { erreur: true });
          e.fichier = fic; nomF.textContent = fic.name; retire.hidden = false; imp.textContent = 'Changer';
        };
        imp.onclick = () => choix.click();
        choix.onchange = () => { poser(choix.files[0] || null); choix.value = ''; };
        retire.onclick = () => poser(null);
        racine.addEventListener('dragover', ev => { if (ev.dataTransfer?.types?.includes('Files')) { ev.preventDefault(); racine.classList.add('db-depose'); } });
        racine.addEventListener('dragleave', () => racine.classList.remove('db-depose'));
        racine.addEventListener('drop', ev => { ev.preventDefault(); racine.classList.remove('db-depose'); poser(ev.dataTransfer.files[0] || null); });
        ligne.append(imp, nomF, retire, choix);
        const nt = champ('Ta demande', { multi: true, placeholder: 'Ex. « Saint Martin », dessous « Caraïbe Love » centré. Pas de logo : décris le visuel.' });
        nt.w.querySelector('label').className = 'olda-libelle';
        e.note = nt.i;
        racine.append(h, ligne, nt.w);
        emps.push(e); liste.append(racine);
        x.onclick = () => { emps.splice(emps.indexOf(e), 1); racine.remove(); };
        nt.i.focus();
      }
      for (const n of EMPLACEMENTS) { const b = el('button', 'db-puce', '+ ' + n); b.type = 'button'; b.onclick = () => ajouterEmp(n); puces.append(b); }
      const zone = el('div', 'db-champ'); zone.append(Object.assign(el('span', 'olda-libelle', 'Emplacements'), {}), puces, liste);

      corps.append(g1, prod, zone);

      // Le pied : annuler, et l'unique action pleine, en bas à droite.
      const pied = el('footer', 'm-fenetre__pied');
      const non = el('button', 'olda-btn olda-btn--secondaire', 'Annuler'); non.type = 'button';
      const oui = el('button', 'olda-btn olda-btn--primaire', 'Envoyer à Charlie'); oui.type = 'submit';
      pied.append(non, oui);
      f.append(tete, corps, pied); d.append(f); document.body.append(d);

      const lire = () => {
        const emplacements = emps.map(e => ({ nom: e.nom, fichier: e.fichier, note: e.note.value.replace(/\s+/g, ' ').trim() }));
        const v = { client: client.i.value.trim(), projet: projet.i.value.trim(), ref: ref.i.value.trim(), produit: produit ? (produit.designation || produit.name) : '', couleur, emplacements };
        return { ...v, texte: ecrire(v) };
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
        if (v.ref && !produit) return erreur('Cette référence n’est pas trouvée : vérifie-la, ou efface-la.', ref.i);
        if (produit && !v.couleur) return erreur('Choisis la couleur du produit.');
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
