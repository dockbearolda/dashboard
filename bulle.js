/* La bulle de discussion de l'équipe OLDA : une ligne suffit pour la poser dans n'importe quelle appli.
 *
 *   <script src="https://olda.myolda.com/bulle.js" defer></script>
 *
 * Deux bulles : la discussion et la To Do List (l'orange, à soi seul). La bulle Tâches est partie le
 * 06/12/2026 : les notifications sont devenues des consignes (consignes.js, la page Suivi), retirées le 15/12/2026.
 * Si la page a une barre (.ob-barre, ou [data-bulle-barre] dans le Dashboard), elles y sont deux icônes, avant les
 * réglages, et leur panneau tombe dessous ; sinon elles flottent au-dessus de l'appli. Toujours dans leur propre Shadow DOM (ni ses styles ni ses raccourcis
 * clavier ne fuient dans l'appli, et inversement). Les messages passent par BAT Studio (/api/chat,
 * WebSocket /api/chat/ws). Qui écrit : le prénom choisi sur l'appareil (pas de PIN, choix assumé) ;
 * retenu par appli (localStorage « olda_poste »), repris de « ?poste= » ou du poste de BAT Studio.
 * Dans un cadre (le planning dans le Dashboard), elle ne se pose pas : la page autour a déjà la sienne.
 *
 * Options sur la balise <script> :
 *   data-dashboard      le Dashboard choisit lui-même qui est au poste, puis appelle oldaBulle.relancer()
 *   data-bat="https://…" un autre BAT Studio (essais) ; en local, « ?bat=http://localhost:3101 » marche aussi
 * Source unique : ce fichier, dans le dépôt du Dashboard (dockbearolda.github.io).
 */
