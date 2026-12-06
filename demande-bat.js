/* LA DEMANDE DE BAT (06/12/2026, Charlie) — la fenêtre où Mélina (ou Loïc) demande un BAT à Charlie, déjà prête à faire :
 * client et projet, la référence et la couleur du produit (ou « pas dans l'API »), puis une bulle par emplacement
 * (Avant, Arrière, Cœur, Manche…) avec son logo (facultatif : le visuel peut être à créer) et sa note.
 *
 *   oldaDemandeBat.ouvrir() → Promise<{ client, projet, texte } | null>
 *
 * `texte` est la demande écrite d'une seule ligne (BAT Studio garde 1000 signes, sans retour à la ligne) : c'est ce que
 * Charlie lit sur sa carte Notifications. Rien n'est envoyé d'ici : suivi.js poste la demande à /api/notifs.
 * Charte Montagne : une seule action pleine, en bas à droite ; les erreurs par oldaMessages ; jamais de mode sombre.
 */
(() => {
  if (window.oldaDemandeBat) return;
  const MAX = 1000;   // server/notifs.mjs : texte(e.texte, 1000)
  const EMPLACEMENTS = ['Avant', 'Arrière', 'Cœur', 'Manche gauche', 'Manche droite', 'Autre'];

  const CSS = `
  .db-fenetre { width: min(600px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); padding: 0; border: 0; margin: auto; color: var(--ink); font-family: var(--font); }
  .db-fenetre[open] { display: flex; flex-direction: column; }
  .db-fenetre::backdrop { background: var(--voile); }
  .db-form { display: flex; flex-direction: column; min-height: 0; }
  .db-corps { display: flex; flex-direction: column; gap: var(--pas-4); overflow-y: auto; overscroll-behavior: contain; padding: var(--pas-2) var(--marge-bulle) var(--marge-bulle); color: var(--ink); }
  .db-intro { margin: 0; font-size: var(--fs-note); color: var(--muted); }
  .db-grille { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--pas-3); }
  .db-grille > .db-large { grid-column: 1 / -1; }
  .db-champ { display: flex; flex-direction: column; min-width: 0; }
  .db-champ .olda-libelle { margin-bottom: var(--pas-1); }
  .db-case { display: flex; align-items: center; gap: var(--pas-2); min-height: var(--cible); font-size: var(--fs-texte); cursor: pointer; }
  .db-case input { width: 20px; height: 20px; accent-color: var(--duck); flex: none; }
  .db-aide { margin: 0; font-size: var(--fs-note); color: var(--muted); }
  .db-titre { margin: 0; font: var(--graisse-forte) var(--fs-note)/1.3 var(--font); letter-spacing: .06em; text-transform: uppercase; color: var(--faint); }
  .db-puces { display: flex; flex-wrap: wrap; gap: var(--pas-2); }
  .db-puce { display: inline-flex; align-items: center; gap: var(--pas-1); min-height: var(--cible); padding: 0 14px; border: 1px dashed var(--line-strong); border-radius: var(--pilule); background: transparent; color: var(--duck); font: var(--graisse-note) var(--fs-note)/1 var(--font); cursor: pointer; }
  .db-puce:hover { background: var(--hover); }
  .db-puce:focus-visible, .db-x:focus-visible { outline: none; box-shadow: var(--ring); }
  .db-emps { display: flex; flex-direction: column; gap: var(--pas-3); }
  .db-emp { display: flex; flex-direction: column; gap: var(--pas-2); padding: var(--pas-3); border: 1px solid var(--line); border-radius: var(--radius-ligne); background: var(--surface-doux); }
  .db-emp-tete { display: flex; align-items: center; justify-content: space-between; gap: var(--pas-2); }
  .db-emp-nom { margin: 0; font: var(--graisse-forte) var(--fs-texte)/1.3 var(--font); overflow-wrap: anywhere; }
  .db-x { flex: none; width: var(--cible); height: var(--cible); margin: calc(var(--pas-2) * -1) calc(var(--pas-2) * -1) calc(var(--pas-2) * -1) 0; border: 0; border-radius: 50%; background: none; color: var(--muted); font-size: var(--fs-titre); line-height: 1; cursor: pointer; }
  .db-x:hover { background: var(--hover); }
  .db-vide { margin: 0; font-size: var(--fs-note); color: var(--faint); }
  .db-compte { margin: 0; font-size: var(--fs-mini); color: var(--faint); text-align: right; }
  .db-compte.db-trop { color: var(--danger); }
  @media (max-width: 560px) { .db-grille { grid-template-columns: minmax(0, 1fr); } }
  `;

  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const CROIX = '×';
  let nb = 0;
  function style() {
    if (document.getElementById('db-style')) return;
    const s = el('style'); s.id = 'db-style'; s.textContent = CSS; document.head.append(s);
  }
  // Un champ avec son intitulé (olda-libelle / olda-champ : ceux de la charte).
  function champ(label, { multi = false, placeholder = '', cls = '', requis = false, nom = '' } = {}) {
    const id = 'db-' + (++nb);
    const w = el('div', 'db-champ ' + cls);
    const l = el('label', 'olda-libelle', label); l.htmlFor = id;
    const i = el(multi ? 'textarea' : 'input', 'olda-champ'); i.id = id; i.autocomplete = 'off'; i.spellcheck = multi;
    if (!multi) i.type = 'text';
    if (placeholder) i.placeholder = placeholder;
    if (requis) i.required = true;
    if (nom) i.name = nom;
    w.append(l, i);
    return { w, i, l };
  }

  // La demande, écrite pour être lue d'un coup d'œil sur une carte (une seule ligne, « | » entre les blocs).
  function ecrire({ ref, couleur, horsApi, note, emps }) {
    const produit = [ref && `Réf. ${ref}`, couleur && `couleur ${couleur}`, horsApi && 'PRODUIT ABSENT DE L’API (visuel à créer de zéro)'].filter(Boolean).join(', ');
    const blocs = emps.map(e => `${e.nom.toUpperCase()} : ${[e.logo ? `logo ${e.logo}` : 'visuel à créer', e.note].filter(Boolean).join(' — ')}`);
    return [produit, note, ...blocs].filter(Boolean).join(' | ');
  }

  function ouvrir() {
    style();
    return new Promise(resoudre => {
      const d = el('dialog', 'm-fenetre db-fenetre'); d.setAttribute('aria-label', 'Demander un BAT à Charlie');
      const f = el('form', 'db-form'); f.noValidate = true;
      const tete = el('header', 'm-fenetre__tete'); tete.append(el('h2', 'm-fenetre__titre', 'Demander un BAT à Charlie'));
      const fermer = el('button', 'olda-rond'); fermer.type = 'button'; fermer.setAttribute('aria-label', 'Fermer'); fermer.innerHTML = '<span class="olda-i olda-i--fermer" aria-hidden="true"></span>';
      tete.append(fermer);

      const corps = el('div', 'db-corps');
      corps.append(el('p', 'db-intro', 'Plus c’est précis, plus le BAT est juste du premier coup. Charlie le reçoit tout de suite ; quand il a fini, le lien t’arrive ici.'));

      // Le client, le projet, le produit.
      const client = champ('Client', { requis: true }), projet = champ('Projet (facultatif)');
      const ref = champ('Référence du produit', { placeholder: 'Ex. NS300' }), couleur = champ('Couleur', { placeholder: 'Ex. Bleu marine' });
      const caseW = el('label', 'db-case db-large'); const caseI = el('input'); caseI.type = 'checkbox';
      caseW.append(caseI, el('span', '', 'Ce produit n’est pas dans l’API'));
      const aide = el('p', 'db-aide db-large', 'Charlie crée le visuel du produit de zéro : dis-le dans la note ci-dessous (photo, lien, modèle proche).'); aide.hidden = true;
      caseI.onchange = () => { aide.hidden = !caseI.checked; };
      const note = champ('Note sur le produit (facultatif)', { multi: true, cls: 'db-large', placeholder: 'Ex. coupe, matière, où le voir' });
      note.i.style.minHeight = 'calc(var(--cible) * 1.5)';
      const grille = el('div', 'db-grille'); grille.append(client.w, projet.w, ref.w, couleur.w, caseW, aide, note.w);
      corps.append(grille);

      // Les emplacements : une bulle chacun, ajoutée d'un clic.
      const emps = []; // { nom, logo, note, racine }
      const zone = el('section', 'db-champ'); zone.append(el('h3', 'db-titre', 'Emplacements'));
      const vide = el('p', 'db-vide', 'Ajoute un emplacement par endroit à marquer : Avant, Arrière, Cœur, Manche…');
      const liste = el('div', 'db-emps');
      const puces = el('div', 'db-puces');
      const compte = el('p', 'db-compte');
      const majCompte = () => {
        const n = lire().texte.length;
        compte.textContent = `${n} / ${MAX} signes`; compte.classList.toggle('db-trop', n > MAX);
        vide.hidden = emps.length > 0;
      };
      function ajouterEmp(nom) {
        const racine = el('div', 'db-emp');
        const h = el('div', 'db-emp-tete'); h.append(el('h4', 'db-emp-nom', nom));
        const x = el('button', 'db-x', CROIX); x.type = 'button'; x.setAttribute('aria-label', `Retirer l’emplacement ${nom}`);
        h.append(x);
        const logo = champ('Logo (facultatif)', { placeholder: 'Nom du fichier ou lien. Vide : le visuel est à créer' });
        const nt = champ('Ce qu’il faut', { multi: true, placeholder: 'Ex. « Saint Martin » avec « Caraïbe Love » centré en dessous' });
        racine.append(h, logo.w, nt.w);
        const e = { nom, logo: logo.i, note: nt.i, racine };
        emps.push(e); liste.append(racine);
        x.onclick = () => { emps.splice(emps.indexOf(e), 1); racine.remove(); majCompte(); };
        [logo.i, nt.i].forEach(i => i.addEventListener('input', majCompte));
        majCompte();
        nt.i.focus();
      }
      for (const n of EMPLACEMENTS) {
        const b = el('button', 'db-puce', '+ ' + n); b.type = 'button'; b.onclick = () => ajouterEmp(n); puces.append(b);
      }
      zone.append(puces, vide, liste, compte);
      corps.append(zone);

      // Le pied : annuler, et l'unique action pleine, en bas à droite.
      const pied = el('footer', 'm-fenetre__pied');
      const non = el('button', 'olda-btn olda-btn--secondaire', 'Annuler'); non.type = 'button';
      const oui = el('button', 'olda-btn olda-btn--primaire', 'Envoyer à Charlie'); oui.type = 'submit';
      pied.append(non, oui);

      f.append(tete, corps, pied); d.append(f); document.body.append(d);
      [ref.i, couleur.i, note.i, client.i, projet.i].forEach(i => i.addEventListener('input', majCompte));
      caseI.addEventListener('change', majCompte);

      function lire() {
        const v = {
          client: client.i.value.trim(), projet: projet.i.value.trim(),
          texte: ecrire({ ref: ref.i.value.trim(), couleur: couleur.i.value.trim(), horsApi: caseI.checked, note: note.i.value.replace(/\s+/g, ' ').trim(),
            emps: emps.map(e => ({ nom: e.nom, logo: e.logo.value.replace(/\s+/g, ' ').trim(), note: e.note.value.replace(/\s+/g, ' ').trim() })) })
        };
        return v;
      }
      let rendu = false;
      const finir = v => { if (rendu) return; rendu = true; d.close(); d.remove(); resoudre(v); };
      fermer.onclick = non.onclick = () => finir(null);
      d.addEventListener('cancel', e => { e.preventDefault(); finir(null); });
      d.addEventListener('click', e => { if (e.target === d) finir(null); });
      f.onsubmit = e => {
        e.preventDefault();
        const v = lire();
        if (!v.client) { client.i.focus(); return window.oldaMessages?.toast('Il me faut le nom du client.', { erreur: true }); }
        if (v.texte.length > MAX) return window.oldaMessages?.toast(`Un peu long : ${v.texte.length - MAX} signes de trop. Raccourcis les notes.`, { erreur: true });
        finir(v);
      };
      majCompte();
      d.showModal(); client.i.focus();
    });
  }

  window.oldaDemandeBat = { ouvrir };
})();
