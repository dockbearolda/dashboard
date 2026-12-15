/* LES RÉPONSES DES CLIENTS, SUR LE TÉLÉPHONE (08/12/2026) — voir reponses.html.
 *   — la liste : BAT Studio, GET /api/consignes/reponses (par le relais /olda-bat/ du Dashboard : le cookie Cloudflare Access
 *     suit), relue à l'ouverture, au retour dans l'appli, chaque minute et à chaque push reçu ;
 *   — WhatsApp : la discussion du client (son numéro, base commune), une réponse prête selon ce qu'il a fait ;
 *   — le push : sw.js, l'abonnement chez BAT Studio (POST /api/consignes/push/abonner?qui=), un essai, couper ;
 *   — la pastille de l'icône : le nombre de réponses encore à traiter.
 */
(() => {
  const $ = s => document.querySelector(s);
  const NOMS = { loic: 'Loïc', charlie: 'Charlie', melina: 'Mélina', julien: 'Julien' };
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const API = (local && new URLSearchParams(location.search).get('bat')) || location.origin + '/olda-bat';
  const lire = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };

  // Qui est au téléphone : ?poste=, sinon le prénom choisi sur l'appareil (le même que le Dashboard).
  function moi(){
    const v = new URLSearchParams(location.search).get('poste');
    if (NOMS[v]) { ecrire('olda_poste', v); return v; }
    const p = lire('olda_poste'); return NOMS[p] ? p : '';
  }

  async function api(chemin, corps){
    const r = await fetch(API + chemin, corps === undefined ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'BAT Studio ne répond pas.'), { statut: r.status });
    return j;
  }
  const el = (tag, cls, texte) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texte != null) e.textContent = texte; return e; };
  const bouton = (label, sorte, fn) => { const b = el('button', 'olda-btn olda-btn--' + sorte, label); b.type = 'button'; b.addEventListener('click', fn); return b; };

  // ------------------------------------------------------------------ la liste
  let reponses = [], filtre = 'traiter', ici = decodeURIComponent(location.hash.slice(1));
  const depuis = iso => {
    const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (min < 1) return 'à l’instant';
    if (min < 60) return `il y a ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `il y a ${h} h`;
    return new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  };
  const chezQui = r => r.fait ? 'Fait' : 'Chez ' + r.chez.map(q => q === moi() ? 'toi' : NOMS[q] || q).join(' et ');

  // La réponse prête, selon ce que le client a fait : on la relit et on l'envoie.
  function texteWhatsApp(r){
    const p = r.projet ? ` « ${r.projet} »` : '';
    switch (r.type) {
      case 'bat-note': case 'laser-note': return `Bonjour, bien reçu votre demande de modification pour le BAT${p}. On s’en occupe et on vous renvoie le BAT très vite. OLDA`;
      case 'devis-note': return `Bonjour, bien reçu votre question sur le devis${p}. Je reviens vers vous très vite. OLDA`;
      case 'mix-note': return `Bonjour, bien reçu votre message sur votre commande. On s’en occupe. OLDA`;
      case 'choix-reponse': return `Bonjour, merci pour votre choix de couleurs ! On prépare la suite et on revient vers vous très vite. OLDA`;
      case 'devis-refuse': return `Bonjour, bien reçu pour le devis${p}. Pouvons-nous l’ajuster pour qu’il vous convienne ? OLDA`;
      case 'devis-valide': return `Bonjour, merci pour la validation du devis${p} ! On prépare votre BAT. OLDA`;
      default: return `Bonjour, merci pour votre validation${p} ! On lance la suite et on vous tient au courant. OLDA`;
    }
  }
  function lienWhatsApp(r){
    const t = window.oldaTelephone;
    const direct = r.telephone && t ? t.whatsapp(r.telephone, texteWhatsApp(r)) : '';
    return direct || 'https://wa.me/?text=' + encodeURIComponent(texteWhatsApp(r));   // sans numéro : on choisit le contact
  }

  function carte(r){
    const li = el('li', `rp-c rp-${r.ton}${r.fait ? ' rp-fait' : ''}${r.id === ici ? ' rp-ici' : ''}`);
    li.id = 'r-' + r.id;
    const h = el('h2', '', r.client);
    if (r.projet) h.append(' ', el('span', '', r.projet));
    li.append(h, el('p', 'rp-phrase', r.phrase));
    if (r.texte) li.append(el('p', 'rp-mot', r.texte));
    li.append(el('p', 'rp-meta', `${depuis(r.at)} · ${chezQui(r)}${r.telephone ? '' : ' · numéro inconnu'}`));
    const b = el('div', 'rp-rangee');
    const wa = el('a', 'olda-btn olda-btn--doux', 'WhatsApp');
    wa.href = lienWhatsApp(r); wa.target = '_blank'; wa.rel = 'noopener';
    const ouvrir = el('a', 'olda-btn olda-btn--secondaire', 'Ouvrir');
    ouvrir.href = r.lien; ouvrir.target = '_blank'; ouvrir.rel = 'noopener';
    b.append(wa, ouvrir);
    li.append(b);
    return li;
  }

  function peindre(){
    const l = filtre === 'tout' ? reponses : reponses.filter(r => !r.fait);
    $('#rp-f-traiter').setAttribute('aria-pressed', String(filtre === 'traiter'));
    $('#rp-f-tout').setAttribute('aria-pressed', String(filtre === 'tout'));
    const ul = $('#rp-liste');
    ul.replaceChildren(...l.map(carte));
    if (!l.length) ul.append(el('li', 'rp-vide', filtre === 'tout' ? 'Aucune réponse de client ces 14 derniers jours.' : 'Rien à traiter : tout est fait.'));
    const a = reponses.filter(r => !r.fait).length;
    if ('setAppBadge' in navigator) (a ? navigator.setAppBadge(a) : navigator.clearAppBadge()).catch(() => {});
    if (ici) { const c = document.getElementById('r-' + ici); if (c) c.scrollIntoView({ block: 'center' }); ici = ''; }
  }
  function montrer(id){
    ici = id;
    if (id && filtre === 'traiter' && reponses.some(r => r.id === id && r.fait)) filtre = 'tout';
    peindre();
  }

  let enCours = null;
  async function relever(){
    const etat = $('#rp-etat');
    if (enCours) return enCours;
    enCours = (async () => {
      try {
        const j = await api('/api/consignes/reponses?pour=' + encodeURIComponent(moi() || 'loic'));
        reponses = Array.isArray(j.reponses) ? j.reponses : [];
        etat.hidden = true;
        montrer(ici);
      } catch (e) {
        etat.hidden = false;
        etat.textContent = e.statut === 401 || e.statut === 403
          ? 'Connexion expirée : ferme et rouvre l’appli pour te reconnecter.'
          : 'Pas de réseau ou BAT Studio ne répond pas. Les réponses reviendront toutes seules.';
      } finally { enCours = null; }
    })();
    return enCours;
  }

  // ------------------------------------------------------------------ qui est au téléphone
  function peindreQui(){
    const q = moi();
    $('#rp-qui').textContent = q ? `Sur le téléphone de ${NOMS[q]}` : '';
    $('#rp-qui-bloc').hidden = !!q;
    if (!q) $('#rp-qui-choix').replaceChildren(...Object.entries(NOMS).map(([id, nom]) => bouton(nom, 'secondaire', () => {
      ecrire('olda_poste', id); peindreQui(); peindrePush(); relever();
    })));
  }

  // ------------------------------------------------------------------ le push sur ce téléphone
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const pushPossible = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const deB64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  const enregistrement = () => navigator.serviceWorker.register('/sw.js');

  function dire(titre, detail, boutons = []){
    $('#rp-push').hidden = false;
    $('#rp-push-t').textContent = titre;
    $('#rp-push-d').textContent = detail;
    $('#rp-push-d').hidden = !detail;
    $('#rp-push-b').replaceChildren(...boutons);
    $('#rp-push-b').hidden = !boutons.length;
  }

  async function peindrePush(){
    if (!moi()) { $('#rp-push').hidden = true; return; }
    if (ios && !installee) return dire('Pour recevoir chaque réponse en notification, installe l’appli :',
      'dans Safari, touche Partager, puis « Sur l’écran d’accueil ». Ouvre ensuite Réponses depuis l’écran d’accueil et active les notifications.');
    if (!pushPossible) return dire('Ce navigateur ne reçoit pas les notifications.', 'Sur iPhone : ouvre cette page dans Safari et installe-la sur l’écran d’accueil.');
    if (Notification.permission === 'denied') return dire('Les notifications sont coupées pour cette appli.', 'Réglages de l’iPhone → Notifications → Réponses → Autoriser.');
    const reg = await enregistrement().catch(() => null);
    let abo = reg && await reg.pushManager.getSubscription().catch(() => null);
    // Autorisé mais plus abonné (iOS perd parfois l'abonnement, ou il n'a jamais abouti) : on se réabonne tout seul,
    // sans redemander (l'autorisation est déjà donnée).
    if (reg && !abo && Notification.permission === 'granted') abo = await abonnerIci(reg).catch(() => null);
    if (abo && Notification.permission === 'granted') {
      // L'abonnement de ce téléphone, redonné à BAT Studio à chaque ouverture (rien ne se perd s'il a changé).
      api('/api/consignes/push/abonner?qui=' + encodeURIComponent(moi()), { abonnement: abo.toJSON() }).catch(() => {});
      return dire(`Notifications activées sur ce téléphone.`, 'Chaque réponse d’un client sonne ici, même appli fermée.', [
        bouton('Essayer', 'secondaire', essayer),
        bouton('Couper', 'texte', () => couper(abo)),
      ]);
    }
    dire('Reçois chaque réponse de client en notification.', '', [bouton('Activer les notifications', 'primaire', activer)]);
  }

  async function activer(){
    try {
      // Demandée dans le toucher : iOS refuse sinon.
      const ok = await Notification.requestPermission();
      if (ok !== 'granted') return peindrePush();
      await abonnerIci(await enregistrement());
      await peindrePush();
      await essayer();
    } catch (e) {
      dire('Les notifications n’ont pas pu s’activer.', e.message || 'Réessaie dans un instant.', [bouton('Réessayer', 'primaire', activer)]);
    }
  }
  // L'abonnement de ce téléphone, enregistré chez BAT Studio (sinon rien ne peut sonner ici).
  async function abonnerIci(reg){
    await navigator.serviceWorker.ready;
    const { cle } = await api('/api/consignes/push/cle');
    if (!cle) throw new Error('Le push n’est pas encore prêt chez BAT Studio.');
    const abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64url(cle) });
    await api('/api/consignes/push/abonner?qui=' + encodeURIComponent(moi()), { abonnement: abo.toJSON() });
    return abo;
  }
  async function essayer(){
    try {
      const r = await api('/api/consignes/push/essai?qui=' + encodeURIComponent(moi()), {});
      $('#rp-push-d').hidden = false;
      // Ce qui s'est passé, dit tel quel : sinon on ne sait jamais pourquoi rien ne sonne.
      $('#rp-push-d').textContent = r.envoyes ? 'Essai envoyé : la notification arrive dans quelques secondes.'
        : !r.abonnes ? 'Ce téléphone n’est pas enregistré chez BAT Studio : touche Couper, puis réactive les notifications.'
        : `Le service de notifications a refusé l’essai (${r.raison || 'sans raison'}). Touche Couper, puis réactive.`;
    } catch (e) { $('#rp-push-d').hidden = false; $('#rp-push-d').textContent = e.message; }
  }
  async function couper(abo){
    await api('/api/consignes/push/desabonner', { endpoint: abo.endpoint }).catch(() => {});
    await abo.unsubscribe().catch(() => {});
    peindrePush();
  }

  // ------------------------------------------------------------------ c'est parti
  function demarrer(){
    peindreQui();
    peindrePush();
    relever();
    $('#rp-actualiser').addEventListener('click', relever);
    $('#rp-f-traiter').addEventListener('click', () => { filtre = 'traiter'; peindre(); });
    $('#rp-f-tout').addEventListener('click', () => { filtre = 'tout'; peindre(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') relever(); });
    setInterval(() => { if (document.visibilityState === 'visible') relever(); }, 60 * 1000);
    window.addEventListener('hashchange', () => montrer(decodeURIComponent(location.hash.slice(1))));
    // Une notification touchée alors que l'appli était ouverte : sw.js nous dit laquelle.
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && 'ouvrir' in e.data) relever().then(() => montrer(e.data.ouvrir)); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