(() => {
  let cadre = false; try { cadre = window.top !== window.self; } catch (_) { cadre = true; }
  if (cadre || window.oldaBulle) return;
  const script = document.currentScript;
  const DASHBOARD = !!script && script.hasAttribute('data-dashboard');
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // Sur myolda.com (derrière Cloudflare Access, 25/11/2026) : les liens vont à bat.myolda.com, et les appels
  // passent par l'appli elle-même (/olda-bat/…, relayé à BAT Studio) — même adresse, donc le cookie Access suit.
  const myolda = /\.myolda\.com$/.test(location.hostname);
  const BAT = (script && script.dataset.bat) || (local && new URLSearchParams(location.search).get('bat'))
    || (myolda ? 'https://bat.myolda.com' : 'https://bat-studio.dockbear.workers.dev');
  const BAT_API = myolda && BAT === 'https://bat.myolda.com' && location.hostname !== 'bat.myolda.com' ? location.origin + '/olda-bat' : BAT;

  // --- Qui est au poste (les mêmes que le Dashboard ; chacun sa couleur) ---
  const PROFILES = [
    { id: 'loic',    name: 'Loïc',    tint: '217,48,37' },
    { id: 'charlie', name: 'Charlie', tint: '26,115,232' },
    { id: 'melina',  name: 'Mélina',  tint: '214,51,132' },
    { id: 'julien',  name: 'Julien',  tint: '245,158,11' }
  ];
  const LS_WHO = 'olda_poste';
  const store = {
    get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch(_) { return null; } },
    set(k,v){ try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch(_) {} },
    del(k){ try { localStorage.removeItem(k); } catch(_) {} },
    raw(k){ try { return localStorage.getItem(k); } catch(_) { return null; } }
  };
  const profil = id => PROFILES.find(p => p.id === id);
  // Le Dashboard ouvre parfois une appli avec « ?poste=julien » ; BAT Studio retient son poste sous « bat.poste ».
  if (!DASHBOARD) {
    let v = null; try { v = new URLSearchParams(location.search).get('poste'); } catch (_) {}
    if (profil(v)) store.set(LS_WHO, v);
    else if (!profil(store.raw(LS_WHO)) && profil(store.raw('bat.poste'))) store.set(LS_WHO, store.raw('bat.poste'));
  }
  const me = () => profil(store.raw(LS_WHO));

  // --- La bulle vit dans son Shadow DOM, au-dessus de tout ---
  const hote = document.createElement('olda-bulle');
  const root = hote.attachShadow({ mode: 'open' });
  // L'habit de la personne au poste : sur le Dashboard seulement (les applis gardent la bulle commune).
  const poserHabit = () => { if (DASHBOARD) hote.dataset.poste = document.documentElement.dataset.habit || ''; };
  poserHabit();
  const ardoise = () => hote.dataset.poste === 'melina' ? '154,85,113' : '74,98,116';
  root.innerHTML = `<style>
  :host{ all:initial; position:fixed; left:0; top:0; width:0; height:0; z-index:2147483000; }
  /* L'ardoise et l'ombre en canaux : l'habit de Mélina les change (voir plus bas). */
  :host{ --duck-rgb:74,98,116; --ombre-rgb:42,58,72; }
  /* L'HABIT DE MÉLINA (27/11/2026), sur le Dashboard seulement (data-poste = l'habit du Dashboard, posé par poserHabit) :
     les mêmes formes, l'ardoise devient un vieux rose poudré — comme le reste du Dashboard. */
  :host([data-poste="melina"]){ --duck-rgb:154,85,113; --ombre-rgb:110,60,85; }
  :host([data-poste="melina"]) :is(.chat, .todo, .ctx, .rappel, dialog, .info){
    --duck:#9a5571; --duck-hover:#884b64; --duck-focus:#c79aad; --ink:#2a2428; --muted:#685b63; --line:#e8dde2;
  }
  .chat, .todo, .ctx, .rappel, dialog, .info{
    /* Montagne V2 (12/12/2026) : --duck, --ink, --muted, --line, --danger viennent d'olda.css (ils traversent le shadow DOM) */
    --spring:cubic-bezier(.34,1.56,.64,1); --safe-b:env(safe-area-inset-bottom,0px);
    font-family:'Inter','Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;
    font-size:var(--fs-texte, 16px); line-height:normal; color:var(--ink); font-variant-numeric:tabular-nums; text-align:left;
  }
  *{ margin:0; padding:0; box-sizing:border-box; -webkit-font-smoothing:antialiased; }
  [hidden]{ display:none !important; }
  button,input,textarea{ font:inherit; color:inherit; }
  button{ cursor:pointer; -webkit-tap-highlight-color:transparent; }
  .avatar{
    --a:66,133,244; width:64px; height:64px; border-radius:50%; flex-shrink:0;
    display:grid; place-items:center; font-size:var(--fs-grand, 26px); font-weight:600; letter-spacing:-.01em;
    color:rgb(var(--a)); background:rgba(var(--a),.14); box-shadow:inset 0 0 0 1px rgba(var(--a),.22);
  }
  dialog{
    border:0; padding:0; margin:auto; background:#fff; color:var(--ink);
    width:min(440px, calc(100% - 32px)); max-height:calc(100dvh - 32px);
    border-radius:var(--radius-feuille, 24px); box-shadow:0 24px 60px rgba(32,41,48,.28); overflow:hidden;
  }
  dialog[open]{ display:flex; flex-direction:column; animation:sheetIn .35s var(--spring); }
  dialog::backdrop{ background:rgba(32,41,48,.36); }
  @keyframes sheetIn{ from{ opacity:0; transform:translateY(24px) scale(.98); } }
  /* Pas encore de prénom sur cet appareil : on le choisit dans la bulle, une fois */
  .chat.sans-nom .chat-pour, .chat.sans-nom .chat-form, .chat.sans-nom .chat-dnd{ display:none; }
  .chat.sans-nom .chat-list{ grid-column:1 / -1; grid-row:2 / 4; justify-content:center; align-items:center; gap:14px; padding:20px; }
  .chat-qui-t{ font-size:var(--fs-texte, 16px); font-weight:700; text-align:center; }
  .chat-qui-s{ font-size:var(--fs-note, 14px); color:var(--muted); text-align:center; max-width:300px; line-height:1.4; }
  .chat-qui{ display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px; width:min(100%, 340px); }
  .chat-qui button{ min-height:96px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; border:0; border-radius:var(--radius-menu, 18px);
    background:rgba(255,255,255,.8); box-shadow:inset 0 0 0 1px rgba(var(--duck-rgb),.14); font-size:var(--fs-texte, 16px); font-weight:600; transition:transform .2s var(--spring); }
  .chat-qui button:hover{ background:#fff; }
  .chat-qui button:active{ transform:scale(.96); }
  .chat-qui .avatar{ width:48px; height:48px; font-size:var(--fs-titre, 20px); }
  @media (prefers-reduced-motion:reduce){ .chat-orb{ transition:none; } .chat-panel,.chat-m,.chat-n,.chat-orb.has-new::before,dialog[open]{ animation:none; } }
  /* ---------- La bulle : on se parle en direct, flottante au-dessus de tout ---------- */
  .chat{
    --chat-glass:rgba(250,251,252,.97); --chat-edge:rgba(255,255,255,.85); --vert:#2fcf5f; /* le vert « en ligne » d'Instagram */
    position:fixed; z-index:35; left:0; top:0;   /* will-change seulement pendant qu'on la tire (plus bas) */
    touch-action:none; user-select:none; -webkit-user-select:none;
  }
  .chat-orb{
    position:relative; width:56px; height:56px; border-radius:50%; border:0; padding:0;   /* la même taille que la to do list */
    display:grid; place-items:center;
    /* Pleine, couleur de la maison : on la trouve d'un coup d'œil, sur le planning comme sur le fond */
    background:radial-gradient(120% 120% at 30% 20%, #6ff08f 0%, var(--vert) 55%, #14a83f 100%);
    box-shadow:inset 0 1px 0 rgba(255,255,255,.28), inset 0 0 0 1px rgba(255,255,255,.12), 0 0 0 1px rgba(32,41,48,.06), 0 8px 22px rgba(20,140,60,.32), 0 2px 6px rgba(32,41,48,.18);
    transition:transform .35s var(--spring), box-shadow .25s; cursor:grab;
  }
  .chat-orb:hover{ transform:scale(1.05); }
  .chat-orb:active{ cursor:grabbing; }
  .chat-orb svg{ width:24px; height:24px; fill:none; stroke:#fff; stroke-width:1.9; stroke-linecap:round; stroke-linejoin:round; }
  /* Du neuf : un halo qui respire trois fois, sans clignoter, puis la pastille rouge suffit
     (un halo sans fin, laissé des heures sur un message non lu, gardait la carte graphique au travail) */
  .chat-orb.has-new::before{ content:""; position:absolute; inset:-4px; border-radius:50%; border:3px solid rgba(217,48,37,.4); animation:chatHalo 2.4s ease-out 3; pointer-events:none; }
  /* Le halo grandit et s'efface : transform + opacity seulement, le GPU n'a rien à repeindre (une ombre animée repeignait à chaque image) */
  @keyframes chatHalo{ 0%{ transform:scale(1); opacity:1; } 70%,100%{ transform:scale(1.4); opacity:0; } }
  .chat-orb .chat-n{
    position:absolute; top:-2px; right:-2px; min-width:22px; height:22px; padding:0 6px; border-radius:var(--pilule, 999px);
    display:grid; place-items:center; background:var(--danger); color:#fff; font-size:var(--fs-mini, 12px); font-weight:700;
    box-shadow:0 0 0 2px #fff; animation:chatPop .45s var(--spring);
  }
  /* Qui est en ligne, d'un coup d'œil : leurs initiales sous la bulle, avec la pastille verte */
  .chat-en{ position:absolute; left:50%; top:calc(100% + 6px); transform:translateX(-50%); display:flex; pointer-events:none; }
  .chat-en .avatar{ position:relative; width:24px; height:24px; font-size:var(--fs-mini, 12px); margin-left:-6px; color:#fff; background:rgb(var(--a)); box-shadow:0 0 0 2px #fff, 0 2px 6px rgba(32,41,48,.25); }
  .chat-en .avatar:first-child{ margin-left:0; }
  .chat.au-bas .chat-en{ left:auto; right:calc(100% + 8px); top:50%; transform:translateY(-50%); }
  .chat-en .avatar::after, .chat-pour .en-ligne .avatar::after{ content:""; position:absolute; right:-3px; bottom:-3px; width:10px; height:10px; border-radius:50%; background:var(--vert); box-shadow:0 0 0 2px #fff; }
  .chat-panel{
    position:absolute; left:0; top:0; width:min(540px, calc(100vw - 24px)); height:min(540px, calc(100dvh - 24px)); max-width:calc(100vw - 24px); max-height:calc(100dvh - 24px);
    /* Comme WhatsApp : les gens en colonne à gauche, la conversation à droite */
    display:grid; grid-template-columns:minmax(132px, 34%) minmax(0, 1fr); grid-template-rows:auto minmax(0, 1fr) auto; overflow:hidden; border-radius:var(--radius-feuille, 24px);
    background:var(--chat-glass);   /* plein, sans flou : re-flouter ce qui bouge dessous (le planning) à chaque image chauffait le Mac */
    box-shadow:inset 0 0 0 1px var(--chat-edge), inset 0 1px 0 rgba(255,255,255,.95), 0 0 0 1px rgba(var(--duck-rgb),.14), 0 2px 8px rgba(32,41,48,.08), 0 30px 70px rgba(var(--ombre-rgb),.3);
    transform-origin:var(--ox,0) var(--oy,0); animation:chatOpen .42s var(--spring);
    user-select:text; -webkit-user-select:text;
  }
  .chat.is-min .chat-panel{ display:none; }
  .chat:not(.is-min) .chat-orb{ display:none; }
  @keyframes chatOpen{ from{ opacity:0; transform:scale(.6); } to{ opacity:1; transform:none; } }
  @keyframes chatPop{ from{ transform:scale(.4); } to{ transform:none; } }
  /* Taille au choix : on tire un bord ou un coin du panneau, comme une fenêtre */
  .chat.taille .chat-panel{ user-select:none; -webkit-user-select:none; }
  .chat-head{
    grid-column:1 / -1; display:flex; align-items:center; gap:4px; padding:8px 6px 2px 16px; min-height:52px;
    cursor:grab; touch-action:none; user-select:none; -webkit-user-select:none;
    border-bottom:1px solid rgba(255,255,255,.55);
    background:linear-gradient(to bottom,rgba(255,255,255,.45),rgba(255,255,255,0));
  }
  .chat-head:active{ cursor:grabbing; }
  .chat-grip{ position:absolute; left:50%; top:5px; width:36px; height:4px; margin-left:-18px; border-radius:2px; background:rgba(var(--duck-rgb),.22); }
  /* Une seule ligne, et seulement quand elle dit quelque chose : « écrit… », une pause, une reconnexion */
  .chat-etat{ flex:1; min-width:0; font-size:var(--fs-mini, 12px); font-weight:600; color:var(--duck); overflow-wrap:anywhere; }
  .chat-etat.pause{ color:#3d3a8c; }
  .chat-x{ width:44px; height:44px; flex-shrink:0; display:grid; place-items:center; border:0; border-radius:50%; background:none; }
  .chat-x:hover{ background:rgba(var(--duck-rgb),.1); }
  .chat-x svg{ width:20px; height:20px; fill:none; stroke:var(--ink); stroke-width:2; stroke-linecap:round; }
  .chat-list{ grid-column:2; grid-row:2; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:14px 12px 6px; display:flex; flex-direction:column; gap:2px; scrollbar-width:thin; }
  .chat-day{ align-self:center; margin:10px 0 6px; padding:3px 10px; border-radius:var(--pilule, 999px); font-size:var(--fs-mini, 12px); font-weight:600; color:var(--muted); background:rgba(255,255,255,.55); }
  .chat-vide{ margin:auto; max-width:240px; text-align:center; color:var(--muted); font-size:var(--fs-note, 14px); line-height:1.45; }
  .chat-m{ display:flex; align-items:flex-end; gap:8px; max-width:86%; }
  .chat-m.neuf{ animation:chatIn .32s var(--spring); }
  @keyframes chatIn{ from{ opacity:0; transform:translateY(8px) scale(.97); } to{ opacity:1; transform:none; } }
  .chat-m .avatar{ width:28px; height:28px; font-size:var(--fs-mini, 12px); background:#fff; visibility:hidden; }
  .chat-m.fin .avatar{ visibility:visible; }
  .chat-m.debut{ margin-top:8px; }
  .chat-b{ min-width:0; padding:8px 12px; border-radius:var(--radius-menu, 18px); font-size:var(--fs-texte, 16px); line-height:1.38; white-space:pre-line; overflow-wrap:anywhere;
    background:rgba(255,255,255,.86); box-shadow:0 1px 2px rgba(32,41,48,.06); color:var(--ink); }
  .chat-b small{ display:block; margin-bottom:1px; font-size:var(--fs-mini, 12px); font-weight:700; color:rgb(var(--a)); }
  .chat-b time{ float:right; margin:6px 0 -4px 10px; font-size:var(--fs-mini, 12px); opacity:.55; }
  .chat-m.moi{ align-self:flex-end; flex-direction:row-reverse; }
  .chat-m.moi .avatar{ display:none; }
  .chat-m.moi .chat-b{ background:rgb(var(--a)); color:#fff; box-shadow:0 4px 14px rgba(var(--a),.28); }
  .chat-m.wait .chat-b{ opacity:.6; }
  .chat-m.rate .chat-b{ box-shadow:0 0 0 2px var(--danger); }
  /* Mon message touché : « Supprimer » paraît à côté (un second toucher le retire pour tous) */
  .chat-m.moi:not(.wait):not(.rate) .chat-b{ cursor:pointer; }
  .chat-suppr{ display:none; flex:none; align-self:center; min-height:44px; padding:0 14px; border:0; border-radius:var(--pilule, 999px); background:#fff; color:var(--danger); font:inherit; font-size:var(--fs-note, 14px); font-weight:700; box-shadow:0 1px 3px rgba(32,41,48,.12); cursor:pointer; }
  .chat-m.choix .chat-suppr{ display:inline-flex; align-items:center; }
  .chat-suppr:focus-visible{ outline:3px solid rgba(107,129,145,.45); outline-offset:2px; }
  /* Les conversations : l'équipe, puis une par personne */
  .chat-pour{ grid-column:1; grid-row:2 / 4; min-height:0; display:flex; flex-direction:column; gap:2px; padding:8px 6px; border-right:1px solid rgba(255,255,255,.55); background:rgba(255,255,255,.22); overflow-y:auto; overscroll-behavior:contain; scrollbar-width:none; }
  .chat-pour button{ position:relative; width:100%; min-height:48px; padding:0; border:0; background:none; display:flex; align-items:center; flex-shrink:0; text-align:left; }
  .chat-pour .fil-n{ position:absolute; top:50%; right:8px; margin-top:-9px; min-width:18px; height:18px; padding:0 5px; border-radius:var(--pilule, 999px); display:grid; place-items:center;
    background:var(--danger); color:#fff; font-size:var(--fs-mini, 12px); font-weight:700; box-shadow:0 0 0 2px #fff; }
  .chat-pour button > span:not(.fil-n){ display:flex; align-items:center; gap:8px; width:100%; min-width:0; min-height:44px; padding:4px 30px 4px 6px; border-radius:var(--radius-ligne, 14px); overflow-wrap:anywhere; font-size:var(--fs-note, 14px); font-weight:600; color:var(--muted);
    background:rgba(255,255,255,.5); box-shadow:inset 0 0 0 1px rgba(var(--duck-rgb),.12); transition:background-color .2s, color .2s, box-shadow .2s; }
  .chat-pour .tous > span:not(.fil-n){ padding-left:11px; }
  .chat-pour .tous svg{ width:18px; height:18px; flex-shrink:0; }
  .chat-pour .nom{ min-width:0; font-style:normal; overflow-wrap:anywhere; }
  /* En ligne : vert ; sinon neutre */
  .chat-pour .avatar{ width:30px; height:30px; flex-shrink:0; font-size:var(--fs-mini, 12px); color:#6b7a86; background:#e9edf0; box-shadow:none; }
  .chat-pour .avatar{ position:relative; }
  .chat-pour .en-ligne .avatar{ color:#fff; background:rgb(var(--a)); }
  .chat-pour .en-ligne > span:not(.fil-n){ color:var(--ink); background:rgba(47,207,95,.16); box-shadow:inset 0 0 0 1.5px var(--vert); }
  .chat-pour button:not(.tous):not(.en-ligne) > span:not(.fil-n){ opacity:.55; }
  .chat-etat.en{ color:#14a83f; }
  .chat-pour button[aria-checked="true"] > span:not(.fil-n){ color:#fff; background:rgb(var(--a)); box-shadow:0 4px 12px rgba(var(--a),.3); }
  .chat-pour button[aria-checked="true"] svg{ stroke:#fff; }
  .chat-pour svg{ width:14px; height:14px; fill:none; stroke:currentColor; stroke-width:2.2; stroke-linecap:round; stroke-linejoin:round; }
  .chat-form{ grid-column:2; grid-row:3; position:relative; display:flex; align-items:flex-end; gap:8px; padding:6px 8px calc(8px + var(--safe-b)) 12px; }
  /* Note vocale en cours d'enregistrement */
  .chat-rec{ flex:1; min-height:44px; display:flex; align-items:center; gap:10px; padding:0 6px 0 2px; border-radius:var(--pilule, 999px); background:rgba(255,255,255,.8); box-shadow:inset 0 0 0 1px rgba(217,48,37,.25); font-size:var(--fs-texte, 16px); font-weight:600; font-variant-numeric:tabular-nums; }
  .chat-rec-dot{ width:10px; height:10px; border-radius:50%; background:var(--danger); animation:chatRec 1.1s ease-in-out infinite; }
  @keyframes chatRec{ 50%{ opacity:.25; } }
  .chat-rec-onde{ flex:1; display:flex; align-items:center; justify-content:flex-end; gap:3px; height:28px; overflow:hidden; }
  .chat-rec-onde i{ width:3px; min-height:3px; border-radius:2px; background:var(--danger); opacity:.75; flex-shrink:0; }
  .chat-ic{ width:40px; height:40px; flex-shrink:0; display:grid; place-items:center; border:0; border-radius:50%; background:none; }
  .chat-ic:hover{ background:rgba(var(--duck-rgb),.1); }
  .chat-ic svg{ width:20px; height:20px; fill:none; stroke:var(--ink); stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
  .chat-mic{ background:rgba(255,255,255,.8) !important; box-shadow:inset 0 0 0 1px rgba(var(--duck-rgb),.18); }
  .chat-mic svg{ stroke:var(--duck) !important; }
  /* Urgent : le bouton du message, et sa marque dans la bulle */
  .chat-urg{ width:44px; height:44px; flex-shrink:0; display:grid; place-items:center; border:0; border-radius:50%; background:none; color:var(--muted); transition:background-color .2s, color .2s; }
  .chat-urg:hover{ background:rgba(var(--duck-rgb),.1); }
  .chat-urg svg{ width:21px; height:21px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
  .chat-urg[aria-pressed="true"]{ background:var(--danger); color:#fff; box-shadow:0 4px 12px rgba(217,48,37,.3); }
  /* Tâche (Loïc) : le message part comme une tâche, dans la bulle Tâches des autres */
  .chat-tache[aria-pressed="true"]{ background:#f59e0b; color:#fff; box-shadow:0 4px 12px rgba(217,119,6,.3); }
  .chat.tache .chat-form textarea{ border-color:rgba(217,119,6,.6) !important; box-shadow:0 0 0 3px rgba(245,158,11,.16) !important; }
  .chat.urgent .chat-form textarea{ border-color:rgba(217,48,37,.6) !important; box-shadow:0 0 0 3px rgba(217,48,37,.14) !important; }
  /* Le bouton d'un message : le test à imprimer (ouvre Fast White), le lien du client à copier (BAT prêt) */
  .chat-planche{ display:flex; align-items:center; justify-content:center; gap:6px; min-height:44px; margin-top:8px; padding:0 14px; border:0; border-radius:var(--radius-champ, 12px);
    background:rgba(var(--duck-rgb),.1); box-shadow:inset 0 0 0 1px rgba(var(--duck-rgb),.18); color:var(--duck); font-size:var(--fs-note, 14px); font-weight:700; text-decoration:none; white-space:normal; transition:transform .15s; }
  button.chat-planche{ width:100%; }
  .chat-planche:active{ transform:scale(.97); }
  .chat-planche:focus-visible{ outline:3px solid rgba(var(--duck-rgb),.4); outline-offset:2px; }
  @media (hover:hover){ .chat-planche:hover{ filter:brightness(.95); } }
  .chat-tag{ display:inline-block; margin:0 6px 2px 0; padding:1px 7px; border-radius:var(--pilule, 999px); background:var(--danger); color:#fff; font-size:var(--fs-mini, 12px); font-weight:700; vertical-align:1px; }
  .chat-m.moi .chat-tag{ background:#fff; color:var(--danger); }
  /* Ne pas déranger */
  .chat-dnd{ width:44px; height:44px; flex-shrink:0; display:grid; place-items:center; border:0; border-radius:50%; background:none; }
  .chat-dnd:hover{ background:rgba(var(--duck-rgb),.1); }
  .chat-dnd svg{ width:19px; height:19px; fill:none; stroke:var(--ink); stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
  .chat-dnd[aria-pressed="true"]{ background:#3d3a8c; }
  .chat-dnd[aria-pressed="true"] svg{ stroke:#fff; fill:#fff; }
  .chat-menu{ position:absolute; z-index:2; top:58px; right:10px; min-width:230px; padding:6px; border-radius:var(--radius-menu, 18px); background:rgba(255,255,255,.96);
    box-shadow:inset 0 0 0 1px rgba(var(--duck-rgb),.12), 0 18px 40px rgba(var(--ombre-rgb),.22); animation:chatPop .25s var(--spring); }
  .chat-menu p{ padding:8px 10px 6px; font-size:var(--fs-mini, 12px); color:var(--muted); line-height:1.35; }
  .chat-menu button{ display:block; width:100%; min-height:44px; padding:0 12px; border:0; border-radius:var(--radius-champ, 12px); background:none; text-align:left; font-size:var(--fs-texte, 16px); font-weight:600; }
  .chat-menu button:hover{ background:rgba(var(--duck-rgb),.09); }
  .chat-menu button.fin{ color:var(--danger); }
  .chat-pour button.en-pause .avatar{ opacity:.45; }
  .chat-lune{ position:absolute; bottom:2px; left:2px; width:22px; height:22px; border-radius:50%; display:grid; place-items:center; background:#3d3a8c; box-shadow:0 0 0 2px #fff; }
  .chat-lune svg{ width:12px; height:12px; fill:#fff; stroke:none; }

  /* Note vocale dans une bulle */
  .chat-voc{ display:flex; align-items:center; gap:10px; min-width:210px; padding:2px 0; }
  .chat-play{ width:40px; height:40px; flex-shrink:0; display:grid; place-items:center; border:0; border-radius:50%; background:rgb(var(--a)); transition:transform .2s var(--spring); }
  .chat-play:active{ transform:scale(.9); }
  .chat-m.moi .chat-play{ background:#fff; }
  .chat-play svg{ width:18px; height:18px; fill:#fff; stroke:none; }
  .chat-m.moi .chat-play svg{ fill:rgb(var(--a)); }
  .chat-onde{ flex:1; display:flex; align-items:center; gap:2px; height:30px; }
  .chat-onde i{ flex:1; max-width:4px; border-radius:2px; background:currentColor; opacity:.28; transition:opacity .15s; }
  .chat-onde i.lu{ opacity:.9; }
  .chat-voc-t{ font-size:var(--fs-mini, 12px); font-weight:600; opacity:.7; min-width:30px; text-align:right; }
  .chat-form textarea{
    flex:1; min-height:44px; max-height:132px; padding:11px 14px; border-radius:var(--radius, 22px); resize:none;
    border:1px solid rgba(var(--duck-rgb),.16); background:rgba(255,255,255,.8); font:inherit; font-size:var(--fs-texte, 16px); line-height:1.3; color:var(--ink); outline:none;
    transition:border-color .2s, box-shadow .2s;
  }
  .chat-form textarea:focus{ border-color:var(--duck-focus); box-shadow:0 0 0 3px rgba(var(--duck-rgb),.14); }
  .chat-send{ width:44px; height:44px; flex-shrink:0; display:grid; place-items:center; border:0; border-radius:50%; background:var(--duck); transition:transform .25s var(--spring), opacity .2s; }
  .chat-send:disabled{ opacity:.35; }
  .chat-send:not(:disabled):active{ transform:scale(.9); }
  .chat-send svg{ width:20px; height:20px; fill:none; stroke:#fff; stroke-width:2.1; stroke-linecap:round; stroke-linejoin:round; }
  .chat.drag .chat-panel, .chat.drag .chat-orb{ box-shadow:inset 0 0 0 1px var(--chat-edge), 0 34px 80px rgba(var(--ombre-rgb),.34); }
  .chat.drag .chat-orb{ transform:scale(1.08); }
  .chat.drag{ will-change:transform; }
  /* Téléphone (30/11/2026) : la colonne des gens mangeait la moitié du panneau et le champ n'avait plus la place d'écrire. */
  @media (max-width:559.98px){
    .chat-panel{ grid-template-columns:minmax(0,1fr); grid-template-rows:auto auto minmax(0,1fr) auto; }
    .chat-pour{ grid-column:1; grid-row:2; flex-direction:row; gap:6px; padding:2px 10px 8px; overflow-x:auto; overflow-y:hidden; border-right:0; border-bottom:1px solid rgba(255,255,255,.55); background:none; }
    .chat-pour button{ width:auto; }
    .chat-pour button > span:not(.fil-n){ padding-right:14px; }
    .chat-pour button:has(.fil-n) > span:not(.fil-n){ padding-right:32px; }
    .chat-list{ grid-column:1; grid-row:3; }
    .chat-form{ grid-column:1; grid-row:4; }
    .chat.sans-nom .chat-list{ grid-row:2 / 5; }
  }

  /* ---------- Message privé à lire : il s'impose, on ne peut que confirmer ---------- */
  #lire{ width:min(460px, calc(100% - 32px)); margin:auto; border-radius:var(--radius-feuille, 24px); background:var(--surface, #fff);
    box-shadow:inset 0 0 0 1px rgba(255,255,255,.8), 0 40px 90px rgba(32,41,48,.35); }
  #lire::backdrop{ background:rgba(32,41,48,.5); }   /* voile sans flou : flouter tout l'écran coûte cher */
  .lire{ display:flex; flex-direction:column; align-items:center; gap:14px; padding:28px 24px 22px; text-align:center; }
  .lire > .avatar{ width:72px; height:72px; font-size:var(--fs-grand, 26px); background:#fff; box-shadow:inset 0 0 0 1px rgba(var(--a),.3), 0 0 0 6px rgba(var(--a),.12); }
  .lire-de{ font-size:var(--fs-titre, 20px); font-weight:700; letter-spacing:-.015em; }
  .lire-sous{ display:inline-flex; align-items:center; gap:5px; margin-top:2px; font-size:var(--fs-note, 14px); font-weight:600; color:rgb(var(--a)); }
  .lire-txt{ align-self:stretch; max-height:40dvh; overflow-y:auto; padding:16px 18px; border-radius:var(--radius, 22px); background:#fff; box-shadow:inset 0 0 0 1.5px rgba(var(--a),.35);
    font-size:var(--fs-texte, 16px); line-height:1.45; text-align:left; white-space:pre-line; overflow-wrap:anywhere; }
  .lire-txt .chat-voc{ min-width:0; }
  .lire-ok{ align-self:stretch; min-height:52px; font-size:var(--fs-texte, 16px); border-radius:var(--radius-ligne, 14px); background:rgb(var(--a)); color:#fff; border:0; font-weight:700;
    box-shadow:0 8px 22px rgba(var(--a),.32); transition:opacity .2s, transform .2s var(--spring); }
  .lire-ok:disabled{ opacity:.4; box-shadow:none; }
  .lire-ok:not(:disabled):active{ transform:scale(.97); }
  .lire-n{ font-size:var(--fs-mini, 12px); color:var(--muted); min-height:16px; }

  /* ---------- LA RELANCE DU LENDEMAIN : plein écran, on répond ou on laisse une note ---------- */
  .chat-b .vu{ font-weight:700; opacity:1; }

  /* ---------- La to do list : un bloc-notes à soi, coché ici, rayé partout ---------- */
  .todo{ position:fixed; z-index:36; left:0; top:0; touch-action:none; user-select:none; -webkit-user-select:none;
    --main:'Inter','Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif; --papier:#fff; --encre:#202930; --ligne:rgba(var(--duck-rgb),.12); }
  .todo-orb{ position:relative; width:56px; height:56px; border-radius:50%; border:0; padding:0; display:grid; place-items:center; -webkit-touch-callout:none;
    background:#fff; color:var(--duck);   /* blanche, l'ardoise de la charte OLDA */
    box-shadow:0 0 0 1px rgba(32,41,48,.06), 0 8px 22px rgba(32,41,48,.18), 0 2px 6px rgba(32,41,48,.12);
    transition:transform .35s var(--spring); cursor:grab; }
  .todo-orb:hover{ transform:scale(1.05); }
  .todo-orb:active{ cursor:grabbing; }
  .todo-orb svg{ width:28px; height:28px; fill:none; stroke:currentColor; stroke-width:2.2; stroke-linecap:round; stroke-linejoin:round; }
  .todo-orb.has-new::before{ content:""; position:absolute; inset:-4px; border-radius:50%; border:3px solid rgba(217,48,37,.4); animation:chatHalo 2.4s ease-out 3; pointer-events:none; }
  .todo-n{ position:absolute; top:-3px; right:-3px; min-width:22px; height:22px; padding:0 6px; border-radius:var(--pilule, 999px); display:grid; place-items:center;
    background:var(--danger); color:#fff; font-size:var(--fs-mini, 12px); font-weight:700; box-shadow:0 0 0 2px #fff; animation:chatPop .45s var(--spring); }
  .todo-panel{ position:absolute; left:0; top:0; width:min(340px, calc(100vw - 24px)); height:min(480px, calc(100dvh - 24px));
    display:flex; flex-direction:column; overflow:hidden; border-radius:var(--radius, 22px); background:var(--papier);
    box-shadow:0 0 0 1px rgba(var(--duck-rgb),.14), 0 2px 8px rgba(32,41,48,.08), 0 30px 70px rgba(var(--ombre-rgb),.28);
    transform-origin:var(--ox,0) var(--oy,0); animation:chatOpen .42s var(--spring); user-select:text; -webkit-user-select:text; }
  .todo.is-min .todo-panel{ display:none; }
  .todo:not(.is-min) .todo-orb{ display:none; }
  .todo.drag .todo-panel, .todo.drag .todo-orb{ box-shadow:0 0 0 1px rgba(var(--duck-rgb),.14), 0 34px 80px rgba(var(--ombre-rgb),.34); }
  .todo.drag{ will-change:transform; }
  .todo-head{ position:relative; display:flex; align-items:center; gap:8px; min-height:58px; padding:8px 6px 0 18px; cursor:grab; touch-action:none; user-select:none; -webkit-user-select:none; }
  .todo-head:active{ cursor:grabbing; }
  .todo-t{ font-family:var(--main); font-size:var(--fs-titre, 20px); font-weight:700; letter-spacing:-.01em; line-height:1; color:var(--encre); }
  .todo-c{ flex:1; min-width:0; padding-top:6px; font-size:var(--fs-mini, 12px); font-weight:600; color:var(--muted); overflow-wrap:anywhere; }
  .todo-add{ display:flex; align-items:center; margin:0 8px 0 52px; border-bottom:1px solid var(--ligne); transition:border-color .2s; }
  .todo-add:focus-within{ border-bottom-color:var(--duck); }
  .todo-add input{ flex:1; min-width:0; height:48px; border:0; background:none; outline:none; font-family:var(--main); font-size:var(--fs-texte, 16px); color:var(--encre); }
  .todo-add input::placeholder{ color:rgba(35,50,74,.38); }
  .todo-plus{ width:44px; height:44px; flex-shrink:0; border:0; border-radius:50%; background:none; display:grid; place-items:center; }
  .todo-plus:hover{ background:rgba(var(--duck-rgb),.1); }
  .todo-plus svg{ width:20px; height:20px; fill:none; stroke:var(--encre); stroke-width:2.2; stroke-linecap:round; }
  .todo-list{ flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; list-style:none; padding:4px 0 10px; scrollbar-width:thin; }
  .todo-i{ display:flex; align-items:flex-start; min-height:50px; padding-right:4px; border-bottom:1px solid var(--ligne); }
  .todo-cc{ width:44px; height:48px; flex-shrink:0; border:0; background:none; display:grid; place-items:center; }
  .todo-cc:disabled{ cursor:default; }
  .todo-cc svg{ width:22px; height:22px; fill:none; stroke:var(--encre); stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
  .todo-cc circle{ opacity:.55; }
  .todo-i.fait .todo-cc circle{ opacity:1; stroke:var(--duck); fill:var(--duck); }
  .todo-cc .v{ stroke:#fff; stroke-width:2.4; stroke-dasharray:16; stroke-dashoffset:16; }
  .todo-i.fait .todo-cc .v{ stroke-dashoffset:0; }
  .todo-i.raye .todo-cc .v{ animation:coche .3s ease-out; }
  @keyframes coche{ from{ stroke-dashoffset:16; } }
  .todo-corps{ flex:1; min-width:0; padding:13px 6px 12px 4px; display:flex; flex-direction:column; align-items:flex-start; gap:3px; }
  .todo-tx{ font-family:var(--main); font-size:var(--fs-texte, 16px); font-weight:var(--graisse-texte, 400); line-height:1.35; color:var(--encre); overflow-wrap:anywhere; transition:color .3s; }
  /* Le trait qui raye, ligne par ligne */
  .todo-tx > span{ background:linear-gradient(currentColor, currentColor) no-repeat 0 55% / 0 1.5px; -webkit-box-decoration-break:clone; box-decoration-break:clone; }
  .todo-i.fait .todo-tx{ color:rgba(35,50,74,.5); }
  .todo-i.fait .todo-tx > span{ background-size:100% 1.5px; }
  .todo-i.raye .todo-tx > span{ animation:raye .45s ease-out; }
  @keyframes raye{ from{ background-size:0 1.5px; } }
  .todo-ic{ width:40px; height:48px; flex-shrink:0; border:0; border-radius:var(--radius-champ, 12px); background:none; display:grid; place-items:center; color:var(--muted); }
  .todo-ic:hover{ background:rgba(var(--duck-rgb),.09); color:var(--ink); }
  .todo-ic svg{ width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:2.1; stroke-linecap:round; stroke-linejoin:round; }
  /* LA RÉPONSE EN UN CLIC : des boutons tous pareils (même hauteur ; deux côte à côte, de même
     largeur), et « fait » dans la même case, en vert. Jamais un mot coupé ni qui déborde : un
     bouton seul prend la ligne, deux qui ne tiennent pas côte à côte passent l'un sous l'autre. */
  .todo-quand{ font-size:var(--fs-mini, 12px); line-height:1.3; color:var(--muted); }
  /* LE PROJET sous la notification (24/11/2026) : en entier, sur deux lignes au plus ; le nom complet au survol. */
  .todo-projet{ max-width:100%; font-size:var(--fs-note, 14px); font-weight:600; line-height:1.3; color:var(--encre); opacity:.75; overflow-wrap:anywhere;
    display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; }
  .todo-i.fait .todo-projet{ opacity:.45; }
  .todo-note{ max-width:100%; margin-top:2px; padding:6px 9px; border-radius:var(--radius-mini, 8px); background:rgba(var(--duck-rgb),.08); font-size:var(--fs-note, 14px); line-height:1.35; color:var(--encre); overflow-wrap:anywhere; }
  .todo-acts{ display:flex; flex-wrap:wrap; gap:6px; width:100%; margin-top:6px; }
  .todo-act{ flex:1 1 0; height:44px; padding:0 12px; border:1px solid var(--ligne); border-radius:var(--radius-champ, 12px); background:#fff; color:var(--encre);
    font-family:var(--main); font-size:var(--fs-note, 14px); font-weight:700; line-height:1; white-space:nowrap; cursor:pointer;
    display:flex; align-items:center; justify-content:center; gap:6px; transition:transform .15s, opacity .2s; }
  .todo-act:active{ transform:scale(.97); }
  .todo-act:disabled{ opacity:.5; cursor:default; }
  .todo-act:focus-visible{ outline:3px solid rgba(var(--duck-rgb),.4); outline-offset:2px; }
  .todo-act.go{ background:var(--duck); border-color:var(--duck); color:#fff; }
  .todo-act.oui, .todo-act.ok{ background:#137333; border-color:#137333; color:#fff; }
  .todo-act.ok{ cursor:default; opacity:.85; }
  .todo-act svg{ width:16px; height:16px; flex-shrink:0; fill:none; stroke:currentColor; stroke-width:2.6; stroke-linecap:round; stroke-linejoin:round; }
  @media (hover:hover){ .todo-act:not(.ok):not(:disabled):hover{ filter:brightness(.95); } }
  .todo-vide{ padding:26px 20px 0 56px; font-size:var(--fs-texte, 16px); color:var(--muted); }
  .todo-panel:focus{ outline:none; }
  .todo-pied{ flex-shrink:0; display:flex; border-top:1px solid var(--ligne); }
  .todo-pied[hidden]{ display:none; }
  .todo-vider{ flex:1; min-width:0; min-height:44px; padding:0 10px; border:0; background:none; font-size:var(--fs-note, 14px); font-weight:600; color:var(--muted); overflow-wrap:anywhere; }
  .todo-vider + .todo-vider:not([hidden]){ border-left:1px solid var(--ligne); }
  .todo-vider:hover{ color:var(--danger); }
  /* Rayée : le trait passe, puis la ligne s'en va. Revenue (Ctrl Z) : elle se rallume. */
  .todo-i.part{ animation:partir .3s ease-in .55s forwards; pointer-events:none; }
  @keyframes partir{ to{ opacity:0; transform:translateX(12px); } }
  .todo-i.revient{ animation:revient 1.2s ease-out; }
  @keyframes revient{ from{ background:rgba(var(--duck-rgb),.14); } }
  /* ---------- Clic droit : cacher / afficher la to do list ou la messagerie ---------- */
  .ctx{ position:fixed; z-index:60; left:0; top:0; min-width:236px; padding:6px; border-radius:var(--radius-menu, 18px); background:rgba(255,255,255,.98);
    box-shadow:inset 0 0 0 1px rgba(var(--duck-rgb),.14), 0 18px 40px rgba(var(--ombre-rgb),.24); animation:chatPop .2s var(--spring); }
  .ctx button{ display:flex; align-items:center; gap:10px; width:100%; min-height:44px; padding:0 12px; border:0; border-radius:var(--radius-champ, 12px); background:none; text-align:left; font-size:var(--fs-texte, 16px); font-weight:600; }
  .ctx button:hover, .ctx button:focus-visible{ background:rgba(var(--duck-rgb),.1); outline:none; }
  .ctx svg{ width:18px; height:18px; flex-shrink:0; fill:none; stroke:var(--muted); stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
  /* Tout est caché : un petit point en bas à droite pour tout remettre */
  .rappel{ position:fixed; right:calc(2px + env(safe-area-inset-right,0px)); bottom:calc(2px + var(--safe-b)); width:44px; height:44px; border:0; background:none; display:grid; place-items:center; }
  .rappel i{ width:12px; height:12px; border-radius:50%; background:rgba(var(--duck-rgb),.38); box-shadow:0 0 0 2px rgba(255,255,255,.85); transition:transform .2s, background-color .2s; }
  .rappel:hover i, .rappel:focus-visible i{ transform:scale(1.4); background:var(--duck); }
  .rappel.neuf i{ background:var(--danger); }
  /* ---------- LA BLANCHE / L'ORANGE (25/11/2026, Charlie) : la blanche, ce sont les Tâches (le centre) ;
     l'orange, gravée comme la To Do List de chacun. La classe garde son nom, elle va sur #todo-orb. ---------- */
  .mis-orb{ background:radial-gradient(120% 120% at 30% 20%, #ffc163 0%, #f59e0b 55%, #d97706 100%); color:#fff;
    box-shadow:inset 0 1px 0 rgba(255,255,255,.3), 0 0 0 1px rgba(32,41,48,.06), 0 8px 22px rgba(217,119,6,.32), 0 2px 6px rgba(32,41,48,.18); }
  .mis-orb svg{ width:26px; height:26px; }
  .todo-i.wait{ opacity:.55; }
  @media (prefers-reduced-motion:reduce){ .todo-orb{ transition:none; } .todo-panel, .todo-orb.has-new::before, .todo-i.raye .todo-tx > span, .todo-i.raye .todo-cc .v, .todo-i.part, .todo-i.revient, .ctx{ animation:none; } }
  /* ---------- L'info au survol : presque tout de suite, et à jour en direct ---------- */
  .info{ position:fixed; z-index:70; left:0; top:0; max-width:min(320px, calc(100vw - 16px)); padding:8px 12px; border-radius:var(--radius-champ, 12px);
    background:var(--ink); color:#fff; font-size:var(--fs-note, 14px); font-weight:var(--graisse-texte, 400); line-height:1.4; overflow-wrap:anywhere;
    box-shadow:0 10px 28px rgba(32,41,48,.28); pointer-events:none; opacity:0; transition:opacity .1s; }
  .info.on{ opacity:1; }
  .info b{ display:block; font-weight:700; }
  /* DANS LA BARRE (11/12/2026) : les icônes de la barre remplacent les pastilles flottantes et le point de rappel. */
  :host([data-barre]) :is(.chat-orb, .todo-orb, .rappel){ display:none !important; }
  .info span{ display:block; color:rgba(255,255,255,.8); }
  @media (prefers-reduced-motion:reduce){ .info{ transition:none; } }

</style>
<div class="chat is-min" id="chat" hidden>
  <button type="button" class="chat-orb" id="chat-orb" aria-label="Ouvrir la discussion de l'équipe">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/></svg>
    <span class="chat-n" id="chat-n" hidden></span>
    <span class="chat-lune" id="chat-lune" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg></span>
  </button>
  <section class="chat-panel" id="chat-panel" aria-label="Discussion de l'équipe">
    <header class="chat-head" id="chat-head">
      <span class="chat-grip" aria-hidden="true"></span>
      <small class="chat-etat" id="chat-etat" aria-live="polite"></small>
      <button type="button" class="chat-dnd" id="chat-dnd" aria-pressed="false" aria-haspopup="true" aria-label="Ne pas déranger" title="Ne pas déranger">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>
      </button>
      <button type="button" class="chat-x" id="chat-x" aria-label="Réduire la discussion" title="Réduire (Échap)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>
      </button>
    </header>
    <div class="chat-menu" id="chat-menu" role="menu" hidden></div>
    <nav class="chat-pour" id="chat-pour" role="tablist" aria-label="Conversations"></nav>
    <div class="chat-list" id="chat-list" role="log" aria-live="polite"></div>
    <form class="chat-form" id="chat-form" autocomplete="off">
      <div class="chat-rec" id="chat-rec" hidden>
        <button type="button" class="chat-ic" id="chat-rec-x" aria-label="Annuler la note vocale" title="Annuler">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>
        </button>
        <span class="chat-rec-dot" aria-hidden="true"></span><span id="chat-rec-t">0:00</span>
        <span class="chat-rec-onde" id="chat-rec-onde" aria-hidden="true"></span>
      </div>
      <button type="button" class="chat-urg chat-tache" id="chat-tache" aria-pressed="false" hidden title="Tâche : elle arrive dans sa bulle Tâches, tu es prévenu quand c'est fait" aria-label="Envoyer comme tâche">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="4.5" width="13" height="16.5" rx="2.2"/><path d="M9.5 3h5v3h-5z"/><path d="M9 13.2l2.2 2.2 4-4.4"/></svg>
      </button>
      <button type="button" class="chat-urg" id="chat-urg" aria-pressed="false" hidden title="Urgent : il devra confirmer « J'ai lu » avant de continuer" aria-label="Marquer urgent">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6c0 5-2 6.5-2 6.5h16S18 14 18 9a6 6 0 0 0-6-6z"/><path d="M10.3 19.5a2 2 0 0 0 3.4 0"/><path d="M12 7.5v3.5"/><path d="M12 13.4v.1"/></svg>
      </button>
      <textarea id="chat-txt" rows="1" maxlength="1000" placeholder="Écrire à l'équipe…" enterkeyhint="send" aria-label="Message"></textarea>
      <button type="button" class="chat-send chat-mic" id="chat-mic" aria-label="Enregistrer une note vocale" title="Note vocale">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>
      </button>
      <button type="submit" class="chat-send" id="chat-send" aria-label="Envoyer" hidden>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>
      </button>
    </form>
  </section>
</div>
<div class="todo is-min" id="todo" hidden>
  <button type="button" class="todo-orb mis-orb" id="todo-orb" aria-label="Ouvrir ma To Do List">
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="4.5" width="13" height="16.5" rx="2.2"/><path d="M9.5 3h5v3h-5z"/><path d="M9 13.2l2.2 2.2 4-4.4"/></svg>
    <span class="todo-n" id="todo-n" hidden></span>
  </button>
  <section class="todo-panel" id="todo-panel" aria-label="Ma To Do List" tabindex="-1">
    <header class="todo-head" id="todo-head">
      <span class="chat-grip" aria-hidden="true"></span>
      <h2 class="todo-t">To Do List</h2>
      <small class="todo-c" id="todo-c" aria-live="polite"></small>
      <button type="button" class="chat-x" id="todo-x" aria-label="Réduire la To Do List" title="Réduire (Échap)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>
      </button>
    </header>
    <form class="todo-add" id="todo-add" autocomplete="off">
      <input id="todo-txt" type="text" maxlength="300" placeholder="Ajouter une tâche…" enterkeyhint="done" aria-label="Nouvelle tâche">
      <button type="submit" class="todo-plus" aria-label="Ajouter la tâche"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
    </form>
    <ul class="todo-list" id="todo-list" aria-label="Tâches"></ul>
    <div class="todo-pied" id="todo-pied" hidden>
      <button type="button" class="todo-vider" id="todo-vider"></button>
    </div>
  </section>
</div>
<div class="ctx" id="ctx" role="menu" hidden></div>
<button type="button" class="rappel" id="rappel" hidden aria-label="Remettre les bulles cachées" title="Bulles cachées ici : toucher pour les remettre"><i></i></button>
<dialog id="lire" aria-labelledby="lire-de" aria-describedby="lire-txt">
  <div class="lire">
    <span class="avatar" id="lire-av" aria-hidden="true"></span>
    <div><div class="lire-de" id="lire-de"></div><div class="lire-sous"><span id="lire-quand"></span></div></div>
    <div class="lire-txt" id="lire-txt"></div>
    <button type="button" class="lire-ok" id="lire-ok">J'ai lu</button>
    <div class="lire-n" id="lire-n"></div>
  </div>
</dialog>

<div class="info" id="info" aria-hidden="true"></div>`;
  const $ = s => root.querySelector(s);
  // Les icônes de la barre, si la page en a une (voir « DANS LA BARRE », en bas du fichier).
  let barreOn = false, barreHote = null, barreChat = null, barreTodo = null;
  const el = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
  const SVG = inner => `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
  const avatar = (p, cls) => { const a = el('span', 'avatar' + (cls ? ' ' + cls : '')); a.style.setProperty('--a', p.tint); a.textContent = p.name.charAt(0); a.setAttribute('aria-hidden', 'true'); return a; };
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  // Ce qu'on tape dans la bulle reste dans la bulle : les raccourcis de l'appli ne le voient pas.
  for (const t of ['keydown', 'keyup', 'keypress', 'paste', 'copy', 'cut']) root.addEventListener(t, e => e.stopPropagation());

  // Plus de bulle noire à l'écran (08/12/2026) : le message va dans la console.
  function toast(msg){ console.info('[OLDA]', msg); }

  // UN SEUL ONGLET SONNE (26/11/2026). Chaque appli ouverte (BAT Studio, planning, laser, cotes, Dashboard)
  // a sa bulle et sa connexion : un message urgent sonnait et s'imposait dans toutes à la fois, toutes les 20 s.
  // Les applis n'ont pas la même adresse : elles ne peuvent pas se parler entre elles. C'est BAT Studio, qui
  // voit toutes les connexions de chacun, qui désigne l'onglet « chef » : le dernier qu'on a regardé.
  // Lui seul sonne et ouvre « … t'écrit » ; les autres affichent, en silence.
  // Sans WebSocket (BAT Studio local, relevé), ou avec un BAT Studio qui ne le dit pas : chaque onglet est chef.
  let ongletChef = true;
  const onglet = Math.random().toString(36).slice(2, 12);
  // Le son ne part qu'après un premier geste sur la page (règle des navigateurs). L'ouvrir fige Chrome 200 ms tant que la carte son
  // dort (mesuré le 31/12/2026 : le premier clic droit attendait) : on la réveille d'abord sans bloquer, on l'ouvre ensuite (1 ms).
  let audio = null, reveil = null;
  const ouvrirSon = () => { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); } catch (_) {} };
  const debloquer = () => {
    if (audio) return ouvrirSon();
    reveil ||= Promise.race([navigator.mediaDevices?.enumerateDevices?.(), new Promise(ok => setTimeout(ok, 3000))]).then(ouvrirSon, ouvrirSon);
  };
  addEventListener('pointerdown', debloquer, { passive: true, capture: true });
  addEventListener('keydown', debloquer, { capture: true });
  function sonner(){
    if (!ongletChef || !audio || audio.state !== 'running') return;
    const t0 = audio.currentTime + .02;
    [[880, 0], [659, .22], [880, .7], [659, .92]].forEach(([f, d]) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + d); g.gain.linearRampToValueAtTime(.32, t0 + d + .02); g.gain.exponentialRampToValueAtTime(.001, t0 + d + .6);
      o.connect(g).connect(audio.destination); o.start(t0 + d); o.stop(t0 + d + .65);
    });
  }

  // ---------- La bulle : l'équipe se parle en direct (BAT Studio, /api/chat) ----------
  // Une seule conversation pour tous. En ligne, BAT Studio pousse chaque message par WebSocket
  // (et dit qui est là, qui écrit) ; si le WebSocket ne passe pas (BAT Studio local), on relève.
  // La bulle se déplace d'un doigt (par son en-tête, ou la pastille réduite) et garde sa place sur l'appareil.
  const LS_CHAT = 'olda_chat', LS_CHAT_POS = 'olda_chat_pos', LS_CHAT_VU = 'olda_chat_vu';
  const chat = $('#chat'), chatOrb = $('#chat-orb'), chatPanel = $('#chat-panel'), chatList = $('#chat-list');
  const chatTxt = $('#chat-txt'), chatSend = $('#chat-send'), chatEtat = $('#chat-etat');
  const ORB = 56, MARGE = 12, AIMANT = 40;   // à moins de 40 px d'un bord, elle s'y colle
  // BAS À DROITE (24/11/2026, Charlie : « les 3 bulles par défaut en bas à droite, toujours déplaçables ») :
  // la première fois, discussion, To Do List puis Tâches se rangent de droite à gauche le long du bas ;
  // plus de place à gauche, la suivante monte au-dessus. Ensuite chacune reste où on la lâche.
  // La place du premier jour se prend bulle visible (vraie taille) et se garde tout de suite : bouger l'une ne déplace pas les autres.
  // PLACE_V : une place gardée d'avant cette règle est oubliée une fois (taille et ouverture restent).
  const PLACE_V = 2, ECART = 16;
  // AU DOIGT (30/11/2026, iPhone et tablette) : rien ne s'ouvre d'office, et une place gardée d'avant est oubliée une fois (réduite, en bas à droite).
  const TACTILE = matchMedia('(pointer:coarse)').matches, OUVRIR_SEUL = DASHBOARD && !TACTILE;
  const lirePos = (cle, base) => {
    const s = store.get(cle) || {};
    if (s.v !== PLACE_V || (TACTILE && !s.t)) { delete s.x; delete s.y; }
    if (TACTILE && !s.t) delete s.ouvert;
    return Object.assign(base, s, { v: PLACE_V }, TACTILE ? { t: 1 } : {});
  };
  // La première laisse 54 px sous sa pastille (les avatars en ligne sous la discussion), 24 px sous un panneau ;
  // les suivantes s'alignent sur le bas de leur voisine.
  // CLAVIER OUVERT (iPhone, tablette) : la fenêtre ne change pas de taille, seule la partie visible rétrécit.
  // Le panneau où l'on écrit se pose dans cette partie (et s'y réduit s'il le faut) ; sa place gardée ne bouge pas.
  function horsClavier(boite, panel, y){
    const vv = window.visualViewport, champ = root.activeElement;
    const ecrit = vv && champ && boite.contains(champ) && /^(INPUT|TEXTAREA)$/.test(champ.tagName) && innerHeight - vv.height > 80;
    if (!ecrit) { if (panel.style.maxHeight) panel.style.maxHeight = ''; return y; }
    const haut = vv.offsetTop + 8, bas = vv.offsetTop + vv.height - 8;
    panel.style.maxHeight = Math.round(bas - haut) + 'px';
    const h = Math.min(panel.offsetHeight, bas - haut);
    return Math.max(haut, Math.min(y, bas - h));
  }
  // LA COLONNE DE DROITE (mise en page commune OLDA, 01/12/2026) : c'est l'inspecteur, son pied porte
  // l'action qui garde (Enregistrer, Générer le devis). Les bulles ne s'y posent jamais : leur bord droit
  // est le bord gauche de cette colonne. Sans colonne de droite (ou en dessous de 960 px), le bord de l'écran.
  function bordDroit(){
    const d = innerWidth > 960 && document.querySelector('.olda-cote--droite');
    const r = d && d.offsetParent !== null ? d.getBoundingClientRect() : null;
    return r && r.width > 0 ? Math.round(r.left) : innerWidth;
  }
  function poserRappel(){ const r = root.getElementById ? root.getElementById('rappel') : null; if (r) r.style.right = (innerWidth - bordDroit() + 2) + 'px'; }
  // LA PLACE DONNÉE PAR L'APPLI (10/12/2026, Gabarit OLDA : la bulle tombait sur une place de la plaque) : une appli peut garder un coin
  // libre pour la pastille, un élément [data-bulle-place]. Tant qu'on ne l'a pas tirée à la main dans cette appli, elle s'y pose, centrée,
  // et l'y suit quand la fenêtre change ; tirée à la main (chatPos.main), elle reste où on la lâche. Sans cet élément, rien ne change.
  function placeAppli(){
    const e = document.querySelector('[data-bulle-place]');
    const r = e && e.offsetParent !== null ? e.getBoundingClientRect() : null;
    return r && r.width > 0 ? { x: Math.round(r.left + (r.width - ORB) / 2), y: Math.round(r.top + (r.height - ORB) / 2) } : null;
  }
  function enBasADroite(voisin, w, h){
    if (!voisin) return { x: bordDroit() - w - 24, y: innerHeight - h - (h <= ORB ? 54 : 24) };
    const x = voisin.x - ECART - w;
    return x >= MARGE ? { x, y: voisin.y + voisin.h - h } : { x: bordDroit() - w - 24, y: voisin.y - ECART - h };
  }
  let msgs = [], chatWs = null, chatEssais = 0, chatSonde = null, chatRetry = null, chatMode = 'ws';
  let presents = [], tapeurs = new Map(), derniereTape = 0, chatAffiches = new Set(), chatChoix = null;
  let pauses = {}, chatUrgent = false, chatTache = false;   // qui est en « Ne pas déranger » (jusqu'à quand) ; le prochain message est-il urgent ?
  const enPause = id => !!id && Date.parse(pauses[id]) > Date.now();
  // L'heure du dernier message vu, conversation par conversation ({ tous: 1795…, julien: 1795…, … }).
  // (24/11/2026) Avant, on retenait son id : à la reconnexion le serveur ne renvoie que les 80 derniers
  // messages, l'id sorti de la liste (ou supprimé), tout le fil redevenait « non lu » et la pastille rouge restait.
  // Un ancien id se relit en heure : il commence par l'instant d'envoi, en base 36.
  const heureId = id => { const t = parseInt(String(id || '').slice(0, 8), 36); return t > 1.6e12 && t < 4e12 ? t : 0; };
  let chatVu = (() => { const v = store.get(LS_CHAT_VU); return v && typeof v === 'object' ? v : {}; })();
  for (const [fil, v] of Object.entries(chatVu)) if (typeof v !== 'number') chatVu[fil] = heureId(v);
  let chatPour = 'tous';   // à qui part le prochain message : l'équipe, ou une seule personne
  // Le cache est rangé au nom de la personne au poste : un message privé ne s'affiche jamais chez un autre prénom.
  { const c = store.get(LS_CHAT); if (c && c.qui === me()?.id && Array.isArray(c.msgs)) msgs = c.msgs; }

  // --- Place à l'écran : une position (coin haut-gauche), bornée à la fenêtre ---
  const chatPos = lirePos(LS_CHAT_POS, { x: null, y: null, ouvert: OUVRIR_SEUL });
  const taille = () => chatPos.ouvert ? { w: chatPanel.offsetWidth || 372, h: chatPanel.offsetHeight || 520 } : { w: ORB, h: ORB };
  function borner(){
    const { w, h } = taille(), vw = innerWidth, vh = innerHeight;
    if (barreOn) { if (chatPos.ouvert && !chatPos.main) { const a = sousIcone(barreChat, w); if (a) Object.assign(chatPos, a); } }
    else if (!chatPos.main && !chatPos.ouvert) { const p = placeAppli(); if (p) Object.assign(chatPos, p); }
    if (chatPos.x == null) { if (chat.hidden || vw < 200 || vh < 200) return; Object.assign(chatPos, enBasADroite(null, w, h)); store.set(LS_CHAT_POS, chatPos); }   // fenêtre pas encore dimensionnée : on attend le resize
    chatPos.x = Math.min(Math.max(MARGE, chatPos.x), Math.max(MARGE, (barreOn ? innerWidth : bordDroit()) - w - MARGE));   // tombé de la barre : sous son icône, au-dessus de la colonne de droite
    chatPos.y = Math.min(Math.max(MARGE, chatPos.y), Math.max(MARGE, vh - h - MARGE));
  }
  // Tout en bas de l'écran (une place d'appli, ou lâchée là), les avatars en ligne passent à gauche de la pastille : dessous, ils seraient coupés.
  function placer(){ borner(); poserRappel(); chat.classList.toggle('au-bas', chatPos.y + ORB + 34 > innerHeight); chat.style.transform = `translate3d(${Math.round(chatPos.x)}px,${Math.round(horsClavier(chat, chatPanel, chatPos.y))}px,0)`; }
  const garderPos = () => store.set(LS_CHAT_POS, chatPos);
  const rectChat = () => !chat.hidden && chatPos.x != null ? { x: chatPos.x, y: chatPos.y, ...taille() } : null;
  // Ouvrir / réduire : le panneau pousse vers le milieu de l'écran depuis la pastille, et inversement.
  function basculer(ouvrir){
    if (ouvrir === chatPos.ouvert) return;
    const vw = innerWidth, vh = innerHeight;
    if (ouvrir) {
      if (barreOn) delete chatPos.main;   // depuis la barre : le panneau tombe sous son icône
      const droite = barreOn || chatPos.x + ORB / 2 > vw / 2, bas = !barreOn && chatPos.y + ORB / 2 > vh / 2;
      chatPos.ouvert = true; chat.classList.remove('is-min');
      const { w, h } = taille();
      chatPanel.style.setProperty('--ox', droite ? '100%' : '0'); chatPanel.style.setProperty('--oy', bas ? '100%' : '0');
      chatPos.x = droite ? chatPos.x + ORB - w : chatPos.x; chatPos.y = bas ? chatPos.y + ORB - h : chatPos.y;
      placer(); lireTout();
      if (matchMedia('(hover:hover)').matches) chatTxt.focus({ preventScroll: true });
      chatList.scrollTop = chatList.scrollHeight;
    } else {
      const { w, h } = taille();
      const droite = chatPos.x + w / 2 > vw / 2, bas = chatPos.y + h / 2 > vh / 2;
      chatPos.ouvert = false; chat.classList.add('is-min');
      chatPos.x = droite ? chatPos.x + w - ORB : chatPos.x; chatPos.y = bas ? chatPos.y + h - ORB : chatPos.y;
      placer();
    }
    garderPos(); majBarre();
  }

  // --- Glisser : au-delà de 5 px c'est un déplacement, sinon un simple toucher ---
  let glisse = null, vientDeGlisser = false;
  function prise(e){
    const bt = e.target.closest('button');
    if (e.button > 0 || (bt && bt !== e.currentTarget)) return;   // un bouton intérieur se touche ; la bulle elle-même se saisit tout de suite
    glisse = { id: e.pointerId, x0: e.clientX, y0: e.clientY, px: chatPos.x, py: chatPos.y, bouge: false, cible: e.currentTarget };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function deplacer(e){
    if (!glisse || e.pointerId !== glisse.id) return;
    const dx = e.clientX - glisse.x0, dy = e.clientY - glisse.y0;
    if (!glisse.bouge && Math.hypot(dx, dy) < 2) return;
    if (!glisse.bouge) { glisse.bouge = true; chatPos.main = 1; chat.classList.add('drag'); chat.style.transition = 'none'; }   // tirée à la main : la place de l'appli ne la reprend plus
    chatPos.x = glisse.px + dx; chatPos.y = glisse.py + dy;
    placer();
  }
  function lacher(e){
    if (!glisse || e.pointerId !== glisse.id) return;
    const bouge = glisse.bouge; glisse = null; chat.classList.remove('drag');
    if (!bouge) return;
    vientDeGlisser = true; setTimeout(() => { vientDeGlisser = false; }, 0);
    // Elle reste où on la lâche ; tout près d'un bord, un aimant la colle contre lui.
    borner();
    const { w, h } = taille(), dX = bordDroit() - w - MARGE, dY = innerHeight - h - MARGE;
    const colle = v => v - MARGE < AIMANT ? MARGE : null;
    const x = colle(chatPos.x) ?? (dX - chatPos.x < AIMANT ? dX : chatPos.x);
    const y = colle(chatPos.y) ?? (dY - chatPos.y < AIMANT ? dY : chatPos.y);
    chat.style.transition = (x !== chatPos.x || y !== chatPos.y) && !reduced.matches ? 'transform .45s cubic-bezier(.34,1.4,.64,1)' : '';
    chatPos.x = x; chatPos.y = y;
    placer(); garderPos();
  }
  for (const poignee of [chatOrb, $('#chat-head')]) {
    poignee.addEventListener('pointerdown', prise);
    poignee.addEventListener('pointermove', deplacer);
    poignee.addEventListener('pointerup', lacher);
    poignee.addEventListener('pointercancel', lacher);
  }
  chat.addEventListener('transitionend', () => { chat.style.transition = ''; });
  chatOrb.onclick = () => { if (!vientDeGlisser && !appuiLongPris()) basculer(true); };
  $('#chat-x').onclick = () => basculer(false);
  chatPanel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); basculer(false); (barreOn ? barreChat : chatOrb).focus(); } });
  addEventListener('resize', () => { if (!chat.hidden) { appliquerTaille(); placer(); } if (!todo.hidden) placerT(); });
  addEventListener('load', () => { if (!chat.hidden && !chatPos.main) placer(); });   // la place de l'appli, une fois sa page dessinée
  // Le clavier monte ou descend, un champ prend ou perd la main : chaque panneau ouvert se repose.
  let replacer = 0;
  const toutReplacer = () => { cancelAnimationFrame(replacer); replacer = requestAnimationFrame(() => { if (!chat.hidden) placer(); if (!todo.hidden) placerT(); }); };
  window.visualViewport?.addEventListener('resize', toutReplacer);
  window.visualViewport?.addEventListener('scroll', toutReplacer);
  root.addEventListener('focusin', toutReplacer);
  root.addEventListener('focusout', () => setTimeout(toutReplacer, 50));

  // --- Taille : on tire un bord ou un coin du panneau ouvert ; elle est gardée sur l'appareil ---
  const BORD = 8, COIN = 20, MIN_W = 380, MIN_H = 360;
  function appliquerTaille(){
    if (!chatPos.w) return;
    chatPanel.style.width = Math.max(MIN_W, Math.min(chatPos.w, innerWidth - 2 * MARGE)) + 'px';
    chatPanel.style.height = Math.max(MIN_H, Math.min(chatPos.h, innerHeight - 2 * MARGE)) + 'px';
  }
  // Quel bord est sous le doigt : 'n', 'se', 'w'… ou '' au milieu.
  function zoneBord(e){
    const r = chatPanel.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    // Les coins sont arrondis : on les attrape un peu plus loin du bord.
    const coin = (x < COIN || x > r.width - COIN) && (y < COIN || y > r.height - COIN), b = coin ? COIN : BORD;
    return (y < b ? 'n' : y > r.height - b ? 's' : '') + (x < b ? 'w' : x > r.width - b ? 'e' : '');
  }
  const CURSEUR = { n: 'ns', s: 'ns', e: 'ew', w: 'ew', ne: 'nesw', sw: 'nesw', nw: 'nwse', se: 'nwse' };
  let tire = null;
  chatPanel.addEventListener('pointermove', e => {
    if (tire) {
      const dx = e.clientX - tire.x0, dy = e.clientY - tire.y0, z = tire.zone;
      let { x, y, w, h } = tire;
      const maxW = innerWidth - 2 * MARGE, maxH = innerHeight - 2 * MARGE;
      if (z.includes('e')) w = Math.min(Math.max(MIN_W, w + dx), innerWidth - MARGE - x);
      if (z.includes('s')) h = Math.min(Math.max(MIN_H, h + dy), innerHeight - MARGE - y);
      if (z.includes('w')) { const nw = Math.min(Math.max(MIN_W, w - dx), x + w - MARGE, maxW); x += w - nw; w = nw; }
      if (z.includes('n')) { const nh = Math.min(Math.max(MIN_H, h - dy), y + h - MARGE, maxH); y += h - nh; h = nh; }
      chatPos.w = w; chatPos.h = h; chatPos.x = x; chatPos.y = y;
      appliquerTaille(); placer();
      return;
    }
    if (e.pointerType === 'mouse') { const z = zoneBord(e); chatPanel.style.cursor = z ? CURSEUR[z] + '-resize' : ''; }
  });
  chatPanel.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const zone = zoneBord(e); if (!zone) return;
    e.preventDefault(); e.stopPropagation();
    tire = { zone, x0: e.clientX, y0: e.clientY, x: chatPos.x, y: chatPos.y, w: chatPanel.offsetWidth, h: chatPanel.offsetHeight };
    chatPanel.setPointerCapture(e.pointerId); chat.classList.add('taille'); chat.style.transition = 'none';
  }, true);
  const lacherTaille = () => { if (!tire) return; tire = null; chat.classList.remove('taille'); chat.style.transition = ''; garderPos(); };
  chatPanel.addEventListener('pointerup', lacherTaille);
  chatPanel.addEventListener('pointercancel', lacherTaille);
  appliquerTaille();

  // --- Affichage ---
  const heure = iso => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const jour = iso => {
    const d = new Date(iso), a = new Date(); a.setHours(0, 0, 0, 0);
    const j = Math.round((a - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    return j === 0 ? 'Aujourd’hui' : j === 1 ? 'Hier' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  };
  const profilDe = id => PROFILES.find(x => x.id === id);
  // Comme WhatsApp : la conversation d'équipe, puis une conversation par personne.
  // Un message appartient au fil « tous », ou au fil de l'autre personne (qu'il vienne d'elle ou de moi).
  const filDe = m => { const p = me(); return !m.pour || m.pour === 'tous' ? 'tous' : m.de === p?.id ? m.pour : m.de; };
  // LE TEST À IMPRIMER (16/12/2026, BAT Studio : « un test, ça ne laisse aucune trace dans le planning ») : pris sur la
  // tablette, qui n'a pas Fast White, il arrive ici chez Charlie avec sa fiche (`bat-<projet>-essai`). Le bouton ouvre
  // Fast White du poste sur elle ; l'auteur ne l'a pas (sa tablette n'imprime pas), sauf dans la conversation d'équipe.
  function boutonPlanche(m, moi){
    if (!/^bat-[\w-]{1,60}$/.test(m.planche || '') || (moi && m.pour !== 'tous')) return [];
    const a = el('a', 'chat-planche');
    a.href = `http://127.0.0.1:47831/bat?id=${encodeURIComponent(m.planche)}&zone=test&auto=1`;
    a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Imprimer le test dans Fast White';
    // Ce bouton est sur la page du Dashboard, que barre.js ne suit pas : son onglet Fast White, jamais un onglet du navigateur
    // de plus (22/12/2026, Charlie : « quand je l'ouvre ça m'ouvre une nouvelle page […] ça s'ouvre pas comme les autres APP »).
    a.onclick = e => {
      if (!window.oldaOuvrir || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); window.oldaOuvrir(a.href);
    };
    return [a];
  }
  // LE LIEN DU CLIENT (18/12/2026, Charlie : « elle doit pouvoir copier le lien du client à coller dans WhatsApp, et uniquement le
  // lien ») : un BAT prêt arrive chez Mélina avec son lien (`copie`, BAT Studio messageBatPret). Le bouton ne copie que lui.
  function boutonLien(m){
    if (!/^https:\/\/[^\s"'<>]+$/.test(m.copie || '')) return [];
    const b = el('button', 'chat-planche'); b.type = 'button'; b.textContent = 'Copier le lien';
    b.onclick = async () => {
      const ok = await copierTexte(m.copie);
      b.textContent = ok ? 'Lien copié' : 'Copie refusée : réessaie';
      clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = 'Copier le lien'; }, 3000);
    };
    return [b];
  }
  // Le presse-papiers peut être refusé (dans un cadre) : la vieille méthode prend le relais.
  async function copierTexte(t){
    try { await navigator.clipboard.writeText(t); return true; } catch (_) {}
    const z = el('textarea'); z.value = t; z.style.cssText = 'position:fixed;opacity:0';
    root.append(z); z.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
    z.remove(); return ok;
  }
  function renderChat(){
    const p = me(); if (!p) return;
    const enBas = chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 80;
    const out = []; let jourAvant = '';
    const liste = msgs.filter(m => filDe(m) === chatPour);
    liste.forEach((m, i, msgs) => {
      const j = jour(m.at);
      if (j !== jourAvant) { const d = el('div', 'chat-day'); d.textContent = j; out.push(d); jourAvant = j; }
      const av = msgs[i - 1], ap = msgs[i + 1], proche = (a, b) => a && b && a.de === b.de && Math.abs(Date.parse(b.at) - Date.parse(a.at)) < 5 * 60000 && jour(a.at) === jour(b.at);
      const de = profilDe(m.de), moi = m.de === p.id;
      const row = el('div', 'chat-m' + (moi ? ' moi' : '') + (proche(av, m) ? '' : ' debut') + (proche(m, ap) ? '' : ' fin') + (m.wait ? ' wait' : '') + (m.rate ? ' rate' : '') + (chatAffiches.has(m.id) ? '' : ' neuf'));
      row.style.setProperty('--a', de ? de.tint : '91,107,120');
      const prive = m.pour && m.pour !== 'tous';
      const b = el('div', 'chat-b');
      // Le prénom au-dessus des bulles, seulement dans la conversation d'équipe.
      if (!moi && !prive && !proche(av, m)) { const n = el('small'); n.textContent = de ? de.name : '?'; b.append(n); }
      const t = el('time'); t.dateTime = m.at; t.textContent = m.rate ? 'Non envoyé · toucher pour réessayer' : heure(m.at);
      // Mon message privé : l'autre l'a-t-il lu ?
      if (moi && prive && !m.wait && !m.rate) { const v = el('span', m.lu ? 'vu' : ''); v.textContent = m.lu ? ` · ✓✓ Lu ${heure(m.lu)}` : ' · ✓ Pas encore lu'; t.append(v); }
      if (m.urgent) { const u = el('span', 'chat-tag'); u.textContent = 'Urgent'; b.append(u); }
      if (m.vocal) b.append(lecteurVocal(m), t);
      else b.append(document.createTextNode(m.texte), ...boutonPlanche(m, moi), ...boutonLien(m), t);
      if (moi && !m.wait && !m.rate) {
        if (m.id === chatChoix) row.classList.add('choix');
        b.onclick = e => { if (e.target.closest('button,audio,input')) return; chatChoix = chatChoix === m.id ? null : m.id; renderChat(); };
        const x = el('button', 'chat-suppr'); x.type = 'button'; x.textContent = 'Supprimer';
        x.setAttribute('aria-label', 'Supprimer ce message pour tout le monde');
        x.onclick = () => supprimerMsg(m);
        row.append(x);
      }
      if (m.rate) {
        row.style.cursor = 'pointer';
        row.onclick = () => { msgs = msgs.filter(x => x !== m); m.vocal ? envoyerVocal(m._blob, m.vocal.duree, m.pour, !!m.urgent) : envoyer(m.texte, m.pour, !!m.urgent); };
      }
      row.prepend(de ? avatar(de) : el('span', 'avatar'), b);
      out.push(row);
    });
    if (!liste.length) {
      const v = el('p', 'chat-vide'), dest = profilDe(chatPour);
      v.textContent = dest ? `Aucun message avec ${dest.name} pour l’instant.` : 'Aucun message pour l’instant.';
      out.push(v);
    }
    const filAvant = chatList.dataset.fil;
    chatList.replaceChildren(...out);
    chatList.dataset.fil = chatPour;
    chatAffiches = new Set(msgs.map(m => m.id));
    if (enBas || filAvant !== chatPour || liste.at(-1)?.de === p.id) chatList.scrollTop = chatList.scrollHeight;
    majEtat(); majNonLus();
  }
  function majEtat(){
    const p = me(); if (!p) return;
    const autres = PROFILES.filter(x => x.id !== p.id);
    // « écrit… » : dans l'équipe, ceux qui écrivent à l'équipe ; en privé, seulement l'autre, s'il m'écrit.
    const dest = profilDe(chatPour);
    const ecrit = [...tapeurs.entries()].filter(([id, t]) => id !== p.id && (dest ? id === dest.id && t.prive : !t.prive)).map(([id]) => profilDe(id)?.name).filter(Boolean);
    chatEtat.classList.toggle('tape', !!ecrit.length);
    const la = autres.filter(x => presents.includes(x.id)).map(x => x.name);
    chatOrb.classList.toggle('is-live', la.length > 0);
    let en = chatOrb.querySelector('.chat-en');
    // Pas sur le Dashboard (25/11/2026, Charlie : « je ne veux plus que les bulles en ligne apparaissent sur le dashboard »).
    if (!la.length || DASHBOARD) en?.remove();
    else { en = en || chatOrb.appendChild(el('span', 'chat-en')); en.replaceChildren(...autres.filter(x => presents.includes(x.id)).map(x => avatar(x))); }
    chatEtat.classList.remove('en');
    if (ecrit.length) { chatEtat.textContent = `${ecrit.join(' et ')} ${ecrit.length > 1 ? 'écrivent' : 'écrit'}…`; return; }
    chatEtat.classList.toggle('pause', enPause(p.id) || (!!dest && enPause(dest.id)));
    if (enPause(p.id)) { chatEtat.textContent = `Ne pas déranger · jusqu’à ${heure(pauses[p.id])}`; return; }
    if (dest && enPause(dest.id)) { chatEtat.textContent = `En pause jusqu’à ${heure(pauses[dest.id])}`; return; }
    chatEtat.classList.toggle('en', chatMode !== 'coupe' && la.length > 0);
    chatEtat.textContent = chatMode === 'coupe' ? 'Reconnexion…' : la.length ? `● En ligne : ${la.join(', ')}` : '';
  }
  // Non lus d'une conversation : les messages des autres arrivés après le dernier vu de ce fil.
  // Un message privé confirmé « Lu » (ici, sur un autre appareil ou une autre appli) ne compte plus.
  const vuA = fil => Number(chatVu[fil]) || 0;
  function nonLus(fil){
    const p = me(), vu = vuA(fil);
    return msgs.filter(m => filDe(m) === fil && !m.wait && m.de !== p?.id && !(m.pour === p?.id && m.lu) && Date.parse(m.at) > vu).length;
  }
  function majNonLus(){
    const p = me(); if (!p) return;
    const n = ['tous', ...PROFILES.filter(x => x.id !== p.id).map(x => x.id)].reduce((t, f) => t + nonLus(f), 0);
    renderPour();
    const c = $('#chat-n'); c.hidden = !n || chatPos.ouvert; c.textContent = n > 9 ? '9+' : String(n);
    chatOrb.classList.toggle('has-new', !!n);
    chatOrb.setAttribute('aria-label', n ? `Discussion de l'équipe : ${n} message${n > 1 ? 's' : ''} non lu${n > 1 ? 's' : ''}` : 'Ouvrir la discussion de l’équipe');
    majBarre();
  }
  function lireTout(){
    const dernier = msgs.filter(m => !m.wait && filDe(m) === chatPour).at(-1);
    if (dernier && chatPos.ouvert && !document.hidden) {
      const t = Date.parse(dernier.at) || 0;
      if (t > vuA(chatPour)) { chatVu[chatPour] = t; store.set(LS_CHAT_VU, chatVu); }
      // Un message privé discret est « Lu » dès que sa conversation est sous mes yeux (l'urgent, lui, se confirme).
      const p = me();
      msgs.filter(m => filDe(m) === chatPour && m.pour === p?.id && m.lu === null && !m.urgent && !m.wait).forEach(confirmerLu);
    }
    majNonLus();
  }
  function confirmerLu(m){
    const p = me(); if (!p) return;
    m.lu = new Date().toISOString();   // aussitôt chez moi ; le serveur confirme et prévient l'auteur
    garderChat();
    if (chatWs?.readyState === 1) chatWs.send(JSON.stringify({ type: 'lu', id: m.id }));
    else fetch(`${BAT_API}/api/chat/lu/${encodeURIComponent(m.id)}?qui=${encodeURIComponent(p.id)}`, { method: 'POST' }).catch(() => {});
  }
  // Retirer mon message : aussitôt chez moi, le serveur le retire chez les autres.
  function supprimerMsg(m){
    const p = me(); if (!p || m.de !== p.id) return;
    chatChoix = null; msgs = msgs.filter(x => x !== m); garderChat(); renderChat();
    if (chatWs?.readyState === 1) chatWs.send(JSON.stringify({ type: 'suppr', id: m.id }));
    else fetch(`${BAT_API}/api/chat/suppr/${encodeURIComponent(m.id)}?qui=${encodeURIComponent(p.id)}`, { method: 'POST' }).catch(() => {});
  }
  const garderChat = () => store.set(LS_CHAT, { qui: me()?.id, msgs: msgs.filter(m => !m.wait && !m.rate).slice(-200) });
  // Un « toc » discret, différent du ding-dong des notifications.
  function toc(){
    if (!ongletChef || !audio || audio.state !== 'running') return;
    const t0 = audio.currentTime + .01, o = audio.createOscillator(), g = audio.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(740, t0); o.frequency.exponentialRampToValueAtTime(1110, t0 + .09);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(.14, t0 + .015); g.gain.exponentialRampToValueAtTime(.001, t0 + .28);
    o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + .3);
  }

  // --- Recevoir ---
  function recevoir(m){
    const p = me();
    const k = m.cle ? msgs.findIndex(x => x.wait && x.cle === m.cle) : -1;
    if (k >= 0) { msgs[k] = m; chatAffiches.add(m.id); }
    else if (!msgs.some(x => x.id === m.id)) {
      msgs.push(m);
      if (p && m.de !== p.id) { clearTimeout(tapeurs.get(m.de)?.t); tapeurs.delete(m.de); if ((!chatPos.ouvert || document.hidden || filDe(m) !== chatPour) && !enPause(p.id) && !m.urgent) toc(); }
    }
    msgs = msgs.slice(-200); garderChat(); renderChat(); lireTout(); aLire();
  }
  function fusionner(liste){
    const enAttente = msgs.filter(m => m.wait || m.rate);
    msgs = [...liste, ...enAttente.filter(m => !liste.some(x => x.cle && x.cle === m.cle))];
    garderChat(); renderChat(); lireTout(); aLire();
  }
  function connecter(){
    const p = me(); if (!p) return;
    clearTimeout(chatRetry); clearInterval(chatSonde); chatSonde = null;
    if (chatWs) { chatWs.onclose = null; chatWs.close(); chatWs = null; }
    let ws;
    try { ws = new WebSocket(BAT_API.replace(/^http/, 'ws') + '/api/chat/ws?qui=' + encodeURIComponent(p.id) + '&onglet=' + onglet + (document.hidden ? '' : '&vu=1')); } catch (_) { return sonder(); }
    chatWs = ws; let ouvert = false;
    ws.onopen = () => { ouvert = true; chatEssais = 0; chatMode = 'ws'; majEtat(); };
    ws.onmessage = ev => {
      let e; try { e = JSON.parse(ev.data); } catch (_) { return; }
      if (e.type === 'tout') { presents = e.presents || []; pauses = e.pauses || {}; fusionner(e.messages || []); }
      else if (e.type === 'pauses') { pauses = e.pauses || {}; majPause(); }
      else if (e.type === 'msg') recevoir(e.msg);
      else if (e.type === 'presents') { presents = e.presents || []; majEtat(); renderPour(); }
      else if (e.type === 'tape') { clearTimeout(tapeurs.get(e.de)?.t); tapeurs.set(e.de, { prive: !!e.prive, t: setTimeout(() => { tapeurs.delete(e.de); majEtat(); }, 4000) }); majEtat(); }
      else if (e.type === 'suppr') { const n = msgs.length; msgs = msgs.filter(x => x.id !== e.id); if (msgs.length !== n) { garderChat(); renderChat(); majNonLus(); } }
      else if (e.type === 'lu') { const m = msgs.find(x => x.id === e.id); if (m) { m.lu = e.lu; garderChat(); renderChat(); aLire(); } }   // lu dans un autre onglet : ici aussi, c'est fini
      else if (e.type === 'refus') { const m = msgs.find(x => x.cle === e.cle); if (m) { m.wait = false; m.rate = true; renderChat(); } }
      else if (e.type === 'chef') { if (ongletChef !== !!e.chef) { ongletChef = !!e.chef; aLire(); } }
    };
    ws.onclose = () => {
      if (chatWs !== ws) return;
      chatWs = null; presents = []; ongletChef = true;   // seul, on redevient son propre chef
      // Jamais ouvert : pas de WebSocket ici (BAT Studio local) → on relève. Sinon on se reconnecte, de plus en plus calmement.
      if (!ouvert && chatEssais === 0) return sonder();
      chatMode = 'coupe'; majEtat();
      chatRetry = setTimeout(connecter, Math.min(15000, 1000 * 2 ** chatEssais++));
    };
  }
  async function relire(){
    try {
      const dernier = msgs.filter(m => !m.wait && !m.rate).at(-1);
      const r = await fetch(`${BAT_API}/api/chat?qui=${encodeURIComponent(me()?.id || '')}${dernier ? '&depuis=' + encodeURIComponent(dernier.id) : ''}`, { cache: 'no-store' });
      if (!r.ok) return;
      const { messages = [], pauses: pz } = await r.json();
      if (pz && JSON.stringify(pz) !== JSON.stringify(pauses)) { pauses = pz; majPause(); }
      messages.forEach(recevoir);
    } catch (_) {}
  }
  function sonder(){
    chatMode = 'sonde'; majEtat(); relire();
    chatSonde = setInterval(() => { if (!document.hidden || Date.now() % 15000 < 2500) relire(); }, 2500);
    // Le direct retenté chaque minute (12/12/2026) : un seul échec au démarrage (Mac qui sort de veille, réseau
    // pas encore là) laissait la bulle relever toutes les 2,5 s toute la journée. connecter() arrête la relève.
    chatRetry = setTimeout(connecter, 60000);
  }

  // --- Écrire ---
  // --- À qui ---
  function choisirPour(id){
    const p = me();
    chatPour = id && id !== 'tous' && id !== p?.id && profilDe(id) ? id : 'tous';
    renderChat(); lireTout();
    if (chatPos.ouvert && matchMedia('(hover:hover)').matches && !enregistreur) chatTxt.focus({ preventScroll: true });
  }
  function renderPour(){
    const p = me(); if (!p) return;
    const choix = [{ id: 'tous', name: 'Équipe', tint: ardoise() }, ...PROFILES.filter(x => x.id !== p.id)];
    $('#chat-pour').replaceChildren(...choix.map(x => {
      const b = el('button', (x.id === 'tous' ? 'tous' : '') + (presents.includes(x.id) ? ' en-ligne' : '') + (enPause(x.id) ? ' en-pause' : '')); b.type = 'button'; b.setAttribute('role', 'tab');
      b.setAttribute('aria-checked', String(chatPour === x.id)); b.setAttribute('aria-selected', String(chatPour === x.id));
      b.style.setProperty('--a', ardoise());
      const n = nonLus(x.id);
      b.title = (x.id === 'tous' ? 'L’équipe' : x.name + (enPause(x.id) ? ` · en pause jusqu’à ${heure(pauses[x.id])}` : presents.includes(x.id) ? ' · en ligne' : '')) + (n ? ` · ${n} non lu${n > 1 ? 's' : ''}` : '');
      const s = el('span');
      if (x.id === 'tous') s.innerHTML = SVG('<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.5a3.2 3.2 0 0 1 0 6.2"/><path d="M18 14.5a6 6 0 0 1 3 5.5"/>');
      else s.append(avatar(x));
      const nom = el('i', 'nom'); nom.textContent = x.name; s.append(nom);
      b.append(s);
      if (n && chatPour !== x.id) { const c = el('span', 'fil-n'); c.textContent = n > 9 ? '9+' : String(n); b.append(c); }
      b.onclick = () => choisirPour(x.id);
      return b;
    }));
    const dest = profilDe(chatPour);
    chat.classList.toggle('prive', !!dest);
    if (!dest) chatUrgent = false;
    if (!chef()) chatTache = false;
    $('#chat-urg').hidden = !dest; $('#chat-urg').setAttribute('aria-pressed', String(chatUrgent));
    $('#chat-tache').hidden = !chef(); $('#chat-tache').setAttribute('aria-pressed', String(chatTache));
    chat.classList.toggle('urgent', chatUrgent); chat.classList.toggle('tache', chatTache);
    chatTxt.placeholder = chatTache ? `Tâche pour ${dest ? dest.name : 'toute l’équipe'}…`
      : !dest ? 'Écrire à l’équipe…' : chatUrgent ? `Urgent pour ${dest.name}…` : `Écrire à ${dest.name}…`;
  }

  // --- Envoyer (texte ou note vocale) ---
  const nouvelleCle = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function partir(m, corps){
    const p = me();
    if (chatWs && chatWs.readyState === 1) {
      chatWs.send(JSON.stringify({ type: 'msg', ...corps, cle: m.cle }));
      setTimeout(() => { if (m.wait) { m.wait = false; m.rate = true; renderChat(); } }, 10000);
      return;
    }
    fetch(`${BAT_API}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ de: p.id, ...corps, cle: m.cle }) })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(({ msg }) => recevoir(msg))
      .catch(() => { m.wait = false; m.rate = true; renderChat(); });
  }
  // Urgent : une fois parti, le bouton se relâche (le suivant redevient discret).
  function prendreUrgent(pour){
    const u = chatUrgent && pour !== 'tous';
    if (chatUrgent) { chatUrgent = false; renderPour(); }
    if (u && enPause(pour)) toast(`${profilDe(pour)?.name} est en pause jusqu’à ${heure(pauses[pour])} : ton message urgent s’affichera à la fin.`);
    return u;
  }
  function envoyer(texte, pour = chatPour, urgent = prendreUrgent(pour)){
    const p = me(); texte = texte.trim(); if (!p || !texte) return;
    const cle = nouvelleCle();
    const m = { id: cle, cle, de: p.id, pour, texte, at: new Date().toISOString(), wait: true };
    if (urgent) m.urgent = true;
    msgs.push(m); renderChat();
    partir(m, { texte, pour, urgent });
  }
  async function envoyerVocal(blob, duree, pour = chatPour, urgent = prendreUrgent(pour)){
    const p = me(); if (!p || !blob) return;
    const cle = nouvelleCle(), local = URL.createObjectURL(blob);
    const m = { id: cle, cle, de: p.id, pour, texte: '', vocal: { id: null, duree, url: local }, _blob: blob, at: new Date().toISOString(), wait: true };
    if (urgent) m.urgent = true;
    msgs.push(m); renderChat();
    try {
      const r = await fetch(`${BAT_API}/api/chat/vocal`, { method: 'POST', headers: { 'Content-Type': blob.type || 'audio/webm' }, body: blob });
      if (!r.ok) throw 0;
      const { id } = await r.json();
      sons.set(id, local);   // déjà là : on ne la retélécharge pas
      partir(m, { texte: '', pour, urgent, vocal: { id, duree } });
    } catch (_) { m.wait = false; m.rate = true; renderChat(); }
  }

  // --- Écouter une note vocale ---
  const sons = new Map();   // id → adresse locale du son (téléchargé une fois)
  const lecteur = new Audio(); let enLecture = null;
  const PLAY = '<path d="M8 5.5v13l11-6.5z"/>', PAUSE = '<rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/>';
  const duree = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  // Une onde propre à chaque note (tirée de son id) : toutes ne se ressemblent pas.
  function onde(graine, n = 26){
    let h = 0; for (const c of String(graine)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return Array.from({ length: n }, (_, i) => { h = (h * 1103515245 + 12345) >>> 0; const base = .25 + ((h >>> 8) % 1000) / 1000 * .75; return Math.round((i < 2 || i > n - 3 ? base * .5 : base) * 100); });
  }
  function lecteurVocal(m){
    const v = m.vocal, w = el('div', 'chat-voc');
    const btn = el('button', 'chat-play'); btn.type = 'button'; btn.setAttribute('aria-label', 'Écouter la note vocale');
    btn.innerHTML = SVG(enLecture?.m === m.id && !lecteur.paused ? PAUSE : PLAY);
    const barres = el('span', 'chat-onde'); barres.setAttribute('aria-hidden', 'true');
    barres.append(...onde(v.id || m.cle).map(h => { const i = el('i'); i.style.height = h + '%'; return i; }));
    const t = el('span', 'chat-voc-t'); t.textContent = duree(v.duree || 0);
    w.append(btn, barres, t);
    w.dataset.m = m.id;
    btn.onclick = async e => {
      e.stopPropagation();
      if (enLecture?.m === m.id) { lecteur.paused ? lecteur.play() : lecteur.pause(); return; }
      let url = v.url || sons.get(v.id);
      if (!url) {
        btn.disabled = true;
        try { const r = await fetch(`${BAT_API}/api/chat/vocal/${v.id}`); if (!r.ok) throw 0; url = URL.createObjectURL(await r.blob()); sons.set(v.id, url); }
        catch (_) { toast('Note vocale introuvable.'); btn.disabled = false; return; }
        btn.disabled = false;
      }
      enLecture = { m: m.id, duree: v.duree };
      lecteur.src = url; lecteur.play().catch(() => {});
    };
    return w;
  }
  function majLecture(){
    root.querySelectorAll('.chat-voc').forEach(w => {
      const actif = enLecture?.m === w.dataset.m;
      w.querySelector('.chat-play').innerHTML = SVG(actif && !lecteur.paused ? PAUSE : PLAY);
      const total = (isFinite(lecteur.duration) && lecteur.duration) || enLecture?.duree || 1;
      const part = actif ? lecteur.currentTime / total : 0;
      const bars = w.querySelectorAll('.chat-onde i');
      bars.forEach((b, k) => b.classList.toggle('lu', actif && k / bars.length < part));
      if (actif) w.querySelector('.chat-voc-t').textContent = duree(lecteur.paused && !lecteur.currentTime ? total : lecteur.currentTime);
    });
  }
  ['play', 'pause', 'timeupdate'].forEach(t => lecteur.addEventListener(t, majLecture));
  lecteur.addEventListener('ended', () => { const fini = enLecture; enLecture = null; majLecture(); if (fini) { const w = root.querySelector(`.chat-voc[data-m="${CSS.escape(fini.m)}"] .chat-voc-t`); if (w) w.textContent = duree(fini.duree || 0); } });

  // --- Enregistrer une note vocale : un toucher pour commencer, ↑ pour l'envoyer, la corbeille pour l'oublier ---
  const MAX_VOCAL = 180;
  let enregistreur = null, flux = null, morceaux = [], debutRec = 0, minuterieRec = null, analyseur = null, ctxRec = null, annule = false;
  const formatRec = () => ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find(t => window.MediaRecorder?.isTypeSupported?.(t)) || '';
  function modeSaisie(){
    const rec = !!enregistreur, texte = !!chatTxt.value.trim();
    $('#chat-rec').hidden = !rec; chatTxt.hidden = rec;
    $('#chat-mic').hidden = rec || texte || chatTache || !window.MediaRecorder;
    chatSend.hidden = !(rec || texte);
    chatSend.setAttribute('aria-label', rec ? 'Envoyer la note vocale' : 'Envoyer');
  }
  async function commencerVocal(){
    if (enregistreur) return;
    try { flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (_) { toast('Micro refusé. Autorise le micro pour ce site dans le navigateur.'); return; }
    const type = formatRec();
    enregistreur = new MediaRecorder(flux, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    morceaux = []; annule = false; debutRec = Date.now();
    enregistreur.ondataavailable = e => { if (e.data.size) morceaux.push(e.data); };
    enregistreur.onstop = () => {
      const secondes = Math.round((Date.now() - debutRec) / 1000), blob = new Blob(morceaux, { type: (enregistreur.mimeType || type || 'audio/webm').split(';')[0] });
      flux.getTracks().forEach(t => t.stop()); flux = null; enregistreur = null;
      clearInterval(minuterieRec); try { ctxRec?.close(); } catch (_) {} ctxRec = analyseur = null;
      modeSaisie();
      if (!annule && blob.size && secondes >= 1) envoyerVocal(blob, secondes);
      else if (!annule) toast('Note trop courte : garde le micro une seconde au moins.');
    };
    enregistreur.start(250);
    // Le niveau du micro, en barres qui défilent.
    const onde = $('#chat-rec-onde'); onde.replaceChildren();
    try {
      ctxRec = new (window.AudioContext || window.webkitAudioContext)();
      analyseur = ctxRec.createAnalyser(); analyseur.fftSize = 256;
      ctxRec.createMediaStreamSource(flux).connect(analyseur);
    } catch (_) {}
    const tampon = new Uint8Array(128);
    minuterieRec = setInterval(() => {
      const s = (Date.now() - debutRec) / 1000;
      $('#chat-rec-t').textContent = duree(s);
      if (analyseur) {
        analyseur.getByteTimeDomainData(tampon);
        let m = 0; for (const v of tampon) m = Math.max(m, Math.abs(v - 128));
        const i = el('i'); i.style.height = Math.max(3, Math.min(28, m / 2.6)) + 'px'; onde.append(i);
        while (onde.children.length > 60) onde.firstChild.remove();
      }
      if (s >= MAX_VOCAL) finirVocal();
      if (chatWs?.readyState === 1 && Date.now() - derniereTape > 2500) { derniereTape = Date.now(); chatWs.send(JSON.stringify({ type: 'tape', pour: chatPour })); }
    }, 100);
    modeSaisie();
  }
  function finirVocal(oublier){ if (!enregistreur) return; annule = !!oublier; enregistreur.stop(); }
  $('#chat-mic').onclick = commencerVocal;
  $('#chat-rec-x').onclick = () => finirVocal(true);

  const ajuster = () => { chatTxt.style.height = 'auto'; chatTxt.style.height = Math.min(132, chatTxt.scrollHeight + 2) + 'px'; modeSaisie(); };
  chatTxt.addEventListener('input', () => {
    ajuster();
    if (chatTxt.value.trim() && chatWs?.readyState === 1 && Date.now() - derniereTape > 2500) { derniereTape = Date.now(); chatWs.send(JSON.stringify({ type: 'tape', pour: chatPour })); }
  });
  // Entrée envoie, Maj+Entrée va à la ligne (au doigt, le bouton envoie).
  chatTxt.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); $('#chat-form').requestSubmit(); } });
  $('#chat-form').onsubmit = e => {
    e.preventDefault(); if (enregistreur) return finirVocal();
    const t = chatTxt.value; chatTxt.value = ''; ajuster();
    if (!chatTache) return envoyer(t);
    const p = me(), pour = chatPour === 'tous' ? PROFILES.filter(x => x.id !== p?.id).map(x => x.id) : [chatPour];
    chatTache = false; renderPour(); modeSaisie();
    donnerTache(t, pour).then(ok => { if (!ok && !chatTxt.value) { chatTxt.value = t; ajuster(); } });
  };
  chatList.addEventListener('scroll', () => { if (chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 40) lireTout(); }, { passive: true });
  // On regarde cet onglet : il devient le chef (BAT Studio le dit aux autres onglets de la même personne).
  const vu = () => { if (!document.hidden && chatWs?.readyState === 1) chatWs.send(JSON.stringify({ type: 'vu' })); };
  addEventListener('focus', vu);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    lireTout(); vu();
    if (!chatWs && chatMode !== 'sonde' && me()) connecter();
  });

  // --- Un message privé pour moi : il s'impose à l'écran jusqu'à « J'ai lu » ---
  // Pas de fermeture possible (ni Échap, ni clic à côté) ; une note vocale s'écoute jusqu'au bout avant.
  // Le ding-dong revient toutes les 20 s tant que ce n'est pas confirmé.
  const lireDlg = $('#lire'), lireOk = $('#lire-ok');
  let lireCourant = null, lireDing = null, titreAvant = document.title, dernierJoue = null;
  lireDlg.addEventListener('cancel', e => e.preventDefault());
  lecteur.addEventListener('play', () => { dernierJoue = enLecture?.m; });
  lecteur.addEventListener('ended', () => { if (lireCourant && dernierJoue === lireCourant.id) { lireOk.disabled = false; lireOk.textContent = 'J’ai écouté'; } });
  const enAttenteDeMoi = () => { const p = me(); return p && !enPause(p.id) ? msgs.filter(m => m.urgent && m.pour === p.id && m.de !== p.id && m.lu === null && !m.wait) : []; };
  function aLire(){
    const file = enAttenteDeMoi();
    if (lireCourant && !file.some(m => m.id === lireCourant.id)) lireCourant = null;
    if (!file.length || !ongletChef) {
      if (lireDlg.open) lireDlg.close(); clearInterval(lireDing); lireDing = null; lireCourant = null;
      const de = file.length && profilDe(file[0].de);
      document.title = file.length ? `🔴 ${de ? de.name : 'Message'} t’écrit` : titreAvant;
      return;
    }
    $('#lire-n').textContent = file.length > 1 ? `Encore ${file.length - 1} message${file.length > 2 ? 's' : ''} après celui-ci` : '';
    if (lireCourant) return;
    const m = lireCourant = file[0], de = profilDe(m.de);
    lireDlg.style.setProperty('--a', de ? de.tint : ardoise());
    const av = de ? avatar(de) : el('span', 'avatar'); av.id = 'lire-av'; $('#lire-av').replaceWith(av);
    $('#lire-de').textContent = `${de ? de.name : '?'} t’écrit`;
    $("#lire-quand").textContent = `Urgent · ${heure(m.at)}`;
    const box = $('#lire-txt');
    if (m.vocal) { box.replaceChildren(lecteurVocal(m)); lireOk.disabled = true; lireOk.textContent = 'Écoute la note jusqu’au bout'; }
    else { box.textContent = m.texte; lireOk.disabled = false; lireOk.textContent = 'J’ai lu'; }
    if (!lireDlg.open) lireDlg.showModal();
    lireOk.focus();
    sonner();
    clearInterval(lireDing); lireDing = setInterval(sonner, 20000);
    document.title = `🔴 ${de ? de.name : 'Message'} t’écrit`;
  }
  lireOk.onclick = () => {
    const m = lireCourant, p = me(); if (!m || !p) return;
    if (enLecture?.m === m.id) lecteur.pause();
    confirmerLu(m);
    lireCourant = null; choisirPour(m.de);   // on retombe dans sa conversation, prêt à répondre
    aLire();
  };

  $('#chat-urg').onclick = () => { chatUrgent = !chatUrgent; if (chatUrgent) chatTache = false; renderPour(); modeSaisie(); chatTxt.focus({ preventScroll: true }); };
  // TÂCHE DEPUIS LE CHAT (25/11/2026, Charlie : « Loïc doit pouvoir envoyer une tâche directement depuis le chat ») :
  // bouton Tâche enfoncé, le message part comme une tâche à la conversation ouverte (Équipe : à tous),
  // arrive dans leur bulle Tâches, et Loïc la suit dans la sienne. Le bouton se relâche après l'envoi.
  $('#chat-tache').onclick = () => { chatTache = !chatTache; if (chatTache) chatUrgent = false; renderPour(); modeSaisie(); chatTxt.focus({ preventScroll: true }); };

  // --- Ne pas déranger : ni son ni fenêtre chez moi, les autres voient jusqu'à quand ---
  const menu = $('#chat-menu'), dnd = $('#chat-dnd');
  const dansMs = ms => new Date(Date.now() + ms).toISOString();
  const demainMatin = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(7, 30, 0, 0); return d.toISOString(); };
  function pauser(jusqua){
    const p = me(); if (!p) return;
    if (jusqua) pauses[p.id] = jusqua; else delete pauses[p.id];
    majPause(); menu.hidden = true;
    if (chatWs?.readyState === 1) chatWs.send(JSON.stringify({ type: 'pause', jusqua }));
    else fetch(`${BAT_API}/api/chat/pause?qui=${encodeURIComponent(p.id)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jusqua }) }).catch(() => {});
    toast(jusqua ? `Ne pas déranger jusqu’à ${heure(jusqua)}. Les messages urgents attendront.` : 'Tu reçois à nouveau tout.');
  }
  dnd.onclick = e => {
    e.stopPropagation();
    if (!menu.hidden) { menu.hidden = true; return; }
    const p = me(), actif = enPause(p?.id);
    const ligne = (txt, fn, cls) => { const b = el('button', cls || ''); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = txt; b.onclick = fn; return b; };
    const info = el('p'); info.textContent = actif ? `En pause jusqu’à ${heure(pauses[p.id])}.` : 'Ni son ni fenêtre. Les messages urgents s’afficheront à la fin de la pause.';
    menu.replaceChildren(info,
      ...(actif ? [ligne('Reprendre maintenant', () => pauser(null), 'fin')] : []),
      ligne('30 minutes', () => pauser(dansMs(30 * 60000))),
      ligne('1 heure', () => pauser(dansMs(3600000))),
      ligne('2 heures', () => pauser(dansMs(2 * 3600000))),
      ligne('Jusqu’à demain matin', () => pauser(demainMatin())),
      ...(DASHBOARD || !p ? [] : [ligne(`Je ne suis pas ${p.name}`, () => { menu.hidden = true; oublierQui(); }, 'fin')]));
    menu.hidden = false;
    menu.querySelector('button')?.focus();
  };
  document.addEventListener('pointerdown', e => { const t = e.composedPath()[0]; if (!menu.hidden && !menu.contains(t) && !dnd.contains(t)) menu.hidden = true; });
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); menu.hidden = true; dnd.focus(); } });
  let pauseVue = '';
  function majPause(){
    const p = me(); if (!p) return;
    const moi = enPause(p.id);
    dnd.setAttribute('aria-pressed', String(moi));
    dnd.title = moi ? `Ne pas déranger jusqu’à ${heure(pauses[p.id])}` : 'Ne pas déranger';
    $('#chat-lune').hidden = !moi; majBarre();
    pauseVue = JSON.stringify(Object.keys(pauses).filter(enPause));
    majEtat(); renderPour(); aLire();
  }
  // Une pause finit toute seule : on regarde chaque demi-minute (les urgents en attente s'affichent alors).
  setInterval(() => { if (JSON.stringify(Object.keys(pauses).filter(enPause)) !== pauseVue) majPause(); }, 30000);

  // ---------- La To Do List : à soi seul, cochée ici, rayée partout (BAT Studio, /api/todo) ----------
  // Une liste par prénom, rangée chez BAT Studio : cochée sur le Dashboard, elle l'est dans chaque appli.
  // TÂCHES / TO DO LIST (25/11/2026, Charlie : « mes tâches arrivent dans Tâches, même celles envoyées
  // à Loïc, et l'autre bulle devient une To Do List ») : les notifications de BAT Studio pour moi
  // (cocher = lu) ne sont plus ici mais dans la bulle Tâches, pour chacun, Loïc compris :
  // Mélina et Loïc, un BAT validé à lancer si le client a payé ; Julien, les cotes à prendre ;
  // Charlie, la production (l'imprimante de la bulle PRT, les demandes de PRT).
  // Le clic droit (un appui long au doigt) sur une bulle la cache sur ce site.
  const LS_TODO = 'olda_todo', LS_TODO_POS = 'olda_todo_pos', LS_CACHES = 'olda_caches';
  const todo = $('#todo'), todoOrb = $('#todo-orb'), todoPanel = $('#todo-panel'), todoList = $('#todo-list'), todoTxt = $('#todo-txt');
  const ORB_T = 56;
  const caches = Object.assign({ todo: false, chat: false }, store.get(LS_CACHES) || {});
  const todoPos = lirePos(LS_TODO_POS, { x: null, y: null, ouvert: false });
  let taches = [], todoMinuterie = null, rayes = new Set();
  // --- Place et taille, comme la bulle de discussion ---
  const tailleT = () => todoPos.ouvert ? { w: todoPanel.offsetWidth || 340, h: todoPanel.offsetHeight || 480 } : { w: ORB_T, h: ORB_T };
  function bornerT(){
    const { w, h } = tailleT(), vw = innerWidth, vh = innerHeight;
    if (barreOn && todoPos.ouvert && !todoPos.main) { const a = sousIcone(barreTodo, w); if (a) Object.assign(todoPos, a); }
    if (todoPos.x == null) { if (todo.hidden || vw < 200 || vh < 200) return; Object.assign(todoPos, enBasADroite(rectChat(), w, h)); store.set(LS_TODO_POS, todoPos); }   // à gauche de la discussion
    todoPos.x = Math.min(Math.max(MARGE, todoPos.x), Math.max(MARGE, (barreOn ? innerWidth : bordDroit()) - w - MARGE));   // tombé de la barre : sous son icône, au-dessus de la colonne de droite
    todoPos.y = Math.min(Math.max(MARGE, todoPos.y), Math.max(MARGE, vh - h - MARGE));
  }
  function placerT(){ bornerT(); todo.style.transform = `translate3d(${Math.round(todoPos.x)}px,${Math.round(horsClavier(todo, todoPanel, todoPos.y))}px,0)`; }
  const garderPosT = () => store.set(LS_TODO_POS, todoPos);
  const rectTodo = () => !todo.hidden && todoPos.x != null ? { x: todoPos.x, y: todoPos.y, ...tailleT() } : null;
  function basculerT(ouvrir){
    if (ouvrir === todoPos.ouvert) return;
    const vw = innerWidth, vh = innerHeight;
    if (ouvrir) {
      if (barreOn) delete todoPos.main;
      const droite = barreOn || todoPos.x + ORB_T / 2 > vw / 2, bas = !barreOn && todoPos.y + ORB_T / 2 > vh / 2;
      todoPos.ouvert = true; todo.classList.remove('is-min');
      const { w, h } = tailleT();
      todoPanel.style.setProperty('--ox', droite ? '100%' : '0'); todoPanel.style.setProperty('--oy', bas ? '100%' : '0');
      todoPos.x = droite ? todoPos.x + ORB_T - w : todoPos.x; todoPos.y = bas ? todoPos.y + ORB_T - h : todoPos.y;
      placerT(); devant(todo); todoOrb.classList.remove('has-new'); relireT();
      if (matchMedia('(hover:hover)').matches) todoTxt.focus({ preventScroll: true });
    } else {
      const { w, h } = tailleT();
      const droite = todoPos.x + w / 2 > vw / 2, bas = todoPos.y + h / 2 > vh / 2;
      todoPos.ouvert = false; todo.classList.add('is-min');
      todoPos.x = droite ? todoPos.x + w - ORB_T : todoPos.x; todoPos.y = bas ? todoPos.y + h - ORB_T : todoPos.y;
      placerT();
    }
    garderPosT(); majCompteT();
  }
  let glisseT = null, vientDeGlisserT = false;
  function priseT(e){
    const bt = e.target.closest('button');
    if (e.button > 0 || (bt && bt !== e.currentTarget)) return;
    glisseT = { id: e.pointerId, x0: e.clientX, y0: e.clientY, px: todoPos.x, py: todoPos.y, bouge: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function deplacerT(e){
    if (!glisseT || e.pointerId !== glisseT.id) return;
    const dx = e.clientX - glisseT.x0, dy = e.clientY - glisseT.y0;
    if (!glisseT.bouge && Math.hypot(dx, dy) < 3) return;
    if (!glisseT.bouge) { glisseT.bouge = true; todoPos.main = 1; todo.classList.add('drag'); todo.style.transition = 'none'; }
    todoPos.x = glisseT.px + dx; todoPos.y = glisseT.py + dy;
    placerT();
  }
  function lacherT(e){
    if (!glisseT || e.pointerId !== glisseT.id) return;
    const bouge = glisseT.bouge; glisseT = null; todo.classList.remove('drag');
    if (!bouge) return;
    vientDeGlisserT = true; setTimeout(() => { vientDeGlisserT = false; }, 0);
    bornerT();
    const { w, h } = tailleT(), dX = bordDroit() - w - MARGE, dY = innerHeight - h - MARGE;
    const colle = v => v - MARGE < AIMANT ? MARGE : null;
    const x = colle(todoPos.x) ?? (dX - todoPos.x < AIMANT ? dX : todoPos.x);
    const y = colle(todoPos.y) ?? (dY - todoPos.y < AIMANT ? dY : todoPos.y);
    todo.style.transition = (x !== todoPos.x || y !== todoPos.y) && !reduced.matches ? 'transform .45s cubic-bezier(.34,1.4,.64,1)' : '';
    todoPos.x = x; todoPos.y = y;
    placerT(); garderPosT();
  }
  for (const poignee of [todoOrb, $('#todo-head')]) {
    poignee.addEventListener('pointerdown', priseT);
    poignee.addEventListener('pointermove', deplacerT);
    poignee.addEventListener('pointerup', lacherT);
    poignee.addEventListener('pointercancel', lacherT);
  }
  todo.addEventListener('transitionend', () => { todo.style.transition = ''; });
  // Celle qu'on touche ou qu'on ouvre passe devant l'autre.
  // Au-dessus de tout, comme la messagerie ; des deux, celle qu'on touche passe devant.
  const devant = n => { for (const b of [todo, chat]) b.style.zIndex = b === n ? 36 : 35; };
  todo.addEventListener('pointerdown', () => devant(todo), true);
  chat.addEventListener('pointerdown', () => devant(chat), true);
  todoOrb.onclick = () => { if (!vientDeGlisserT && !appuiLongPris()) basculerT(true); };
  $('#todo-x').onclick = () => basculerT(false);
  todoPanel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); basculerT(false); (barreOn ? barreTodo : todoOrb).focus(); } });

  // --- Afficher la To Do List ---
  function majCompteT(){
    const n = taches.filter(t => !t.fait).length, c = $('#todo-n');
    c.hidden = !n || todoPos.ouvert; c.textContent = n > 9 ? '9+' : String(n);
    $('#todo-c').textContent = n ? `${n} à faire` : '';
    todoOrb.setAttribute('aria-label', n ? `Ma To Do List : ${n} à faire` : 'Ouvrir ma To Do List');
    majBarre();
  }
  function ligneT({ texte, projet, detail, quand, qui, fait, cocher, ouvrir, suppr, actions, note }){
    const li = el('li', 'todo-i' + (fait ? ' fait' : ''));
    const c = el('button', 'todo-cc'); c.type = 'button'; c.setAttribute('role', 'checkbox'); c.setAttribute('aria-checked', String(!!fait));
    c.setAttribute('aria-label', projet ? `${texte} · ${projet}` : texte); c.innerHTML = SVG('<circle cx="12" cy="12" r="8.5"/><path class="v" d="M7.5 12.5l3 3 6-7"/>');
    if (cocher) c.onclick = cocher; else c.disabled = true;
    const corps = el('div', 'todo-corps');
    const tx = el('span', 'todo-tx'), sp = el('span'); sp.textContent = texte; tx.append(sp); corps.append(tx);
    if (projet) { const pj = el('span', 'todo-projet'); pj.textContent = projet; pj.title = projet; corps.append(pj); }
    if (detail) corps.append(detail);
    // Reçue quand : « Aujourd’hui à 14:32 », « Hier à 09:10 », « samedi 21 novembre à 18:05 ».
    if (quand && !isNaN(Date.parse(quand))) { const q = el('time', 'todo-quand'); q.dateTime = quand; q.textContent = `${qui ? qui + ' · ' : ''}${jour(quand)} à ${heure(quand)}`; corps.append(q); }
    if (note) { const nt = el('span', 'todo-note'); nt.textContent = `Ta note : ${note}`; corps.append(nt); }
    if (actions?.length) { const a = el('div', 'todo-acts'); a.append(...actions); corps.append(a); }
    li.append(c, corps);
    if (ouvrir) { const o = el('button', 'todo-ic'); o.type = 'button'; o.title = 'Ouvrir'; o.setAttribute('aria-label', 'Ouvrir : ' + texte); o.innerHTML = SVG('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'); o.onclick = ouvrir; li.append(o); }
    if (suppr) { const d = el('button', 'todo-ic'); d.type = 'button'; d.title = 'Supprimer'; d.setAttribute('aria-label', 'Supprimer : ' + texte); d.innerHTML = SVG('<path d="M6 6l12 12M18 6L6 18"/>'); d.onclick = suppr; li.append(d); }
    return li;
  }
  function renderTodo(){
    const p = me(); if (!p) return;
    const out = [];
    for (const t of taches) {
      const li = ligneT({ texte: t.texte, fait: !!t.fait, cocher: () => cocherTache(t), suppr: t.fait ? () => supprimerTache(t) : null });
      if (rayes.has(t.id)) li.classList.add('raye');
      out.push(li);
    }
    if (!out.length) { const v = el('li', 'todo-vide'); v.textContent = 'Rien à faire. Profites-en ✌️'; out.push(v); }
    todoList.replaceChildren(...out);
    rayes = new Set();
    const finies = taches.filter(t => t.fait).length;
    $('#todo-vider').textContent = `Effacer les terminées (${finies})`;
    $('#todo-pied').hidden = !finies;
    majCompteT();
  }

  // --- Mes tâches : sur l'appareil tout de suite, chez BAT Studio dans la foulée ---
  const nouvelId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function sauverT(){
    store.set(LS_TODO, { qui: me()?.id, items: taches, aEnvoyer: true, v: Date.now() + Math.random() });
    clearTimeout(todoMinuterie); todoMinuterie = setTimeout(envoyerT, 400);
    renderTodo();
  }
  async function envoyerT(){
    const c = store.get(LS_TODO);
    if (!c || !c.aEnvoyer || !profil(c.qui)) return;
    try {
      const r = await fetch(`${BAT_API}/api/todo?qui=${encodeURIComponent(c.qui)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: c.items }) });
      if (!r.ok) throw 0;
      const d = store.get(LS_TODO);
      if (d && d.v === c.v) store.set(LS_TODO, { ...d, aEnvoyer: false });
    } catch (_) { /* hors-ligne : la liste reste sur l'appareil, elle repartira */ }
  }
  $('#todo-add').onsubmit = e => {
    e.preventDefault();
    const v = todoTxt.value.replace(/\s+/g, ' ').trim().slice(0, 300); if (!v) return;
    if (taches.length >= 200) return toast('200 tâches au plus : efface les terminées.');
    taches.unshift({ id: nouvelId(), texte: v, at: new Date().toISOString(), fait: null });
    todoTxt.value = ''; sauverT(); todoList.scrollTop = 0;
  };
  function cocherTache(t){ t.fait = t.fait ? null : new Date().toISOString(); if (t.fait) rayes.add(t.id); sauverT(); }
  function supprimerTache(t){ taches = taches.filter(x => x !== t); sauverT(); }
  $('#todo-vider').onclick = () => { taches = taches.filter(t => !t.fait); sauverT(); };

  // --- Relever : à l'ouverture, au retour sur l'onglet, et chaque demi-minute ---
  let releveT = false;
  async function relireT(){
    const p = me(); if (!p || releveT) return;
    releveT = true;
    try {
      const c = store.get(LS_TODO);
      if (c?.aEnvoyer && c.qui === p.id) await envoyerT();
      const rt = await fetch(`${BAT_API}/api/todo?qui=${encodeURIComponent(p.id)}`, { cache: 'no-store' }).catch(() => null);
      if (me() !== p) return;
      const d = store.get(LS_TODO);
      if (rt?.ok && !(d?.aEnvoyer && d.qui === p.id)) {
        const { items } = await rt.json().catch(() => ({}));
        if (Array.isArray(items)) { taches = items; store.set(LS_TODO, { qui: p.id, items, aEnvoyer: false, v: 0 }); }
      }
      renderTodo();
    } finally { releveT = false; }
  }
  setInterval(() => { if (!document.hidden) relireT(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) relireT(); });
  addEventListener('online', () => relireT());

  function todoRelancer(){
    const p = me(), c = store.get(LS_TODO);
    taches = c && c.qui === p?.id && Array.isArray(c.items) ? c.items : [];
    todo.classList.toggle('is-min', !todoPos.ouvert);
    appliquerCaches();
    if (p) { renderTodo(); relireT(); }
  }

  // ---------- Les tâches que Loïc donne (24/11/2026) : BAT Studio, /api/taches (server/taches.mjs) ----------
  // Loïc les envoie depuis la discussion (bouton Tâche). Depuis le 06/12/2026, la bulle Tâches est partie :
  // chacun les recevait dans sa page Suivi (consignes.js). Suivi est retirée depuis le 15/12/2026 : ces tâches ne
  // s'affichent plus nulle part tant qu'elles n'ont pas d'autre place.
  const CHEFS = ['loic'];
  const chef = () => CHEFS.includes(me()?.id);
  const misNom = id => profilDe(id)?.name || '?';
  async function donnerTache(brut, pour){
    const p = me(), texte = String(brut || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!p || !texte || !pour.length) return true;
    try {
      const r = await fetch(`${BAT_API}/api/taches?qui=${encodeURIComponent(p.id)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texte, pour }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(j.error || 'Réseau indisponible, réessaie.'), { statut: r.status });
      toast(`Tâche envoyée à ${pour.map(misNom).join(', ').replace(/, ([^,]*)$/, ' et $1')}.`);
      window.oldaConsignes?.relever();
      return true;
    } catch (err) {
      toast(err.statut ? err.message : 'Réseau indisponible : la tâche n’est pas partie.');
      return false;
    }
  }

  // --- Cacher / afficher, site par site : clic droit, ou appui long au doigt ---
  const ctx = $('#ctx'), rappel = $('#rappel');
  function appliquerCaches(){
    const p = me();
    // Dans la barre, rien à cacher : deux icônes ne gênent pas (le menu Cacher ne s'ouvre pas).
    chat.hidden = (!p && DASHBOARD) || (caches.chat && !barreOn);
    todo.hidden = !p || (caches.todo && !barreOn);
    rappel.hidden = barreOn || !(chat.hidden && todo.hidden && (caches.chat || caches.todo));
    majBarre();
    if (!chat.hidden) placer();
    if (!todo.hidden) placerT();
  }
  function cacher(k, v){
    caches[k] = v; store.set(LS_CACHES, caches); ctx.hidden = true;
    appliquerCaches();
    const nom = { todo: 'La To Do List', chat: 'La messagerie' }[k];
    toast(!v ? `${nom} est de retour.` : [chat, todo].every(b => b.hidden) ? 'Tout est caché sur ce site : le petit point en bas à droite les remet.' : `${nom} est cachée sur ce site. Clic droit sur une autre bulle pour la remettre.`);
  }
  const ICO_CACHER = '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c5 0 9 5 10 7a17 17 0 0 1-3.2 4.2"/><path d="M6.6 6.6A17 17 0 0 0 2 12c1 2 5 7 10 7a9.6 9.6 0 0 0 4.4-1.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>';
  const ICO_VOIR = '<path d="M2 12c1-2 5-7 10-7s9 5 10 7c-1 2-5 7-10 7S3 14 2 12z"/><circle cx="12" cy="12" r="3"/>';
  function ouvrirCtx(x, y){
    if (barreOn) return;
    const ligne = (txt, ico, fn) => { const b = el('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.innerHTML = SVG(ico); b.append(txt); b.onclick = fn; return b; };
    ctx.replaceChildren(
      ligne(caches.todo ? 'Afficher la To Do List' : 'Cacher la To Do List', caches.todo ? ICO_VOIR : ICO_CACHER, () => cacher('todo', !caches.todo)),
      ligne(caches.chat ? 'Afficher la messagerie' : 'Cacher la messagerie', caches.chat ? ICO_VOIR : ICO_CACHER, () => cacher('chat', !caches.chat)));
    ctx.hidden = false;
    const w = ctx.offsetWidth, h = ctx.offsetHeight;
    ctx.style.transform = `translate(${Math.round(Math.max(8, Math.min(x, innerWidth - w - 8)))}px,${Math.round(Math.max(8, Math.min(y, innerHeight - h - 8)))}px)`;
    ctx.querySelector('button')?.focus({ preventScroll: true });
  }
  function surClicDroit(e){
    if (barreOn) return;
    const t = e.composedPath()[0];
    // Dans un champ, ou du texte sélectionné : le menu du navigateur (coller, copier).
    if (t?.closest?.('textarea, input') || String(root.getSelection?.() || getSelection() || '').trim()) return;
    e.preventDefault(); e.stopPropagation();
    ouvrirCtx(e.clientX, e.clientY);
  }
  for (const n of [chat, todo, rappel]) n.addEventListener('contextmenu', surClicDroit);
  rappel.onclick = () => { rappel.classList.remove('neuf'); ouvrirCtx(innerWidth, innerHeight - 52); };   // juste au-dessus du point
  document.addEventListener('pointerdown', e => { if (!ctx.hidden && !ctx.contains(e.composedPath()[0])) ctx.hidden = true; });
  ctx.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); ctx.hidden = true; } });
  // Au doigt (iPhone : pas de clic droit), un appui long sur la pastille ou l'en-tête ouvre le même menu.
  let appui = null, appuiLong = false;
  const appuiLongPris = () => { const v = appuiLong; appuiLong = false; return v; };
  for (const n of [chatOrb, $('#chat-head'), todoOrb, $('#todo-head')]) {
    n.style.webkitTouchCallout = 'none';
    n.addEventListener('pointerdown', e => {
      appuiLong = false;
      if (e.pointerType === 'mouse') return;
      clearTimeout(appui?.t);
      const x = e.clientX, y = e.clientY;
      appui = { x, y, t: setTimeout(() => { appui = null; appuiLong = true; glisse = null; glisseT = null; chat.classList.remove('drag'); todo.classList.remove('drag'); ouvrirCtx(x, y); }, 550) };
    });
    n.addEventListener('pointermove', e => { if (appui && Math.hypot(e.clientX - appui.x, e.clientY - appui.y) > 10) { clearTimeout(appui.t); appui = null; } });
    for (const t of ['pointerup', 'pointercancel']) n.addEventListener(t, () => { if (appui) { clearTimeout(appui.t); appui = null; } });
  }

  function chatRelancer(){
    poserHabit();
    const p = me(); chat.classList.toggle('sans-nom', !p);
    chat.classList.toggle('is-min', !chatPos.ouvert);   // avant todoRelancer : la discussion se mesure ouverte ou en pastille pour poser les autres à côté
    todoRelancer();
    if (!p) { if (chatWs) { chatWs.onclose = null; chatWs.close(); chatWs = null; } clearInterval(chatSonde); chatSonde = null; renderQui(); placer(); return; }
    // Un autre prénom au poste : on repart de sa conversation à lui (ses messages privés ne sont pas ceux d'avant).
    const c = store.get(LS_CHAT); msgs = c && c.qui === p.id && Array.isArray(c.msgs) ? c.msgs : [];
    chatPour = 'tous'; renderPour(); modeSaisie();
    lireCourant = null; chatUrgent = false; renderChat(); placer(); connecter(); majPause();
  }

  // --- Pas encore de prénom ici : on le choisit dans la bulle ---
  function renderQui(){
    chat.classList.toggle('is-min', !chatPos.ouvert);
    chatEtat.className = 'chat-etat'; chatEtat.textContent = 'Discussion de l’équipe';
    $('#chat-n').hidden = true; chatOrb.classList.remove('has-new', 'is-live'); chatOrb.querySelector('.chat-en')?.remove(); majBarre();
    const t = el('p', 'chat-qui-t'); t.textContent = 'Qui es-tu ?';
    const s = el('p', 'chat-qui-s'); s.textContent = 'Ton prénom signe tes messages. Il reste retenu sur cet appareil.';
    const g = el('div', 'chat-qui');
    g.append(...PROFILES.map(x => {
      const b = el('button'); b.type = 'button';
      const n = el('span'); n.textContent = x.name;
      b.append(avatar(x), n);
      b.onclick = () => { store.set(LS_WHO, x.id); chatRelancer(); toast(`Bonjour ${x.name} 👋`); if (chatPos.ouvert) chatTxt.focus({ preventScroll: true }); };
      return b;
    }));
    chatList.replaceChildren(t, s, g);
  }
  function oublierQui(){ store.del(LS_WHO); store.del('bat.poste'); chatRelancer(); }

  // ---------- L'info au survol (24/11/2026, Charlie : « qu'elle s'affiche pratiquement instantanément ») ----------
  // L'infobulle du navigateur (title) attend ~1 s. Ici 0,15 s : assez pour ne pas clignoter quand la souris ne
  // fait que passer, et d'une bulle à l'autre elle suit tout de suite. Sur les deux pastilles, l'état en direct
  // (qui m'a écrit et quoi, qui est là, ce qui attend dans Tâches et la To Do List) ; il se refait s'il change sous la souris.
  // Tous les title de la bulle passent par elle (gardés en aria-description pour les lecteurs d'écran).
  const info = $('#info'), INFO_DELAI = 150, INFO_CHAUD = 500, INFO_MAX = 5;
  const INFO_SEL = '#chat-orb, #todo-orb, [data-info]';
  const survol = matchMedia('(hover:hover)');
  let infoCible = null, infoTempo = null, infoFin = 0, infoXY = null, infoRaf = 0;
  const extrait = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  function versInfo(n){
    const t = n.getAttribute('title'); n.removeAttribute('title');
    if (t) { n.dataset.info = t; n.setAttribute('aria-description', t); }
  }
  function infoChat(){
    const p = me(); if (!p) return ['Discussion de l’équipe', 'Toucher pour choisir ton prénom'];
    const fils = [{ id: 'tous', name: 'Équipe' }, ...PROFILES.filter(x => x.id !== p.id)].map(f => [f, nonLus(f.id)]).filter(([, n]) => n);
    const tot = fils.reduce((t, [, n]) => t + n, 0);
    const l = [tot ? `${pluriel(tot, 'message')} non lu${tot > 1 ? 's' : ''}` : 'Discussion · rien de nouveau'];
    for (const [f, n] of fils) {
      const m = msgs.filter(x => filDe(x) === f.id && !x.wait && x.de !== p.id).at(-1);
      const de = f.id === 'tous' && m ? (profilDe(m.de)?.name || '') + ' : ' : '';
      l.push(`${f.name} (${n}) — ${de}${!m ? '' : m.vocal ? 'note vocale' : `« ${extrait(m.texte, 60)} »`}`);
    }
    const autres = PROFILES.filter(x => x.id !== p.id);
    const ecrit = autres.filter(x => tapeurs.has(x.id)).map(x => x.name);
    if (ecrit.length) l.push(`${ecrit.join(' et ')} ${ecrit.length > 1 ? 'écrivent' : 'écrit'}…`);
    if (chatMode === 'coupe') l.push('Reconnexion…');
    else { const la = autres.filter(x => presents.includes(x.id)).map(x => x.name); l.push(la.length ? `● En ligne : ${la.join(', ')}` : 'Personne d’autre en ligne'); }
    for (const x of autres) if (enPause(x.id)) l.push(`${x.name} en pause jusqu’à ${heure(pauses[x.id])}`);
    if (enPause(p.id)) l.push(`Ne pas déranger : toi, jusqu’à ${heure(pauses[p.id])}`);
    return l;
  }
  function infoTodo(){
    if (!me()) return null;
    const tout = taches.filter(t => !t.fait).map(t => t.texte), n = tout.length;
    if (!n) return ['To Do List · rien à faire'];
    return [`${n} à faire`, ...tout.slice(0, INFO_MAX).map(x => '• ' + extrait(x, 70)), ...(n > INFO_MAX ? [`+ ${pluriel(n - INFO_MAX, 'autre')}`] : [])];
  }
  function infoMontrer(){
    const c = infoCible, r = c?.isConnected && c.getBoundingClientRect();
    const l = r && r.width && (c === chatOrb || c === barreChat ? infoChat() : c === todoOrb || c === barreTodo ? infoTodo() : [c.dataset.info]);
    if (!l?.[0]) return infoCacher();
    const [t, ...reste] = l, b = el('b'); b.textContent = t;
    info.replaceChildren(b, ...reste.map(x => { const s = el('span'); s.textContent = x; return s; }));
    // Au-dessus de ce qu'on survole, sinon dessous ; toujours dans l'écran.
    const w = info.offsetWidth, h = info.offsetHeight;
    const x = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8));
    const y = r.top - h - 10 >= 8 ? r.top - h - 10 : Math.min(r.bottom + 10, innerHeight - h - 8);
    info.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    info.classList.add('on');
  }
  function infoCacher(){
    clearTimeout(infoTempo); infoCible = null;
    if (info.classList.contains('on')) { infoFin = Date.now(); info.classList.remove('on'); }
  }
  function infoViser(c){
    if (c === infoCible) return;
    const chaud = info.classList.contains('on') || Date.now() - infoFin < INFO_CHAUD;
    clearTimeout(infoTempo); infoCible = c;
    if (!c) return infoCacher();
    if (c.hasAttribute('title')) versInfo(c);
    if (chaud) infoMontrer(); else infoTempo = setTimeout(infoMontrer, INFO_DELAI);
  }
  root.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch' || !survol.matches || e.buttons || glisse || glisseT) return;
    infoXY = [e.clientX, e.clientY];
    const c = e.target.closest?.(INFO_SEL + ', [title]');
    if (c) infoViser(c);
  });
  root.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') infoXY = [e.clientX, e.clientY]; }, { passive: true });
  root.addEventListener('pointerout', e => { if (infoCible && !infoCible.contains(e.relatedTarget)) infoCacher(); });
  root.addEventListener('pointerdown', infoCacher, true);
  root.addEventListener('wheel', infoCacher, { passive: true });
  root.addEventListener('scroll', infoCacher, true);
  addEventListener('blur', infoCacher);
  // Plus aucune infobulle lente : chaque title posé dans la bulle devient une info rapide. Et ce qui change sous
  // la souris (un message arrive, quelqu'un se connecte, une tâche est cochée) refait l'info tout de suite.
  root.querySelectorAll('[title]').forEach(versInfo);
  new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'attributes') { if (m.target.hasAttribute('title')) versInfo(m.target); continue; }
      for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.hasAttribute('title')) versInfo(n); n.querySelectorAll('[title]').forEach(versInfo); }
    }
    if (!infoCible || infoRaf || ms.every(m => info.contains(m.target))) return;
    infoRaf = requestAnimationFrame(() => {
      infoRaf = 0; if (!infoCible) return;
      // La liste des conversations se redessine : on retrouve ce qui est sous la souris.
      if (!infoCible.isConnected) { infoCible = infoXY && root.elementFromPoint(...infoXY)?.closest?.(INFO_SEL) || null; }
      if (info.classList.contains('on')) infoMontrer();
    });
  }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label'] });

  // ---------- DANS LA BARRE (11/12/2026, Charlie : « intégrer les bulles de message et la to do list dans la top bar ») ----------
  // Si la page a une barre, la discussion et la To Do List y deviennent deux icônes : la barre OLDA des applis (.ob-barre),
  // juste avant la roue des réglages, ou la place qu'une page leur garde, [data-bulle-barre] (le Dashboard, dans sa barre
  // d'onglets). Leur panneau tombe sous l'icône (on peut toujours le tirer ou l'agrandir). La pastille rouge, le halo du neuf,
  // la lune « Ne pas déranger » et l'info au survol passent sur l'icône. Barre absente ou cachée (Dashboard sans onglet
  // ouvert, téléphone) : les pastilles flottantes reviennent, comme avant.
  const ICO_CHAT = '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/>';
  const ICO_TODO = '<rect x="5.5" y="4.5" width="13" height="16.5" rx="2.2"/><path d="M9.5 3h5v3h-5z"/><path d="M9 13.2l2.2 2.2 4-4.4"/>';
  const ICO_LUNE = '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>';
  // Ouvert depuis la barre : calé sur le bord droit de son icône, juste sous la barre.
  function sousIcone(b, w){
    const r = b && b.getBoundingClientRect(); if (!r || !r.width) return null;
    const barre = barreHote.closest('.ob-barre, .onglets, header, nav') || barreHote;
    return { x: Math.round(r.right - w), y: Math.round(barre.getBoundingClientRect().bottom + 8) };
  }
  function majBarre(){
    if (!barreHote) return;
    const suivre = (b, orb, n, ouvert, cachee) => {
      b.hidden = cachee;
      const pastille = b.querySelector('.n'); pastille.hidden = n.hidden; pastille.textContent = n.textContent;
      b.setAttribute('aria-label', orb.getAttribute('aria-label'));
      b.setAttribute('aria-expanded', String(!!ouvert));
      b.classList.toggle('neuf', orb.classList.contains('has-new'));
    };
    suivre(barreChat, chatOrb, $('#chat-n'), chatPos.ouvert, chat.hidden);
    suivre(barreTodo, todoOrb, $('#todo-n'), todoPos.ouvert, todo.hidden);
    barreChat.querySelector('.lune').hidden = $('#chat-lune').hidden;
  }
  // Où se pose l'hôte des icônes : la place gardée, sinon juste avant les réglages de la barre (chaque appli a
  // nommé les siens à sa façon), sinon au bout de la barre. Une barre redessinée par l'appli l'avait emporté : on le repose.
  const REGLAGES = '.ob-reglages, [data-ob-reglages], #btn-reglages, .nav-reglages, .ob-grand';
  function accrocher(){
    if (barreHote.isConnected) return;
    const place = document.querySelector('[data-bulle-barre]'), barre = !place && document.querySelector('.ob-barre');
    barreHote.style.marginLeft = '';
    if (place) place.append(barreHote);
    else if (barre) {
      const avant = barre.querySelector(REGLAGES);
      if (avant) avant.before(barreHote);
      else { const bout = barre.querySelector('.ob-bout, .ob-actions'); (bout || barre).append(barreHote); if (!bout) barreHote.style.marginLeft = 'auto'; }
    }
  }
  function majMode(){
    accrocher();
    const on = barreHote.isConnected && barreHote.getClientRects().length > 0;
    if (on === barreOn) return;
    barreOn = on; hote.toggleAttribute('data-barre', on);
    if (on) { delete chatPos.main; delete todoPos.main; }   // une place tirée à la main d'avant : le panneau retrouve son icône
    appliquerCaches();
  }
  function poserBarre(){
    if (!document.querySelector('[data-bulle-barre], .ob-barre')) return;
    barreHote = document.createElement('olda-bulle-barre');
    const sr = barreHote.attachShadow({ mode: 'open' });
    sr.innerHTML = `<style>
      :host{ display:inline-flex; align-items:center; gap:2px; flex:none; }
      button{ position:relative; width:44px; height:44px; margin:0; padding:0; border:0; border-radius:50%; background:transparent; color:var(--duck, #4A6274);
        display:grid; place-items:center; cursor:pointer; -webkit-tap-highlight-color:transparent; transition:background-color .2s; }
      button:hover, button[aria-expanded="true"]{ background:var(--duck-voile, rgba(74,98,116,.08)); }
      button:focus-visible{ outline:none; box-shadow:var(--ring, 0 0 0 3px rgba(107,129,145,.45)); }
      [hidden]{ display:none !important; }
      svg{ width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
      .n{ position:absolute; top:3px; right:1px; min-width:18px; height:18px; padding:0 5px; box-sizing:border-box; border-radius:var(--pilule, 999px); display:grid; place-items:center;
        background:var(--danger, #c5221f); color:var(--sur-plein, #fff); font-family:'Inter','Segoe UI',system-ui,sans-serif; font-size:var(--fs-mini, 12px); font-weight:700; line-height:1; box-shadow:0 0 0 2px var(--surface, #fff); }
      .lune{ position:absolute; left:5px; bottom:5px; width:15px; height:15px; border-radius:50%; display:grid; place-items:center; background:#3d3a8c; box-shadow:0 0 0 2px var(--surface, #fff); }
      .lune svg{ width:9px; height:9px; fill:#fff; stroke:none; }
      /* Du neuf : le halo qui respire trois fois, comme sur la pastille, puis le chiffre rouge suffit */
      .neuf::before{ content:""; position:absolute; inset:5px; border-radius:50%; border:2px solid rgba(217,48,37,.45); animation:halo 2.4s ease-out 3; pointer-events:none; }
      @keyframes halo{ 0%{ transform:scale(1); opacity:1; } 70%,100%{ transform:scale(1.35); opacity:0; } }
      @media (prefers-reduced-motion:reduce){ .neuf::before{ animation:none; } }
    </style>
    <button type="button" class="chat" aria-expanded="false" aria-label="Ouvrir la discussion de l'équipe">${SVG(ICO_CHAT)}<span class="lune" hidden>${SVG(ICO_LUNE)}</span><span class="n" hidden></span></button>
    <button type="button" class="todo" aria-expanded="false" aria-label="Ouvrir ma To Do List">${SVG(ICO_TODO)}<span class="n" hidden></span></button>`;
    barreChat = sr.querySelector('.chat'); barreTodo = sr.querySelector('.todo');
    // Comme les menus d'une barre : l'un s'ouvre, l'autre se referme (ils tomberaient l'un sur l'autre).
    barreChat.onclick = () => { if (chatPos.ouvert) basculer(false); else { basculerT(false); basculer(true); devant(chat); } };
    barreTodo.onclick = () => { if (todoPos.ouvert) basculerT(false); else { basculer(false); basculerT(true); devant(todo); } };
    // Ce qu'on tape près des icônes ne part pas dans les raccourcis de l'appli ; l'info au survol, tout de suite.
    for (const t of ['keydown', 'keyup', 'keypress']) sr.addEventListener(t, e => e.stopPropagation());
    for (const b of [barreChat, barreTodo]) {
      b.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch' && survol.matches) infoViser(b); });
      b.addEventListener('pointerleave', infoCacher);
      b.addEventListener('pointerdown', infoCacher);
    }
    accrocher();
    new ResizeObserver(majMode).observe(barreHote);
    // L'appli redessine sa barre (son contenu remplacé) : l'hôte est parti, on le repose aussitôt.
    new MutationObserver(() => { if (!barreHote.isConnected) majMode(); }).observe(document.body, { childList: true, subtree: true });
    majMode();
  }

  (document.body || document.documentElement).append(hote);
  poserBarre();
  chatRelancer();
  window.oldaBulle = { relancer: chatRelancer, ouvrir: () => basculer(true), todo: () => { basculerT(true); devant(todo); } };
})();
