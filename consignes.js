/* LES CONSIGNES DE LA JOURNÉE (06/12/2026, Charlie : « les notifs doivent être comme un humain qui nous dit quoi
 * faire tout au long de la journée, l'automatisation intelligente au maximum »). Remplace la bulle Tâches.
 *
 * Posé dans chaque appli par barre.js (rien à ajouter dans les applis). Il :
 *   — relève les consignes de la personne au poste (BAT Studio, GET /api/consignes, server/consignes.mjs) :
 *     au chargement, au retour sur l'onglet, et chaque demi-minute ;
 *   — met dans la barre, en haut à gauche du Dashboard, un compteur « 3 à faire » qui ouvre les Notifications (un onglet du Dashboard) ;
 *   — DIT ce qui arrive, comme quelqu'un à côté : un bonjour le matin (une fois par jour), puis chaque
 *     nouvelle consigne en une phrase (« DUPONT demande une modification du BAT : refais-le »), avec « Voir » ;
 *   — SEULES LES NOTIFICATIONS ONT UNE BULLE (06/12/2026, Charlie) : plus de chiffre sur les icônes des applis.
 * Dans un cadre du Dashboard, il compte sans parler : c'est le Dashboard qui parle, une seule fois.
 * Source unique : ce fichier, dans le dépôt du Dashboard.
 */
