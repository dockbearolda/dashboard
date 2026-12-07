/* L'AJOUT D'UN ARTICLE PAR SA RÉFÉRENCE (07/12/2026, Charlie : « choisir la couleur du textile au moment où on l'ajoute
 * depuis l'API ; le même flux et la même interface dans toutes les applis »). Source unique : ce fichier, dans le dépôt du
 * Dashboard (comme selection.js). Il s'appuie sur olda.css / olda-composants.css (jetons et `.olda-champ`).
 *
 *   <script src="https://olda-dashboard.dockbear.workers.dev/article.js" defer></script>
 *
 * LE STANDARD, TOUJOURS DANS CET ORDRE
 *   1. Recherche : on tape la référence (NS300), Entrée ou on quitte le champ → l'API du fournisseur (TopTex) est interrogée.
 *   2. Sélection : la référence trouvée se dit en clair sous le champ (« NS300 · T-shirt bio… »).
 *   3. Couleur : le menu déroulant des coloris paraît JUSTE EN DESSOUS et s'ouvre tout seul. Chaque ligne : la pastille et le
 *      nom en toutes lettres ; une recherche au-delà de douze coloris ; ↑ ↓ Entrée Échap. Un clic choisit et met l'article à
 *      jour tout de suite. Rouvert d'un clic sur le champ (pastille + nom + chevron).
 *   4. Repli : une référence que l'API ne connaît pas n'est pas bloquante — elle est gardée telle que tapée, et la couleur
 *      s'écrit à la main dans un champ à la place du menu.
 *
 * L'API
 *   const m = oldaArticle.couleur(hote, {
 *     couleurs: [{ label, hex, slug? }],   les coloris (slug facultatif : le label sert de clé)
 *     valeur:   'noir' | 'Noir',           le coloris choisi (slug ou label), ou '' (aucun)
 *     aDefinir: false,                     vrai : une première ligne « À définir » (valeur '')
 *     vide:     'Choisir la couleur',      le mot du champ quand rien n'est choisi
 *     onChoix:  (coloris | null) => …,     appelé à chaque choix
 *   })
 *   m.ouvrir()  m.fermer()  m.poser(couleurs, valeur)  m.valeur()  m.element
 *
 *   const a = oldaArticle.champ(hote, {
 *     chercher: async (ref) => ({ ref, name, designation, colors: [{ label, hex }] }),   lève si la référence est inconnue
 *     label: 'Référence du produit', placeholder: 'Ex. NS300',
 *     onChange: (etat) => …,               etat = { ref, produit (null en repli), couleur (label), hex, horsApi }
 *   })
 *   a.etat()  a.focus()  a.input
 *
 * BAT Studio a son propre menu (catalogue + photos) mais suit ce standard à l'identique : après l'import d'une référence,
 * le menu Couleur s'ouvre sous son champ. Charte Montagne : jetons par variable, cibles de 44 px, jamais de mode sombre.
 */
