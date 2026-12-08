/* Les messages OLDA : le même toast et la même fenêtre de confirmation dans toutes les applis
 * (Dashboard, planning, BAT Studio, Stock textile). Une ligne suffit pour les poser :
 *
 *   <script src="https://olda.myolda.com/messages.js"></script>
 *
 * Source unique : ce fichier, dans le dépôt du Dashboard (comme bulle.js et barre.js).
 * Tout vit dans un Shadow DOM : les styles de l'appli n'y entrent pas, rien n'en sort.
 *
 *   oldaMessages.toast(texte, { action: { label, onClick }, erreur, ms, onFermer })   → { fermer() }
 *       ms : 3 s par défaut, 6 s avec une action ou une erreur, 0 = reste jusqu'à la croix (onFermer).
 *   oldaMessages.confirmer({ titre, texte, ok, annuler, danger })          → Promise<boolean>
 *   oldaMessages.choisir({ titre, texte, choix: [{ label, valeur, principal }], annuler })  → valeur | null
 *   oldaMessages.ouverte()  → true quand une fenêtre commune est à l'écran
 *   oldaMessages.demander({ titre, texte, champs: [{ nom, label, type, options, valeur }], ok })
 *       type : 'texte' | 'nombre' | 'choix' (options = liste)              → Promise<{…} | null>
 *            | 'client' (07/12/2026) : la recherche commune (recherche.js) — derniers clients au focus, suggestions en
 *              tapant ; un client choisi remplit les champs encore vides de la fenêtre nommés email, telephone, adresse,
 *              siret, societe ou code, et la réponse porte clientId (sa fiche dans la base commune, sinon null).
 *            | 'zone' (08/12/2026) : un texte sur plusieurs lignes (le message d'un e-mail) ; lignes = sa hauteur (8).
 *            | 'telephone' (07/12/2026) : OBLIGATOIRE, « 0 » accepté (le client n'en a pas donné). Rendu au format
 *              0690123456 ; « Ouvrir WhatsApp » sous le champ ouvre la discussion. Déjà connu du client (base commune) :
 *              pré-rempli. Avec un champ « client », le numéro va dans la fiche du client à la validation.
 *
 *       image (07/12/2026, sur un champ texte, ex. { nom: 'projet', label: 'Projet', image: fichier }) : tant que le champ est
 *         vide, l'IA de BAT Studio le remplit d'après ce logo (oldaNommer) ; on le garde ou on le corrige.
 *       si (08/12/2026, sur n'importe quel champ, ex. { nom: 'client', …, si: { nom: 'cat', valeurs: ['ONE SHOT', 'PRO'] } }) :
 *         le champ ne paraît que tant que le champ 'choix' nommé vaut l'une de ces valeurs ; caché, il n'est ni vérifié
 *         (un téléphone caché n'est pas obligatoire) ni rendu dans la réponse.
 *
 *   oldaNommer(image) (07/12/2026) → Promise<'Voiture bleue' | null> : le nom d'un projet d'après son logo. `image` : File,
 *     Blob, data URI, adresse, <img> ou <canvas>. Workers AI gratuit, par BAT Studio (/api/ia/nommer, même compteur du jour
 *     que ses autres appels IA) : marque reconnue, sinon texte lu, sinon ce qu'on voit et sa couleur. null : pas de nom
 *     (quota du jour, réseau, image illisible) — l'appli fait comme avant.
 *
 *   oldaTelephone (07/12/2026, même règle que olda-base/src/telephone.js — les garder pareilles) :
 *     normaliser(v) → '0690123456' | '+17215551234' (étranger) | '0' (pas de numéro) | '' (illisible)
 *     whatsapp(v, texte?) → 'https://wa.me/590690123456…' ou '' (0, absent, illisible)
 *     message(v) → '' si le numéro va, sinon ce qu'il faut dire (« Le téléphone, ou 0 s'il n'en donne pas. »)
 *     enregistrer({ client, clientId, telephone }) → Promise : le numéro dans la fiche du client (base commune)
 *     connu(nom, clientId?) → Promise<'0690123456' | ''> : le numéro déjà dans la fiche de ce client (pré-remplir)
 *
 * Les toasts paraissent EN HAUT, au centre, dans toutes les applis (22/11/2026, Charlie : en bas
 * ils gênaient). Réglages par l'appli (variables CSS sur :root) : --olda-message-haut (écart au
 * bord haut), --olda-message-x (son centre). Toujours clair (pas de mode nuit).
 */
