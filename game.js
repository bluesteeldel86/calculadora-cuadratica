/* ============================================================
   RUNAS DEL VACÍO — game.js
   Arcade espacial/fantasía de pantalla fija con vista superior.
   Todo se dibuja con Canvas 2D: sin librerías ni imágenes externas.
   ============================================================ */
'use strict';
(() => {

/* ---------------------------------------------------------------
   1. CONSTANTES Y UTILIDADES
   --------------------------------------------------------------- */
const W = 960, H = 640;
const TOP = 56;          // alto de la barra superior
const BOT = 528;         // inicio del panel inferior (zona de juego: TOP..BOT)
const TAU = Math.PI * 2;
const DMG_SCALE = 0.4;   // escala del daño que reciben las naves

const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const pick = a => a[Math.floor(Math.random() * a.length)];

const canvas = $('game');
const ctx = canvas.getContext('2d');

/* Ayudantes de dibujo */
function circ(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } }
function ell(c, x, y, rx, ry, fill) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } }
function line(c, x1, y1, x2, y2, col, w) { c.strokeStyle = col; c.lineWidth = w || 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
function poly(c, p, fill, stroke) {
  c.beginPath(); c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.5; c.stroke(); }
}
function mpoly(c, p, fill, stroke) { // polígono + espejo horizontal
  poly(c, p, fill, stroke);
  const m = []; for (let i = 0; i < p.length; i += 2) m.push(-p[i], p[i + 1]);
  poly(c, m, fill, stroke);
}
function glow(c, x, y, r, col, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.globalAlpha = a == null ? 1 : a; c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1;
}
function flame(c, x, y, l, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x, y + l); c.lineTo(x + 4, y); c.fill(); }

let seed = 7;
const sr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* ---------------------------------------------------------------
   2. DATOS: CLASES, RAMAS Y HABILIDADES
   --------------------------------------------------------------- */
const CLASSES = {
  sentinel: {
    id: 'sentinel', name: 'Centinela', title: 'Nave acorazada carmesí',
    blurb: 'Guerrero blindado de combate cercano. Aguanta castigo y golpea fuerte a corta distancia.',
    base: { hp: 300, mp: 80, ag: 130, speed: 285, fireDelay: .26, dmg: 11 },
    branches: {
      A: { name: 'Rama A · Vigor', stat: 'vit', w: [3, 1, 2], desc: '+35% de vida y regeneración constante. Prioriza Tajo Giratorio y Resolución.' },
      B: { name: 'Rama B · Energía', stat: 'ene', w: [1, 3, 1], desc: 'Habilidades +35% de daño y más maná. Prioriza Golpe Furioso.' }
    },
    skills: [
      { name: 'Tajo Giratorio', res: 'ag', cost: 30, cd: 1.4, desc: 'Anillo de filos que daña y borra proyectiles cercanos.' },
      { name: 'Golpe Furioso', res: 'mp', cost: 28, cd: 2.2, desc: 'Onda de choque pesada hacia delante.' },
      { name: 'Resolución', res: 'ag', cost: 45, cd: 9, desc: 'Escudo que absorbe daño y cura un poco.' }
    ]
  },
  wizard: {
    id: 'wizard', name: 'Astromante', title: 'Nave mística azul y violeta',
    blurb: 'Hechicero de largo alcance. Frágil, pero su magia en área limpia la pantalla.',
    base: { hp: 210, mp: 170, ag: 100, speed: 295, fireDelay: .21, dmg: 10 },
    branches: {
      A: { name: 'Rama A · Energía', stat: 'ene', w: [3, 3, 1], desc: 'Daño mágico +35% y más maná. Prioriza Enjambre Astral y Meteoros.' },
      B: { name: 'Rama B · Agilidad', stat: 'agi', w: [1, 1, 4], desc: 'Cadencia +35% y más velocidad. Prioriza Barrera Arcana.' }
    },
    skills: [
      { name: 'Enjambre Astral', res: 'mp', cost: 35, cd: 1.8, desc: 'Orbes arcanos que persiguen a los enemigos.' },
      { name: 'Lluvia de Meteoros', res: 'mp', cost: 60, cd: 6, desc: 'Meteoros que caen sobre los enemigos.' },
      { name: 'Barrera Arcana', res: 'ag', cost: 35, cd: 10, desc: 'Escudo mágico que absorbe daño.' }
    ]
  },
  elf: {
    id: 'elf', name: 'Sílfide', title: 'Nave élfica verde y dorada',
    blurb: 'Arquera de luz, veloz y precisa. Dispara varias flechas y apoya con auras.',
    base: { hp: 235, mp: 120, ag: 120, speed: 310, fireDelay: .18, dmg: 8.5 },
    branches: {
      A: { name: 'Rama A · Agilidad', stat: 'agi', w: [4, 1, 1], desc: 'Más flechas, más cadencia y velocidad. Prioriza Flecha Perforante.' },
      B: { name: 'Rama B · Energía', stat: 'ene', w: [1, 2, 3], desc: 'Auras potentes, regeneración y habilidades +35%. Prioriza Aura Vital.' }
    },
    skills: [
      { name: 'Flecha Perforante', res: 'ag', cost: 25, cd: 1.0, desc: 'Rayo de luz que atraviesa a todos los enemigos.' },
      { name: 'Flecha Glacial', res: 'mp', cost: 30, cd: 2.5, desc: 'Abanico de flechas que ralentiza a los enemigos.' },
      { name: 'Aura Vital', res: 'mp', cost: 40, cd: 12, desc: 'Cura y aumenta tu daño durante unos segundos.' }
    ]
  }
};
const CLASS_ORDER = ['sentinel', 'wizard', 'elf'];

/* ---------------------------------------------------------------
   3. DATOS: MAPAS, OLEADAS Y JEFES
   (ordenados estrictamente de menor a mayor nivel)
   --------------------------------------------------------------- */
// E(nombre, nivel, atqMin, atqMax, arquetipo, color, acento, tamaño, tipo, opciones)
function E(name, lvl, a, b, arch, col, acc, size, kind, o) {
  return Object.assign({ name, lvl, atk: [a, b], arch, col, acc, size, kind }, o || {});
}

const MAPS = [
  { // ---- PANTALLA 1 ----
    name: 'Llanuras de Bruma',
    mobs: [
      E('Rastrera', 2, 4, 7, 'crawler', '#7a5230', '#d9a066', 15, 'melee'),
      E('Lagartijo Alado', 4, 10, 13, 'beast', '#4c9a3c', '#c8f08a', 17, 'melee', { wings: true }),
      E('Toro Guardián', 6, 16, 20, 'brute', '#7a4a2a', '#e0c090', 20, 'melee', { horns: true, weapon: 'scythe' }),
      E('Lobo Sombrío', 9, 25, 30, 'beast', '#3a3a48', '#ff6050', 18, 'melee', { fast: true }),
      E('Toro Mayor', 12, 31, 36, 'brute', '#5a5a66', '#d8d8e0', 24, 'melee', { horns: true, weapon: 'halberd', armor: true }),
      E('Espectro Cantor', 14, 41, 46, 'wraith', '#5a2d82', '#e6a0ff', 19, 'magic', { staff: true }),
      E('Titán de Musgo', 17, 57, 62, 'brute', '#6f7a66', '#a8c890', 28, 'melee', { weapon: 'club', hpMul: 1.1 })
    ],
    boss: E('Centurión Óseo', 19, 68, 74, 'warrior', '#d8d2c0', '#4aa0ff', 46, 'melee',
      { weapon: 'sword', shield: true, helm: true, boss: true, patterns: ['aim', 'charge', 'ring', 'summon'] })
  },
  { // ---- PANTALLA 2 ----
    name: 'Bosque Cristalino',
    mobs: [
      E('Tejedora Verde', 2, 4, 7, 'crawler', '#3d7a3a', '#b8f070', 15, 'melee'),
      E('Duende Rústico', 3, 7, 10, 'brute', '#4f8f3a', '#d8c070', 16, 'melee', { weapon: 'club' }),
      E('Escorpión Férreo', 5, 13, 17, 'crawler', '#3a3a4a', '#9aa0b8', 17, 'melee', { tail: true }),
      E('Duende Mayor', 8, 19, 23, 'brute', '#3f7a35', '#c0c0c8', 21, 'melee', { weapon: 'mace', armor: true }),
      E('Escarabajo Lancero', 10, 26, 31, 'warrior', '#2a6a5a', '#8ff0d0', 20, 'melee', { weapon: 'spear', bug: true }),
      E('Cazador Silvano', 13, 36, 41, 'warrior', '#5a7a3a', '#e8d080', 19, 'ranged', { weapon: 'bow', skin: '#d6b48a' }),
      E('Bestia del Musgo', 15, 46, 51, 'brute', '#4a5a30', '#9acb5a', 26, 'melee', { weapon: 'stone' }),
      E('Reptil Dentado', 16, 51, 57, 'warrior', '#7a3a5a', '#ff9acb', 20, 'melee', { weapon: 'daggers', fast: true, bug: true })
    ],
    boss: E('Coloso de Basalto', 18, 62, 68, 'brute', '#4a4a58', '#ff8a4a', 50, 'melee',
      { weapon: 'stone', armor: true, boss: true, patterns: ['columns', 'rain', 'charge', 'summon'], fx: 'shock' })
  },
  { // ---- PANTALLA 3 ----
    name: 'Páramo Glacial',
    mobs: [
      E('Gusano Níveo', 20, 75, 80, 'crawler', '#d8dfe8', '#8ec8ff', 19, 'melee', { segs: true }),
      E('Elemental de Escarcha', 22, 80, 85, 'wraith', '#5aa8d8', '#e8faff', 19, 'magic', { ice: true, fx: 'slow' }),
      E('Bestia Acorazada', 24, 85, 90, 'beast', '#6a7a8a', '#c8e0f0', 21, 'melee', { armor: true }),
      E('Sombra Nevada', 26, 95, 100, 'warrior', '#2a3a5a', '#9fd0ff', 19, 'melee', { weapon: 'daggers', fast: true, hood: true }),
      E('Simio Níveo', 30, 105, 110, 'beast', '#e8f0f8', '#7ab0e0', 23, 'ranged', { fur: true, shot: 'snow' }),
      E('Simio Alfa', 36, 120, 125, 'beast', '#cfdcec', '#5a90d0', 27, 'ranged', { fur: true, shot: 'snow', spread: 3, hpMul: 1.1 })
    ],
    boss: E('Reina de la Ventisca', 52, 155, 165, 'wraith', '#7ac0ee', '#ffffff', 48, 'magic',
      { ice: true, crown: true, boss: true, patterns: ['ring', 'spiral', 'rain', 'summon'], fx: 'slow' })
  },
  { // ---- PANTALLA 4 ----
    name: 'Catacumbas Ígneas',
    mobs: [
      E('Legionario Óseo', 19, 68, 74, 'warrior', '#d8d2c0', '#c09040', 21, 'melee', { weapon: 'sword', shield: true }),
      E('Larva Pálida', 25, 90, 95, 'crawler', '#c8c0a0', '#e86060', 20, 'melee', { segs: true }),
      E('Cíclope Cavernario', 28, 100, 105, 'brute', '#7a5a4a', '#ffd070', 27, 'melee', { weapon: 'club', eye: true }),
      E('Espíritu Errante', 32, 110, 115, 'wraith', '#9ab8d8', '#e8f8ff', 20, 'melee', { ghost: true }),
      E('Arquero Óseo', 34, 115, 120, 'warrior', '#cfc8b0', '#ffb040', 20, 'ranged', { weapon: 'bow' }),
      E('Can Infernal', 38, 125, 130, 'beast', '#7a1c1c', '#ffb030', 20, 'melee', { fast: true, horns: true }),
      E('Araña Ígnea', 40, 130, 135, 'crawler', '#8a2a1a', '#ff9a3a', 22, 'melee', { fx: 'burn' }),
      E('Capitán Óseo', 42, 135, 140, 'warrior', '#b8b09a', '#ff5030', 26, 'melee', { weapon: 'greatsword', shield: true, helm: true, armor: true }),
      E('Liche del Trueno', 44, 140, 145, 'wraith', '#2a2a6a', '#ffee60', 22, 'magic', { staff: true, shot: 'bolt', fx: 'shock' }),
      E('Toro Venenoso', 46, 145, 150, 'brute', '#4a7a3a', '#b8ff60', 27, 'melee', { horns: true, weapon: 'scythe', fx: 'poison' }),
      E('Caballero Caído', 48, 150, 155, 'warrior', '#22222e', '#ff3060', 25, 'melee', { weapon: 'greatsword', helm: true, armor: true })
    ],
    boss: E('Señor de las Brasas', 55, 165, 175, 'demon', '#6a1410', '#ffb030', 54, 'magic',
      { boss: true, patterns: ['columns', 'spiral', 'aim', 'ring', 'summon', 'rain'], fx: 'burn', hpMul: 1.2 })
  }
];

