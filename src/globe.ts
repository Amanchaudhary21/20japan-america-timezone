import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, Mesh, PerspectiveCamera,
  Points, PointsMaterial, Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { CITIES, type CityId } from './cities';
import type { SunPosition } from './sun';

const RAD = Math.PI / 180;
/** Fixed direction of the Sun around the axis. The Earth turns, the Sun stays on the left. */
const SUN_AZIMUTH = 192;
const HOME = { az: 270, el: 28 };

const earthVertex = /* glsl */ `
  varying vec2 vUv; varying vec3 vNormalW; varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const earthFragment = /* glsl */ `
  uniform sampler2D dayMap; uniform sampler2D nightMap; uniform vec3 sunDir;
  varying vec2 vUv; varying vec3 vNormalW; varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormalW);
    float light = dot(n, sunDir);
    float day = smoothstep(-0.08, 0.16, light);
    vec3 dayTex = texture2D(dayMap, vUv).rgb;
    vec3 dayColor = pow(dayTex, vec3(0.62)) * (0.62 + 0.75 * max(light, 0.0));
    vec3 lights = texture2D(nightMap, vUv).rgb;
    vec3 nightColor = dayTex * vec3(0.10, 0.14, 0.24) + pow(lights, vec3(1.25)) * vec3(1.7, 1.35, 0.9);
    vec3 color = mix(nightColor, dayColor, day);
    float dusk = smoothstep(-0.12, 0.03, light) * (1.0 - smoothstep(0.03, 0.24, light));
    color += vec3(0.42, 0.17, 0.05) * dusk * 0.55;
    float water = smoothstep(0.02, 0.16, dayTex.b - dayTex.r);
    float shine = pow(max(dot(reflect(-sunDir, n), vView), 0.0), 50.0);
    color += vec3(1.0, 0.86, 0.62) * shine * water * 0.28;
    float rim = pow(1.0 - max(dot(n, vView), 0.0), 3.0);
    color += vec3(0.30, 0.58, 1.0) * rim * (0.12 + 0.75 * day);
    gl_FragColor = vec4(color, 1.0);
  }`;

const airFragment = /* glsl */ `
  uniform vec3 sunDir; varying vec3 vNormalW; varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormalW);
    float edge = pow(clamp(dot(-n, vView) * 1.9, 0.0, 1.0), 2.6);
    float lit = smoothstep(-0.35, 0.5, dot(n, sunDir));
    gl_FragColor = vec4(vec3(0.32, 0.60, 1.0) * edge * (0.10 + lit), 1.0);
  }`;

export interface Globe {
  update(sun: SunPosition): void;
  focus(id: CityId, sun: SunPosition): void;
  home(): void;
  select(id: CityId): void;
  labels(names: Record<CityId, string>, sun: string): void;
}

export async function createGlobe(host: HTMLElement, onPick: (id: CityId) => void): Promise<Globe> {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setClearColor(0x070b18);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const loader = new TextureLoader();
  const [dayMap, nightMap] = await Promise.all([
    loader.loadAsync('./earth-day.jpg'),
    loader.loadAsync('./earth-night.jpg'),
  ]);
  for (const map of [dayMap, nightMap]) map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  const sunDir = new Vector3(-1, 0, 0);

  const earth = new Mesh(
    new SphereGeometry(1, 96, 64),
    new ShaderMaterial({ vertexShader: earthVertex, fragmentShader: earthFragment, uniforms: { dayMap: { value: dayMap }, nightMap: { value: nightMap }, sunDir: { value: sunDir } } }),
  );
  const spin = new Group();
  spin.add(earth);
  scene.add(spin);

  scene.add(new Mesh(
    new SphereGeometry(1.16, 64, 48),
    new ShaderMaterial({ vertexShader: earthVertex, fragmentShader: airFragment, uniforms: { sunDir: { value: sunDir } }, side: BackSide, blending: AdditiveBlending, transparent: true, depthWrite: false }),
  ));
  scene.add(makeStars());
  const sunSprite = makeSun();
  scene.add(sunSprite);

  const layer = document.createElement('div');
  layer.className = 'marks';
  host.append(layer);
  const marks = CITIES.map((city) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `mark mark-${city.group} at-${city.id}`;
    el.tabIndex = -1;
    const label = document.createElement('span');
    el.append(label);
    el.addEventListener('click', () => onPick(city.id));
    layer.append(el);
    const lat = city.lat * RAD, lon = city.lon * RAD;
    return { city, el, label, local: new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)) };
  });
  const sunLabel = document.createElement('span');
  sunLabel.className = 'sun-label';
  layer.append(sunLabel);

  const view = { ...HOME };
  const goal = { ...HOME };
  let distance = 6;
  let width = 1, height = 1;
  let queued = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const p = new Vector3();

  function request(): void {
    if (!queued) { queued = true; requestAnimationFrame(render); }
  }

  function render(): void {
    queued = false;
    const dAz = ((goal.az - view.az + 540) % 360 + 360) % 360 - 180;
    const dEl = goal.el - view.el;
    if (Math.abs(dAz) + Math.abs(dEl) > 0.05) {
      const k = still.matches ? 1 : 0.14;
      view.az += dAz * k;
      view.el += dEl * k;
      request();
    }
    const az = view.az * RAD, el = view.el * RAD;
    camera.position.set(distance * Math.cos(el) * Math.cos(az), distance * Math.sin(el), -distance * Math.cos(el) * Math.sin(az));
    camera.lookAt(0, 0, 0);
    // Move the Earth a little to the right so that the Sun has room.
    camera.setViewOffset(width, height, -width * 0.12, 0, width, height);
    camera.updateMatrixWorld();

    sunSprite.position.copy(sunDir).multiplyScalar(2.0);
    const toCamera = p.copy(camera.position).normalize().dot(sunDir);
    sunSprite.material.opacity = 1 - Math.min(1, Math.max(0, (toCamera - 0.3) / 0.25));
    renderer.render(scene, camera);

    const eye = camera.position;
    for (const mark of marks) {
      p.copy(mark.local).applyMatrix4(spin.matrixWorld);
      const facing = p.x * eye.x + p.y * eye.y + p.z * eye.z > 1.06;
      p.project(camera);
      mark.el.style.transform = `translate(${((p.x + 1) / 2) * width}px, ${((1 - p.y) / 2) * height}px)`;
      mark.el.classList.toggle('is-hidden', !facing);
    }
    p.copy(sunSprite.position).project(camera);
    const sx = ((p.x + 1) / 2) * width, sy = ((1 - p.y) / 2) * height;
    sunLabel.style.transform = `translate(${sx}px, ${sy}px)`;
    sunLabel.style.opacity = String(sunSprite.material.opacity);
  }

  new ResizeObserver(() => {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const t = Math.tan(15 * RAD);
    distance = Math.max(1.32 / t, 1.9 / (t * camera.aspect));
    request();
  }).observe(host);

  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    goal.az -= (e.clientX - drag.x) * 0.4;
    // Vertical finger swipes scroll the page, so only a mouse or pen tilts the view.
    if (e.pointerType !== 'touch') goal.el = Math.max(-60, Math.min(80, goal.el + (e.clientY - drag.y) * 0.3));
    drag = { x: e.clientX, y: e.clientY };
    request();
  });
  const stop = (): void => { drag = null; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);

  return {
    update(sun) {
      const d = sun.lat * RAD, a = SUN_AZIMUTH * RAD;
      sunDir.set(Math.cos(d) * Math.cos(a), Math.sin(d), -Math.cos(d) * Math.sin(a));
      spin.rotation.y = (SUN_AZIMUTH - sun.lon) * RAD;
      spin.updateMatrixWorld();
      request();
    },
    focus(id, sun) {
      const city = CITIES.find((c) => c.id === id)!;
      goal.az = city.lon + SUN_AZIMUTH - sun.lon;
      goal.el = 28;
      request();
    },
    home() { Object.assign(goal, HOME); request(); },
    select(id) { for (const m of marks) m.el.classList.toggle('is-base', m.city.id === id); },
    labels(names, sun) {
      for (const m of marks) { m.label.textContent = names[m.city.id]; m.el.title = m.city.en; }
      sunLabel.textContent = sun;
    },
  };
}

function makeStars(): Points {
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
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  return new Points(g, new PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false }));
}

function makeSun(): Sprite {
  const size = 512, c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const m = size / 2;
  const glow = x.createRadialGradient(m, m, 0, m, m, m);
  glow.addColorStop(0, 'rgba(255,214,120,1)');
  glow.addColorStop(0.3, 'rgba(255,170,60,.62)');
  glow.addColorStop(0.55, 'rgba(255,120,30,.18)');
  glow.addColorStop(1, 'rgba(255,90,10,0)');
  x.fillStyle = glow;
  x.fillRect(0, 0, size, size);
  const disc = x.createRadialGradient(m, m, 0, m, m, m * 0.36);
  disc.addColorStop(0, '#fffdf0');
  disc.addColorStop(0.6, '#ffe9a6');
  disc.addColorStop(0.92, '#ffc247');
  disc.addColorStop(1, 'rgba(255,180,60,0)');
  x.fillStyle = disc;
  x.fillRect(0, 0, size, size);
  const s = new Sprite(new SpriteMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, blending: AdditiveBlending }));
  s.scale.setScalar(1.2);
  return s;
}
