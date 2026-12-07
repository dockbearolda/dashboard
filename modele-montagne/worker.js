// Le Worker de l'appli : les fichiers de ce dossier, plus GET /version.
// LA MISE À JOUR TOUTE SEULE (07/12/2026) : mise-a-jour.js du Dashboard (chargé par barre.js) compare /version à celle
// de la page ouverte : toast « Mettre à jour » si quelqu'un est devant, sinon rechargement à la prochaine absence.
export default {
  fetch(request, env) {
    if (new URL(request.url).pathname === '/version') {
      return new Response(JSON.stringify({ id: env.VERSION.id }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
    return env.ASSETS.fetch(request);
  },
};