/* ---------------------------------------------------------------
   4. ESTADO GLOBAL
   --------------------------------------------------------------- */
let state = 'select';      // select | playing | paused | victory | gameover
let G = null;              // estado de la partida
let P = null;              // nave del jugador
let cfg = { cid: null, bkey: null, name: '' };
const keys = {};

function resetGame() {
  P = makePlayer(cfg.cid, cfg.bkey, cfg.name);
  G = {
    map: 0, wave: -1, phase: 'intro', timer: 0,
    enemies: [], pB: [], eB: [], items: [], fx: [], parts: [], floats: [], msgs: [],
    spawnQ: [], spawnT: 0, spawnGap: .6,
    banner: null, shake: 0, kills: 0, score: 0, time: 0, sinceGlyph: 0,
    autofire: true, bossE: null, ambient: []
  };
}

function makePlayer(cid, bkey, name) {
  const C = CLASSES[cid], B = C.branches[bkey], b = C.base;
  const p = {
    cid, bkey, name, stat: B.stat, x: W / 2, y: BOT - 60, r: 13,
    maxHp: b.hp, maxMp: b.mp, maxAg: b.ag, speed: b.speed, fireDelay: b.fireDelay, dmg: b.dmg,
    dmgMul: 1, skillMul: 1, rateMul: 1, sk: [0, 0, 0], cd: [0, 0, 0],
    shield: 0, shieldT: 0, buffT: 0, slowT: 0, poisonT: 0, poisonDps: 0, inv: 0, fireT: 0, regenHp: 0, t: 0
  };
  if (B.stat === 'vit') { p.maxHp *= 1.35; p.regenHp = 1.6; }
  if (B.stat === 'ene') { p.skillMul = 1.35; p.maxMp *= 1.3; if (cid === 'elf') p.regenHp = 2; }
  if (B.stat === 'agi') { p.rateMul = 1.35; p.speed *= 1.1; }
  p.hp = p.maxHp; p.mp = p.maxMp; p.ag = p.maxAg;
  return p;
}

const mapMul = () => 1 + .55 * G.map;                                   // la nave "sube de nivel" con cada pantalla
const bdmg = m => P.dmg * mapMul() * P.dmgMul * (P.buffT > 0 ? 1.35 : 1) * m;
const sdmg = m => bdmg(m) * P.skillMul;

/* ---------------------------------------------------------------
   5. DIBUJO DE NAVES
   --------------------------------------------------------------- */
function drawShip(c, id, x, y, s, t) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const fl = 8 + Math.sin(t * 30) * 3;
  if (id === 'sentinel') {
    flame(c, -7, 18, fl, '#ff7a2a'); flame(c, 7, 18, fl, '#ff7a2a');
    mpoly(c, [-12, -6, -30, 6, -26, 22, -10, 16], '#8a1a2b', '#ffb347');         // hombreras
    const g = c.createLinearGradient(0, -30, 0, 24); g.addColorStop(0, '#e0485a'); g.addColorStop(1, '#6a0f1e');
    poly(c, [0, -30, 10, -8, 12, 16, 0, 24, -12, 16, -10, -8], g, '#ffb347');   // casco
    poly(c, [0, -46, 3.5, -28, -3.5, -28], '#e8eef8', '#9aa6b8');                // hoja de espada
    poly(c, [-10, -28, 10, -28, 10, -24, -10, -24], '#ffb347');                   // guarda
    poly(c, [-4, -8, 4, -8, 3, 0, -3, 0], '#ffd27a');                             // visor
  } else if (id === 'wizard') {
    flame(c, -5, 18, fl, '#7a8cff'); flame(c, 5, 18, fl, '#7a8cff');
    c.strokeStyle = 'rgba(160,140,255,.55)'; c.lineWidth = 1.5; c.setLineDash([4, 5]);
    c.beginPath(); c.arc(0, 0, 33, t * 1.4, t * 1.4 + TAU); c.stroke(); c.setLineDash([]); // anillo de runas
    mpoly(c, [-8, -10, -26, 14, -9, 12], '#3a3fb0', '#9a8cff');                   // alas
    const g = c.createLinearGradient(0, -28, 0, 24); g.addColorStop(0, '#8a6cf0'); g.addColorStop(1, '#2a2a80');
    poly(c, [0, -28, 9, -4, 7, 18, 0, 25, -7, 18, -9, -4], g, '#c8b8ff');
    line(c, 21, -34, 21, 24, '#a08040', 2.5);                                       // báculo
    glow(c, 21, -36, 14, '#c8a8ff', .9); circ(c, 21, -36, 4, '#f0e4ff');
    circ(c, 0, -6, 3, '#e8f0ff');
  } else {
    flame(c, 0, 17, fl, '#9cffc0');
    c.globalAlpha = .55;
    c.fillStyle = '#e8d070';
    for (const sx of [-1, 1]) {                                                    // alas de luz en arco
      c.beginPath(); c.moveTo(sx * 5, -6); c.bezierCurveTo(sx * 38, -34, sx * 40, 8, sx * 9, 18); c.bezierCurveTo(sx * 26, 4, sx * 24, -14, sx * 5, -6); c.fill();
    }
    c.globalAlpha = 1;
    const g = c.createLinearGradient(0, -30, 0, 22); g.addColorStop(0, '#6ee89a'); g.addColorStop(1, '#1e7a4a');
    poly(c, [0, -30, 6, -6, 5, 16, 0, 23, -5, 16, -6, -6], g, '#f0e090');
    c.strokeStyle = '#f0e090'; c.lineWidth = 2; c.beginPath(); c.arc(0, -8, 17, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); // arco
    line(c, -14, -17, 14, -17, '#fff8c0', 1);
    circ(c, 0, -2, 2.5, '#fffbe0');
  }
  c.restore();
}

/* ---------------------------------------------------------------
   6. DIBUJO DE ENEMIGOS (por arquetipo)
   --------------------------------------------------------------- */
