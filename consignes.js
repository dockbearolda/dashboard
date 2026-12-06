/* LES CONSIGNES DE LA JOURNÉE (06/12/2026, Charlie : « les notifs doivent être comme un humain qui nous dit quoi
 * faire tout au long de la journée, l'automatisation intelligente au maximum »). Remplace la bulle Tâches.
 *
 * Posé dans chaque appli par barre.js (rien à ajouter dans les applis). Il :
 *   — relève les consignes de la personne au poste (BAT Studio, GET /api/consignes, server/consignes.mjs) :
 *     au chargement, au retour sur l'onglet, et chaque demi-minute ;
 *   — met dans la barre, à côté de « Dashboard », un compteur « 3 à faire » qui ouvre la page Suivi ;
 *   — DIT ce qui arrive, comme quelqu'un à côté : un bonjour le matin (une fois par jour), puis chaque
 *     nouvelle consigne en une phrase (« DUPONT demande une modification du BAT : refais-le »), avec « Voir » ;
 *   — donne le chiffre de chaque appli au Dashboard (les pastilles sur les icônes : « olda:pastilles »).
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

  // L'appli où l'on répond à chaque consigne : le chiffre sur son icône, dans le Dashboard.
  const APP_DE = {
    'bat-paiement': 'bat', 'bat-production': 'bat', 'bat-note': 'bat', 'bat-relance': 'bat', 'mix-valide': 'bat', 'mix-note': 'bat', 'bat-demande': 'bat', 'bat-pret': 'bat',
    'bat-valide': 'planning', 'presse-fini': 'planning',
    'laser-valide': 'laser', 'laser-note': 'laser', 'chiffrage-trotec': 'laser',
    'prt-imprimer': 'prt',
  };
  function pastilles(){
    const c = {};
    for (const x of donnees?.maintenant || []) { const a = APP_DE[x.type]; if (a) c[a] = (c[a] || 0) + 1; }
    c.suivi = (donnees?.maintenant || []).length;
    window.oldaPastilles = c;
    window.dispatchEvent(new CustomEvent('olda:pastilles', { detail: c }));
  }

  // --- Le compteur dans la barre : « 3 à faire », à côté de « Dashboard » ---
  const style = document.createElement('style');
  style.textContent = [
    '.ob-suivi{flex:none;display:inline-flex;align-items:center;gap:8px;min-height:36px;margin:0 6px;padding:0 12px 0 10px;border:1px solid var(--line,#d6dde3);border-radius:999px;background:var(--surface,#fff);color:var(--ink,#202930);font:inherit;font-size:var(--fs-note,14px);font-weight:600;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .15s,border-color .15s}',
    '.ob-suivi[hidden]{display:none}',
    '[data-consignes] .ob-suivi{display:flex;width:100%;min-height:44px;margin:8px 0 0}',
    '[data-consignes] .ob-suivi[hidden]{display:none}',
    '.ob-suivi i{width:8px;height:8px;border-radius:50%;background:var(--duck,#4A6274)}',
    '.ob-suivi.ob-retard i{background:var(--danger,#d93025)}',
    '.ob-suivi.ob-calme{color:var(--muted,#5b6b78);font-weight:400}',
    '.ob-suivi.ob-calme i{background:var(--ok,#1e8e3e)}',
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
    // Sa place : la barre des applis, ou celle que la page lui garde (le Dashboard, sous le prénom).
    const marque = document.querySelector('.ob-barre .ob-marque'), place = document.querySelector('[data-consignes]');
    if (!marque && !place) return null;
    bouton = document.createElement('button');
    bouton.type = 'button'; bouton.className = 'ob-suivi'; bouton.hidden = true;
    bouton.addEventListener('click', ouvrir);
    const olda = marque?.querySelector('.ob-olda');
    if (place) place.append(bouton); else if (olda) olda.after(bouton); else marque.prepend(bouton);
    return bouton;
  }
  function peindre(neuf){
    const b = poserBouton(); if (!b) return;
    if (!qui || !donnees) { b.hidden = true; return; }
    const n = donnees.maintenant.length, retard = donnees.maintenant.some(x => x.enRetard);
    b.hidden = false;
    b.className = 'ob-suivi' + (retard ? ' ob-retard' : '') + (n ? '' : ' ob-calme') + (neuf ? ' ob-neuf' : '');
    b.innerHTML = '<i aria-hidden="true"></i>';
    b.append(n ? `${n} à faire` : 'À jour');
    const mot = n ? `${NOMS[qui]} : ${n} chose${n > 1 ? 's' : ''} à faire${retard ? ', dont en retard' : ''}. Ouvrir le suivi.` : 'Rien à faire pour l’instant. Ouvrir le suivi.';
    b.setAttribute('aria-label', mot); b.title = n ? donnees.maintenant.slice(0, 3).map(x => '• ' + x.phrase).join('\n') : 'Rien ne t’attend';
  }
  // Le suivi : dans son onglet à lui (un seul, re-cliquer y ramène).
  function ouvrir(){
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
    const finies = (donnees.nouvelles || []).filter(x => !vusFinies.has(x.id));
    for (const x of finies) vusFinies.add(x.id);
    if (finies.length === 1) dire(finies[0].phrase, 6000);
    else if (finies.length > 1) dire(`${finies.length} tâches terminées.`, 6000);
  }
  const vusFinies = new Set();

  async function relever(){
    qui = moi();
    if (!qui) { donnees = null; peindre(); return null; }
    if (releve) return donnees;
    releve = true;
    try {
      const r = await fetch(`${BAT_API}/api/consignes?pour=${encodeURIComponent(qui)}`, { cache: 'no-store' }).catch(() => null);
      if (!r?.ok) return donnees;
      const j = await r.json().catch(() => null);
      if (!j || !Array.isArray(j.maintenant)) return donnees;
      const premiere = !donnees;
      const avant = new Set((donnees?.maintenant || []).map(x => x.id));
      donnees = j;
      annoncer(premiere);
      peindre(!premiere && j.maintenant.some(x => !avant.has(x.id)));
      pastilles();
      window.dispatchEvent(new CustomEvent('olda:consignes', { detail: j }));
      return j;
    } finally { releve = false; }
  }

  window.oldaConsignes = { relever, ouvrir, donnees: () => donnees, moi, BAT, BAT_API, NOMS };
  const lancer = () => { poserBouton(); relever(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lancer); else lancer();
  // Une barre posée plus tard (une appli qui la monte en JS) : le compteur la rejoint.
  if (!surSuivi) new MutationObserver(() => { if (!bouton?.isConnected && document.querySelector('.ob-barre .ob-marque, [data-consignes]')) peindre(); })
    .observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => { if (!document.hidden) relever(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) relever(); });
  addEventListener('online', relever);
  // Le prénom change ailleurs (le Dashboard, la discussion) : on suit.
  addEventListener('storage', e => { if (e.key === 'olda_poste') { donnees = null; relever(); } });
})();
