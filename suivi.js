/* LA PAGE SUIVI (06/12/2026) — chaque consigne porte ses boutons : on répond en un clic, sans chercher.
 * Ce qu'on vient de faire part tout de suite (on n'attend pas BAT Studio), puis la relève confirme.
 * Les données et la voix : consignes.js ; la logique (qui, quoi, quand) : BAT Studio, server/consignes.mjs.
 */
(() => {
  const C = window.oldaConsignes;
  const $ = s => document.querySelector(s);
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const toast = (t, o) => window.oldaMessages?.toast(t, o);
  const myolda = /\.myolda\.com$/.test(location.hostname);
  const PLANNING = myolda ? 'https://planning.myolda.com/' : 'https://planning-olda.dockbear.workers.dev/';
  const GABARITS = myolda ? 'https://laser.myolda.com/' : 'https://gabarits-laser.dockbear.workers.dev/';
  const PLANCHE = 'http://127.0.0.1:47831/bat';   // la Planche DTF de Fast White, sur le poste de Charlie
  const ETAPES = ['Envoyé', 'Modif', 'Validé', 'Payé', 'Production', 'Terminé'];
  const partis = new Set();   // ce qu'on vient de faire : caché jusqu'à ce que la relève le confirme

  const qui = () => C.moi();
  const api = (chemin, corps) => fetch(C.BAT_API + chemin, corps === undefined ? { method: 'POST' }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })
    .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Réseau indisponible, réessaie.'), { statut: r.status }); return j; });
  // Un lien ne s'ouvre que vers un site OLDA (myolda.com, nos workers, BAT Studio, ici) : jamais ailleurs.
  const ORIGINES = new Set([location.origin, new URL(C.BAT).origin]);
  const sitOlda = u => (u.protocol === 'https:' && /(^|\.)(myolda\.com|dockbear\.workers\.dev)$/.test(u.hostname)) || ORIGINES.has(u.origin);
  const ouvrirLien = url => {
    let u; try { u = new URL(url, location.href); } catch (_) { return; }
    if (!sitOlda(u)) return toast('Ce lien ne mène pas à un site OLDA : je ne l’ouvre pas.', { erreur: true });
    if (window.oldaOuvrir) return window.oldaOuvrir(u.href);
    window.open(u.href, 'olda-' + u.host.replace(/[^\w-]/g, '-'));
  };
  const ouvrirBat = lien => { let u; try { u = new URL(lien || '/', C.BAT + '/'); } catch (_) { return; } u.searchParams.set('poste', qui()); ouvrirLien(u.href); };

  // Quand : « il y a 12 min », « il y a 3 h », « hier », « lundi ».
  function ilYa(iso){
    const ms = Date.now() - Date.parse(iso); if (!(ms >= 0)) return '';
    const min = Math.round(ms / 60000);
    if (min < 1) return 'à l’instant';
    if (min < 60) return `il y a ${min} min`;
    const h = Math.round(min / 60); if (h < 24) return `il y a ${h} h`;
    const j = Math.round(h / 24); if (j === 1) return 'hier';
    if (j < 7) return new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long' });
    return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  }

  // --- Les réponses de chaque consigne : [{ label, fn, garde }] ; `garde` : la consigne reste (on a seulement ouvert).
  const lu = c => api(`/api/notifs/${encodeURIComponent(c.id)}/lu`);
  async function copier(texte){
    try { await navigator.clipboard.writeText(texte); }
    catch (_) { const t = el('textarea'); t.value = texte; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (!ok) throw new Error('Copie refusée par le navigateur.'); }
  }
  async function payer(c, paye){
    try { await api(`/api/suivi/${encodeURIComponent(c.projetId)}/paiement`, { paye, qui: qui() }); }
    catch (e) { if (e.statut !== 404) throw e; }   // 404 : déjà réglé ailleurs
    await lu(c);
    return paye ? (/mix/.test(c.projetId) ? 'Payé : la commande mix part en production.' : 'Payé : Julien est prévenu, cotes à prendre.') : 'Noté. Je te le redemande demain matin.';
  }
  async function envoyerPrt(c){
    if (c.carte) ouvrirLien(`${PLANCHE}?id=${encodeURIComponent(c.carte.id)}&zone=${encodeURIComponent(c.carte.zone)}&auto=1`);   // dans le clic : sinon le navigateur bloque la fenêtre
    await api(`/api/notifs/${encodeURIComponent(c.id)}/envoi`);
    return 'Parti à la Planche. Si le PRT n’arrive pas dans 20 min, je te le redis.';
  }
  function reponses(c){
    const fait = (label = 'C’est fait', mot = 'C’est noté.') => ({ label, fn: async () => { await lu(c); return mot; } });
    const prendre = c.partage && !c.enCharge ? [{ label: 'Je m’en occupe', garde: true, fn: async () => {
      await api(`/api/consignes/${encodeURIComponent(c.id)}/prendre?qui=${encodeURIComponent(qui())}`);
      c.enCharge = { par: qui() }; return 'C’est à toi : les autres le savent.';
    } }] : [];
    switch (c.type) {
      case 'bat-paiement': return [{ label: 'Oui, payé', fn: () => payer(c, true) }, { label: 'Pas encore', fn: () => payer(c, false) }];
      case 'bat-production': return [{ label: 'Oui, en production', fn: () => payer(c, true) }, { label: 'Pas encore', fn: () => payer(c, false) }];
      case 'bat-note': return [...prendre, { label: 'Ouvrir le BAT', garde: true, fn: () => { ouvrirBat(c.projetId ? `/?projet=${encodeURIComponent(c.projetId)}` : c.lien); } }, fait('BAT refait', 'Bien. Renvoie-le au client : je préviens les autres.')];
      case 'devis-note': return [...prendre, fait('Répondu')];
      case 'bat-relance': case 'bat-pret': return [
        ...(c.copie ? [{ label: 'Copier le lien', garde: true, fn: async () => { await copier(c.copie); return 'Lien copié : colle-le dans WhatsApp.'; } }] : []),
        fait(c.type === 'bat-pret' ? 'Envoyé au client' : 'Client relancé', c.type === 'bat-pret' ? 'Envoyé. Je te dis quand le client répond.' : 'C’est noté.')];
      case 'bat-valide': return [{ label: 'Prendre les cotes', garde: true, fn: () => { ouvrirLien(`${PLANNING}?cotes=${encodeURIComponent(c.projetId)}`); } }];
      case 'prt-imprimer': return c.carte ? [{ label: c.rate ? 'Renvoyer' : 'Lancer la production', fn: () => envoyerPrt(c) }] : [fait('Vu')];
      case 'mix-valide': return [{ label: 'Créer le PRT', garde: true, fn: () => { ouvrirBat(c.lien); } }, fait()];
      case 'mix-note': return [{ label: 'Refaire la commande', garde: true, fn: () => { ouvrirBat(c.lien); } }, fait()];
      case 'presse-fini': return [{ label: 'Client prévenu', fn: async () => {
        if (c.carte?.id) await api(`/api/suivi/${encodeURIComponent(c.carte.id)}/prevenu`);
        await lu(c); return 'Parfait : la commande part aux archives.';
      } }];
      case 'laser-valide': return [{ label: 'Ouvrir Trotec Maker', garde: true, fn: () => { ouvrirLien(GABARITS); } }, fait('Vu')];
      case 'laser-note': return [{ label: 'Refaire le BAT', garde: true, fn: () => { ouvrirLien(GABARITS); } }, fait()];
      case 'chiffrage-trotec': return [...(c.lien ? [{ label: 'Ouvrir le chiffrage', garde: true, fn: () => { ouvrirLien(c.lien); } }] : []), fait('Envoyé au client')];
      case 'paiement-demande': return [fait('Demande envoyée', 'Envoyée. Je te dis quand c’est payé.')];
      case 'bat-demande': return [{ label: 'Ouvrir BAT Studio', garde: true, fn: () => { ouvrirBat('/'); } }, fait('BAT fait', 'Bien : Mélina reçoit le lien dès que tu le crées.')];
      case 'tache': return [{ label: 'C’est fait', fn: async () => {
        await api(`/api/taches/${encodeURIComponent(c.tacheId)}/fait?qui=${encodeURIComponent(qui())}`, { fait: true });
        return `Bravo ! ${C.NOMS[c.de] || 'Loïc'} est prévenu.`;
      } }];
      default: return [fait('Vu')];
    }
  }

  function carte(c, { attente = false } = {}){
    const li = el('li', 'sv-c' + (c.enRetard ? ' sv-retard' : ''));
    li.dataset.id = c.id;
    li.append(el('p', 'sv-phrase', c.phrase));
    if (c.detail && c.type !== 'tache') li.append(el('p', 'sv-detail', c.detail));
    const meta = el('div', 'sv-meta');
    meta.append(el('span', '', ilYa(c.at)));
    if (c.de && c.de !== qui() && !attente) meta.append(el('span', '', `· de ${C.NOMS[c.de] || c.de}`));
    if (c.enRetard) { const p = el('span', 'olda-pastille olda-pastille--warn', 'En retard'); meta.append(p); }
    if (c.enCharge && c.enCharge.par && c.enCharge.par !== qui()) meta.append(el('span', 'olda-pastille olda-pastille--ardoise', `${C.NOMS[c.enCharge.par]} s’en occupe`));
    if (c.enCharge?.par === qui()) meta.append(el('span', 'olda-pastille olda-pastille--ok', 'Tu t’en occupes'));
    li.append(meta);
    if (!attente) {
      const acts = el('div', 'sv-actions');
      for (const a of reponses(c)) {
        const b = el('button', 'olda-btn olda-btn--secondaire olda-btn--compact', a.label); b.type = 'button';
        b.onclick = async () => {
          acts.querySelectorAll('button').forEach(x => { x.disabled = true; });
          try {
            const mot = await a.fn();
            if (!a.garde) { partis.add(c.id); li.classList.add('sv-part'); setTimeout(peindre, 250); }
            else acts.querySelectorAll('button').forEach(x => { x.disabled = false; });
            if (mot) toast(mot);
            if (!a.garde || c.enCharge) C.relever().then(peindre);
          } catch (e) {
            acts.querySelectorAll('button').forEach(x => { x.disabled = false; });
            toast(e.message || 'Réseau indisponible, réessaie.', { erreur: true });
          }
        };
        acts.append(b);
      }
      if (acts.childElementCount) li.append(acts);
    }
    return li;
  }

  function projet(p){
    const box = el('article', 'sv-p' + (p.termine ? ' sv-fini' : ''));
    const tete = el('div', 'sv-p-tete'), nom = el('h2', 'sv-p-nom', p.client || 'Client');
    if (p.projet) { nom.append(' '); nom.append(el('span', '', `· ${p.projet}`)); }
    tete.append(nom);
    const ol = el('ol', 'sv-etapes'); ol.setAttribute('aria-label', `Étape ${p.etape} sur 6`);
    ETAPES.forEach((mot, i) => ol.append(el('li', i + 1 < p.etape ? 'sv-fait' : i + 1 === p.etape ? 'sv-ici' : '', mot)));
    const ou = el('p', 'sv-p-ou');
    if (p.termine) ou.textContent = 'Terminé.';
    else if (p.chez?.length) { ou.append(`${p.mot} — attend `); ou.append(el('b', '', p.chez.map(x => x === qui() ? 'toi' : C.NOMS[x] || x).join(' et '))); }
    else ou.textContent = p.mot || 'En cours.';
    ou.append(` · ${ilYa(p.dernier)}`);
    box.append(tete, ol, ou);
    return box;
  }

  function peindre(){
    const d = C.donnees();
    if (!d) return;
    const moi = d.maintenant.filter(c => !partis.has(c.id));
    for (const id of partis) if (!d.maintenant.some(c => c.id === id)) partis.delete(id);
    $('#sv-bonjour').textContent = moi.length === d.maintenant.length ? d.bonjour
      : moi.length ? `Plus que ${moi.length === 1 ? 'une chose' : `${moi.length} choses`}.` : 'Tout est fait. Bravo.';
    $('#sv-moi').replaceChildren(...moi.map(c => carte(c)));
    if (!moi.length) $('#sv-moi').replaceChildren(el('li', 'sv-vide', 'Rien ne t’attend. Je te préviens dès qu’il y a du neuf.'));
    $('#sv-eux').replaceChildren(...d.attente.map(c => carte(c, { attente: true })));
    if (!d.attente.length) $('#sv-eux').replaceChildren(el('li', 'sv-vide', 'Personne n’attend rien de ton côté.'));
    $('#sv-nouvelles').replaceChildren(...(d.nouvelles || []).map(n => { const li = el('li', 'sv-c'); li.append(el('p', 'sv-phrase', n.phrase), el('div', 'sv-meta', ilYa(n.at))); return li; }));
    const pr = d.projets || [];
    $('#sv-projets').replaceChildren(...pr.map(projet));
    if (!pr.length) $('#sv-projets').replaceChildren(el('p', 'sv-vide', qui() === 'julien' || qui() === 'charlie'
      ? 'Tu ne suis pas de client : tes consignes arrivent à gauche.' : 'Aucun projet en cours. Ceux de tes clients apparaîtront ici, du BAT jusqu’à la livraison.'));
    // Ajouter : Mélina et Loïc demandent un BAT à Charlie ; Julien redemande des logos déjà produits.
    const a = $('#sv-ajouter');
    a.hidden = !['melina', 'loic', 'julien'].includes(qui());
    $('#sv-ajouter-t').textContent = qui() === 'julien' ? 'Demander une réimpression' : 'Demander un BAT à Charlie';
    document.title = moi.length ? `(${moi.length}) Suivi · OLDA` : 'Suivi · OLDA';
  }

  $('#sv-ajouter').onclick = async () => {
    // Julien : la réimpression se demande sur la bulle du planning (les logos déjà produits y sont).
    if (qui() === 'julien') { ouvrirLien(PLANNING); toast('Ouvre la bulle du client, puis « Réimprimer » : je préviens Charlie.'); return; }
    const r = await window.oldaMessages.demander({ titre: 'Demander un BAT à Charlie', texte: 'Charlie le reçoit tout de suite. Quand il a fini, le lien t’arrive ici.', ok: 'Envoyer à Charlie',
      champs: [{ nom: 'client', label: 'Client', type: 'texte' }, { nom: 'projet', label: 'Projet', type: 'texte' }, { nom: 'note', label: 'Ce qu’il faut (facultatif)', type: 'texte' }] });
    if (!r) return;
    const client = String(r.client || '').trim();
    if (!client) return toast('Il me faut le nom du client.', { erreur: true });
    try {
      await api('/api/notifs', { type: 'bat-demande', de: qui(), client, projet: String(r.projet || '').trim(), titre: `${client} : BAT demandé`, texte: String(r.note || '').trim(), lien: '/' });
      toast('Envoyé à Charlie.');
      C.relever().then(peindre);
    } catch (e) { toast(e.message, { erreur: true }); }
  };

  async function demarrer(){
    if (!qui()) {
      const v = await window.oldaMessages.choisir({ titre: 'Qui est au poste ?', texte: 'Je te montre ce que tu as à faire.', choix: Object.entries(C.NOMS).map(([valeur, label]) => ({ label, valeur })) });
      if (!v) return;
      try { localStorage.setItem('olda_poste', v); } catch (_) {}
    }
    await C.relever(); peindre();
  }
  // Relevé identique au précédent : on ne redessine pas (un bouton qu'on clique reste le même).
  let dernier = '';
  window.addEventListener('olda:consignes', (e) => {
    const s = JSON.stringify(e.detail);
    if (s !== dernier) { dernier = s; peindre(); }
  });
  setInterval(peindre, 60000);   // « il y a 12 min » avance
  if (window.oldaMessages) demarrer(); else addEventListener('load', demarrer);
})();