function drawEnemy(c, e) {
  const d = e.def, s = e.size / 20, t = e.t;
  c.save(); c.translate(e.x, e.y); c.scale(s, s);
  const col = d.col, acc = d.acc;
  if (e.slowT > 0) c.globalAlpha = .85;
  switch (d.arch) {
    case 'crawler': {
      if (d.segs) {                                          // gusano / larva segmentada
        for (let i = 0; i < 5; i++) { const sw = Math.sin(t * 5 + i) * 3; circ(c, sw, -26 + i * 8.5, 12 - i * 1.1, i % 2 ? col : acc); }
        circ(c, 0, 16, 10, acc); circ(c, 0, 17, 5, '#2a0a10');
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; circ(c, Math.cos(a) * 7, 17 + Math.sin(a) * 7, 1.4, '#fff'); }
        break;
      }
      c.strokeStyle = acc; c.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) { const yy = -8 + i * 6, sw = Math.sin(t * 10 + i * 1.3) * 4; line(c, -6, yy, -20, yy + sw + 3, acc, 2.2); line(c, 6, yy, 20, yy - sw + 3, acc, 2.2); }
      ell(c, 0, -6, 11, 14, col); ell(c, 0, -6, 6, 8, acc); circ(c, 0, 12, 8, col);
      circ(c, -3, 14, 2.2, '#ff3b3b'); circ(c, 3, 14, 2.2, '#ff3b3b');
      if (d.tail) {                                          // escorpión: cola y pinzas
        c.strokeStyle = col; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -16); c.quadraticCurveTo(18, -34, 8, -44); c.stroke();
        poly(c, [8, -50, 12, -42, 4, -42], acc);
        for (const sx of [-1, 1]) { c.strokeStyle = acc; c.lineWidth = 3; c.beginPath(); c.arc(sx * 11, 20, 7, Math.PI * (sx > 0 ? 1.1 : -0.1), Math.PI * (sx > 0 ? 1.9 : 0.9)); c.stroke(); }
      }
      break;
    }
    case 'beast': {
      const sw = Math.sin(t * 9) * 4;
      for (const sx of [-1, 1]) { line(c, sx * 9, -6, sx * 15, -8 + sw * sx, col, 4); line(c, sx * 9, 6, sx * 15, 8 - sw * sx, col, 4); }
      if (d.wings) { c.globalAlpha = .8; mpoly(c, [8, -4, 34, -18 + Math.sin(t * 8) * 6, 28, 6], acc); c.globalAlpha = 1; }
      ell(c, 0, -4, 13, 17, col);
      if (d.fur) { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; poly(c, [Math.cos(a) * 14, -4 + Math.sin(a) * 18, Math.cos(a + .2) * 20, -4 + Math.sin(a + .2) * 24, Math.cos(a + .4) * 14, -4 + Math.sin(a + .4) * 18], col); } }
      if (d.armor) { ell(c, 0, -6, 11, 12, '#586878'); line(c, -10, -6, 10, -6, '#9ab', 1.5); line(c, -8, 2, 8, 2, '#9ab', 1.5); }
      circ(c, 0, 15, 9, col); ell(c, 0, 22, 5, 4, d.fur ? '#b8c8d8' : '#222');
      poly(c, [-8, 10, -12, 2, -4, 7], col); poly(c, [8, 10, 12, 2, 4, 7], col);
      if (d.horns) { poly(c, [-6, 9, -10, 0, -3, 6], acc); poly(c, [6, 9, 10, 0, 3, 6], acc); }
      circ(c, -4, 16, 2, acc); circ(c, 4, 16, 2, acc);
      break;
    }
    case 'brute': {
      const sw = Math.sin(t * 4) * 2;
      if (d.weapon === 'club' || d.weapon === 'mace') { line(c, 20, 4, 22, -24, '#6a4a2a', 5); circ(c, 22, -26, d.weapon === 'mace' ? 6 : 5, d.weapon === 'mace' ? '#8a8a9a' : '#7a5a34'); }
      if (d.weapon === 'scythe') { line(c, 21, 14, 21, -28, '#6a4a2a', 3); c.strokeStyle = '#cfd6e0'; c.lineWidth = 3; c.beginPath(); c.arc(11, -26, 11, Math.PI * 1.1, Math.PI * 2); c.stroke(); }
      if (d.weapon === 'halberd') { line(c, 21, 14, 21, -30, '#6a4a2a', 3); poly(c, [21, -38, 31, -24, 21, -22], '#cfd6e0'); }
      ell(c, 0, 0, 16, 18, col);
      if (d.weapon === 'stone') { line(c, -8, -8, 0, 2, '#222', 1.5); line(c, 0, 2, 7, -6, '#222', 1.5); line(c, -4, 10, 4, 4, '#222', 1.5); circ(c, 0, 0, 4, acc); }
      if (d.armor) { ell(c, -15, 6 + sw, 8, 6, '#6a7280'); ell(c, 15, 6 - sw, 8, 6, '#6a7280'); }
      circ(c, -17, 10 + sw, 5.5, d.skin || '#c8a47c'); circ(c, 17, 10 - sw, 5.5, d.skin || '#c8a47c');
      circ(c, 0, 14, 9, d.skin || '#c8a47c');
      if (d.eye) { circ(c, 0, 14, 5.5, '#fff'); circ(c, 0, 15, 2.6, '#c01818'); }
      else { circ(c, -3.5, 15, 1.8, '#ff4040'); circ(c, 3.5, 15, 1.8, '#ff4040'); }
      if (d.horns) { poly(c, [-6, 9, -16, 0, -9, 14], acc); poly(c, [6, 9, 16, 0, 9, 14], acc); }
      break;
    }
    case 'wraith': {
      const fl = Math.sin(t * 3) * 2;
      c.globalAlpha = d.ghost ? .75 : 1;
      if (d.ice) {                                           // elemental de hielo: cristales
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + t * .8; const cx = Math.cos(a) * 12, cy = Math.sin(a) * 12; poly(c, [cx, cy - 11, cx + 5, cy, cx, cy + 11, cx - 5, cy], i % 2 ? col : acc); }
        poly(c, [0, -16, 9, 0, 0, 16, -9, 0], '#ffffff', col);
        if (d.crown) { for (let i = -2; i <= 2; i++) poly(c, [i * 5 - 3, 20, i * 5, 30 - Math.abs(i) * 2, i * 5 + 3, 20], '#fff', '#8ac8ff'); }
        circ(c, -3, 2, 2, '#1a3a6a'); circ(c, 3, 2, 2, '#1a3a6a');
      } else {
        poly(c, [-12, 6, 12, 6, 17, -14, 9, -22 + fl, 0, -14, -9, -24 - fl, -17, -14], col);
        circ(c, 0, 9, 10, col); ell(c, 0, 11, 6.5, 6, '#07050e');
        circ(c, -2.8, 11, 1.8, acc); circ(c, 2.8, 11, 1.8, acc);
        if (d.ghost) { for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) line(c, sx * 14, -2, sx * (22 + i * 2), 6 + i * 4, acc, 1.6); }
        if (d.staff) { line(c, 17, -22, 17, 18, '#7a5a34', 2.4); glow(c, 17, 21, 12, acc, .9); circ(c, 17, 21, 3.5, '#fff'); }
      }
      break;
    }
    case 'warrior': {
      if (d.bug) { for (const sx of [-1, 1]) { ell(c, sx * 11, -2, 6, 15, col); } ell(c, 0, 0, 10, 15, col); line(c, 0, -14, 0, 14, '#0a1a14', 1.5); circ(c, 0, 14, 7, acc); circ(c, -2.5, 15, 1.6, '#000'); circ(c, 2.5, 15, 1.6, '#000'); }
      else {
        ell(c, 0, 0, 11, 14, d.hood ? col : d.col);
        if (!d.hood) for (let i = -1; i <= 1; i++) line(c, -8, i * 5, 8, i * 5, acc === '#ffffff' ? '#999' : '#2a2018', 1.2);
        if (d.armor) { ell(c, -11, 4, 6, 5, '#555e6e'); ell(c, 11, 4, 6, 5, '#555e6e'); }
        circ(c, 0, 14, 8, d.skin || (d.hood ? '#1a2238' : col));
        if (!d.skin) { circ(c, -3, 15, 2.2, '#111'); circ(c, 3, 15, 2.2, '#111'); circ(c, -3, 15, 1, acc); circ(c, 3, 15, 1, acc); }
        else { circ(c, -3, 15, 1.4, '#222'); circ(c, 3, 15, 1.4, '#222'); }
        if (d.helm) { c.fillStyle = acc; c.beginPath(); c.arc(0, 14, 9, Math.PI, TAU); c.fill(); poly(c, [-2, 5, 2, 5, 0, -2], acc); }
      }
      if (d.shield) { circ(c, -15, 4, 9.5, '#59606e'); circ(c, -15, 4, 9.5); c.strokeStyle = acc; c.lineWidth = 2; c.stroke(); circ(c, -15, 4, 3, acc); }
      const w = d.weapon;
      if (w === 'sword') { line(c, 16, 22, 16, -18, '#dfe6f0', 3.2); line(c, 11, 6, 21, 6, acc, 3); }
      if (w === 'greatsword') { line(c, 18, 24, 18, -28, '#cfd6e0', 5); line(c, 11, 4, 25, 4, acc, 3.5); }
      if (w === 'spear') { line(c, 17, 24, 17, -24, '#6a4a2a', 2.5); poly(c, [17, -34, 21, -22, 13, -22], '#d8e0e8'); }
      if (w === 'bow') { c.strokeStyle = '#8a5a2a'; c.lineWidth = 3; c.beginPath(); c.arc(16, 6, 13, -1.2, 1.2); c.stroke(); line(c, 16 + 13 * Math.cos(-1.2), 6 + 13 * Math.sin(-1.2), 16 + 13 * Math.cos(1.2), 6 + 13 * Math.sin(1.2), '#ddd', 1); }
      if (w === 'daggers') { line(c, -14, 16, -14, 2, '#dfe6f0', 2.4); line(c, 14, 16, 14, 2, '#dfe6f0', 2.4); }
      break;
    }
    case 'demon': {
      const fw = Math.sin(t * 3) * 6;
      c.globalAlpha = .95;
      mpoly(c, [10, -4, 44, -22 - fw, 52, 8, 36, 4, 28, 20, 14, 10], '#3a0a08', '#ff7a30');
      c.globalAlpha = 1;
      ell(c, 0, 0, 17, 22, col); ell(c, 0, 2, 9, 13, '#c03a1a');
      glow(c, 0, 2, 16, '#ff8030', .55);
      circ(c, 0, 20, 12, '#4a0e0a');
      poly(c, [-8, 14, -22, 4, -26, -6, -12, 8], acc); poly(c, [8, 14, 22, 4, 26, -6, 12, 8], acc);   // cuernos
      circ(c, -4.5, 22, 2.6, '#ffe060'); circ(c, 4.5, 22, 2.6, '#ffe060');
      line(c, 26, 28, 26, -24, '#3a2418', 3.5);                                                         // báculo flamígero
      poly(c, [26, -42 + fw * .4, 33, -28, 26, -20, 19, -28], '#ff9a30'); poly(c, [26, -36, 30, -28, 26, -24, 22, -28], '#fff2a0');
      break;
    }
  }
  c.globalAlpha = 1;
  if (e.hitT > 0) { c.globalAlpha = .55; circ(c, 0, 0, 20, '#ffffff'); c.globalAlpha = 1; }
  c.restore();
}

/* ---------------------------------------------------------------
   7. FONDOS TEMÁTICOS (se pre-renderizan una sola vez)
   --------------------------------------------------------------- */
function vignette(c, a) {
  const g = c.createRadialGradient(W / 2, H / 2, 160, W / 2, H / 2, 640);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}

function bgPlains(c) {                                      // Lorencia-like: llanura verde lluviosa con ruinas
  let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0e1a14'); g.addColorStop(.5, '#17331f'); g.addColorStop(1, '#0b1610');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(70,50,32,.55)'; c.lineWidth = 80; c.lineCap = 'round';        // camino de tierra
  c.beginPath(); c.moveTo(-40, 470); c.bezierCurveTo(260, 380, 300, 250, 560, 270); c.bezierCurveTo(800, 290, 780, 120, 1000, 90); c.stroke();
  c.strokeStyle = 'rgba(40,30,20,.5)'; c.lineWidth = 56; c.stroke();
  for (let i = 0; i < 900; i++) {                                                       // matas de hierba
    const x = sr() * W, y = sr() * H, h = 4 + sr() * 9;
    c.strokeStyle = sr() > .5 ? '#2c6a38' : '#1f4a2a'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x - 2, y - h); c.moveTo(x, y); c.lineTo(x + 2, y - h * .8); c.stroke();
  }
  for (let i = 0; i < 7; i++) { ell(c, sr() * W, 120 + sr() * 380, 28 + sr() * 30, 8 + sr() * 8, 'rgba(120,160,190,.18)'); }   // charcos
  const ruins = [[120, 190], [300, 120], [700, 150], [860, 300], [520, 90], [80, 400]];
  for (const [x, y] of ruins) {                                                         // columnas rotas
    c.fillStyle = 'rgba(0,0,0,.35)'; ell(c, x + 8, y + 40, 22, 8, 'rgba(0,0,0,.35)');
    const h = 40 + sr() * 40; c.fillStyle = '#6c7478'; c.fillRect(x - 12, y - h, 24, h + 36);
    poly(c, [x - 12, y - h, x - 4, y - h - 8, x + 3, y - h + 2, x + 12, y - h - 5, x + 12, y - h], '#6c7478');
    c.fillStyle = '#4d5559'; c.fillRect(x + 4, y - h, 8, h + 36);
    c.fillStyle = 'rgba(60,120,60,.5)'; c.fillRect(x - 12, y + 20, 24, 16);
  }
  c.strokeStyle = '#6c7478'; c.lineWidth = 14; c.beginPath(); c.arc(410, 210, 46, Math.PI, 0); c.stroke();   // arco derruido
  g = c.createLinearGradient(0, 0, 0, 220); g.addColorStop(0, 'rgba(120,150,150,.28)'); g.addColorStop(1, 'rgba(120,150,150,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, 220);
  vignette(c, .6);
}

function bgForest(c) {                                       // Noria-like: bosque élfico luminoso + cristales
  let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#07211e'); g.addColorStop(.5, '#0f4a3a'); g.addColorStop(1, '#082a22');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.globalAlpha = .12; c.fillStyle = '#f0ffc0';                                          // rayos de sol
  for (let i = 0; i < 5; i++) { const x = 100 + i * 190; poly(c, [x, 0, x + 60, 0, x + 200, H, x + 80, H]); }
  c.globalAlpha = 1;
  for (let i = 0; i < 40; i++) {                                                         // flores y musgo
    const x = sr() * W, y = 60 + sr() * 480; circ(c, x, y, 2 + sr() * 2, pick(['#f0c8ff', '#ffe890', '#a8ffd8']));
  }
  c.strokeStyle = 'rgba(70,214,180,.35)'; c.lineWidth = 2;                               // círculo rúnico central
  for (const r of [150, 120, 70]) { c.beginPath(); c.arc(W / 2, 280, r, 0, TAU); c.stroke(); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; line(c, W / 2 + Math.cos(a) * 120, 280 + Math.sin(a) * 120, W / 2 + Math.cos(a) * 150, 280 + Math.sin(a) * 150, 'rgba(70,214,180,.5)', 2); }
  for (const sx of [0, 1]) {                                                             // árboles laterales
    for (let i = 0; i < 4; i++) {
      const x = sx ? W - 30 - i * 14 : 30 + i * 14, y = 50 + i * 130 + sr() * 40;
      c.fillStyle = '#2a1c12'; c.fillRect(x - 12, y, 24, 160);
      for (let k = 0; k < 5; k++) circ(c, x + (sr() - .5) * 90 + (sx ? -30 : 30), y + sr() * 60, 40 + sr() * 30, `rgba(${20 + sr() * 30 | 0},${100 + sr() * 70 | 0},${60 + sr() * 40 | 0},.75)`);
    }
  }
  const cr = [[170, 160], [790, 180], [250, 420], [720, 430], [480, 90], [500, 460]];
  for (const [x, y] of cr) {                                                             // cristales
    glow(c, x, y, 54, 'rgba(120,255,230,.55)');
    poly(c, [x, y - 34, x + 12, y - 8, x + 8, y + 16, x - 8, y + 16, x - 12, y - 8], '#6af0d8', '#d8fff8');
    poly(c, [x, y - 34, x + 12, y - 8, x, y + 4], 'rgba(255,255,255,.35)');
  }
  vignette(c, .5);
}