(() => {
  if (window.oldaArticle) return;

  const CSS = `
  .oa-couleur { position: relative; min-width: 0; }
  .oa-declencheur { display: flex; align-items: center; gap: var(--pas-2); width: 100%; min-height: var(--cible); text-align: left; cursor: pointer; }
  .oa-declencheur:disabled { cursor: default; opacity: .6; }
  .oa-declencheur .oa-nom { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .oa-declencheur .oa-chevron { flex: none; width: 10px; height: 10px; border-right: 2px solid var(--muted); border-bottom: 2px solid var(--muted); transform: translateY(-3px) rotate(45deg); transition: transform .15s var(--ease); }
  .oa-declencheur[aria-expanded="true"] .oa-chevron { transform: translateY(2px) rotate(-135deg); }
  .oa-point { flex: none; width: 20px; height: 20px; border-radius: 50%; border: 1px solid var(--line-strong); background: var(--surface-doux); }
  .oa-point.oa-sans { background: repeating-linear-gradient(45deg, var(--surface-doux) 0 3px, var(--line) 3px 5px); }
  .oa-menu { position: absolute; z-index: 30; top: 100%; left: 0; right: 0; margin-top: var(--pas-1); display: flex; flex-direction: column; max-height: min(360px, 50dvh); }
  .oa-menu[hidden] { display: none; }
  .oa-menu .olda-champ { margin-bottom: var(--pas-1); }
  .oa-liste { overflow-y: auto; overscroll-behavior: contain; }
  .oa-menu button.oa-ligne[aria-selected="true"] { background: var(--duck-voile); font-weight: var(--graisse-forte); }
  .oa-menu button.oa-ligne:focus-visible { outline: none; box-shadow: var(--ring); }
  .oa-vide { margin: 0; padding: var(--pas-2) 12px; font-size: var(--fs-note); color: var(--muted); }
  .oa-champ { position: relative; display: flex; flex-direction: column; gap: var(--pas-2); min-width: 0; }
  .oa-etat { margin: 0; font-size: var(--fs-note); color: var(--muted); overflow-wrap: anywhere; }
  .oa-etat.oa-err { color: var(--danger); }
  .oa-etat.oa-ok { color: var(--ok); }
  `;
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const style = () => { if (!document.getElementById('oa-style')) { const s = el('style'); s.id = 'oa-style'; s.textContent = CSS; document.head.append(s); } };
  // Deux noms sont le même à la casse, aux accents et à la ponctuation près.
  const cle = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const cleDe = (c) => c.slug || c.label;
  let nb = 0;

  // ------------------------------------------------------------------ le menu des coloris
  function couleur(hote, { couleurs = [], valeur = '', aDefinir = false, vide = 'Choisir la couleur', onChoix } = {}) {
    style();
    const id = 'oa-' + (++nb);
    const racine = el('div', 'oa-couleur');
    const t = el('button', 'olda-champ oa-declencheur');
    t.type = 'button'; t.setAttribute('aria-haspopup', 'listbox'); t.setAttribute('aria-expanded', 'false'); t.setAttribute('aria-controls', id);
    const point = el('span', 'oa-point'), nom = el('span', 'oa-nom'), chev = el('span', 'oa-chevron');
    chev.setAttribute('aria-hidden', 'true'); point.setAttribute('aria-hidden', 'true');
    t.append(point, nom, chev);
    const menu = el('div', 'm-menu oa-menu'); menu.id = id; menu.hidden = true;
    const q = el('input', 'olda-champ'); q.type = 'search'; q.placeholder = 'Rechercher un coloris…'; q.autocomplete = 'off'; q.setAttribute('aria-label', 'Rechercher un coloris');
    const liste = el('div', 'oa-liste'); liste.setAttribute('role', 'listbox'); liste.setAttribute('aria-label', 'Couleur');
    const rien = el('p', 'oa-vide', 'Aucun coloris ne correspond.'); rien.hidden = true;
    menu.append(q, liste, rien);
    racine.append(t, menu);
    hote.append(racine);

    let cs = [], courant = null;
    const trouver = (v) => (v ? cs.find((c) => cleDe(c) === v) || cs.find((c) => cle(c.label) === cle(v)) || null : null);
    const peindre = () => {
      point.classList.toggle('oa-sans', !courant);
      point.style.background = courant?.hex || '';
      nom.textContent = courant?.label || (cs.length ? (aDefinir ? 'À définir' : vide) : '—');
      t.disabled = !cs.length;
    };
    const lignes = () => [...liste.querySelectorAll('.oa-ligne:not([hidden])')];
    const remplir = () => {
      const rangs = (aDefinir ? [null, ...cs] : cs).map((c) => {
        const b = el('button', 'oa-ligne'); b.type = 'button'; b.setAttribute('role', 'option');
        const on = c ? c === courant : !courant;
        b.setAttribute('aria-selected', String(on));
        const p = el('span', 'oa-point' + (c ? '' : ' oa-sans')); p.setAttribute('aria-hidden', 'true');
        if (c?.hex) p.style.background = c.hex;
        b.append(p, el('span', 'oa-nom', c ? c.label : 'À définir'));
        b.dataset.cherche = c ? cle(c.label) : '';
        b.onclick = () => choisir(c);
        return b;
      });
      liste.replaceChildren(...rangs);
    };
    const filtrer = () => {
      const k = cle(q.value);
      let un = false;
      for (const b of liste.children) { const ok = !k || b.dataset.cherche.includes(k); b.hidden = !ok; un ||= ok; }
      rien.hidden = un;
    };
    const dehors = (e) => { if (!racine.contains(e.target)) fermer(); };
    function ouvrir() {
      if (!cs.length || !menu.hidden) return;
      remplir(); q.value = ''; q.hidden = cs.length <= 12; filtrer();
      menu.hidden = false; t.setAttribute('aria-expanded', 'true');
      document.addEventListener('pointerdown', dehors, true);
      requestAnimationFrame(() => {
        menu.scrollIntoView({ block: 'nearest' });
        const on = liste.querySelector('[aria-selected="true"]');
        on?.scrollIntoView({ block: 'nearest' });
        (q.hidden ? on || lignes()[0] : q)?.focus();
      });
    }
    function fermer() {
      if (menu.hidden) return;
      menu.hidden = true; t.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', dehors, true);
    }
    function choisir(c) {
      courant = c; peindre(); fermer(); t.focus();
      onChoix?.(c);
    }
    t.onclick = () => (menu.hidden ? ouvrir() : fermer());
    q.addEventListener('input', filtrer);
    racine.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.hidden) { e.preventDefault(); e.stopPropagation(); fermer(); t.focus(); return; }
      if (e.key === 'ArrowDown' && document.activeElement === t && menu.hidden) { e.preventDefault(); ouvrir(); return; }
      if (menu.hidden || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      const ls = lignes(), i = ls.indexOf(document.activeElement);
      e.preventDefault();
      if (e.key === 'ArrowUp' && i <= 0) { (q.hidden ? ls[0] : q).focus(); return; }
      ls[i < 0 ? 0 : Math.max(0, Math.min(ls.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
    });
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); lignes()[0]?.click(); } });

    function poser(couleurs2, valeur2) {
      fermer();
      cs = Array.isArray(couleurs2) ? couleurs2.filter((c) => c?.label) : [];
      courant = trouver(valeur2);
      peindre();
    }
    poser(couleurs, valeur);
    return { element: racine, declencheur: t, ouvrir, fermer, poser, valeur: () => courant };
  }

  // ------------------------------------------------------------- le champ référence → couleur
  function champ(hote, { chercher, label = 'Référence du produit', placeholder = 'Ex. NS300', onChange } = {}) {
    style();
    const id = 'oa-' + (++nb);
    const racine = el('div', 'oa-champ');
    const l = el('label', 'olda-libelle', label); l.htmlFor = id;
    const input = el('input', 'olda-champ'); input.id = id; input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false; input.placeholder = placeholder;
    const etat = el('p', 'oa-etat'); etat.hidden = true; etat.setAttribute('aria-live', 'polite');
    const zone = el('div');
    racine.append(l, input, etat, zone);
    hote.append(racine);

    const E = { ref: '', produit: null, couleur: '', hex: '', horsApi: false };
    let n = 0, cherchee = '';
    const dire = (t, k) => { etat.hidden = !t; etat.textContent = t || ''; etat.className = 'oa-etat' + (k ? ' oa-' + k : ''); };
    const signaler = () => onChange?.({ ...E });
    const nomDe = (p) => p.designation || p.name || '';

    async function trouver() {
      const r = input.value.replace(/\s+/g, ' ').trim();
      if (r === cherchee) return;
      cherchee = r;
      const k = ++n;
      Object.assign(E, { ref: r, produit: null, couleur: '', hex: '', horsApi: false });
      zone.replaceChildren();
      if (!r) { dire(''); signaler(); return; }
      if (!chercher) return;
      dire('Je cherche la référence…');
      try {
        const p = await chercher(r);
        if (k !== n) return;
        E.produit = p; E.ref = p.ref || r; input.value = E.ref; cherchee = E.ref;
        const cs = p.colors || [];
        dire([E.ref, nomDe(p)].filter(Boolean).join(' · ') + (cs.length ? '' : ' · aucun coloris donné'), 'ok');
        // LA COULEUR, JUSTE EN DESSOUS, OUVERTE D'OFFICE : c'est la question suivante.
        const m = couleur(zone, { couleurs: cs, onChoix: (c) => { E.couleur = c?.label || ''; E.hex = c?.hex || ''; signaler(); } });
        if (cs.length === 1) { E.couleur = cs[0].label; E.hex = cs[0].hex || ''; m.poser(cs, cs[0].label); }
        signaler();
        if (cs.length > 1) m.ouvrir();
      } catch (e) {
        if (k !== n) return;
        // LE REPLI : la référence reste, telle que tapée ; la couleur s'écrit à la main.
        E.horsApi = true;
        dire(`${e?.message || 'Référence inconnue de TopTex'} — gardée telle quelle : écris la couleur.`, 'err');
        const lc = el('label', 'olda-libelle', 'Couleur'), ic = el('input', 'olda-champ');
        lc.htmlFor = ic.id = 'oa-' + (++nb); ic.type = 'text'; ic.autocomplete = 'off'; ic.placeholder = 'Ex. Noir';
        ic.addEventListener('input', () => { E.couleur = ic.value.replace(/\s+/g, ' ').trim(); signaler(); });
        zone.append(lc, ic);
        signaler();
        ic.focus();
      }
    }
    input.addEventListener('change', trouver);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); trouver(); } });
    return { element: racine, input, etat: () => ({ ...E }), focus: () => input.focus() };
  }

  window.oldaArticle = { couleur, champ };
})();
