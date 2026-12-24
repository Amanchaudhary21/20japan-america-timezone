import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Points, PointsMaterial } from 'three';

export function makeStars(): Points {
  const count = 900;
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const tint = new Color();
  let seed = 7;
  const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < count; i++) {
    const y = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y) * 40;
    pos.set([r * Math.cos(a), y * 40, r * Math.sin(a)], i * 3);
    tint.setHSL(rnd() > 0.5 ? 0.6 : 0.1, 0.5, 0.25 + rnd() ** 3 * 0.65).toArray(col, i * 3);
  }
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const ink = dot.getContext('2d')!;
  ink.fillStyle = '#fff';
  ink.arc(16, 16, 14, 0, Math.PI * 2);
  ink.fill();
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  return new Points(g, new PointsMaterial({ map: new CanvasTexture(dot), size: 1.5 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false }));
}