function bgSnow(c) {                                         // Devias-like: páramo nevado y fortalezas de hielo
  let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#b9d3ea'); g.addColorStop(.45, '#7fa4c8'); g.addColorStop(1, '#3f5f82');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#e4eef8'; poly(c, [0, 200, 120, 90, 230, 190, 360, 70, 520, 200, 650, 100, 800, 210, 960, 120, 960, 260, 0, 260]);
  c.fillStyle = '#9fbddb'; poly(c, [0, 260, 150, 170, 300, 260, 470, 160, 620, 260, 760, 180, 960, 260, 960, 320, 0, 320]);
  for (const [x, y, w, h] of [[110, 150, 120, 200], [740, 130, 140, 230]]) {             // fortalezas de hielo
    c.fillStyle = '#7ea8cc'; c.fillRect(x, y, w, h);
    for (let i = 0; i < 5; i++) c.fillRect(x + i * (w / 4) - 2, y - 14, w / 6, 16);
    c.fillStyle = '#4f7aa0'; c.fillRect(x + w * .3, y + 50, w * .4, h - 50);
    c.fillStyle = 'rgba(20,40,70,.8)'; for (let i = 0; i < 3; i++) c.fillRect(x + 12 + i * (w / 3.2), y + 20, 10, 24);
    poly(c, [x + w / 2 - 10, y + h, x + w / 2 + 10, y + h, x + w / 2 + 10, y + h - 46, x + w / 2, y + h - 58, x + w / 2 - 10, y + h - 46], 'rgba(10,25,50,.85)');
  }
  for (let i = 0; i < 14; i++) ell(c, sr() * W, 280 + sr() * 260, 60 + sr() * 90, 10 + sr() * 14, 'rgba(240,248,255,.55)');   // ventisqueros
  for (let i = 0; i < 18; i++) { const x = sr() * W, y = 330 + sr() * 200, h = 14 + sr() * 34; poly(c, [x - 6, y, x, y - h, x + 6, y], 'rgba(200,235,255,.8)', 'rgba(255,255,255,.7)'); }
  for (let i = 0; i < 6; i++) { const x = 40 + sr() * 880, y = 300 + sr() * 200; line(c, x, y, x, y - 40, '#4a4040', 3); line(c, x, y - 26, x + 12, y - 38, '#4a4040', 2); line(c, x, y - 18, x - 12, y - 30, '#4a4040', 2); }
  vignette(c, .45);
}

function bgDungeon(c) {                                      // Dungeon-like: mazmorra subterránea con antorchas
  c.fillStyle = '#120d10'; c.fillRect(0, 0, W, H);
  for (let y = 0, row = 0; y < H; y += 32, row++) {
    for (let x = (row % 2) * 32 - 64; x < W; x += 64) {
      const v = 18 + sr() * 16 | 0;
      c.fillStyle = `rgb(${v + 10},${v + 4},${v + 6})`; c.fillRect(x + 1, y + 1, 62, 30);
    }
  }
  c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 2;
  for (let i = 0; i < 16; i++) { let x = sr() * W, y = sr() * H; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (sr() - .5) * 40; y += sr() * 26; c.lineTo(x, y); } c.stroke(); }
  for (let i = 0; i < 6; i++) ell(c, sr() * W, 90 + sr() * 400, 18 + sr() * 24, 8 + sr() * 10, 'rgba(90,10,14,.35)');           // manchas
  for (const [x, y] of [[300, 220], [640, 380], [470, 120], [800, 200]]) {                                                     // trampas de pinchos
    c.fillStyle = '#26202a'; c.fillRect(x - 36, y - 24, 72, 48);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) poly(c, [x - 30 + i * 18, y - 14 + j * 16 + 8, x - 24 + i * 18, y - 14 + j * 16 - 4, x - 18 + i * 18, y - 14 + j * 16 + 8], '#8a8a98');
  }
  for (const sx of [0, 1]) {                                                                                                    // muros laterales + arcos
    const x0 = sx ? W - 90 : 0; c.fillStyle = '#0a0709'; c.fillRect(x0, 0, 90, H);
    for (let y = 40; y < H; y += 140) { c.strokeStyle = '#3a3038'; c.lineWidth = 8; c.beginPath(); c.arc(x0 + 45, y + 60, 34, Math.PI, 0); c.stroke(); line(c, x0 + 11, y + 60, x0 + 11, y + 110, '#3a3038', 8); line(c, x0 + 79, y + 60, x0 + 79, y + 110, '#3a3038', 8); }
    for (let k = 0; k < 3; k++) { const cx = x0 + 20 + k * 25; for (let y = 0; y < 90 + k * 60; y += 8) circ(c, cx + (y % 16 ? 2 : -2), y, 3, null), c.strokeStyle = '#4a4650', c.lineWidth = 2, c.stroke(); }  // cadenas
  }
  vignette(c, .8);
}

const BG_FUNCS = [bgPlains, bgForest, bgSnow, bgDungeon];
const bgCache = [];
function getBg(i) {
  if (!bgCache[i]) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    seed = 11 + i * 37; BG_FUNCS[i](cv.getContext('2d')); bgCache[i] = cv;
  }
  return bgCache[i];
}
const TORCHES = [[100, 120], [W - 100, 120], [100, 340], [W - 100, 340], [100, 520], [W - 100, 520]];

/* Ambiente animado por mapa: lluvia, motas, nieve, brasas */
function initAmbient(m) {
  G.ambient = [];
  const n = [140, 60, 120, 70][m];
  for (let i = 0; i < n; i++) G.ambient.push({ x: rnd(0, W), y: rnd(0, H), s: rnd(.5, 1.4), a: rnd(0, TAU) });
}
function updateAmbient(dt, m) {
  for (const a of G.ambient) {
    a.a += dt;
    if (m === 0) { a.y += 620 * a.s * dt; a.x -= 90 * a.s * dt; if (a.y > H) { a.y = -10; a.x = rnd(0, W + 100); } }
    else if (m === 1) { a.y -= 14 * a.s * dt; a.x += Math.sin(a.a) * 14 * dt; if (a.y < -5) { a.y = H + 5; a.x = rnd(0, W); } }
    else if (m === 2) { a.y += 50 * a.s * dt; a.x += Math.sin(a.a * .8) * 24 * dt; if (a.y > H) { a.y = -5; a.x = rnd(0, W); } }
    else { a.y -= 40 * a.s * dt; a.x += Math.sin(a.a * 2) * 12 * dt; if (a.y < -5) { a.y = H + 5; a.x = rnd(60, W - 60); } }
  }
}
function drawBackground(m, t) {
  ctx.drawImage(getBg(m), 0, 0);
  if (m === 3) for (const [x, y] of TORCHES) {
    const f = .75 + Math.sin(t * 9 + x) * .12 + Math.sin(t * 14 + y) * .08;
    glow(ctx, x, y, 130 * f, 'rgba(255,150,50,.5)');
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x - 3, y, 6, 22);
    poly(ctx, [x, y - 20 * f, x + 8, y, x, y + 4, x - 8, y], '#ff9a30'); poly(ctx, [x, y - 11 * f, x + 4, y, x - 4, y], '#fff0a0');
  }
  if (m === 1) for (const [x, y] of [[170, 160], [790, 180], [250, 420], [720, 430], [480, 90], [500, 460]]) glow(ctx, x, y, 70 + Math.sin(t * 2 + x) * 12, 'rgba(120,255,230,.35)');
  for (const a of G.ambient) {
    if (m === 0) { ctx.strokeStyle = 'rgba(190,215,235,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(a.x + 5, a.y - 16 * a.s); ctx.stroke(); }
    else if (m === 1) { glow(ctx, a.x, a.y, 8, 'rgba(230,255,150,.9)', .6 + Math.sin(a.a * 3) * .3); }
    else if (m === 2) { circ(ctx, a.x, a.y, 1.5 + a.s, 'rgba(255,255,255,.85)'); }
    else { circ(ctx, a.x, a.y, 1.2 * a.s, `rgba(255,${120 + (a.s * 60 | 0)},40,.8)`); }
  }
}

/* ---------------------------------------------------------------
   8. EFECTOS, PARTÍCULAS Y MENSAJES
   --------------------------------------------------------------- */
function burst(x, y, col, n, spd) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), s = rnd(.3, 1) * spd;
    G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(.25, .6), max: .6, col, size: rnd(1.5, 3.5) });
  }
}
function floatTxt(x, y, txt, col) { G.floats.push({ x, y, txt, col, t: 0 }); }
function msg(txt, col) { G.msgs.push({ txt, col: col || '#eadfc4', t: 3.2 }); if (G.msgs.length > 4) G.msgs.shift(); }
function banner(txt, sub, dur) { G.banner = { txt, sub, t: 0, dur }; }

/* ---------------------------------------------------------------
   9. ENEMIGOS: CREACIÓN, IA Y DISPAROS
   --------------------------------------------------------------- */
function enemyHp(d) { return (6 + d.lvl * 2.4 + d.lvl * d.lvl * .08) * (d.boss ? 11 : 1) * (d.hpMul || 1); }
const dmgRoll = (d, k) => rint(d.atk[0], d.atk[1]) * DMG_SCALE * (k || 1);

function spawnEnemy(d, x, y) {
  const boss = !!d.boss, hp = enemyHp(d);
  const e = {
    def: d, x: x == null ? rnd(50, W - 50) : x, y: y == null ? -30 : y, hp, maxHp: hp, size: d.size, r: d.size * (boss ? .8 : .85),
    t: rnd(0, 6), ph: rnd(0, 6), speed: (d.speed || 70) * (d.fast ? 1.6 : 1), state: 'enter', anchorY: rnd(90, 230), baseX: 0,
    hitT: 0, slowT: 0, contactT: 0, boss, shootT: rnd(.8, 2.2), chargeT: rnd(2, 5), dashT: 0, tx: 0, ty: 0,
    atkT: 1.6, patIdx: 0, spiralT: 0, spiralE: 0, spiralA: 0, cs: 0
  };
  if (boss) { e.x = W / 2; e.y = -90; e.anchorY = 130; G.bossE = e; }
  e.baseX = e.x;
  G.enemies.push(e);
  return e;
}

function enemyShoot(e) {
  const d = e.def, shotN = d.spread || 1, a0 = Math.atan2(P.y - e.y, P.x - e.x);
  const spd = d.kind === 'magic' ? 215 : 300;
  const shape = d.shot || (d.kind === 'magic' ? 'orb' : 'arrow');
  for (let i = 0; i < shotN; i++) {
    const a = a0 + (i - (shotN - 1) / 2) * .22;
    G.eB.push({ x: e.x, y: e.y + e.size * .5, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: shape === 'arrow' ? 5 : 8, dmg: dmgRoll(d), col: d.acc, fx: d.fx, life: 6, shape });
  }
  e.shootT = rnd(1.4, 2.6) / (d.fast ? 1.5 : 1);
}

function updateEnemy(e, dt) {
  e.t += dt; e.hitT -= dt; e.slowT -= dt; e.contactT -= dt;
  const k = e.slowT > 0 ? .5 : 1, sp = e.speed * k, d = e.def;
  if (e.boss) return updateBoss(e, dt, k);
  switch (e.state) {
    case 'enter':
      e.y += sp * 1.7 * dt; if (e.y >= e.anchorY) { e.state = 'hover'; e.baseX = e.x; }
      break;
    case 'hover': {
      e.baseX += Math.sign(P.x - e.baseX) * Math.min(Math.abs(P.x - e.baseX), sp * .35 * dt);
      e.x = clamp(e.baseX + Math.sin(e.t * 1.4 + e.ph) * 45, 30, W - 30);
      e.y = e.anchorY + Math.sin(e.t * .9 + e.ph) * 18;
      if (d.kind === 'melee') {
        e.chargeT -= dt * k;
        if (e.chargeT <= 0) { e.state = 'charge'; e.dashT = 0; e.tx = P.x; e.ty = clamp(P.y, e.y + 80, BOT - 20); }
      } else { e.shootT -= dt * k; if (e.shootT <= 0) enemyShoot(e); }
      break;
    }
    case 'charge': {
      e.dashT += dt;
      const dx = e.tx - e.x, dy = e.ty - e.y, dist = Math.hypot(dx, dy) || 1, v = sp * 3.4 * dt;
      e.x += dx / dist * Math.min(v, dist); e.y += dy / dist * Math.min(v, dist);
      if (dist < 14 || e.dashT > 1.4) e.state = 'return';
      break;
    }
    case 'return':
      e.y -= sp * 2 * dt;
      if (e.y <= e.anchorY) { e.state = 'hover'; e.chargeT = rnd(2.5, 5); e.baseX = e.x - Math.sin(e.t * 1.4 + e.ph) * 45; }
      break;
  }
}

