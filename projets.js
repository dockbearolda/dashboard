/* MES PROJETS CLIENTS (07/12/2026, Charlie : « un même accès rapide et direct à mes projets clients, dans BAT Studio,
 * Devis textile, Trotec Maker et toutes celles où c'est possible, sans jamais perdre mon travail en cours »).
 *
 * Un bouton « Mes projets » sur la barre OLDA (juste après le fil d'Ariane, jamais en haut à droite : c'est la place
 * des Réglages), qui ouvre un tiroir à gauche : recherche (client, projet), « À moi » / « Tous », tri par date ou par
 * client, l'état de chaque projet (brouillon, envoyé, validé…). ⌘/Ctrl + O l'ouvre aussi, d'où que l'on soit.
 * Source unique : ce fichier, dans le dépôt du Dashboard (comme messages.js et barre.js). Shadow DOM : rien n'entre,
 * rien ne sort ; les jetons de olda.css (variables CSS) traversent, la charte Montagne est donc la même.
 *
 *   <script src="https://olda-dashboard.dockbear.workers.dev/projets.js" defer></script>
 *
 *   oldaProjets.poser({
 *     lister:    async () => [{ id, client, projet, maj, par, statut: { mot, ton }, detail }],
 *                  maj : date (ms ou ISO) ; par : le poste qui l'a fait (loic, charlie…) ; ton : '' | 'attente' | 'ok' | 'danger'
 *     ouvrir:    async (id) => …          rouvre le projet, ENTIER (l'appli restaure tout)
 *     courant:   () => id | null          le projet à l'écran (marqué « ouvert » dans la liste)
 *     brouillon: () => null | { titre }   un travail pas finalisé à l'écran : on demande avant de le quitter
 *     sauver:    async () => …            vide l'enregistrement automatique avant de partir (doit lever s'il échoue)
 *   })
 *   oldaProjets.ouvrir()                         le tiroir
 *   oldaProjets.quitter({ action })  → Promise<boolean>   la même garde, pour le « Nouveau … » de l'appli
 *   oldaProjets.poste()              → 'charlie' | … | ''  qui est au poste (localStorage « olda_poste », comme la Bulle)
 *   oldaProjets.rafraichir()                     relit la liste si le tiroir est ouvert
 */
