// Le Dashboard, servi par Cloudflare (28/11/2026) : le compte GitHub dockbearolda a disparu d'un coup
// (404 partout), GitHub Pages avec lui. Les fichiers de ce dossier sont maintenant les « assets » de ce
// Worker : `npx wrangler deploy` publie le Dashboard, la bulle, la barre et leurs polices.
// - olda.myolda.com : le Dashboard, derrière Cloudflare Access avec les applis OLDA ;
// - olda-dashboard.dockbear.workers.dev : public, comme l'était dockbearolda.github.io — c'est de là que
//   chaque appli charge bulle.js, barre.js, messages.js, fiches.js et olda.css.
// /olda-bat/api/… → BAT Studio par la liaison de service : la bulle (bulle.js) parle à BAT Studio
// depuis la même adresse que la page, le cookie Cloudflare Access suit (olda.myolda.com seulement).
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/olda-bat/')) {
      // SEULEMENT SUR olda.myolda.com (03/12/2026) : le relais saute Cloudflare Access (la liaison de service parle
      // à BAT Studio sans passer par bat.myolda.com). Sur l'adresse workers.dev, publique, il laissait lire toute l'API
      // de BAT Studio (réglages, projets, stock) à n'importe qui : il n'y répond plus. Les adresses locales servent aux essais.
      if (!['olda.myolda.com', 'localhost', '127.0.0.1'].includes(url.hostname)) return new Response('Introuvable', { status: 404 });
      const chemin = url.pathname.slice('/olda-bat'.length);
      if (!chemin.startsWith('/api/')) return new Response('Introuvable', { status: 404 });
      return env.BAT.fetch(new Request('https://bat.myolda.com' + chemin + url.search, request));
    }
    // BASE CLIENTS & PROJETS (07/12/2026) : l'appli clients/ lit et corrige la base commune (olda-base) par la liaison BASE.
    // Seulement sur olda.myolda.com (Cloudflare Access) et en local, et seulement ces routes : l'index, la fiche d'un client
    // (lire, compléter ses notes et son téléphone, la supprimer partout, en classer plusieurs en Pro / One Shot), le prix / secteur
    // d'un élément, les fichiers d'un projet (lecture), et la synchro.
    // Rien d'autre de la base ne passe ici.
    if (url.pathname.startsWith('/base/')) {
      if (!['olda.myolda.com', 'localhost', '127.0.0.1'].includes(url.hostname)) return new Response('Introuvable', { status: 404 });
      const chemin = url.pathname.slice('/base'.length), m = request.method;
      const permis = (m === 'GET' && chemin === '/index')
        || (/^\/clients\/[a-f0-9]{16}$/.test(chemin) && (m === 'GET' || m === 'PATCH'))
        || (/^\/elements\/[a-z][a-z0-9-]{1,19}\/[^/]{1,300}$/.test(chemin) && m === 'PATCH')
        // les fichiers d'un projet (07/12/2026) : leur liste et chacun d'eux, en lecture seule
        || (/^\/elements\/[a-z][a-z0-9-]{1,19}\/[^/]{1,300}\/fichiers$/.test(chemin) && m === 'GET')
        || (/^\/fichiers\/[a-f0-9]{16}$/.test(chemin) && m === 'GET')
        // SUPPRIMER UN CLIENT (07/12/2026, Charlie : « je dois pouvoir supprimer les clients ») : seulement « partout » — ses
        // projets dans BAT Studio, Trotec Maker et Tarif Laser, puis la fiche (sinon la synchro la referait).
        || (/^\/clients\/[a-f0-9]{16}$/.test(chemin) && m === 'DELETE' && url.search === '?partout=1')
        // LA SYNCHRO TOUT DE SUITE (07/12/2026, Charlie : « ça doit se mettre à jour direct ») : à l'ouverture de l'appli.
        || (chemin === '/sync' && m === 'POST')
        // PLUSIEURS CLIENTS EN PRO / ONE SHOT D'UN COUP (07/12/2026) : la sélection multiple de Base Clients.
        || (chemin === '/clients/categorie' && m === 'POST')
        // LA PROSPECTION (08/12/2026, Charlie : « je voudrais qu'on puisse le faire directement depuis la base client ») : l'état
        // des envois, un e-mail Brevo aux entreprises de l'annuaire d'un métier, et la suite d'un envoi aux suivantes.
        || (chemin === '/prospection' && m === 'GET')
        || (chemin === '/prospection/envois' && m === 'POST')
        || (/^\/prospection\/groupes\/[a-f0-9]{16}\/suite$/.test(chemin) && m === 'POST');
      if (!permis) return new Response('Introuvable', { status: 404 });
      // Une écriture porte X-Olda : un autre site ne peut pas l'ajouter sans pré-vol CORS, qu'on ne lui accorde pas.
      if (m !== 'GET' && request.headers.get('X-Olda') !== '1') return new Response('Refusé', { status: 403 });
      const ecrit = m === 'PATCH' || chemin === '/clients/categorie' || chemin === '/prospection/envois';
      if (ecrit && Number(request.headers.get('Content-Length') || 0) > 16 * 1024) return new Response('Trop gros', { status: 413 });
      const corps = ecrit ? await request.text() : undefined;
      if (corps && corps.length > 16 * 1024) return new Response('Trop gros', { status: 413 });
      return env.BASE.fetch(new Request('https://base' + chemin + url.search, { method: m, headers: { 'Content-Type': 'application/json' }, body: corps }));
    }
    // DEVIS TEXTILE (05/12/2026) : une appli à part (dépôt devis-rapide, Worker devis-olda) sans adresse publique,
    // servie ici sous /devis/ par la liaison de service DEVIS (hôte interne devis.interne), comme le catalogue :
    // derrière Cloudflare Access avec le Dashboard. Le jeton Access suit (l'appli le vérifie pour son API).
    if ((url.pathname === '/devis' || url.pathname.startsWith('/devis/')) && url.hostname !== 'olda.myolda.com') return new Response('Introuvable', { status: 404 });
    if (url.pathname === '/devis') return Response.redirect(url.origin + '/devis/' + url.search, 301);
    if (url.pathname.startsWith('/devis/')) {
      return env.DEVIS.fetch(new Request('https://devis.interne' + url.pathname.slice('/devis'.length) + url.search, request));
    }
    // LE CATALOGUE (30/11/2026) : l'appli catalogue-olda n'a aucune adresse publique ; elle se sert ici, derrière
    // Cloudflare Access avec le Dashboard, par la liaison de service CATALOGUE (hôte interne catalogue.interne).
    // Seulement sur olda.myolda.com (Access) : l'adresse workers.dev du Dashboard est publique.
    if ((url.pathname === '/catalogue' || url.pathname.startsWith('/catalogue/')) && url.hostname !== 'olda.myolda.com') return new Response('Introuvable', { status: 404 });
    if (url.pathname === '/catalogue') return Response.redirect(url.origin + '/catalogue/' + url.search, 301);
    if (url.pathname.startsWith('/catalogue/')) {
      return env.CATALOGUE.fetch(new Request('https://catalogue.interne' + url.pathname.slice('/catalogue'.length) + url.search, request));
    }
    // LA VERSION PUBLIÉE (07/12/2026) : mise-a-jour.js la compare à celle de la page ouverte et recharge le Dashboard
    // des collègues à la prochaine absence. Change à chaque « wrangler deploy » (liaison version_metadata).
    if (url.pathname === '/version') {
      return new Response(JSON.stringify({ id: env.VERSION.id, depuis: env.VERSION.timestamp }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' },
      });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
    const r = await env.ASSETS.fetch(request);
    const h = new Headers(r.headers);
    // Les applis OLDA chargent scripts, feuille de style et polices d'ici (comme GitHub Pages le permettait).
    h.set('Access-Control-Allow-Origin', '*');
    // Toujours la dernière version (la bulle change souvent), revalidée à chaque chargement.
    if (!/\.woff2$/.test(url.pathname)) h.set('Cache-Control', 'no-cache');
    // Rien d'ici ne se met dans le cadre d'un autre site.
    if ((h.get('Content-Type') || '').includes('text/html')) h.set('Content-Security-Policy', "frame-ancestors 'self'");
    return new Response(r.body, { status: r.status, headers: h });
  },
};