/* ----- Jefes ----- */
function bossBullet(e, ang, spd, o) {
  const d = e.def; o = o || {};
  G.eB.push({ x: e.x, y: e.y + e.size * .4, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: o.r || 7, dmg: dmgRoll(d, .8), col: d.acc, fx: d.fx, life: 7, shape: 'orb' });
}
function bossPattern(e, pat, ph2) {
  const d = e.def;
  e.atkT = ph2 ? 1.4 : 2.1;
  const aimA = Math.atan2(P.y - e.y, P.x - e.x);
  switch (pat) {
    case 'aim': { const n = ph2 ? 7 : 5; for (let i = 0; i < n; i++) bossBullet(e, aimA + (i - (n - 1) / 2) * .16, 270); break; }
    case 'ring': { const n = ph2 ? 26 : 18, off = rnd(0, TAU); for (let i = 0; i < n; i++) bossBullet(e, off + i / n * TAU, 190); break; }
    case 'rain': {
      const n = ph2 ? 15 : 10;
      for (let i = 0; i < n; i++) G.eB.push({ x: rnd(40, W - 40), y: TOP + 4, vx: 0, vy: rnd(230, 330), r: 8, dmg: dmgRoll(d, .7), col: d.acc, fx: d.fx, life: 5, shape: d.patterns.includes('columns') && d.arch === 'brute' ? 'rock' : 'orb' });
      break;
    }
    case 'summon': {
      if (G.enemies.length < 9) { const n = rint(2, 3); for (let i = 0; i < n; i++) { const m = MAPS[G.map].mobs[rint(0, Math.min(2, MAPS[G.map].mobs.length - 1))]; spawnEnemy(m, e.x + (i - 1) * 60, e.y + 30).anchorY = rnd(180, 260); } }
      e.atkT = 2.6; break;
    }
    case 'columns': {
      const n = ph2 ? 6 : 4;
      G.fx.push({ type: 'col', x: P.x, w: 56, t: 0, warn: 1, dur: .6, dmg: dmgRoll(d, .9), hit: false, col: d.acc });
      for (let i = 1; i < n; i++) G.fx.push({ type: 'col', x: rnd(60, W - 60), w: 56, t: 0, warn: 1, dur: .6, dmg: dmgRoll(d, .9), hit: false, col: d.acc });
      e.atkT = ph2 ? 2.0 : 2.6; break;
    }
    case 'spiral': e.spiralT = 2.2; e.atkT = 3.4; break;
    case 'charge': e.state = 'charge'; e.cs = 0; e.dashT = 0; e.tx = P.x; break;
  }
}
function updateBoss(e, dt, k) {
  const d = e.def, ph2 = e.hp < e.maxHp * .5;
  if (e.state === 'enter') { e.y += 90 * dt; if (e.y >= e.anchorY) e.state = 'hover'; return; }
  if (e.state === 'hover') {
    e.x = W / 2 + Math.sin(e.t * (ph2 ? .9 : .6)) * (W / 2 - 130); e.y = e.anchorY + Math.sin(e.t * 1.3) * 12;
    e.atkT -= dt * k;
    if (e.atkT <= 0) bossPattern(e, d.patterns[e.patIdx++ % d.patterns.length], ph2);
    if (e.spiralT > 0) {
      e.spiralT -= dt; e.spiralE -= dt;
      if (e.spiralE <= 0) { e.spiralE = .07; e.spiralA += .5; bossBullet(e, e.spiralA, 230, { r: 6 }); bossBullet(e, e.spiralA + Math.PI, 230, { r: 6 }); }
    }
  } else if (e.state === 'charge') {               // 0 preparación · 1 embestida · 2 regreso
    e.dashT += dt;
    if (e.cs === 0) { e.x += Math.sin(e.dashT * 50) * 1.5; if (e.dashT > .7) { e.cs = 1; e.tx = P.x; } }
    else if (e.cs === 1) {
      e.x += Math.sign(e.tx - e.x) * Math.min(Math.abs(e.tx - e.x), 400 * dt); e.y += 560 * dt;
      if (e.y > BOT - 50) e.cs = 2;
    } else { e.y -= 300 * dt; if (e.y <= e.anchorY) { e.y = e.anchorY; e.state = 'hover'; e.atkT = 1.2; } }
  }
}

/* ---------------------------------------------------------------
   10. OLEADAS Y PROGRESIÓN DE PANTALLAS
   --------------------------------------------------------------- */
const waveCount = w => 4 + (w >= 4 ? 1 : 0) + (w >= 8 ? 1 : 0);

function startMap(i) {
  G.map = i; G.wave = -1; G.phase = 'intro'; G.timer = 2.8; G.bossE = null;
  G.enemies.length = 0; G.eB.length = 0; G.items.length = 0; G.fx.length = 0; G.spawnQ.length = 0; G.pB.length = 0;
  if (i > 0) {                                                   // al avanzar: más vida máxima y curación parcial
    P.maxHp += 70; P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .5);
    P.mp = Math.min(P.maxMp, P.mp + P.maxMp * .5); P.ag = Math.min(P.maxAg, P.ag + P.maxAg * .5);
  }
  banner('Pantalla ' + (i + 1), MAPS[i].name, 2.8);
  initAmbient(i);
}
function nextWave() {
  const M = MAPS[G.map]; G.wave++;
  if (G.wave < M.mobs.length) {
    const def = M.mobs[G.wave], n = waveCount(G.wave);
    for (let i = 0; i < n; i++) G.spawnQ.push(def);
    G.spawnT = .3; G.spawnGap = Math.max(.35, .7 - G.wave * .03); G.phase = 'wave';
    banner('Oleada ' + (G.wave + 1) + ' de ' + M.mobs.length, def.name + ' · Nv.' + def.lvl, 1.6);
  } else {
    G.spawnQ.push(M.boss); G.spawnT = 2.4; G.spawnGap = 1; G.phase = 'boss';
    banner('¡JEFE!', M.boss.name + ' · Nv.' + M.boss.lvl, 2.4);
  }
}
function updateWaves(dt) {
  if (G.phase === 'intro') { G.timer -= dt; if (G.timer <= 0) nextWave(); return; }
  if (G.phase === 'gap') { G.timer -= dt; if (G.timer <= 0) nextWave(); return; }
  if (G.phase === 'clear') {
    G.timer -= dt;
    if (G.timer <= 0) { if (G.map < MAPS.length - 1) startMap(G.map + 1); else doVictory(); }
    return;
  }
  if (G.spawnQ.length) { G.spawnT -= dt; if (G.spawnT <= 0) { spawnEnemy(G.spawnQ.shift()); G.spawnT = G.spawnGap; } }
  if (!G.spawnQ.length && !G.enemies.length) {
    if (G.phase === 'wave') { G.phase = 'gap'; G.timer = 1.2; }
    else if (G.phase === 'boss') { G.phase = 'clear'; G.timer = 3; banner('Pantalla superada', MAPS[G.map].name, 3); }
  }
}

/* ---------------------------------------------------------------
   11. OBJETOS (pociones, tarritos y scrolls)
   --------------------------------------------------------------- */
function drop(x, y, boss) {
  const list = [];
  if (boss) list.push('glyph', 'glyph', 'hp', 'hp', 'mp', 'mp', 'ag', 'ag');
  else {
    G.sinceGlyph++;
    if (Math.random() < .07 + .012 * G.sinceGlyph) list.push('glyph');
    if (Math.random() < .13) list.push('hp');
    if (Math.random() < (P.stat === 'ene' ? .17 : .08)) list.push('mp');
    if (Math.random() < (P.stat === 'ene' ? .08 : .17)) list.push('ag');
  }
  list.forEach(type => {
    if (type === 'glyph') G.sinceGlyph = 0;
    G.items.push({ type, x: x + rnd(-24, 24), y, vy: 60, a: rnd(0, TAU), life: 14 });
  });
}
function collect(it) {
  const C = CLASSES[P.cid];
  switch (it.type) {
    case 'hp': P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .35); floatTxt(P.x, P.y - 24, '+Vida', '#ff7a7a'); break;
    case 'mp':
      P.mp = Math.min(P.maxMp, P.mp + 45);
      if (P.stat === 'ene') { P.skillMul += .04; P.dmgMul += .02; P.maxMp += 6; msg('Tarrito de maná: daño de energía mejorado', '#7ab8ff'); }
      else P.maxMp += 2;
      floatTxt(P.x, P.y - 24, '+Maná', '#7ab8ff'); break;
    case 'ag':
      P.ag = Math.min(P.maxAg, P.ag + 45);
      if (P.stat !== 'ene') { P.rateMul = Math.min(1.9, P.rateMul + .025); P.skillMul += .03; P.maxAg += 4; msg('Tarrito de aguante: cadencia y habilidades mejoradas', '#d8a0ff'); }
      else P.maxAg += 2;
      floatTxt(P.x, P.y - 24, '+AG', '#d8a0ff'); break;
    case 'glyph': {
      const w = C.branches[P.bkey].w.map((v, i) => P.sk[i] >= 3 ? 0 : v), tot = w[0] + w[1] + w[2];
      if (!tot) { P.mp = P.maxMp; P.ag = P.maxAg; msg('Scrolls al máximo: recursos restaurados', '#ffd060'); break; }
      let r = Math.random() * tot, idx = 0; while (r > w[idx]) { r -= w[idx]; idx++; }
      P.sk[idx]++;
      msg('Scroll: ' + C.skills[idx].name + (P.sk[idx] === 1 ? ' desbloqueada (tecla ' + (idx + 1) + ')' : ' Nv.' + P.sk[idx]), '#ffd060');
      burst(P.x, P.y, '#ffd060', 14, 120); break;
    }
  }
}
function drawItem(it, t) {
  const c = ctx; c.save(); c.translate(it.x, it.y + Math.sin(t * 4 + it.a) * 2);
  const cols = { hp: ['#ff4a4a', '#ffb0b0'], mp: ['#3a8aff', '#b0d4ff'], ag: ['#a050e8', '#ffe070'], glyph: ['#e8c050', '#fff4c0'] }[it.type];
  glow(c, 0, 0, 22, cols[0], .55);
  if (it.type === 'glyph') {
    c.fillStyle = '#f0e0b0'; c.fillRect(-9, -6, 18, 12);
    circ(c, -9, 0, 3.4, '#b88a3a'); circ(c, 9, 0, 3.4, '#b88a3a');
    c.strokeStyle = '#8a5a20'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-4, -2); c.lineTo(0, 3); c.lineTo(4, -2); c.stroke();
  } else {
    circ(c, 0, 3, 8, cols[0]); c.fillStyle = '#c8d4e0'; c.fillRect(-3, -9, 6, 6);
    c.fillStyle = it.type === 'ag' ? '#ffe070' : '#8a6a3a'; c.fillRect(-4, -11, 8, 3);
    circ(c, -2.5, 1, 2.4, cols[1]);
  }
  c.restore();
}

/* ---------------------------------------------------------------
   12. JUGADOR: DISPARO, HABILIDADES Y DAÑO
   --------------------------------------------------------------- */
function shoot() {
  const p = P, id = p.cid;
  if (id === 'sentinel') {                                   // abanico de tajos de corto alcance
    for (const a of [-.28, 0, .28]) G.pB.push({ type: 'slash', x: p.x, y: p.y - 18, vx: Math.sin(a) * 640, vy: -Math.cos(a) * 640, r: 13, dmg: bdmg(1.05), life: .4, pierce: 2, hit: new Set(), ang: a });
  } else if (id === 'wizard') {
    G.pB.push({ type: 'orb', x: p.x, y: p.y - 20, vx: 0, vy: -720, r: 8, dmg: bdmg(1.35), life: 1.4, pierce: 1, hit: new Set() });
  } else {
    const n = p.stat === 'agi' ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 12;
      G.pB.push({ type: 'arrow', x: p.x + off, y: p.y - 22, vx: off * 3, vy: -760, r: 6, dmg: bdmg(.95), life: 1.2, pierce: p.stat === 'agi' ? 2 : 1, hit: new Set() });
    }
  }
}

function nearestEnemy(x, y) {
  let best = null, bd = 1e9;
  for (const e of G.enemies) { const d = (e.x - x) ** 2 + (e.y - y) ** 2; if (d < bd) { bd = d; best = e; } }
  return best;
}

