/* LA MISE À JOUR TOUTE SEULE (07/12/2026, Charlie : « je fais des modifs toute la journée, les collègues ne les voient
 * pas tant qu'ils n'ont pas fermé et rouvert l'appli »). Pour le Dashboard ET toutes les applis OLDA.
 *
 * Chaque publication (wrangler deploy) donne une nouvelle version au Worker ; GET /version la dit
 * (liaison version_metadata : { id }). Ce fichier compare la version du serveur à celle avec laquelle la page s'est ouverte,
 * au retour sur la fenêtre (focus, onglet de nouveau visible, réseau revenu) et toutes les 2 min. Deux versions suivies :
 *   - CELLE DE L'APPLI (son propre /version) : quelqu'un est devant → un toast « Mettre à jour », jamais de rechargement
 *     sous ses doigts ; poste inoccupé (fenêtre cachée ou écran verrouillé depuis 5 min) → rechargement silencieux ;
 *   - CELLE DU DASHBOARD, pour une appli hors du Dashboard : elle charge d'ici bulle.js, barre.js, messages.js…
 *     → rechargement silencieux au poste inoccupé seulement (pas de toast à chaque publication du Dashboard).
 * Une appli sans /version (404, pas du JSON) suit seulement le Dashboard.
 *
 * Chargement : barre.js le pose dans chaque appli ; le Dashboard (index.html) le charge lui-même.
 * Dans un cadre du Dashboard : l'appli suit sa propre version ; celle du Dashboard, c'est le Dashboard du dessus
 * qui la suit (il se recharge, ses cadres avec lui). Une page du Dashboard dans son propre cadre ne fait rien.
 */
(() => {
  if (window.oldaMiseAJour) return;
  if (location.protocol !== 'https:') return;   // en local, pas de /version

  const DASHBOARD = 'https://olda-dashboard.dockbear.workers.dev';
  const HOTES_DASHBOARD = /^(olda\.myolda\.com|olda-dashboard\.dockbear\.workers\.dev)$/;
  const VERIFIER_MS = 2 * 60 * 1000;   // fenêtre visible : une vérification toutes les 2 min
  const ABSENT_MS = 5 * 60 * 1000;     // cachée depuis 5 min : personne n'est devant

  // Devis textile, Collections et Tasses sont servis par le Dashboard sous /devis/, /catalogue/ et /tasses/ : leur version
  // est /devis/version, /catalogue/version et /tasses/version (relayées à leur Worker).
  const sousChemin = HOTES_DASHBOARD.test(location.hostname) && location.pathname.match(/^\/(devis|catalogue|tasses)\//)?.[0];
  const cadre = window.top !== window.self;
  const origineDuHaut = cadre ? location.ancestorOrigins?.[0] : location.origin;
  if (cadre && origineDuHaut === location.origin && !sousChemin) return;   // clients/ dans le Dashboard
  const sources = [{ url: (sousChemin || '/') + 'version', toast: true }];
  if (!cadre && !HOTES_DASHBOARD.test(location.hostname)) sources.push({ url: DASHBOARD + '/version', toast: false });
  sources.forEach(s => { s.ouverte = null; s.nouvelle = false; });

  let cacheeDepuis = document.hidden ? Date.now() : 0;
  let toast = null, toastFerme = false, enCours = false;

  async function versionDe(url){
    try {
      const r = await fetch(url, { cache: 'no-store', credentials: url.startsWith('/') ? 'same-origin' : 'omit' });
      if (!r.ok || !(r.headers.get('Content-Type') || '').includes('json')) return null;
      const j = await r.json();
      return String(j.id || j.v || '') || null;
    } catch (_) { return null; }   // hors ligne, session Access à renouveler… on réessaiera
  }

  // Un champ en cours de saisie ou une fenêtre commune ouverte ici : on ne touche à rien.
  function occupe(){
    if (window.oldaMessages?.ouverte?.()) return true;
    const a = document.activeElement;
    return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }

  function recharger(){
    if (enCours) return;
    enCours = true;
    location.reload();
  }

  async function verifier(){
    await Promise.all(sources.map(async s => {
      const v = await versionDe(s.url);
      if (!v) return;
      if (!s.ouverte) s.ouverte = v;
      else if (v !== s.ouverte) s.nouvelle = true;
    }));
    agir();
  }

  function agir(){
    if (!sources.some(s => s.nouvelle)) return;
    const absent = document.hidden && cacheeDepuis && Date.now() - cacheeDepuis >= ABSENT_MS;
    if (absent && !occupe()) return recharger();
    if (!document.hidden && sources.some(s => s.nouvelle && s.toast)) proposer();
  }

  function proposer(){
    if (toast || toastFerme || !window.oldaMessages) return;
    const nom = HOTES_DASHBOARD.test(location.hostname) && !sousChemin ? 'du Dashboard' : 'de l’appli';
    toast = oldaMessages.toast(`Une nouvelle version ${nom} est prête.`, {
      action: { label: 'Mettre à jour', onClick: recharger },
      ms: 0,
      onFermer: () => { toast = null; toastFerme = true; },   // la mise à jour se fera à la prochaine absence
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cacheeDepuis = Date.now(); return; }
    cacheeDepuis = 0;
    verifier();
  });
  addEventListener('focus', verifier);
  addEventListener('online', verifier);
  addEventListener('pageshow', e => { if (e.persisted) verifier(); });   // revenue du cache « retour arrière »
  // Visible : toutes les 2 min. Cachée, Chrome espace les minuteries ; l'appel suffit à voir l'absence passer les 5 min.
  setInterval(verifier, VERIFIER_MS);

  verifier();
  window.oldaMiseAJour = { verifier, versions: () => sources.map(s => ({ url: s.url, ouverte: s.ouverte, nouvelle: s.nouvelle })) };
})();