(() => {
  if (window.oldaMessages) return;

  const CSS = `
  :host{ all:initial; }
  *{ box-sizing:border-box; margin:0; padding:0; -webkit-font-smoothing:antialiased; }
  .racine{
    --encre:#202930; --encre-2:#5b6b78; --filet:#d6dde3; --surface:#fff; --survol:#f1f4f6;
    --ardoise:#4A6274; --ardoise-survol:#42596A; --focus:rgba(107,129,145,.45); --rouge:#d93025;
    --ressort:cubic-bezier(.34,1.56,.64,1);
    font-family:'Inter','Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;
    font-variant-numeric:tabular-nums; color:var(--encre);
  }
  button,input,select,textarea{ font:inherit; color:inherit; }
  button{ cursor:pointer; -webkit-tap-highlight-color:transparent; }

  /* ---------- Le toast : la pilule d'encre du Dashboard ---------- */
  .pile{ position:fixed; z-index:2147483000; left:var(--olda-message-x,50%); transform:translateX(-50%);
    top:calc(var(--olda-message-haut,12px) + env(safe-area-inset-top,0px));
    display:flex; flex-direction:column; align-items:center; gap:8px; width:max-content; max-width:calc(100vw - 32px); pointer-events:none; }
  .toast{ display:flex; align-items:center; gap:4px; max-width:100%; min-height:48px; padding:4px 4px 4px 18px;
    border-radius:var(--radius-ligne, 14px); background:#202930; color:#fff; font-size:var(--fs-note, 14px); font-weight:var(--graisse-texte, 400); line-height:1.35;
    box-shadow:0 12px 30px rgba(32,41,48,.3); pointer-events:auto;
    opacity:0; transform:translateY(-16px); transition:opacity .25s, transform .35s var(--ressort); }
  .toast.on{ opacity:1; transform:none; }
  .toast .txt{ padding:10px 14px 10px 0; }
  .toast.seul .txt{ padding-right:14px; }
  .toast.erreur::before{ content:""; flex:none; width:8px; height:8px; margin:0 10px 0 -4px; border-radius:50%; background:#f28b82; }
  .toast .act{ flex:none; min-height:40px; padding:0 14px; border:0; border-radius:var(--radius-champ, 12px); background:none; color:#9fd0ff; font-weight:700; white-space:nowrap; }
  .toast .x{ flex:none; width:40px; height:40px; border:0; border-radius:50%; background:none; color:#fff; display:grid; place-items:center; opacity:.75; }
  .toast :is(.act,.x):hover{ background:rgba(255,255,255,.1); opacity:1; }
  .toast :is(.act,.x):focus-visible{ outline:3px solid rgba(159,208,255,.6); outline-offset:-2px; }
  .x svg,.fermer svg{ width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; }

  /* ---------- La fenêtre : la feuille du Dashboard ---------- */
  dialog{ border:0; padding:0; margin:auto; background:var(--surface); color:var(--encre);
    width:min(440px, calc(100% - 32px)); max-height:calc(100dvh - 32px);
    border-radius:var(--radius-feuille, 24px); box-shadow:0 24px 60px rgba(32,41,48,.28); overflow:hidden; }
  dialog[open]{ display:flex; flex-direction:column; animation:entre .35s var(--ressort); }
  dialog::backdrop{ background:rgba(32,41,48,.36); }
  @keyframes entre{ from{ opacity:0; transform:translateY(24px) scale(.98); } }
  @media (max-width:560px){
    dialog{ width:100%; max-width:100%; margin:auto 0 0; border-radius:var(--radius-feuille, 24px) var(--radius-feuille, 24px) 0 0; max-height:92dvh; }
    @keyframes entre{ from{ transform:translateY(100%); } }
  }
  form{ display:flex; flex-direction:column; min-height:0; }
  .tete{ display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 8px 4px 20px; }
  .tete h2{ font-size:var(--fs-texte, 16px); font-weight:700; line-height:1.3; }
  .fermer{ flex:none; width:44px; height:44px; border:0; border-radius:50%; background:none; color:var(--encre-2); display:grid; place-items:center; }
  .fermer:hover{ background:var(--survol); }
  .corps{ overflow-y:auto; overscroll-behavior:contain; padding:4px 20px 20px; display:grid; gap:16px; }
  .corps p{ font-size:var(--fs-texte, 16px); line-height:1.5; color:var(--encre-2); white-space:pre-line; }
  .champ{ display:grid; gap:6px; }
  .champ span{ font-size:var(--fs-note, 14px); font-weight:600; color:#7d8b96; }   /* l'intitulé de BAT Studio */
  .champ :is(input,select,textarea){ width:100%; height:44px; padding:0 12px; font-size:var(--fs-texte, 16px); border-radius:var(--radius-champ, 12px);
    border:1px solid var(--filet); background:var(--surface); transition:border-color .2s, box-shadow .2s; }
  .champ textarea{ height:auto; padding:10px 12px; line-height:1.5; resize:vertical; }
  .champ :is(input,select,textarea):focus{ outline:none; border-color:#6B8191; box-shadow:0 0 0 3px rgba(107,129,145,.22); }
  .champ .erreur{ font-size:var(--fs-note, 14px); font-weight:400; color:var(--rouge); }
  .champ span .ia{ font-style:normal; font-weight:400; color:var(--encre-2); }
  .tel-suite{ display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:44px; }
  .tel-suite small{ font-size:var(--fs-note, 14px); font-weight:400; color:var(--encre-2); }
  .wa{ flex:none; display:inline-flex; align-items:center; gap:8px; min-height:44px; padding:0 14px; border-radius:var(--pilule, 999px);
    border:1px solid var(--filet); color:var(--ardoise); font-size:var(--fs-note, 14px); font-weight:600; text-decoration:none; }
  .wa:hover{ background:var(--survol); }
  .wa:focus-visible{ outline:3px solid var(--focus); outline-offset:2px; }
  .wa[aria-disabled="true"]{ opacity:.45; pointer-events:none; }
  .wa svg{ width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
  .pied{ display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px; padding:12px 20px calc(12px + env(safe-area-inset-bottom,0px)); border-top:1px solid var(--filet); }
  .btn{ min-height:44px; padding:0 18px; border-radius:var(--pilule, 999px); border:1px solid transparent;
    display:inline-flex; align-items:center; justify-content:center; font-size:var(--fs-texte, 16px); font-weight:600; white-space:nowrap;
    transition:background-color .2s, transform .2s var(--ressort); }
  .btn:active{ transform:scale(.96); }
  .btn:focus-visible,.fermer:focus-visible{ outline:3px solid var(--focus); outline-offset:2px; }
  .btn.principal{ background:var(--ardoise); color:#fff; }
  .btn.principal:hover{ background:var(--ardoise-survol); }
  .btn.principal.danger{ background:var(--rouge); }
  .btn.principal.danger:hover{ filter:brightness(1.08); }
  .btn.second{ background:transparent; color:var(--ardoise); border-color:var(--filet); }
  .btn.second:hover{ background:var(--survol); }
  @media (prefers-reduced-motion:reduce){ .toast,dialog[open]{ transition:none; animation:none; } }
  `;
  const CROIX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';

  let racine = null, pile = null;
  // La recherche commune, chargée à côté de ce fichier la première fois qu'une fenêtre demande un client.
  const ICI = document.currentScript?.src || 'https://olda-dashboard.dockbear.workers.dev/messages.js';
  let trouver = null;
  const chargerTrouver = () => (window.oldaTrouver ? Promise.resolve(window.oldaTrouver) : (trouver ||= new Promise(ok => {
    const s = document.createElement('script');
    s.src = new URL('recherche.js', ICI).href;
    s.onload = () => ok(window.oldaTrouver || null); s.onerror = () => { trouver = null; ok(null); };
    document.head.appendChild(s);
  })));
  function monter(){
    if (racine) return;
    const hote = document.createElement('olda-messages');
    const sh = hote.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style><div class="racine"><div class="pile" role="status" aria-live="polite"></div></div>`;
    racine = sh.querySelector('.racine'); pile = sh.querySelector('.pile');
    (document.body || document.documentElement).appendChild(hote);
  }
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };

  // ---------- Le téléphone du client (07/12/2026) ----------
  // Charlie : « téléphone obligatoire sur tout nouvel enregistrement, mais 0 accepté ; format 0612345678 (Saint-Martin) ;
  // un bouton WhatsApp qui ouvre directement la discussion ; le numéro sauvegardé ou mis à jour dans la base client ».
  const DOM = { '0590': '590', '0690': '590', '0691': '590', '0594': '594', '0694': '594', '0596': '596', '0696': '596', '0697': '596',
    '0262': '262', '0263': '262', '0692': '262', '0693': '262', '0269': '262', '0639': '262', '0508': '508' };
  const INDICATIFS = ['590', '594', '596', '262', '508', '33'];
  function normaliser(v){
    const brut = String(v ?? '').trim();
    if (!brut) return '';
    let n = brut.replace(/[^\d+]/g, '');
    if (/^\+?0+$/.test(n)) return '0';
    if (n.startsWith('00')) n = '+' + n.slice(2);
    const ch = n.replace(/\D/g, '');
    if (n.startsWith('+')) {
      for (const ind of INDICATIFS) {
        if (!ch.startsWith(ind)) continue;
        const reste = ch.slice(ind.length).replace(/^0/, '');
        if (reste.length === 9) return '0' + reste;
      }
      return ch.length >= 8 && ch.length <= 15 ? '+' + ch : '';
    }
    if (/^0\d{9}$/.test(ch)) return ch;
    if (/^[1-9]\d{8}$/.test(ch)) return '0' + ch;
    if (/^(590|594|596|262|508)\d{9}$/.test(ch)) return '0' + ch.slice(3);
    if (/^33\d{9}$/.test(ch)) return '0' + ch.slice(2);
    return '';
  }
  const utile = v => { const n = normaliser(v); return n && n !== '0' ? n : ''; };
  function whatsapp(v, texte = ''){
    const n = utile(v);
    if (!n) return '';
    return 'https://wa.me/' + (n.startsWith('+') ? n.slice(1) : (DOM[n.slice(0, 4)] || '33') + n.slice(1)) + (texte ? '?text=' + encodeURIComponent(texte) : '');
  }
  const message = v => !String(v ?? '').trim() ? 'Le téléphone du client, ou 0 s’il n’en donne pas.'
    : normaliser(v) ? '' : 'Numéro illisible : 10 chiffres, par exemple 0690 12 34 56 (ou +1 721… pour l’étranger).';
  async function enregistrerTel({ client = '', clientId = null, telephone = '' } = {}){
    if (!utile(telephone) || (!String(client).trim() && !clientId)) return null;
    const T = await chargerTrouver();
    if (!T?.contact) throw new Error('La base client ne répond pas.');
    return T.contact({ client, clientId, telephone: utile(telephone) });
  }
  const connu = (nom, clientId) => chargerTrouver().then(T => T?.telephoneDe?.(nom, clientId) || '').catch(() => '');
  window.oldaTelephone = { normaliser, whatsapp, message, enregistrer: enregistrerTel, connu };

  // LE NOM D'UN PROJET D'APRÈS SON LOGO (07/12/2026, Charlie : « un logo de voiture bleue, tu l'enregistres sous le nom
  // projet voiture bleue ») : l'image en JPEG 512 px sur fond blanc, envoyée à BAT Studio comme la recherche commune
  // (recherche.js) — sur myolda.com, chaque appli relaie /olda-bat/… à BAT Studio.
  const API_BAT = (() => {
    const h = location.hostname, local = h === 'localhost' || h === '127.0.0.1';
    if (h === 'bat.myolda.com' || local) return location.origin;
    return /\.myolda\.com$/.test(h) ? location.origin + '/olda-bat' : 'https://bat.myolda.com';
  })();
  async function enImage(source){
    if (source instanceof HTMLCanvasElement || source instanceof HTMLImageElement) return source;
    const url = source instanceof Blob ? URL.createObjectURL(source) : String(source || '');
    if (!url) return null;
    try {
      const img = new Image(); img.decoding = 'async'; img.crossOrigin = 'anonymous'; img.src = url;
      await img.decode();
      return img;
    } finally { if (source instanceof Blob) setTimeout(() => URL.revokeObjectURL(url), 0); }
  }
  async function nommer(source){
    try {
      const img = await enImage(source);
      const w = img?.naturalWidth || img?.width || 0, h = img?.naturalHeight || img?.height || 0;
      if (!w || !h) return null;
      const e = Math.min(1, 512 / Math.max(w, h));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * e)); cv.height = Math.max(1, Math.round(h * e));
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const r = await fetch(API_BAT + '/api/ia/nommer', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: cv.toDataURL('image/jpeg', 0.85) }) });
      const d = r.ok ? await r.json() : null;
      return d?.nom || null;
    } catch { return null; }
  }
  window.oldaNommer = nommer;

  // Trois messages au plus à l'écran : le plus ancien laisse sa place.
  function toast(texte, { action = null, erreur = false, ms, onFermer = null } = {}){
    monter();
    const t = el('div', 'toast' + (erreur ? ' erreur' : ''));
    t.setAttribute('role', erreur ? 'alert' : 'status');
    t.append(el('span', 'txt', texte));
    let minuterie = null;
    const fermer = () => { clearTimeout(minuterie); t.classList.remove('on'); setTimeout(() => t.remove(), 300); };
    if (action) {
      const b = el('button', 'act', action.label); b.type = 'button';
      b.onclick = () => { fermer(); action.onClick?.(); };
      t.append(b);
    }
    const duree = ms ?? (action ? 6000 : erreur ? 6000 : 3000);
    if (duree === 0) {
      const x = el('button', 'x'); x.type = 'button'; x.innerHTML = CROIX; x.setAttribute('aria-label', 'Fermer');
      x.onclick = () => { fermer(); onFermer?.(); }; t.append(x);
    }
    if (!action && duree !== 0) t.classList.add('seul');
    while (pile.children.length >= 3) pile.firstElementChild.remove();
    pile.append(t);
    requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('on')));
    if (duree > 0) minuterie = setTimeout(fermer, duree);
    return { fermer };
  }

  // Une fenêtre : titre, texte, champs éventuels, « Annuler » + le bouton principal.
  function fenetre({ titre = '', texte = '', champs = [], ok = 'Confirmer', annuler = 'Annuler', danger = false, choix = null }){
    monter();
    return new Promise(resoudre => {
      const d = el('dialog'); d.setAttribute('aria-label', titre || texte);
      const f = el('form'); f.method = 'dialog'; f.noValidate = true;
      const tete = el('header', 'tete'); tete.append(el('h2', '', titre));
      const x = el('button', 'fermer'); x.type = 'button'; x.innerHTML = CROIX; x.setAttribute('aria-label', 'Fermer');
      tete.append(x);
      const corps = el('div', 'corps');
      if (texte) corps.append(el('p', '', texte));
      const entrees = champs.map(c => {
        const l = el('label', 'champ'); l.append(el('span', '', c.label || ''));
        let i;
        if (c.type === 'choix') {
          i = el('select');
          for (const o of c.options || []) { const opt = el('option', '', String(o)); opt.value = String(o); i.append(opt); }
          if (c.valeur != null) i.value = String(c.valeur);
        } else if (c.type === 'zone') {
          i = el('textarea'); i.rows = c.lignes || 8;
          if (c.valeur != null) i.value = String(c.valeur);
          if (c.placeholder) i.placeholder = c.placeholder;
        } else {
          i = el('input'); i.autocomplete = 'off'; i.spellcheck = false;
          if (c.type === 'telephone') { i.type = 'tel'; i.inputMode = 'tel'; i.autocomplete = 'tel'; i.placeholder = '0690 12 34 56 — ou 0 s’il n’en donne pas'; }
          if (c.type === 'nombre') { i.inputMode = 'numeric'; i.pattern = '[0-9]*'; i.oninput = () => { i.value = i.value.replace(/\D/g, '').slice(0, 6); }; }
          if (c.valeur != null) i.value = String(c.valeur);
          if (c.placeholder) i.placeholder = c.placeholder;
        }
        i.name = c.nom; l.append(i); corps.append(l);
        if (c.type === 'telephone') telephone(l, i);
        if (c.image && !i.value.trim() && i.tagName === 'INPUT') nomDuLogo(l, i, c.image);
        return [c, i];
      });
      // Les champs « si » : visibles selon un choix de la même fenêtre (cachés : ni vérifiés, ni rendus).
      const parNom = Object.fromEntries(entrees.map(([c, i]) => [c.nom, i]));
      const visible = c => !c.si || (c.si.valeurs || []).map(String).includes(parNom[c.si.nom]?.value);
      const majSi = () => { for (const [c, i] of entrees) if (c.si) i.closest('label').style.display = visible(c) ? '' : 'none'; };
      for (const [c, i] of entrees) if (c.type === 'choix') i.addEventListener('change', majSi);
      majSi();
      // Le téléphone pré-rempli de la fiche du client, quand on le connaît (au nom tapé, ou choisi dans la recherche).
      const champClient = entrees.find(([c]) => c.nom === 'client')?.[1];
      const champTel = entrees.find(([c]) => c.type === 'telephone')?.[1];
      if (champClient && champTel) {
        const preremplir = () => connu(champClient.value, champClient.dataset.clientId).then(t => {
          if (t && !champTel.value.trim()) { champTel.value = t; champTel.dispatchEvent(new Event('input', { bubbles: true })); }
        });
        champClient.addEventListener('change', preremplir);
        if (champClient.value.trim()) preremplir();
      }
      // Le champ « client » : la recherche commune, qui remplit ce qui reste vide dans la fenêtre.
      for (const [c, i] of entrees) {
        if (c.type !== 'client') continue;
        i.dataset.oldaClient = '';   // l'appli sait que la recherche commune s'en charge (pas de liste à elle en plus)
        const remplir = Object.fromEntries(entrees.filter(([x]) => ['email', 'telephone', 'adresse', 'siret', 'societe', 'code'].includes(x.nom)).map(([x, j]) => [x.nom, j]));
        chargerTrouver().then(T => T?.lier(i, { remplir, enLigne: true }));
      }
      const pied = el('footer', 'pied');
      const non = el('button', 'btn second', annuler); non.type = 'button';
      const oui = el('button', 'btn principal' + (danger ? ' danger' : ''), ok); oui.type = 'submit';
      // Plusieurs réponses (choisir) : chacune son bouton, la principale en ardoise.
      const boutons = (choix || []).map(c => { const b = el('button', 'btn ' + (c.principal ? 'principal' : 'second'), c.label); b.type = 'button'; b.onclick = () => finir(c.valeur); return b; });
      pied.append(non, ...(choix ? boutons : [oui]));
      f.append(tete, corps, pied); d.append(f);
      racine.append(d);
      let rendu = false;
      const finir = v => { if (rendu) return; rendu = true; d.close(); d.remove(); resoudre(v); };
      const rien = champs.length || choix ? null : false;
      x.onclick = non.onclick = () => finir(rien);
      d.addEventListener('cancel', e => { e.preventDefault(); finir(rien); });
      d.addEventListener('click', e => { if (e.target === d) finir(rien); });
      f.onsubmit = e => {
        e.preventDefault();
        if (!champs.length) return finir(true);
        const v = {};
        for (const [c, i] of entrees) {
          if (!visible(c)) continue;
          const brut = i.value.trim();
          if (c.type === 'telephone') {
            // Obligatoire sur tout enregistrement (requis n'y change rien) ; « 0 » passe.
            const dire = message(brut);
            if (dire) { i.__erreur(dire); i.focus(); return; }
            v[c.nom] = normaliser(brut);
            continue;
          }
          if (c.requis !== false && !brut) { i.focus(); return; }
          v[c.nom] = c.type === 'nombre' ? Number(brut) : brut;
          if (c.type === 'client') v.clientId = i.dataset.clientId || null;
        }
        // Le numéro va dans la fiche du client (base commune), sans retenir la fenêtre.
        const tel = entrees.find(([c]) => c.type === 'telephone');
        if (tel && v.client) enregistrerTel({ client: v.client, clientId: v.clientId || null, telephone: v[tel[0].nom] })
          .catch(() => toast('Le numéro n’a pas pu aller dans la base client : il reste avec cet enregistrement.', { erreur: true }));
        finir(v);
      };
      d.showModal();
      // Détruire demande un geste visé : le focus va sur « Annuler ». Un champ, lui, prend le focus.
      (entrees.find(([c]) => visible(c))?.[1] || (choix ? boutons.find(b => b.classList.contains('principal')) || boutons[0] : danger ? non : oui)).focus();
    });
  }

  // Le champ nommé d'après le logo : « Je lis le logo… », puis le nom, tant que personne n'a rien tapé.
  function nomDuLogo(label, i, image){
    const attente = i.placeholder;
    i.placeholder = 'Je lis le logo…';
    nommer(image).then(nom => {
      if (i.placeholder === 'Je lis le logo…') i.placeholder = attente;
      if (!nom || i.value.trim() || !i.isConnected) return;
      i.value = nom;
      i.dispatchEvent(new Event('input', { bubbles: true }));
      label.firstElementChild?.append(' ', el('i', 'ia', 'd’après le logo'));
    });
  }

  // Le champ téléphone : remis au format en sortant du champ, l'erreur dite dessous, « Ouvrir WhatsApp » à côté.
  const ICONE_WA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/></svg>';
  function telephone(label, i){
    const suite = el('div', 'tel-suite');
    const aide = el('small', '', '');
    const wa = el('a', 'wa'); wa.target = '_blank'; wa.rel = 'noopener'; wa.innerHTML = ICONE_WA; wa.append('Ouvrir WhatsApp');
    const erreur = el('span', 'erreur'); erreur.hidden = true; erreur.setAttribute('role', 'alert');
    suite.append(aide, wa); label.append(erreur, suite);
    const maj = () => {
      const lien = whatsapp(i.value);
      if (lien) { wa.href = lien; wa.removeAttribute('aria-disabled'); wa.tabIndex = 0; } else { wa.removeAttribute('href'); wa.setAttribute('aria-disabled', 'true'); wa.tabIndex = -1; }
      aide.textContent = normaliser(i.value) === '0' ? 'Pas de numéro : WhatsApp ne s’ouvrira pas.' : '';
    };
    i.__erreur = t => { erreur.textContent = t; erreur.hidden = false; };
    i.addEventListener('input', () => { erreur.hidden = true; maj(); });
    i.addEventListener('blur', () => { const n = normaliser(i.value); if (n && n !== i.value) { i.value = n; maj(); } });
    maj();
  }

  window.oldaMessages = {
    toast,
    // Une fenêtre commune est ouverte : l'appli laisse passer Échap et Tab (ses propres modales dessous).
    ouverte: () => !!racine?.querySelector('dialog[open]'),
    confirmer: o => fenetre(o),
    demander: o => fenetre({ ok: 'Valider', ...o }),
    // Plusieurs réponses : choix = [{ label, valeur, principal }] → la valeur, ou null (Plus tard, Échap).
    choisir: o => fenetre({ annuler: 'Plus tard', ...o, choix: o.choix || [] })
  };
})();
