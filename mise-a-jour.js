/* LA MISE À JOUR TOUTE SEULE (07/12/2026, Charlie : « je fais des modifs toute la journée, les collègues ne les voient
 * pas tant qu'ils n'ont pas fermé et rouvert l'appli »).
 *
 * Chaque publication (npx wrangler deploy) donne une nouvelle version au Worker ; GET /version la dit
 * (liaison version_metadata, worker.js). Ce fichier la compare à celle avec laquelle la page s'est ouverte :
 *   - au retour sur la fenêtre (focus, onglet de nouveau visible, réveil du poste, réseau revenu) et toutes les 2 min ;
 *   - le poste est inoccupé (fenêtre cachée ou écran verrouillé depuis 5 min) : la page se recharge seule, sans rien dire.
 *     Les onglets d'applis reviennent tels quels (olda_onglets, index.html) ;
 *   - quelqu'un est devant : jamais de rechargement sous ses doigts (une appli ouverte en onglet perdrait sa saisie).
 *     Un toast discret propose « Mettre à jour » ; la croix le range, la mise à jour se fera à la prochaine absence.
 *
 * Une ligne suffit : <script src="/mise-a-jour.js" defer></script> (après messages.js). Dans un cadre du Dashboard,
 * il ne fait rien : c'est le Dashboard du dessus qui se recharge, et ses cadres avec lui.
 */
(() => {
  if (window.top !== window.self || window.oldaMiseAJour) return;
  if (!/^https:$/.test(location.protocol)) return;   // en local (python http.server), pas de /version

  const VERIFIER_MS = 2 * 60 * 1000;   // fenêtre visible : une vérification toutes les 2 min
  const ABSENT_MS = 5 * 60 * 1000;     // caché depuis 5 min : personne n'est devant
  let ouverte = null;                  // la version de la page
  let nouvelle = null;                 // une version plus récente, vue sur le serveur
  let cacheeDepuis = document.hidden ? Date.now() : 0;
  let toast = null, refusee = null, enCours = false;

  async function versionServeur(){
    try {
      const r = await fetch('/version', { cache: 'no-store', credentials: 'same-origin' });
      if (!r.ok) return null;
      return (await r.json()).id || null;
    } catch (_) { return null; }   // hors ligne, Access à renouveler… on réessaiera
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
    const v = await versionServeur();
    if (!v) return;
    if (!ouverte) { ouverte = v; return; }
    if (v !== ouverte) nouvelle = v;
    if (nouvelle) agir();
  }

  function agir(){
    const absent = document.hidden && cacheeDepuis && Date.now() - cacheeDepuis >= ABSENT_MS;
    if (absent && !occupe()) return recharger();
    if (!document.hidden) proposer();
  }

  function proposer(){
    if (toast || refusee === nouvelle || !window.oldaMessages) return;
    toast = oldaMessages.toast('Une nouvelle version du Dashboard est prête.', {
      action: { label: 'Mettre à jour', onClick: recharger },
      ms: 0,
      onFermer: () => { toast = null; refusee = nouvelle; },
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cacheeDepuis = Date.now(); return; }
    cacheeDepuis = 0;
    verifier();
  });
  addEventListener('focus', verifier);
  addEventListener('online', verifier);
  // Visible : toutes les 2 min. Cachée, Chrome espace les minuteries ; l'appel suffit à voir l'absence passer les 5 min.
  setInterval(verifier, VERIFIER_MS);

  verifier();
  window.oldaMiseAJour = { verifier, version: () => ouverte };
})();