function castSkill(i) {
  if (state !== 'playing' || G.phase === 'intro') return;
  const p = P, S = CLASSES[p.cid].skills[i], lvl = p.sk[i];
  if (!lvl) { msg('Aún no tienes el scroll de ' + S.name, '#aaa'); return; }
  if (p.cd[i] > 0) return;
  if (p[S.res] < S.cost) { msg((S.res === 'mp' ? 'Maná' : 'AG') + ' insuficiente', '#ff9a9a'); return; }
  p[S.res] -= S.cost; p.cd[i] = S.cd;
  const key = p.cid + i;
  switch (key) {
    case 'sentinel0': {                                      // Tajo Giratorio
      const R = 105 + 22 * lvl;
      for (const e of G.enemies.slice()) if (Math.hypot(e.x - p.x, e.y - p.y) < R + e.r) damageEnemy(e, sdmg(2.4), true);
      G.eB = G.eB.filter(b => Math.hypot(b.x - p.x, b.y - p.y) > R);
      G.fx.push({ type: 'spin', t: 0, dur: .4, R, col: '#ffb347' }); G.shake = .12; break;
    }
    case 'sentinel1':                                        // Golpe Furioso
      G.pB.push({ type: 'wave', x: p.x, y: p.y - 24, vx: 0, vy: -520, r: 50 + 10 * lvl, dmg: sdmg(3.4), life: 1, pierce: 99, hit: new Set(), col: '#ff7a3a' });
      G.shake = .15; break;
    case 'sentinel2':                                        // Resolución
      p.shield += 70 + 45 * lvl; p.shieldT = 10; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * .05 * lvl);
      G.fx.push({ type: 'ring', x: p.x, y: p.y, t: 0, dur: .6, R: 80, col: '#ffd27a', follow: true }); break;
    case 'wizard0': {                                        // Enjambre Astral
      const n = 8 + 2 * lvl;
      for (let k = 0; k < n; k++) { const a = k / n * TAU; G.pB.push({ type: 'orb', x: p.x, y: p.y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, r: 7, dmg: sdmg(1.1), life: 3, pierce: 1, hit: new Set(), homing: true, col: '#c89bff' }); }
      break;
    }
    case 'wizard1': {                                        // Lluvia de Meteoros
      const n = 5 + lvl;
      for (let k = 0; k < n; k++) {
        const tgt = G.enemies.length ? pick(G.enemies) : null;
        G.fx.push({ type: 'meteor', x: tgt ? tgt.x + rnd(-20, 20) : rnd(80, W - 80), y: tgt ? tgt.y : rnd(TOP + 60, BOT - 200), delay: k * .22, t: 0, dur: .6, dmg: sdmg(3), R: 80 });
      }
      break;
    }
    case 'wizard2':                                          // Barrera Arcana
      p.shield += 60 + 40 * lvl; p.shieldT = 9; p.mp = Math.min(p.maxMp, p.mp + 25);
      G.fx.push({ type: 'ring', x: p.x, y: p.y, t: 0, dur: .6, R: 80, col: '#9a8cff', follow: true }); break;
    case 'elf0':                                             // Flecha Perforante
      G.pB.push({ type: 'beam', x: p.x, y: p.y - 22, vx: 0, vy: -1150, r: 9 + 4 * lvl, dmg: sdmg(4.2), life: .9, pierce: 99, hit: new Set() }); break;
    case 'elf1': {                                           // Flecha Glacial
      const n = 3 + lvl;
      for (let k = 0; k < n; k++) { const a = (k - (n - 1) / 2) * .14; G.pB.push({ type: 'ice', x: p.x, y: p.y - 20, vx: Math.sin(a) * 640, vy: -Math.cos(a) * 640, r: 8, dmg: sdmg(1.6), life: 1.3, pierce: 2, hit: new Set(), slow: true, ang: a }); }
      break;
    }
    case 'elf2':                                             // Aura Vital
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (.2 + .08 * lvl)); p.buffT = 8 + 2 * lvl;
      G.fx.push({ type: 'ring', x: p.x, y: p.y, t: 0, dur: .8, R: 100, col: '#8affb0', follow: true }); break;
  }
}

function damageEnemy(e, dmg, num) {
  if (e.hp <= 0) return;
  dmg = Math.max(1, Math.round(dmg)); e.hp -= dmg; e.hitT = .08;
  if (num || Math.random() < .25) floatTxt(e.x + rnd(-8, 8), e.y - e.size, dmg, num ? '#ffe9a0' : '#ffffff');
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  const i = G.enemies.indexOf(e); if (i >= 0) G.enemies.splice(i, 1);
  G.kills++; G.score += Math.round(e.def.lvl * 10 * (e.boss ? 10 : 1));
  burst(e.x, e.y, e.def.acc, e.boss ? 60 : 14, e.boss ? 320 : 160);
  burst(e.x, e.y, e.def.col, e.boss ? 40 : 8, 120);
  if (e.boss) {
    G.shake = .7; G.eB.length = 0;
    for (const m of G.enemies.slice()) { burst(m.x, m.y, m.def.acc, 10, 140); G.enemies.splice(G.enemies.indexOf(m), 1); }
    for (const f of G.fx) if (f.type === 'col') f.dead = true;
    msg('¡' + e.def.name + ' ha sido derrotado!', '#ffd060');
  }
  drop(e.x, e.y, e.boss);
}

function hurt(dmg, fx) {
  if (P.inv > 0 || state !== 'playing') return;
  dmg = Math.max(1, Math.round(dmg));
  if (P.shield > 0) { const a = Math.min(P.shield, dmg); P.shield -= a; dmg -= a; floatTxt(P.x + 14, P.y - 18, '-' + a, '#8ad8ff'); }
  if (dmg > 0) { P.hp -= dmg; floatTxt(P.x, P.y - 22, '-' + dmg, '#ff5a5a'); G.shake = Math.max(G.shake, .1); }
  P.inv = .45;
  if (fx === 'slow' || fx === 'shock') P.slowT = 2.2;
  if (fx === 'poison' || fx === 'burn') { P.poisonT = 4; P.poisonDps = 2 + G.map * 3; }
  burst(P.x, P.y, '#ff7a5a', 8, 120);
  if (P.hp <= 0) doGameOver();
}

/* ---------------------------------------------------------------
   13. ACTUALIZACIÓN PRINCIPAL
   --------------------------------------------------------------- */
function updatePlayer(dt) {
  const p = P; p.t += dt;
  let dx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  let dy = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
  if (dx && dy) { dx *= .7071; dy *= .7071; }
  const sp = p.speed * (p.slowT > 0 ? .55 : 1);
  p.x = clamp(p.x + dx * sp * dt, 26, W - 26); p.y = clamp(p.y + dy * sp * dt, TOP + 50, BOT - 20);
  p.inv -= dt; p.slowT -= dt; p.buffT -= dt;
  if (p.shieldT > 0) { p.shieldT -= dt; if (p.shieldT <= 0) p.shield = 0; }
  for (let i = 0; i < 3; i++) p.cd[i] = Math.max(0, p.cd[i] - dt);
  p.mp = Math.min(p.maxMp, p.mp + (5 + (p.stat === 'ene' ? 3 : 0)) * dt);
  p.ag = Math.min(p.maxAg, p.ag + 7 * dt);
  if (p.regenHp) p.hp = Math.min(p.maxHp, p.hp + p.regenHp * dt);
  if (p.poisonT > 0) { p.poisonT -= dt; p.hp -= p.poisonDps * dt; if (p.hp <= 0) { doGameOver(); return; } }
  p.fireT -= dt;
  if ((G.autofire || keys.Space) && G.phase !== 'intro' && p.fireT <= 0) { shoot(); p.fireT = p.fireDelay / p.rateMul; }
}

function update(dt) {
  G.time += dt;
  updateAmbient(dt, G.map);
  updatePlayer(dt);
  if (state !== 'playing') return;
  updateWaves(dt);
  for (const e of G.enemies.slice()) updateEnemy(e, dt);

  /* Contacto cuerpo a cuerpo */
  for (const e of G.enemies) {
    if (e.contactT <= 0 && e.state !== 'enter' && Math.hypot(e.x - P.x, e.y - P.y) < e.r + P.r - 2) {
      hurt(dmgRoll(e.def, e.boss ? .9 : .7), e.def.fx); e.contactT = .8;
    }
  }
  /* Proyectiles del jugador */
  for (let i = G.pB.length - 1; i >= 0; i--) {
    const b = G.pB[i]; b.life -= dt;
    if (b.homing) {
      const t = nearestEnemy(b.x, b.y);
      if (t) { const a = Math.atan2(t.y - b.y, t.x - b.x), sp = Math.hypot(b.vx, b.vy), ca = Math.atan2(b.vy, b.vx); let da = a - ca; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; const na = ca + clamp(da, -5 * dt, 5 * dt); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; }
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    let dead = b.life <= 0 || b.y < TOP - 40 || b.y > H + 40 || b.x < -40 || b.x > W + 40;
    if (!dead) for (const e of G.enemies.slice()) {
      if (b.hit.has(e)) continue;
      if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.r) {
        b.hit.add(e); damageEnemy(e, b.dmg, b.type === 'wave' || b.type === 'beam');
        if (b.slow) e.slowT = 3;
        burst(b.x, b.y, b.type === 'slash' ? '#ffb347' : '#c89bff', 3, 90);
        if (--b.pierce <= 0) { dead = true; break; }
      }
    }
    if (b.type === 'wave') G.eB = G.eB.filter(q => Math.hypot(q.x - b.x, q.y - b.y) > b.r);
    if (dead) G.pB.splice(i, 1);
  }
  /* Proyectiles enemigos */
  for (let i = G.eB.length - 1; i >= 0; i--) {
    const b = G.eB[i]; b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.life <= 0 || b.x < -30 || b.x > W + 30 || b.y < TOP - 40 || b.y > H + 30) { G.eB.splice(i, 1); continue; }
    if (Math.hypot(b.x - P.x, b.y - P.y) < b.r + P.r - 3) { hurt(b.dmg, b.fx); G.eB.splice(i, 1); }
  }
  /* Efectos de habilidad y zonas de peligro */
  for (let i = G.fx.length - 1; i >= 0; i--) {
    const f = G.fx[i]; f.t += dt;
    if (f.dead) { G.fx.splice(i, 1); continue; }
    if (f.follow) { f.x = P.x; f.y = P.y; }
    if (f.type === 'col') {
      if (f.t > f.warn && f.t < f.warn + f.dur && !f.hit && Math.abs(P.x - f.x) < f.w / 2 + P.r) { f.hit = true; hurt(f.dmg, MAPS[G.map].boss.fx); }
      if (f.t > f.warn + f.dur) G.fx.splice(i, 1);
    } else if (f.type === 'meteor') {
      if (!f.done && f.t >= f.delay + f.dur) {
        f.done = true; burst(f.x, f.y, '#ff9a4a', 24, 230); G.shake = Math.max(G.shake, .12);
        for (const e of G.enemies.slice()) if (Math.hypot(e.x - f.x, e.y - f.y) < f.R + e.r) damageEnemy(e, f.dmg, true);
        f.boom = 0;
      }
      if (f.done) { f.boom += dt; if (f.boom > .35) G.fx.splice(i, 1); }
    } else if (f.t > f.dur) G.fx.splice(i, 1);
  }
  /* Objetos: caen hacia la nave y se recogen */
  for (let i = G.items.length - 1; i >= 0; i--) {
    const it = G.items[i]; it.life -= dt; it.a += dt;
    const d = Math.hypot(P.x - it.x, P.y - it.y);
    if (d < 140) { it.x += (P.x - it.x) / d * 330 * dt; it.y += (P.y - it.y) / d * 330 * dt; }
    else { it.y += it.vy * dt; it.x += Math.sin(it.a * 2) * 12 * dt; }
    if (d < 26) { collect(it); G.items.splice(i, 1); continue; }
    if (it.y > H || it.life <= 0) G.items.splice(i, 1);
  }
  for (let i = G.parts.length - 1; i >= 0; i--) { const q = G.parts[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= .96; q.vy *= .96; if (q.life <= 0) G.parts.splice(i, 1); }
  for (let i = G.floats.length - 1; i >= 0; i--) { const f = G.floats[i]; f.t += dt; f.y -= 26 * dt; if (f.t > .9) G.floats.splice(i, 1); }
  for (let i = G.msgs.length - 1; i >= 0; i--) { G.msgs[i].t -= dt; if (G.msgs[i].t <= 0) G.msgs.splice(i, 1); }
  if (G.banner) { G.banner.t += dt; if (G.banner.t > G.banner.dur) G.banner = null; }
  G.shake = Math.max(0, G.shake - dt);
}