(() => {
  if (window.oldaConsignes) return;
  let cadre = false; try { cadre = window.top !== window.self; } catch (_) { cadre = true; }
  const script = document.currentScript;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const myolda = /\.myolda\.com$/.test(location.hostname);
  const BAT = (local && new URLSearchParams(location.search).get('bat'))
    || (myolda ? 'https://bat.myolda.com' : 'https://bat-studio.dockbear.workers.dev');
  // Sur myolda.com, l'appli relaie /olda-bat/… à BAT Studio (même adresse : le cookie Cloudflare Access suit).
  const BAT_API = myolda && BAT === 'https://bat.myolda.com' && location.hostname !== 'bat.myolda.com' ? location.origin + '/olda-bat' : BAT;
  const ICI = (() => { try { return new URL(script.src).origin; } catch (_) { return 'https://olda-dashboard.dockbear.workers.dev'; } })();
  const SUIVI = myolda ? 'https://olda.myolda.com/suivi.html' : ICI + '/suivi.html';
  const surSuivi = /\/suivi(\.html)?$/.test(location.pathname);
  const NOMS = { loic: 'Loïc', charlie: 'Charlie', melina: 'Mélina', julien: 'Julien' };
  const lire = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  // Qui est au poste : le prénom choisi sur l'appareil (le même que la discussion), sinon celui de BAT Studio.
  function moi(){
    let v = null; try { v = new URLSearchParams(location.search).get('poste'); } catch (_) {}
    if (NOMS[v]) { ecrire('olda_poste', v); return v; }
    const p = lire('olda_poste'); if (NOMS[p]) return p;
    const b = lire('bat.poste'); return NOMS[b] ? b : '';
  }

  let donnees = null, releve = false, qui = '';
  const VUS = 'olda_consignes_vues';
  let vus = new Set(); try { vus = new Set(JSON.parse(lire(VUS) || '[]')); } catch (_) {}

  // --- Le compteur dans la barre : « 3 à faire », en haut à gauche du Dashboard, jamais dans une appli ---
  const style = document.createElement('style');
  style.textContent = [
    '.ob-suivi{flex:none;display:inline-flex;align-items:center;gap:8px;min-height:36px;margin:0 6px;padding:0 12px 0 10px;border:1px solid var(--line,#d6dde3);border-radius:999px;background:var(--surface,#fff);color:var(--ink,#202930);font:inherit;font-size:var(--fs-note,14px);font-weight:600;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .15s,border-color .15s}',
    '.ob-suivi[hidden]{display:none}',
    '[data-consignes] .ob-suivi{display:flex;width:100%;min-height:44px;margin:8px 0 0}',
    '[data-consignes] .ob-suivi[hidden]{display:none}',
        // La bulle : le nombre de choses à faire, la seule de l'écran (06/12/2026, Charlie : « seule Notifications a des bulles »).
    '.ob-suivi b{min-width:22px;height:22px;padding:0 6px;border-radius:999px;display:grid;place-items:center;background:var(--danger,#c5221f);color:#fff;font-size:var(--fs-mini,12px);font-weight:700}',
    '.ob-suivi i{width:8px;height:8px;border-radius:50%;background:var(--ok,#1e8e3e)}',
    '.ob-suivi.ob-calme{color:var(--muted,#4e5d69);font-weight:400}',
    '@media (hover:hover){.ob-suivi:hover{background:var(--hover,rgba(74,98,116,.07));border-color:var(--line-strong,#b9c4cc)}}',
    '.ob-suivi:focus-visible{outline:none;box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45))}',
    '@keyframes ob-suivi-neuf{0%{transform:scale(1)}40%{transform:scale(1.08)}100%{transform:scale(1)}}',
    '.ob-suivi.ob-neuf{animation:ob-suivi-neuf .5s var(--spring,cubic-bezier(.34,1.56,.64,1))}',
    '@media (prefers-reduced-motion:reduce){.ob-suivi.ob-neuf{animation:none}}',
  ].join('');
  (document.head || document.documentElement).appendChild(style);
  let bouton = null;
  function poserBouton(){
    if (bouton?.isConnected || surSuivi) return bouton;
    // Sa seule place : en haut à gauche du Dashboard, sous le prénom ([data-consignes]). JAMAIS dans la barre d'une appli
    // ni dans son fil d'Ariane (06/12/2026, Charlie).
    const place = document.querySelector('[data-consignes]');
    if (!place) return null;
    bouton = document.createElement('button');
    bouton.type = 'button'; bouton.className = 'ob-suivi'; bouton.hidden = true;
    bouton.addEventListener('click', ouvrir);
    place.append(bouton);
    return bouton;
  }
  function peindre(neuf){
    const b = poserBouton(); if (!b) return;
    if (!qui || !donnees) { b.hidden = true; return; }
    const n = donnees.maintenant.length, retard = donnees.maintenant.some(x => x.enRetard);
    b.hidden = false;
    b.className = 'ob-suivi' + (n ? '' : ' ob-calme') + (neuf ? ' ob-neuf' : '');
    const t = document.createElement('span'); t.className = 'ob-suivi-t'; t.textContent = 'Notifications';
    b.replaceChildren(t);
    if (n) { const q = document.createElement('b'); q.setAttribute('aria-hidden', 'true'); q.textContent = n > 9 ? '9+' : String(n); b.append(q); }
    else { const q = document.createElement('i'); q.setAttribute('aria-hidden', 'true'); b.prepend(q); }
    const mot = n ? `${NOMS[qui]} : ${n} chose${n > 1 ? 's' : ''} à faire${retard ? ', dont en retard' : ''}. Ouvrir les notifications.` : 'Rien à faire pour l’instant. Ouvrir les notifications.';
    b.setAttribute('aria-label', mot); b.title = n ? donnees.maintenant.slice(0, 3).map(x => '• ' + x.phrase).join('\n') : 'Rien ne t’attend';
  }
  // LES NOTIFICATIONS DANS UN ONGLET DU DASHBOARD (06/12/2026, Charlie : « à côté du Planning, comme toutes les autres applis, pas une page à part ») :
  // dans le Dashboard, son onglet (index.html oldaOuvrir) ; dans une appli ouverte dans un de ses cadres, on le demande au Dashboard
  // (le même message que les liens de barre.js). Le prénom suit tout seul : la page Notifications est sur l'adresse du Dashboard.
  // Hors du Dashboard seulement : son onglet du navigateur, comme avant.
  const DASH_OK = /^(https:\/\/olda\.myolda\.com|https:\/\/olda-dashboard\.dockbear\.workers\.dev|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
  function ouvrir(){
    if (typeof window.oldaOuvrir === 'function') { window.oldaOuvrir(SUIVI); return; }
    const dash = cadre && location.ancestorOrigins && location.ancestorOrigins[0];
    if (dash && DASH_OK.test(dash)) { window.parent.postMessage({ olda: 'ouvrir', url: SUIVI }, dash); return; }
    const u = SUIVI + (qui ? `?poste=${encodeURIComponent(qui)}` : '');
    try { window.open(u, 'olda-suivi'); } catch (_) { location.href = u; }
  }

  // --- Dire ce qui arrive : une phrase, comme quelqu'un à côté ---
  function son(){
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const a = new C(), t = a.currentTime;
      for (const [f, d] of [[880, 0], [1320, 0.12]]) {
        const o = a.createOscillator(), g = a.createGain();
        o.frequency.value = f; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.12, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.35);
        o.connect(g).connect(a.destination); o.start(t + d); o.stop(t + d + 0.4);
      }
      setTimeout(() => a.close(), 900);
    } catch (_) {}
  }
  const dire = (texte, ms = 8000) => window.oldaMessages?.toast(texte, { action: surSuivi ? undefined : { label: 'Voir', onClick: ouvrir }, ms });
  function annoncer(premiere){
    const l = donnees.maintenant;
    // LE BONJOUR (une fois par jour et par appareil) : ce qui attend aujourd'hui.
    const jour = new Date().toDateString(), cleB = `olda_bonjour_${qui}`;
    const neuves = l.filter(x => !vus.has(x.id));
    for (const x of l) vus.add(x.id);
    for (const x of donnees.nouvelles || []) vus.add(x.id);
    ecrire(VUS, JSON.stringify([...vus].slice(-400)));
    if (cadre) return;
    if (lire(cleB) !== jour) {
      ecrire(cleB, jour);
      const premier = l[0];
      dire(premier ? `${donnees.bonjour} D’abord : ${premier.phrase}` : donnees.bonjour, 10000);
      return;
    }
    if (premiere) return;   // la page vient de s'ouvrir : on ne répète pas ce qu'on savait déjà
    // Ce que je fais moi-même ne me sonne pas (une commande que j'envoie et qui me revient).
    const pourMoi = neuves.filter(x => x.de !== qui);
    if (pourMoi.length === 1) { dire(pourMoi[0].phrase); son(); }
    else if (pourMoi.length > 1) { dire(`${pourMoi.length} nouvelles choses à faire. D’abord : ${pourMoi[0].phrase}`); son(); }
    // Ce que les autres ont fini ne se dit plus (06/12/2026, « trop de bulles noires ») : c'est à droite, dans les Notifications.
  }

  // Une relève demandée pendant une autre (un geste juste fait sur la page Notifications) : elle repart dès la fin de celle-ci,
  // sinon le geste n'apparaîtrait qu'à la relève suivante (30 s).
  // `frais` (07/12/2026) : un pouls du planning — BAT Studio relit ses bulles au lieu de sa copie de 30 s (le centre de contrôle).
  let rejouer = false, rejouerFrais = false;
  async function relever(opts){
    const frais = opts?.frais === true;
    qui = moi();
    if (!qui) { donnees = null; peindre(); return null; }
    if (releve) { rejouer = true; rejouerFrais = rejouerFrais || frais; return donnees; }
    releve = true;
    try {
      const r = await fetch(`${BAT_API}/api/consignes?pour=${encodeURIComponent(qui)}${frais ? '&frais=1' : ''}`, { cache: 'no-store' }).catch(() => null);
      if (!r?.ok) return donnees;
      const j = await r.json().catch(() => null);
      if (!j || !Array.isArray(j.maintenant)) return donnees;
      const premiere = !donnees;
      const avant = new Set((donnees?.maintenant || []).map(x => x.id));
      donnees = j;
      annoncer(premiere);
      peindre(!premiere && j.maintenant.some(x => !avant.has(x.id)));
      window.dispatchEvent(new CustomEvent('olda:consignes', { detail: j }));
      return j;
    } finally {
      releve = false;
      if (rejouer) { const f = rejouerFrais; rejouer = false; rejouerFrais = false; relever({ frais: f }); }
    }
  }

  // LE POULS (07/12/2026, Charlie : « supprimé ou archivé : partout, pour tout le monde, en temps réel ») : une bulle supprimée, rangée
  // ou ramenée dans le planning, ou un geste du centre de contrôle chez un collègue. Une rafale (50 bulles rangées d'un coup) = une relève
  // tout de suite et une de confirmation, pas cent.
  let poulsT = [];
  function pouls(){
    poulsT.forEach(clearTimeout);
    poulsT = [setTimeout(() => relever({ frais: true }), 700), setTimeout(() => relever({ frais: true }), 4000)];
  }
  window.oldaConsignes = { relever, pouls, ouvrir, donnees: () => donnees, moi, BAT, BAT_API, NOMS };
  const lancer = () => { poserBouton(); relever(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lancer); else lancer();
  // Une barre posée plus tard (une appli qui la monte en JS) : le compteur la rejoint.
  if (!surSuivi) new MutationObserver(() => { if (!bouton?.isConnected && document.querySelector('[data-consignes]')) peindre(); })
    .observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => { if (!document.hidden) relever(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) relever(); });
  addEventListener('online', () => relever());
  // Le prénom change ailleurs (le Dashboard, la discussion) : on suit.
  addEventListener('storage', e => { if (e.key === 'olda_poste') { donnees = null; relever(); } });
  // Une bulle supprimée, rangée ou ramenée dans le planning (le Dashboard l'écrit) : BAT Studio règle ses consignes, on les relève tout de suite.
  addEventListener('storage', e => { if (e.key === 'olda_planning_pouls') pouls(); });
})();