(() => {
  if (window.oldaProjets) return;

  const NOMS = { loic: 'Loïc', charlie: 'Charlie', melina: 'Mélina', julien: 'Julien' };
  const poste = () => { try { const v = localStorage.getItem('olda_poste') || ''; return NOMS[v] ? v : ''; } catch { return ''; } };
  const LS_VUE = 'olda_projets_vue';
  const lireVue = () => { try { return JSON.parse(localStorage.getItem(LS_VUE) || '{}'); } catch { return {}; } };
  const ecrireVue = (v) => { try { localStorage.setItem(LS_VUE, JSON.stringify(v)); } catch { /* navigation privée */ } };

  const CSS = `
  :host{ all:initial; display:contents; }
  *{ box-sizing:border-box; margin:0; padding:0; -webkit-font-smoothing:antialiased; }
  .racine{ display:contents; font-family:var(--font,'Inter','Segoe UI',system-ui,sans-serif); color:var(--ink,#202930); font-variant-numeric:tabular-nums; }
  button,input{ font:inherit; color:inherit; }
  button{ cursor:pointer; -webkit-tap-highlight-color:transparent; }
  svg{ width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; flex:none; }

  /* Le bouton de la barre : une pilule douce, comme un outil de la barre. */
  .ouvrir{ display:inline-flex; align-items:center; gap:var(--pas-1,6px); min-height:var(--cible,44px); padding:0 14px 0 12px; margin-left:var(--pas-2,8px);
    border:0; border-radius:var(--pilule,999px); background:var(--duck-voile,rgba(74,98,116,.08)); color:var(--duck,#4a6274);
    font-size:var(--fs-note,14px); font-weight:var(--graisse-note,600); white-space:nowrap; transition:background-color var(--dur-1,.12s); }
  .ouvrir:hover{ background:var(--press,rgba(74,98,116,.12)); }
  .ouvrir:active{ transform:scale(.97); }
  .ouvrir:focus-visible,.x:focus-visible,.seg button:focus-visible,.ligne:focus-visible{ outline:none; box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45)); }
  @media (max-width:699px){ .ouvrir .mot{ display:none; } .ouvrir{ padding:0 12px; } }

  /* Le tiroir : à gauche, là où l'on choisit dans toutes les applis. */
  .voile{ position:fixed; inset:0; z-index:2147482000; background:var(--voile,rgba(32,41,48,.36)); opacity:0; transition:opacity var(--dur-2,.2s); }
  .tiroir{ position:fixed; z-index:2147482001; top:0; bottom:0; left:0; width:min(440px,100vw);
    display:flex; flex-direction:column; background:var(--surface,#fff); box-shadow:var(--shadow-pop,0 24px 60px rgba(32,41,48,.28));
    border-radius:0 var(--radius-feuille,24px) var(--radius-feuille,24px) 0;
    padding:calc(var(--safe-t,0px) + 12px) 0 var(--safe-b,0px) var(--safe-l,0px);
    transform:translateX(-104%); transition:transform var(--dur-3,.32s) var(--ease,cubic-bezier(.2,0,0,1)); }
  .on .voile{ opacity:1; } .on .tiroir{ transform:none; }
  [hidden]{ display:none !important; }
  .tete{ display:flex; align-items:center; justify-content:space-between; gap:12px; padding:0 8px 0 var(--marge-bulle,20px); }
  .tete h2{ font-size:var(--fs-titre,20px); font-weight:var(--graisse-forte,700); line-height:var(--ligne-titre,1.2); }
  .x{ width:var(--cible,44px); height:var(--cible,44px); border:0; border-radius:50%; background:none; color:var(--muted,#5b6b78); display:grid; place-items:center; }
  .x:hover{ background:var(--hover,rgba(74,98,116,.07)); }
  .outils{ display:grid; gap:var(--pas-2,8px); padding:12px var(--marge-bulle,20px) 12px; border-bottom:1px solid var(--line-soft,#e4e9ed); }
  .cherche{ position:relative; }
  .cherche svg{ position:absolute; left:14px; top:50%; transform:translateY(-50%); color:var(--faint,#7d8b96); }
  .cherche input{ width:100%; height:var(--cible,44px); padding:0 14px 0 44px; border:1px solid var(--line,#d6dde3); border-radius:var(--radius-champ,12px);
    background:var(--surface,#fff); font-size:var(--fs-texte,16px); transition:border-color var(--dur-1,.12s), box-shadow var(--dur-1,.12s); }
  .cherche input:focus{ outline:none; border-color:var(--duck-focus,#6b8191); box-shadow:var(--ring-doux,0 0 0 3px rgba(107,129,145,.22)); }
  .rang{ display:flex; gap:var(--pas-2,8px); flex-wrap:wrap; }
  .seg{ display:inline-flex; padding:3px; gap:2px; border-radius:var(--pilule,999px); background:var(--element,rgba(74,98,116,.05)); }
  .seg button{ min-height:38px; padding:0 14px; border:0; border-radius:var(--pilule,999px); background:none; color:var(--muted,#5b6b78);
    font-size:var(--fs-note,14px); font-weight:var(--graisse-note,600); white-space:nowrap; }
  .seg button[aria-pressed="true"]{ background:var(--surface,#fff); color:var(--ink,#202930); box-shadow:var(--shadow-pouce,0 1px 3px rgba(32,41,48,.12)); }
  .liste{ flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:8px 10px 16px; }
  .groupe{ padding:14px 10px 6px; font-size:var(--fs-mini,12px); font-weight:var(--graisse-note,600); color:var(--faint,#7d8b96); text-transform:uppercase; letter-spacing:.04em; }
  .ligne{ width:100%; display:grid; grid-template-columns:1fr auto; gap:2px 12px; align-items:center; min-height:60px; padding:10px 12px;
    border:0; border-radius:var(--radius-ligne,14px); background:none; text-align:left; transition:background-color var(--dur-1,.12s); }
  .ligne:hover{ background:var(--hover,rgba(74,98,116,.07)); }
  .ligne:active{ background:var(--press,rgba(74,98,116,.12)); }
  .ligne.ici{ background:var(--duck-voile,rgba(74,98,116,.08)); }
  .nom{ font-size:var(--fs-texte,16px); font-weight:var(--graisse-note,600); line-height:1.3; overflow-wrap:anywhere; }
  .nom i{ font-style:normal; font-weight:var(--graisse-texte,400); color:var(--muted,#5b6b78); }
  .meta{ grid-column:1; font-size:var(--fs-note,14px); color:var(--muted,#5b6b78); line-height:1.35; overflow-wrap:anywhere; }
  .pastille{ grid-row:1 / span 2; grid-column:2; justify-self:end; display:inline-flex; align-items:center; min-height:26px; padding:0 10px;
    border-radius:var(--pilule,999px); font-size:var(--fs-mini,12px); font-weight:var(--graisse-note,600); white-space:nowrap;
    background:var(--element,rgba(74,98,116,.05)); color:var(--muted,#5b6b78); }
  .pastille.attente{ background:var(--warn-bg,#fdf3e5); color:var(--warn,#b45309); }
  .pastille.ok{ background:var(--ok-bg,#e6f4ea); color:var(--ok,#137333); }
  .pastille.danger{ background:var(--danger-bg,#fce8e6); color:var(--danger,#d93025); }
  .pastille.ouvert{ background:var(--duck,#4a6274); color:var(--sur-plein,#fff); }
  mark{ background:var(--warn-bg,#fdf3e5); color:inherit; border-radius:4px; }
  .vide{ padding:32px 20px; text-align:center; font-size:var(--fs-texte,16px); line-height:var(--ligne-texte,1.5); color:var(--muted,#5b6b78); }
  .attente-l{ height:60px; margin:4px 0; border-radius:var(--radius-ligne,14px); background:var(--element,rgba(74,98,116,.05)); animation:pouls 1.2s ease-in-out infinite; }
  @keyframes pouls{ 50%{ opacity:.5; } }
  .pied{ padding:10px var(--marge-bulle,20px) 12px; border-top:1px solid var(--line-soft,#e4e9ed); font-size:var(--fs-note,14px); color:var(--faint,#7d8b96); line-height:1.4; }
  @media (prefers-reduced-motion:reduce){ .tiroir,.voile{ transition:none; } .attente-l{ animation:none; } }
  `;
  const I = {
    dossier: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    croix: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    loupe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plier = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const temps = (v) => { const t = typeof v === 'number' ? v : Date.parse(v || ''); return Number.isFinite(t) ? t : 0; };
  // « à l'instant », « il y a 3 h », « hier », « lun. 2 déc. »
  function quand(t) {
    if (!t) return '';
    const s = (Date.now() - t) / 1000;
    if (s < 60) return 'à l’instant';
    if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
    const d = new Date(t), auj = new Date(); auj.setHours(0, 0, 0, 0);
    if (t >= auj.getTime()) return `aujourd’hui, ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    if (t >= auj.getTime() - 864e5) return 'hier';
    return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== auj.getFullYear() ? { year: 'numeric' } : {}) });
  }
  // La recherche surligne ce qu'elle a trouvé (sans accents ni casse).
  function surligner(texte, q) {
    const t = String(texte ?? ''); if (!q) return esc(t);
    const i = plier(t).indexOf(q);
    return i < 0 ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length));
  }

  let cfg = null, sh = null, hote = null, bouton = null, ouvert = false, projets = null, charge = null, focusAvant = null;
  const vue = { qui: 'moi', tri: 'date', ...lireVue() };

  function monter() {
    if (hote) return;
    // DEUX HÔTES : le bouton dans la barre ; le tiroir sur la page (la barre a un flou d'arrière-plan, qui enfermerait
    // un élément « fixed » dans sa propre boîte).
    bouton = document.createElement('olda-projets');
    const shb = bouton.attachShadow({ mode: 'open' });
    shb.innerHTML = `<style>${CSS}</style><div class="racine"><button type="button" class="ouvrir" aria-haspopup="dialog" title="Mes projets clients (⌘ O)">${I.dossier}<span class="mot">Mes projets</span></button></div>`;
    shb.querySelector('.ouvrir').onclick = ouvrirTiroir;
    hote = document.createElement('olda-projets-tiroir');
    document.body.append(hote);
    sh = hote.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style><div class="racine">
      <div class="couche" hidden>
        <div class="voile"></div>
        <section class="tiroir" role="dialog" aria-modal="true" aria-labelledby="mp-titre">
          <header class="tete"><h2 id="mp-titre">Mes projets clients</h2><button type="button" class="x" aria-label="Fermer">${I.croix}</button></header>
          <div class="outils">
            <label class="cherche">${I.loupe}<input type="search" placeholder="Client ou projet" aria-label="Chercher un client ou un projet" autocomplete="off" spellcheck="false" enterkeyhint="go"></label>
            <div class="rang">
              <div class="seg" data-seg="qui" role="group" aria-label="Quels projets"><button type="button" data-v="moi">À moi</button><button type="button" data-v="tous">Tous</button></div>
              <div class="seg" data-seg="tri" role="group" aria-label="Trier"><button type="button" data-v="date">Récents</button><button type="button" data-v="client">A → Z</button></div>
            </div>
          </div>
          <div class="liste" role="list"></div>
          <p class="pied">Tout s’enregistre à chaque modification : rouvrir un projet le rend tel que vous l’avez laissé.</p>
        </section>
      </div></div>`;
    const $ = (s) => sh.querySelector(s);
    $('.x').onclick = fermer;
    $('.voile').onclick = fermer;
    $('input').oninput = dessiner;
    $('input').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); sh.querySelector('.ligne')?.click(); } if (e.key === 'ArrowDown') { e.preventDefault(); sh.querySelector('.ligne')?.focus(); } };
    for (const seg of sh.querySelectorAll('.seg')) seg.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      vue[seg.dataset.seg] = b.dataset.v; ecrireVue({ qui: vue.qui, tri: vue.tri }); dessiner();
    };
    $('.liste').onclick = (e) => { const l = e.target.closest('.ligne'); if (l) choisir(l.dataset.id); };
    $('.liste').onkeydown = (e) => {
      const l = e.target.closest('.ligne'); if (!l || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      const toutes = [...sh.querySelectorAll('.ligne')], i = toutes.indexOf(l) + (e.key === 'ArrowDown' ? 1 : -1);
      if (i < 0) $('input').focus(); else toutes[i]?.focus();
    };
    $('.couche').addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); fermer(); }
      if (e.key === 'Tab') {   // le focus reste dans le tiroir
        const f = [...sh.querySelectorAll('.tiroir button, .tiroir input')].filter((x) => x.offsetParent !== null);
        const a = sh.activeElement;
        if (e.shiftKey && a === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus(); }
      }
    });
    placer();
  }
  // Sur la barre : juste après le fil d'Ariane (barre.js le pose après .ob-filet), sinon après la marque.
  function placer() {
    if (!bouton) return;
    if (!hote.isConnected) document.body.append(hote);
    const barre = document.querySelector('.ob-barre');
    if (!barre) { if (!bouton.isConnected) document.body.prepend(bouton); return; }
    const apres = barre.querySelector('.ob-chemin, [data-ob-chemin]') || barre.querySelector('.ob-filet') || barre.querySelector('.ob-marque') || barre.querySelector('.ob-fil');
    const parent = apres ? apres.parentNode : barre;
    const ref = apres ? apres.nextSibling : barre.firstChild;
    if (bouton.parentNode !== parent || bouton.previousSibling !== apres) parent.insertBefore(bouton, ref);
    // Une barre qui range son fil par « order » (BAT Studio) : le bouton prend le même rang, il reste juste après lui.
    const ordre = apres ? getComputedStyle(apres).order : '0', b = bouton.shadowRoot.querySelector('.ouvrir');
    if (b.style.order !== ordre) b.style.order = ordre;
  }

  async function charger() {
    if (charge) return charge;
    charge = (async () => {
      try { projets = ((await cfg.lister()) || []).filter((p) => p && p.id != null); }
      catch (e) { console.error('Mes projets', e); if (!projets) projets = []; window.oldaMessages?.toast('La liste des projets n’a pas pu être relue (hors ligne ?).', { erreur: true }); }
      finally { charge = null; }
      if (ouvert) dessiner();
    })();
    return charge;
  }

  function dessiner() {
    if (!sh) return;
    for (const seg of sh.querySelectorAll('.seg')) for (const b of seg.children) b.setAttribute('aria-pressed', String(vue[seg.dataset.seg] === b.dataset.v));
    const moi = poste();
    sh.querySelector('[data-v="moi"]').textContent = moi ? `À moi · ${NOMS[moi]}` : 'À moi';
    const liste = sh.querySelector('.liste');
    if (!projets) { liste.innerHTML = '<div class="attente-l"></div>'.repeat(5); return; }
    const q = plier(sh.querySelector('input').value.trim());
    let l = projets.filter((p) => !q || plier(`${p.client} ${p.projet} ${p.detail || ''}`).includes(q));
    const miens = l.filter((p) => moi && p.par === moi);
    // « À moi » : les siens d'abord, puis ceux sans auteur connu (anciens projets) ; jamais une liste vide par surprise.
    if (vue.qui === 'moi' && !q) l = miens.length ? [...miens, ...l.filter((p) => !p.par)] : l;
    else if (vue.qui === 'moi') l = [...miens, ...l.filter((p) => !miens.includes(p))];
    const ici = cfg.courant?.() ?? null;
    if (vue.tri === 'client') l = [...l].sort((a, b) => plier(a.client || '~').localeCompare(plier(b.client || '~'), 'fr') || temps(b.maj) - temps(a.maj));
    else l = [...l].sort((a, b) => (vue.qui === 'moi' && q ? (b.par === moi) - (a.par === moi) : 0) || temps(b.maj) - temps(a.maj));
    if (!l.length) {
      liste.innerHTML = `<p class="vide">${q ? `Aucun projet pour « ${esc(sh.querySelector('input').value.trim())} ».` : 'Aucun projet client pour l’instant. Ils apparaissent ici dès qu’on commence à travailler.'}</p>`;
      return;
    }
    let html = '', groupe = null;
    for (const p of l.slice(0, 300)) {
      if (vue.tri === 'client') {
        const g = (String(p.client || '').trim()[0] || '#').toUpperCase();
        if (g !== groupe) { groupe = g; html += `<div class="groupe" role="presentation">${esc(g === '#' ? 'Sans client' : g)}</div>`; }
      }
      const estIci = ici != null && String(ici) === String(p.id);
      const meta = [quand(temps(p.maj)), p.par && NOMS[p.par] && p.par !== moi ? NOMS[p.par] : '', p.detail || ''].filter(Boolean).join(' · ');
      const st = estIci ? { mot: 'Ouvert', ton: 'ouvert' } : p.statut || { mot: 'Brouillon', ton: '' };
      html += `<button type="button" class="ligne${estIci ? ' ici' : ''}" role="listitem" data-id="${esc(p.id)}">
        <span class="nom">${surligner(p.client || 'Sans client', q)}${p.projet ? ` <i>· ${surligner(p.projet, q)}</i>` : ''}</span>
        <span class="pastille ${esc(st.ton || '')}">${esc(st.mot)}</span>
        <span class="meta">${esc(meta)}</span></button>`;
    }
    liste.innerHTML = html;
  }

  function ouvrirTiroir() {
    if (!cfg) return;
    monter();
    if (ouvert) { sh.querySelector('input').focus(); return; }
    ouvert = true; focusAvant = document.activeElement;
    const c = sh.querySelector('.couche');
    c.hidden = false;
    const input = sh.querySelector('input'); input.value = '';
    dessiner();
    requestAnimationFrame(() => requestAnimationFrame(() => c.classList.add('on')));
    // Au doigt, pas de clavier qui saute à l'ouverture ; à la souris, on tape tout de suite.
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus({ preventScroll: true }); else sh.querySelector('.x').focus({ preventScroll: true });
    charger();
  }
  function fermer() {
    if (!ouvert) return;
    ouvert = false;
    const c = sh.querySelector('.couche');
    c.classList.remove('on');
    setTimeout(() => { if (!ouvert) c.hidden = true; }, 320);
    try { focusAvant?.focus?.({ preventScroll: true }); } catch { /* parti */ }
  }

  // LA GARDE : rien ne se perd en changeant de projet. On enregistre d'abord ; un brouillon pas finalisé, on demande.
  async function quitter({ action = 'Continuer', vers = null } = {}) {
    if (!cfg) return true;
    let echec = null;
    try { await cfg.sauver?.(); } catch (e) { echec = e; }
    if (echec) {
      return !!(await window.oldaMessages?.confirmer({
        titre: 'Dernières modifications pas encore enregistrées',
        texte: 'Le réseau ne répond pas. Elles restent gardées sur ce poste et partiront dès son retour, mais un autre poste ne les verra pas encore.',
        ok: action, annuler: 'Rester ici', danger: true,
      }));
    }
    const b = cfg.brouillon?.();
    if (!b) return true;
    return !!(await window.oldaMessages?.confirmer({
      titre: `Quitter ${b.titre ? `« ${b.titre} »` : 'ce brouillon'} ?`,
      texte: `Il n’est pas encore ${b.etape || 'envoyé'}. Il est enregistré : vous le retrouverez dans « Mes projets ».${vers ? `\n\nOuvrir ${vers} à la place ?` : ''}`,
      ok: action, annuler: 'Rester ici',
    }));
  }

  let ouverture = false;
  async function choisir(id) {
    const p = projets?.find((x) => String(x.id) === String(id));
    if (!p || ouverture) return;
    const ici = cfg.courant?.() ?? null;
    if (ici != null && String(ici) === String(id)) { fermer(); return; }
    ouverture = true;
    try {
      const nom = `« ${p.client || 'Sans client'}${p.projet ? ' · ' + p.projet : ''} »`;
      if (!(await quitter({ action: 'Ouvrir l’autre projet', vers: nom }))) return;
      fermer();
      await cfg.ouvrir(p.id);
    } catch (e) {
      console.error('Mes projets', e);
      window.oldaMessages?.toast(e?.message || 'Ce projet n’a pas pu être ouvert.', { erreur: true });
    } finally { ouverture = false; }
  }

  // ⌘/Ctrl + O : le tiroir, d'où que l'on soit (sauf une fenêtre commune ouverte).
  addEventListener('keydown', (e) => {
    if (!cfg || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'o' || window.oldaMessages?.ouverte?.()) return;
    e.preventDefault();
    if (ouvert) fermer(); else ouvrirTiroir();
  });
  // La barre se pose (ou change de fil) après nous : on se replace.
  let attentePlace = 0;
  new MutationObserver(() => { cancelAnimationFrame(attentePlace); attentePlace = requestAnimationFrame(placer); })
    .observe(document.documentElement, { childList: true, subtree: true });

  window.oldaProjets = {
    poser(o) {
      cfg = o;
      const go = () => { monter(); placer(); };
      if (document.body) go(); else document.addEventListener('DOMContentLoaded', go, { once: true });
    },
    ouvrir: ouvrirTiroir,
    fermer,
    quitter,
    poste,
    rafraichir() { if (ouvert) charger(); },   // fermé : la liste se relit à la prochaine ouverture (l'ancienne s'affiche d'abord)
  };
  window.dispatchEvent(new Event('olda-projets-pret'));
})();