/* ---------------------------------------------------------------
   14. RENDER
   --------------------------------------------------------------- */
function drawPBullet(b) {
  const c = ctx;
  c.save(); c.translate(b.x, b.y);
  switch (b.type) {
    case 'slash': c.rotate(b.ang || 0); c.strokeStyle = '#ffd27a'; c.lineWidth = 5; c.beginPath(); c.arc(0, 8, 14, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); break;
    case 'orb': glow(c, 0, 0, 18, b.col || '#b48cff'); circ(c, 0, 0, b.r - 2, '#f0e4ff'); break;
    case 'arrow': line(c, 0, 8, 0, -8, '#f4eab0', 2.4); poly(c, [0, -12, 4, -5, -4, -5], '#fff8c0'); break;
    case 'ice': c.rotate(b.ang || 0); line(c, 0, 10, 0, -8, '#bff0ff', 3); poly(c, [0, -14, 5, -6, -5, -6], '#ffffff'); glow(c, 0, 0, 14, '#8fe0ff', .6); break;
    case 'beam': { const g = c.createLinearGradient(0, 0, 0, 120); g.addColorStop(0, 'rgba(255,250,200,.95)'); g.addColorStop(1, 'rgba(255,250,200,0)'); c.fillStyle = g; c.fillRect(-b.r, 0, b.r * 2, 120); c.fillStyle = '#fff'; c.fillRect(-b.r * .35, -6, b.r * .7, 126); break; }
    case 'wave': c.strokeStyle = b.col; c.lineWidth = 10; c.beginPath(); c.arc(0, b.r * .5, b.r, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); c.strokeStyle = '#ffe0b0'; c.lineWidth = 4; c.stroke(); break;
  }
  c.restore();
}
function drawEBullet(b) {
  const c = ctx; c.save(); c.translate(b.x, b.y);
  if (b.shape === 'arrow') { c.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2); line(c, 0, 8, 0, -8, b.col, 2.2); poly(c, [0, 12, 4, 4, -4, 4], '#fff'); }
  else if (b.shape === 'snow') { glow(c, 0, 0, 14, '#cfe8ff', .6); circ(c, 0, 0, b.r, '#ffffff'); }
  else if (b.shape === 'bolt') { glow(c, 0, 0, 16, b.col, .7); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-4, -8); c.lineTo(2, -1); c.lineTo(-2, 1); c.lineTo(4, 9); c.stroke(); }
  else if (b.shape === 'rock') { poly(c, [-8, -4, 0, -9, 8, -3, 6, 7, -5, 8], '#5a5a66', '#222'); }
  else { glow(c, 0, 0, b.r * 2.2, b.col, .8); circ(c, 0, 0, b.r, '#fff'); circ(c, 0, 0, b.r - 2.5, b.col); }
  c.restore();
}
function drawFx(f) {
  const c = ctx;
  if (f.type === 'col') {
    const top = TOP, hgt = BOT - TOP;
    if (f.t < f.warn) { c.fillStyle = `rgba(255,70,40,${.12 + .12 * Math.sin(f.t * 18)})`; c.fillRect(f.x - f.w / 2, top, f.w, hgt); c.strokeStyle = 'rgba(255,120,80,.7)'; c.lineWidth = 2; c.strokeRect(f.x - f.w / 2, top, f.w, hgt); }
    else { const g = c.createLinearGradient(f.x - f.w / 2, 0, f.x + f.w / 2, 0); g.addColorStop(0, 'rgba(255,90,30,0)'); g.addColorStop(.5, 'rgba(255,230,140,.95)'); g.addColorStop(1, 'rgba(255,90,30,0)'); c.fillStyle = g; c.fillRect(f.x - f.w / 2, top, f.w, hgt); }
  } else if (f.type === 'meteor') {
    const k = (f.t - f.delay) / f.dur;
    if (f.t < f.delay) return;
    if (!f.done) { c.strokeStyle = 'rgba(255,120,60,.6)'; c.lineWidth = 2; c.beginPath(); c.arc(f.x, f.y, f.R * k, 0, TAU); c.stroke(); const my = f.y - (1 - k) * 420; glow(c, f.x, my, 34, '#ff8030', .9); circ(c, f.x, my, 10, '#ffe0a0'); line(c, f.x, my, f.x - 22, my - 70, 'rgba(255,140,60,.6)', 8); }
    else { glow(c, f.x, f.y, f.R * (1 + f.boom * 2), 'rgba(255,170,80,.9)', 1 - f.boom * 2.6); }
  } else if (f.type === 'spin') {
    c.save(); c.translate(P.x, P.y); c.rotate(f.t * 18); c.strokeStyle = f.col; c.lineWidth = 6; c.globalAlpha = 1 - f.t / f.dur;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, 0, f.R * (.5 + f.t / f.dur * .5), i * Math.PI / 2, i * Math.PI / 2 + 1.1); c.stroke(); }
    c.restore();
  } else if (f.type === 'ring') {
    const k = f.t / f.dur; c.globalAlpha = 1 - k; c.strokeStyle = f.col; c.lineWidth = 4; c.beginPath(); c.arc(f.x, f.y, f.R * (.4 + k * .6), 0, TAU); c.stroke(); c.globalAlpha = 1;
  }
}

