// Un document réduit à ce que les scripts communs touchent (selection.js, messages.js), sans dépendance : des nœuds, des évènements qui
// capturent puis remontent, le focus, une horloge. Le vrai fichier tourne dessus, tel qu'il est servi aux applis.
import { readFileSync } from 'node:fs';

class Evenement {
  constructor(type, o = {}) { this.type = type; this.defaultPrevented = false; this.detail = 1; this.button = 0; this.pointerType = 'mouse'; Object.assign(this, o); }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.arret = true; }
  stopImmediatePropagation() { this.arret = this.net = true; }
  composedPath() { return this.chemin; }
}
const simple = (n, s) => {
  const [, tag, reste] = s.trim().match(/^([\w-]*)(.*)$/s);
  if (tag && n.tagName !== tag.toUpperCase()) return false;
  return (reste.match(/\.[\w-]+|\[[^\]]+\]|:not\(:disabled\)|:disabled/g) || []).every((p) => {
    if (p[0] === '.') return n.classList.contains(p.slice(1));
    if (p === ':disabled') return !!n.disabled;
    if (p === ':not(:disabled)') return !n.disabled;
    const [, nom, v] = p.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
    return n.hasAttribute(nom) && (v === undefined || n.getAttribute(nom) === v);
  });
};
class Noeud {
  constructor(page, tag) { Object.assign(this, { page, tagName: tag.toUpperCase(), nodeType: 1, parentNode: null, childNodes: [], style: {}, dataset: {}, className: '', ecoute: [], attributs: {} }); }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { return this.children.at(-1) || null; }
  get classList() {
    const mots = () => this.className.split(' ').filter(Boolean), pose = (l) => { this.className = [...new Set(l)].join(' '); };
    return { contains: (c) => mots().includes(c), add: (...c) => pose([...mots(), ...c]), remove: (...c) => pose(mots().filter((x) => !c.includes(x))), toggle(c, oui = !mots().includes(c)) { this[oui ? 'add' : 'remove'](c); } };
  }
  setAttribute(k, v) { this.attributs[k] = String(v); }
  getAttribute(k) { return this.attributs[k] ?? null; }
  hasAttribute(k) { return k in this.attributs || (k === 'open' && !!this.open); }
  removeAttribute(k) { delete this.attributs[k]; }
  get textContent() { return this.childNodes.map((n) => n.textContent ?? '').join('') + (this.texte || ''); }
  set textContent(t) { this.replaceChildren(); this.texte = String(t); }
  // Le seul HTML à lire : la racine posée dans le Shadow DOM ; une icône se garde telle quelle.
  get innerHTML() { return this.html || ''; }
  set innerHTML(h) { this.replaceChildren(); this.html = h; if (/<div class="racine">/.test(h)) { const r = this.page.document.createElement('div'); r.className = 'racine'; this.append(r); } }
  append(...l) { for (const x of l) { const n = typeof x === 'object' ? x : { nodeType: 3, textContent: String(x), remove() {} }; n.remove(); this.childNodes.push(n); n.parentNode = this; } }
  appendChild(n) { this.append(n); return n; }
  replaceChildren(...l) { for (const n of [...this.childNodes]) n.remove(); this.texte = ''; this.append(...l); }
  remove() { const p = this.parentNode; if (!p) return; if (this.contains(this.page.actif)) this.page.actif = this.page.document.body; p.childNodes.splice(p.childNodes.indexOf(this), 1); this.parentNode = null; }
  *monte() { for (let n = this; n; n = n.parentNode || n.hote) yield n; }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  get isConnected() { return [...this.monte()].includes(this.page.document); }
  getRootNode() { let n = this; while (n.parentNode) n = n.parentNode; return n; }
  attachShadow() { const s = new Noeud(this.page, 'ombre'); s.hote = this; Object.defineProperty(s, 'activeElement', { get: () => (s.contains(this.page.actif) ? this.page.actif : null) }); return s; }
  matches(s) { return s.split(',').some((x) => simple(this, x)); }
  closest(s) { for (const n of this.monte()) if (n.nodeType === 1 && n.matches?.(s)) return n; return null; }
  querySelectorAll(s) { return this.children.flatMap((n) => [...(n.matches(s) ? [n] : []), ...n.querySelectorAll(s)]); }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 40, width: 100, height: 40 }; }
  focus() { this.page.actif = this; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  addEventListener(type, fn, o) { this.ecoute.push({ type, fn, capture: o === true || !!o?.capture }); }
  // L'appui, le clic… : la fenêtre, le document, puis jusqu'à la cible, et retour.
  envoie(type, o) {
    const e = new Evenement(type, { target: this, ...o }), chemin = [...this.monte(), this.page.window];
    e.chemin = chemin;
    const passer = (n, capture) => { for (const l of [...n.ecoute]) if (l.type === type && l.capture === capture && !e.net) l.fn(e); const on = n[`on${type}`]; if (!capture && on) on.call(n, e); };
    for (const n of [...chemin].reverse()) { if (e.arret) break; passer(n, true); }
    if (type === 'scroll') { if (!e.arret) passer(this, false); return e; }
    for (const n of chemin) { if (e.arret) break; passer(n, false); }
    return e;
  }
}

export function page() {
  const p = { heure: 10_000 };
  const document = new Noeud(p, 'document'); document.nodeType = 9;
  p.document = document;
  p.window = { ecoute: [], addEventListener: Noeud.prototype.addEventListener };
  document.createElement = (t) => new Noeud(p, t);
  document.documentElement = document.createElement('html'); document.head = document.createElement('head'); document.body = document.createElement('body');
  document.append(document.documentElement); document.documentElement.append(document.head, document.body);
  document.getElementById = () => null;
  Object.defineProperty(document, 'activeElement', { get: () => { let n = p.actif; for (let r = n?.getRootNode(); r?.hote; r = n.getRootNode()) n = r.hote; return n || document.body; } });
  p.actif = document.body;
  const evenement = (type) => { for (const l of [...p.window.ecoute]) if (l.type === type) l.fn({ type }); };
  const globaux = {
    window: p.window, document, addEventListener: (...a) => p.window.addEventListener(...a), dispatchEvent: (e) => evenement(e.type), CustomEvent: Evenement,
    innerWidth: 1400, innerHeight: 900, matchMedia: () => ({ matches: true, addEventListener() {} }), navigator: { platform: 'MacIntel', userAgent: '' }, performance: { now: () => p.heure },
    MutationObserver: class { observe() {} disconnect() {} }, getSelection: () => null, localStorage: { getItem: () => null, setItem() {} }, location: { hostname: 'planning.myolda.com', href: '' },
  };
  p.charger = (fichier) => new Function(...Object.keys(globaux), readFileSync(new URL(`../${fichier}`, import.meta.url), 'utf8'))(...Object.values(globaux));
  p.evenement = evenement;
  p.neuf = (tag, cls = '', ...enfants) => { const n = document.createElement(tag); n.className = cls; n.append(...enfants); return n; };
  // Un vrai clic : l'appui, le lâcher, le clic (`n` : le combientième d'affilée). `sur` : là où la souris est lâchée.
  p.clic = (n, detail = 1, sur = n) => { n.envoie('pointerdown', { detail }); sur.envoie('pointerup', { detail }); const commun = [...n.monte()].find((x) => x.contains?.(sur)); return commun.envoie('click', { detail }); };
  return p;
}
