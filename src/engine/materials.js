// Shared materials and the six team colours (from version 1).
import * as T from 'three';

export const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .6, side: T.DoubleSide, ...o });

// body, wing accent, overalls, number, map marker
export const PAINTS = [
  { name: 'vermelho', body: '#d00414', accent: '#f4f4f2', suit: '#c20a18', num: '#ffffff', map: '#e01525' },
  { name: 'azul', body: '#0a3fd0', accent: '#f4f4f2', suit: '#0c37b0', num: '#ffffff', map: '#2f6bff' },
  { name: 'branco', body: '#f1f2f4', accent: '#d00414', suit: '#d9dde3', num: '#d00414', map: '#ffffff' },
  { name: 'roxo', body: '#5a14b8', accent: '#f4f4f2', suit: '#4d1399', num: '#ffffff', map: '#9b4dff' },
  { name: 'amarelo', body: '#ffc400', accent: '#17181b', suit: '#e8ac00', num: '#17181b', map: '#ffd21a' },
  { name: 'verde', body: '#07873a', accent: '#ffd21a', suit: '#07702f', num: '#ffffff', map: '#22c55e' },
];

// wet: rain tyres, with grooves cut in the tread
export function makeMaterials(wet = false) {
  const M = {
    red: new T.MeshPhysicalMaterial({ color: '#d00414', roughness: .32, metalness: .1, clearcoat: 1, clearcoatRoughness: .06, side: T.DoubleSide }),
    paint: new T.MeshPhysicalMaterial({ roughness: .32, metalness: .1, clearcoat: 1, clearcoatRoughness: .06, side: T.DoubleSide }),
    paintV: new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .32, metalness: .1, clearcoat: 1, clearcoatRoughness: .06, side: T.DoubleSide }), accent: std('#f4f4f2', { roughness: .35 }),
    white: std('#f4f4f2', { roughness: .35 }), carbon: std('#17181b', { roughness: .42, metalness: .3 }), black: std('#08090a', { roughness: .9 }),
    tyre: std('#17171a', { roughness: .88 }), metal: std('#b9bec6', { roughness: .28, metalness: .9 }), rim: std('#2b2d33', { roughness: .35, metalness: .7 }),
    yellow: std('#ffd21a', { roughness: .6 }), suit: std('#c20a18', { roughness: .8 }), glove: std('#f2f2f2', { roughness: .7 }),
    visor: new T.MeshPhysicalMaterial({ color: '#0a1530', roughness: .05, metalness: .8, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.8 }),
    comp: std('#ffd21a', { roughness: .6 }),
    rain: std('#ff1020', { emissive: '#ff0010', emissiveIntensity: 1 }),
  };
  if (wet) {
    const t = canvasTex(64, 128, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 128); c.strokeStyle = '#000'; c.lineWidth = 7; for (const y of [46, 64, 82]) { c.beginPath(); c.moveTo(0, y); c.lineTo(64, y); c.stroke(); } c.lineWidth = 8; for (const [a, b] of [[14, 46], [114, 82]]) { c.beginPath(); c.moveTo(8, a); c.lineTo(40, b); c.stroke(); } });
    t.wrapS = T.RepeatWrapping; t.repeat.set(22, 1); M.tyre = std('#3a3c43', { roughness: .8, map: t }); M.comp.color.set('#2f7bff');
  }
  return M;
}

export const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