function drawOrb(cx, cy, r, frac, c1, c2, txt) {
  const c = ctx;
  c.save(); c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.clip();
  c.fillStyle = '#0d0707'; c.fillRect(cx - r, cy - r, r * 2, r * 2);
  const h = r * 2 * clamp(frac, 0, 1), g = c.createLinearGradient(0, cy + r - h, 0, cy + r); g.addColorStop(0, c1); g.addColorStop(1, c2);
  c.fillStyle = g; c.fillRect(cx - r, cy + r - h, r * 2, h);
  c.fillStyle = 'rgba(255,255,255,.18)'; ell(c, cx - r * .3, cy - r * .45, r * .5, r * .25, 'rgba(255,255,255,.18)');
  c.restore();
  c.strokeStyle = '#c19a49'; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, r + 1, 0, TAU); c.stroke();
  c.fillStyle = '#fff'; c.font = 'bold 13px "Palatino Linotype", Georgia, serif'; c.textAlign = 'center'; c.fillText(txt, cx, cy + 5);
}
function skillIcon(c, cid, i, x, y, col) {
  c.save(); c.translate(x, y); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2.4;
  const k = cid + i;
  if (k === 'sentinel0') { c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.stroke(); for (let a = 0; a < 4; a++) { c.beginPath(); c.arc(0, 0, 11, a * 1.57, a * 1.57 + .7); c.lineWidth = 5; c.stroke(); } }
  else if (k === 'sentinel1') { c.lineWidth = 5; c.beginPath(); c.arc(0, 8, 12, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
  else if (k === 'sentinel2' || k === 'wizard2') { poly(c, [0, -12, 11, -6, 8, 9, 0, 14, -8, 9, -11, -6], null, col); }
  else if (k === 'wizard0') { for (let a = 0; a < 4; a++) circ(c, Math.cos(a * 1.57 + .7) * 8, Math.sin(a * 1.57 + .7) * 8, 3.4, col); }
  else if (k === 'wizard1') { circ(c, 4, 4, 6, col); line(c, 4, 4, -9, -10, col, 4); }
  else if (k === 'elf0') { line(c, 0, 12, 0, -10, col, 3); poly(c, [0, -15, 5, -6, -5, -6], col); }
  else if (k === 'elf1') { for (let a = 0; a < 3; a++) line(c, -9 + a * 9, 10, (a - 1) * 4 - 1, -10, col, 2.2); }
  else { line(c, -9, 0, 9, 0, col, 4); line(c, 0, -9, 0, 9, col, 4); }
  c.restore();
}

function drawHUD() {
  const c = ctx, C = CLASSES[P.cid];
  c.textBaseline = 'alphabetic';
  /* Barra superior */
  let g = c.createLinearGradient(0, 0, 0, TOP); g.addColorStop(0, 'rgba(10,8,20,.95)'); g.addColorStop(1, 'rgba(10,8,20,.7)');
  c.fillStyle = g; c.fillRect(0, 0, W, TOP); line(c, 0, TOP, W, TOP, '#7a5d25', 2);
  c.textAlign = 'left'; c.fillStyle = '#eadfc4'; c.font = 'bold 17px "Palatino Linotype", Georgia, serif'; c.fillText(P.name, 16, 24);
  c.fillStyle = '#b7ab90'; c.font = '12px "Palatino Linotype", Georgia, serif'; c.fillText(C.name + ' · ' + C.branches[P.bkey].name, 16, 42);
  c.textAlign = 'center'; c.fillStyle = '#c19a49'; c.font = 'bold 16px "Palatino Linotype", Georgia, serif';
  c.fillText('Pantalla ' + (G.map + 1) + ' de 4 — ' + MAPS[G.map].name, W / 2, 24);
  const M = MAPS[G.map]; c.fillStyle = '#b7ab90'; c.font = '12px "Palatino Linotype", Georgia, serif';
  c.fillText(G.phase === 'boss' || G.phase === 'clear' ? 'Jefe' : 'Oleada ' + Math.max(1, G.wave + 1) + ' de ' + M.mobs.length, W / 2, 42);
  c.textAlign = 'right'; c.fillStyle = '#eadfc4'; c.font = 'bold 15px "Palatino Linotype", Georgia, serif'; c.fillText('Puntos ' + G.score, W - 16, 24);
  c.fillStyle = '#b7ab90'; c.font = '12px "Palatino Linotype", Georgia, serif'; c.fillText('Bajas ' + G.kills + ' · Disparo ' + (G.autofire ? 'auto' : 'manual'), W - 16, 42);

  /* Barra del jefe */
  if (G.bossE && G.enemies.includes(G.bossE)) {
    const b = G.bossE, bw = 560, bx = (W - bw) / 2, by = TOP + 12;
    c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(bx - 3, by - 3, bw + 6, 22);
    c.fillStyle = '#3a0c10'; c.fillRect(bx, by, bw, 16);
    const gg = c.createLinearGradient(bx, 0, bx + bw, 0); gg.addColorStop(0, '#a01828'); gg.addColorStop(1, '#ff5a3a');
    c.fillStyle = gg; c.fillRect(bx, by, bw * clamp(b.hp / b.maxHp, 0, 1), 16);
    c.strokeStyle = '#c19a49'; c.lineWidth = 2; c.strokeRect(bx - 1, by - 1, bw + 2, 18);
    c.fillStyle = '#fff'; c.font = 'bold 12px "Palatino Linotype", Georgia, serif'; c.textAlign = 'center'; c.fillText(b.def.name + ' · Nv.' + b.def.lvl, W / 2, by + 12);
  }

  /* Panel inferior */
  g = c.createLinearGradient(0, BOT, 0, H); g.addColorStop(0, '#1a1430'); g.addColorStop(1, '#0a0716');
  c.fillStyle = g; c.fillRect(0, BOT, W, H - BOT); line(c, 0, BOT, W, BOT, '#7a5d25', 3);
  drawOrb(86, 584, 46, P.hp / P.maxHp, '#ff5a5a', '#7a0c14', Math.ceil(P.hp) + '/' + Math.ceil(P.maxHp));
  drawOrb(W - 86, 584, 46, P.mp / P.maxMp, '#5aa8ff', '#10286a', Math.floor(P.mp) + '/' + Math.floor(P.maxMp));
  // Barra AG (morada) a la izquierda del orbe de maná
  const ax = W - 86 - 46 - 24, ay = 540, ah = 88, af = clamp(P.ag / P.maxAg, 0, 1);
  c.fillStyle = '#120a1e'; c.fillRect(ax, ay, 12, ah); const ag2 = c.createLinearGradient(0, ay + ah, 0, ay); ag2.addColorStop(0, '#6a2ab0'); ag2.addColorStop(1, '#d8a0ff');
  c.fillStyle = ag2; c.fillRect(ax, ay + ah * (1 - af), 12, ah * af); c.strokeStyle = '#c19a49'; c.lineWidth = 1.5; c.strokeRect(ax, ay, 12, ah);
  c.fillStyle = '#d8a0ff'; c.font = 'bold 11px "Palatino Linotype", Georgia, serif'; c.textAlign = 'center'; c.fillText('AG', ax + 6, ay - 4);
  c.fillStyle = '#b7ab90'; c.font = '11px "Palatino Linotype", Georgia, serif'; c.fillText(Math.floor(P.ag), ax + 6, ay + ah + 12);

  // Ranuras de habilidades
  const sx0 = W / 2 - 3 * 78 / 2;
  for (let i = 0; i < 3; i++) {
    const S = C.skills[i], x = sx0 + i * 78, y = 548, lvl = P.sk[i];
    c.fillStyle = '#0c0818'; c.fillRect(x, y, 66, 66); c.strokeStyle = lvl ? '#c19a49' : '#3a3050'; c.lineWidth = 2; c.strokeRect(x, y, 66, 66);
    if (lvl) skillIcon(c, P.cid, i, x + 33, y + 31, S.res === 'mp' ? '#7ab8ff' : '#d8a0ff');
    else { c.fillStyle = '#4a4060'; c.font = 'bold 26px "Palatino Linotype", Georgia, serif'; c.textAlign = 'center'; c.fillText('?', x + 33, y + 41); }
    if (P.cd[i] > 0) { c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(x, y + 66 * (1 - P.cd[i] / S.cd), 66, 66 * P.cd[i] / S.cd); }
    c.textAlign = 'left'; c.fillStyle = '#eadfc4'; c.font = 'bold 13px "Palatino Linotype", Georgia, serif'; c.fillText(i + 1, x + 4, y + 14);
    c.textAlign = 'center'; c.font = '11px "Palatino Linotype", Georgia, serif';
    c.fillStyle = lvl ? '#ffd060' : '#4a4060'; c.fillText(lvl ? 'Nv.' + lvl : 'bloqueada', x + 33, y + 60);
    c.fillStyle = S.res === 'mp' ? '#7ab8ff' : '#d8a0ff'; c.fillText(S.cost + (S.res === 'mp' ? ' MP' : ' AG'), x + 33, y + 80);
  }
  if (P.buffT > 0) { c.fillStyle = '#8affb0'; c.font = '12px "Palatino Linotype", Georgia, serif'; c.textAlign = 'center'; c.fillText('Aura +35% daño ' + P.buffT.toFixed(1) + 's', W / 2, 540); }
  if (P.shield > 0) { c.fillStyle = '#8ad8ff'; c.font = '12px "Palatino Linotype", Georgia, serif'; c.textAlign = 'center'; c.fillText('Escudo ' + Math.ceil(P.shield), W / 2, 625); }

  /* Mensajes */
  c.textAlign = 'left'; G.msgs.forEach((m, i) => { c.globalAlpha = clamp(m.t, 0, 1); c.fillStyle = m.col; c.font = '13px "Palatino Linotype", Georgia, serif'; c.fillText(m.txt, 16, TOP + 34 + i * 18); }); c.globalAlpha = 1;
  /* Banner central */
  if (G.banner) {
    const b = G.banner, k = b.t / b.dur, a = k < .15 ? k / .15 : k > .8 ? (1 - k) / .2 : 1;
    c.globalAlpha = clamp(a, 0, 1); c.textAlign = 'center';
    c.fillStyle = 'rgba(8,6,16,.6)'; c.fillRect(0, 200, W, 110);
    c.fillStyle = '#c19a49'; c.font = 'bold 40px "Palatino Linotype", Georgia, serif'; c.fillText(b.txt, W / 2, 255);
    c.fillStyle = '#eadfc4'; c.font = '20px "Palatino Linotype", Georgia, serif'; c.fillText(b.sub, W / 2, 288); c.globalAlpha = 1;
  }
}

function render(t) {
  const c = ctx;
  c.save();
  if (G && G.shake > 0) c.translate(rnd(-1, 1) * G.shake * 18, rnd(-1, 1) * G.shake * 18);
  drawBackground(G ? G.map : 0, t);
  if (G && P) {
    for (const f of G.fx) if (f.type === 'col') drawFx(f);
    for (const it of G.items) drawItem(it, t);
    for (const e of G.enemies) drawEnemy(c, e);
    for (const b of G.pB) drawPBullet(b);
    for (const b of G.eB) drawEBullet(b);
    // Nave del jugador
    const blink = P.inv > 0 && Math.floor(P.inv * 20) % 2 === 0;
    if (!blink) drawShip(c, P.cid, P.x, P.y, 1, t);
    if (P.buffT > 0) glow(c, P.x, P.y, 46, 'rgba(138,255,176,.8)', .5);
    if (P.shield > 0) { c.strokeStyle = 'rgba(140,216,255,.8)'; c.lineWidth = 3; c.beginPath(); c.arc(P.x, P.y, 30 + Math.sin(t * 6) * 1.5, 0, TAU); c.stroke(); glow(c, P.x, P.y, 34, 'rgba(120,200,255,.5)', .5); }
    if (P.poisonT > 0) glow(c, P.x, P.y, 28, 'rgba(120,255,80,.7)', .35);
    for (const f of G.fx) if (f.type !== 'col') drawFx(f);
    for (const q of G.parts) { c.globalAlpha = clamp(q.life / q.max, 0, 1); circ(c, q.x, q.y, q.size, q.col); } c.globalAlpha = 1;
    c.textAlign = 'center'; c.font = 'bold 13px "Palatino Linotype", Georgia, serif';
    for (const f of G.floats) { c.globalAlpha = clamp(1 - f.t / .9, 0, 1); c.fillStyle = f.col; c.fillText(f.txt, f.x, f.y); } c.globalAlpha = 1;
  }
  c.restore();
  if (G && P) drawHUD();
}

/* ---------------------------------------------------------------
   15. PANTALLA DE SELECCIÓN Y FLUJO DE ESTADOS
   --------------------------------------------------------------- */
const previews = [];
function buildSelect() {
  const wrap = $('cards'); wrap.innerHTML = '';
  CLASS_ORDER.forEach(id => {
    const C = CLASSES[id], card = document.createElement('div');
    card.className = 'card'; card.tabIndex = 0; card.dataset.id = id;
    card.setAttribute('role', 'button'); card.setAttribute('aria-label', 'Elegir ' + C.name);
    card.innerHTML = '<canvas width="150" height="110"></canvas><h2>' + C.name + '</h2><div class="sub">' + C.title + '</div><p class="blurb">' + C.blurb + '</p><ul>' +
      C.skills.map(s => '<li><b>' + s.name + '</b> <span>— ' + s.desc + '</span></li>').join('') + '</ul>';
    previews.push({ id, cv: card.querySelector('canvas') });
    const choose = () => selectClass(id);
    card.addEventListener('click', choose);
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
    wrap.appendChild(card);
  });
  $('shipName').addEventListener('input', validateSetup);
  $('startBtn').addEventListener('click', startGame);
}
function selectClass(id) {
  cfg.cid = id; cfg.bkey = null;
  document.querySelectorAll('.card').forEach(c => c.classList.toggle('selected', c.dataset.id === id));
  $('setup').hidden = false;
  const box = $('branches'); box.innerHTML = '';
  ['A', 'B'].forEach(k => {
    const B = CLASSES[id].branches[k], btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'branch'; btn.dataset.k = k;
    btn.innerHTML = '<b>' + B.name + '</b>' + B.desc;
    btn.addEventListener('click', () => { cfg.bkey = k; box.querySelectorAll('.branch').forEach(x => x.classList.toggle('selected', x === btn)); validateSetup(); });
    box.appendChild(btn);
  });
  validateSetup();
  $('shipName').focus();
}
function validateSetup() { $('startBtn').disabled = !(cfg.cid && cfg.bkey && $('shipName').value.trim().length > 0); }

function showScreen(id) { ['select', 'pause', 'victory', 'gameover'].forEach(s => $(s).hidden = s !== id); }
function startGame() {
  cfg.name = $('shipName').value.trim();
  if (!cfg.cid || !cfg.bkey || !cfg.name) return;
  resetGame(); showScreen(null); state = 'playing'; startMap(0);
  Object.keys(keys).forEach(k => keys[k] = false);
}
function restartSame() { resetGame(); showScreen(null); state = 'playing'; startMap(0); Object.keys(keys).forEach(k => keys[k] = false); }
function toMenu() { state = 'select'; G = null; P = null; showScreen('select'); }
function fmtTime(s) { return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }
function doGameOver() {
  state = 'gameover';
  $('gameoverText').textContent = 'La nave "' + P.name + '" cayó en ' + MAPS[G.map].name + ' (pantalla ' + (G.map + 1) + ' de 4). Puntos: ' + G.score + ' · Bajas: ' + G.kills + ' · Tiempo: ' + fmtTime(G.time) + '.';
  showScreen('gameover');
}
function doVictory() {
  state = 'victory';
  $('victoryText').textContent = 'Con la nave "' + P.name + '" has vencido al Señor de las Brasas y cerrado el Vacío. Puntos: ' + G.score + ' · Bajas: ' + G.kills + ' · Tiempo: ' + fmtTime(G.time) + '.';
  showScreen('victory');
}
function togglePause() {
  if (state === 'playing') { state = 'paused'; showScreen('pause'); }
  else if (state === 'paused') { state = 'playing'; showScreen(null); }
}

/* Entrada de teclado */
window.addEventListener('keydown', e => {
  const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
  if (typing) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && (state === 'playing' || state === 'paused')) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  if (state === 'playing') {
    if (e.code === 'Digit1' || e.code === 'Numpad1') castSkill(0);
    if (e.code === 'Digit2' || e.code === 'Numpad2') castSkill(1);
    if (e.code === 'Digit3' || e.code === 'Numpad3') castSkill(2);
    if (e.code === 'KeyF') G.autofire = !G.autofire;
  }
  if (e.code === 'KeyP') togglePause();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { if (state === 'playing') togglePause(); });

/* Ajuste de escala a la ventana */
function fit() {
  const app = $('app'), s = Math.min(window.innerWidth / W, window.innerHeight / H);
  app.style.transform = 'scale(' + s + ')';
  app.style.left = Math.max(0, (window.innerWidth - W * s) / 2) + 'px';
  app.style.top = Math.max(0, (window.innerHeight - H * s) / 2) + 'px';
}
window.addEventListener('resize', fit);

/* ---------------------------------------------------------------
   16. BUCLE PRINCIPAL
   --------------------------------------------------------------- */
let last = 0, clock = 0;
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts; clock += dt;
  if (state === 'playing') update(dt);
  if (state === 'select') {                                  // fondo animado y naves de las cartas
    if (!G) { G = { map: 0, ambient: [], fx: [], enemies: [], items: [], pB: [], eB: [], parts: [], floats: [], msgs: [], shake: 0 }; initAmbient(0); }
    updateAmbient(dt, 0);
    previews.forEach(pv => { const c = pv.cv.getContext('2d'); c.clearRect(0, 0, 150, 110); glow(c, 75, 55, 60, 'rgba(120,100,200,.35)'); drawShip(c, pv.id, 75, 58, 1.7, clock); });
  }
  if (state === 'select' || G) render(clock);
  requestAnimationFrame(frame);
}

buildSelect();
fit();
$('btnAgainV').addEventListener('click', restartSame);
$('btnAgainG').addEventListener('click', restartSame);
$('btnMenuV').addEventListener('click', toMenu);
$('btnMenuG').addEventListener('click', toMenu);
showScreen('select');
requestAnimationFrame(frame);

})();
