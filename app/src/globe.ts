import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, Mesh, PerspectiveCamera, PlaneGeometry,
  Points, PointsMaterial, Scene, ShaderMaterial, SphereGeometry, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { CITIES, type CityId } from './cities';
import type { SunPosition } from './sun';

const RAD = Math.PI / 180;
/** Fixed direction of the Sun around the axis. The Earth turns, the Sun stays on the left. */
const SUN_AZIMUTH = 193;
const SUN_DISTANCE = 1.86;
const FRAME_MS = 1000 / 30;
const HOME = { az: 270, el: 62 };

const earthVertex = /* glsl */ `
  varying vec2 vUv; varying vec3 vNormalW; varying vec3 vView; varying vec3 vLocal;
  void main() {
    vUv = uv;
    vLocal = position;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const noise = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float value(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * value(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }`;

const earthFragment = /* glsl */ `
  uniform sampler2D dayMap; uniform sampler2D nightMap; uniform sampler2D heightMap;
  uniform vec3 sunDir; uniform float time;
  varying vec2 vUv; varying vec3 vNormalW; varying vec3 vView; varying vec3 vLocal;
  ${noise}
  float cloudAt(vec3 p) {
    vec3 q = p * vec3(2.6, 4.2, 2.6) + vec3(time * 0.006, 0.0, time * 0.004);
    float warp = fbm(q);
    return smoothstep(0.50, 0.78, fbm(q * 1.4 + warp * 1.7));
  }
  void main() {
    vec3 n = normalize(vNormalW);
    // Mountains: tilt the surface by the slope of the height map.
    vec2 px = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    float hx = texture2D(heightMap, vUv + vec2(px.x, 0.0)).r - texture2D(heightMap, vUv - vec2(px.x, 0.0)).r;
    float hy = texture2D(heightMap, vUv + vec2(0.0, px.y)).r - texture2D(heightMap, vUv - vec2(0.0, px.y)).r;
    vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), n) + 1e-5);
    vec3 north = cross(n, east);
    vec3 bumped = normalize(n - (east * hx + north * hy) * 2.2);

    float light = dot(n, sunDir);
    float day = smoothstep(-0.10, 0.18, light);
    float shade = max(dot(bumped, sunDir), 0.0);
    vec3 tex = texture2D(dayMap, vUv).rgb;
    float water = smoothstep(0.02, 0.16, tex.b - tex.r);
    vec3 ground = pow(tex, vec3(0.66));
    ground = mix(ground, ground * vec3(0.62, 0.95, 1.25) + vec3(0.0, 0.03, 0.08), water);
    vec3 dayColor = ground * (0.42 + 1.02 * shade);

    vec3 lights = texture2D(nightMap, vUv).rgb;
    float glow = smoothstep(0.10, 0.75, lights.r);
    vec3 nightColor = ground * vec3(0.10, 0.14, 0.25) + vec3(1.0, 0.72, 0.36) * glow * 1.5;

    float shine = pow(max(dot(reflect(-sunDir, n), vView), 0.0), 60.0);
    dayColor += vec3(1.0, 0.88, 0.68) * shine * water * 0.5;

    float cloud = cloudAt(vLocal) * 0.82;
    float shadow = cloudAt(normalize(vLocal + vec3(0.012, 0.006, 0.0))) * 0.25;
    dayColor = mix(dayColor * (1.0 - shadow), vec3(1.0) * (0.42 + 0.66 * max(light, 0.0)), cloud);
    nightColor = mix(nightColor, vec3(0.055, 0.075, 0.125), cloud * 0.6);

    vec3 color = mix(nightColor, dayColor, day);
    float dusk = smoothstep(-0.14, 0.02, light) * (1.0 - smoothstep(0.02, 0.26, light));
    color += vec3(0.50, 0.20, 0.06) * dusk * (0.35 + 0.5 * cloud);
    float rim = pow(1.0 - max(dot(n, vView), 0.0), 2.8);
    color += vec3(0.28, 0.58, 1.0) * rim * (0.14 + 0.85 * day);
    gl_FragColor = vec4(color, 1.0);
  }`;

const sunFragment = /* glsl */ `
  uniform float time; uniform float fade;
  varying vec3 vNormalW; varying vec3 vView; varying vec3 vLocal;
  ${noise}
  void main() {
    vec3 p = normalize(vLocal);
    float flow = fbm(p * 4.0 + vec3(0.0, time * 0.05, 0.0));
    float cells = fbm(p * 15.0 + flow * 3.0 + time * 0.07);
    float heat = smoothstep(0.12, 0.72, cells);
    float spots = smoothstep(0.24, 0.18, fbm(p * 3.1 + 9.0 + time * 0.01));
    float face = max(dot(normalize(vNormalW), vView), 0.0);
    vec3 color = mix(vec3(1.0, 0.52, 0.10), vec3(1.0, 0.84, 0.36), heat);
    color = mix(color, vec3(1.0, 0.97, 0.80), pow(heat, 3.0) * 0.55 + pow(face, 1.6) * 0.48);
    color = mix(color, vec3(0.62, 0.17, 0.02), spots * 0.45);
    color *= 0.80 + 0.34 * pow(face, 0.5);
    gl_FragColor = vec4(color, fade);
  }`;

const coronaVertex = /* glsl */ `
  varying vec2 vPos;
  void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Light around the Sun: a soft halo with slow, uneven rays. */
const coronaFragment = /* glsl */ `
  uniform float time; uniform float fade; varying vec2 vPos;
  ${noise}
  void main() {
    float r = length(vPos) * 2.0;
    vec2 dir = vPos / max(length(vPos), 1e-4);
    float rays = fbm(vec3(dir * 3.2, r * 1.6 - time * 0.10)) * 0.65 + fbm(vec3(dir * 9.0, time * 0.05)) * 0.35;
    float edge = 1.0 - smoothstep(0.35, 0.95, r);
    float halo = exp(-r * 4.6) * 2.1 + exp(-r * 2.3) * rays * 0.95;
    vec3 color = mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.80, 0.40), exp(-r * 3.4) * 1.5);
    gl_FragColor = vec4(color * halo * edge * fade, 1.0);
  }`;

const airFragment = /* glsl */ `
  uniform vec3 sunDir; varying vec3 vNormalW; varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormalW);
    float edge = pow(clamp(dot(-n, vView) * 1.9, 0.0, 1.0), 2.6);
    float lit = smoothstep(-0.35, 0.5, dot(n, sunDir));
    gl_FragColor = vec4(vec3(0.32, 0.60, 1.0) * edge * (0.10 + lit), 1.0);
  }`;

/** Where each name sits next to its dot: right, left, above or below. */
const LABEL_SPOT: Record<CityId, [number, number]> = {
  jp: [1, 0], ny: [1, 0], ch: [0, -1], dn: [0, 1], la: [-1, 0], np: [1, 0],
};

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
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2.5));
  const loader = new TextureLoader();
  const [dayMap, nightMap, heightMap] = await Promise.all([
    loader.loadAsync('./earth-day.jpg'),
    loader.loadAsync('./earth-night.jpg'),
    loader.loadAsync('./earth-height.jpg'),
  ]);
  for (const map of [dayMap, nightMap, heightMap]) map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  const sunDir = new Vector3(-1, 0, 0);
  const time = { value: 0 };
  const fade = { value: 1 };

  const earth = new Mesh(
    new SphereGeometry(1, 96, 64),
    new ShaderMaterial({ vertexShader: earthVertex, fragmentShader: earthFragment, uniforms: { dayMap: { value: dayMap }, nightMap: { value: nightMap }, heightMap: { value: heightMap }, sunDir: { value: sunDir }, time } }),
  );
  const spin = new Group();
  spin.add(earth);
  scene.add(spin);

  scene.add(new Mesh(
    new SphereGeometry(1.16, 64, 48),
    new ShaderMaterial({ vertexShader: earthVertex, fragmentShader: airFragment, uniforms: { sunDir: { value: sunDir } }, side: BackSide, blending: AdditiveBlending, transparent: true, depthWrite: false }),
  ));
  scene.add(makeStars());
  const sunBall = new Mesh(
    new SphereGeometry(0.235, 64, 48),
    new ShaderMaterial({ vertexShader: earthVertex, fragmentShader: sunFragment, uniforms: { time, fade }, transparent: true }),
  );
  const corona = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({ vertexShader: coronaVertex, fragmentShader: coronaFragment, uniforms: { time, fade }, transparent: true, depthWrite: false, blending: AdditiveBlending }),
  );
  corona.scale.setScalar(2);
  corona.renderOrder = -1;
  scene.add(corona, sunBall);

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
  let distance = 6, shift = 0.12;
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
    camera.setViewOffset(width, height, -width * shift, 0, width, height);
    camera.updateMatrixWorld();

    sunBall.position.copy(sunDir).multiplyScalar(SUN_DISTANCE);
    corona.position.copy(sunBall.position);
    corona.quaternion.copy(camera.quaternion);
    const toCamera = p.copy(camera.position).normalize().dot(sunDir);
    fade.value = 1 - Math.min(1, Math.max(0, (toCamera - 0.3) / 0.25));
    renderer.render(scene, camera);

    const eye = camera.position;
    const taken: Array<[number, number, number, number]> = [];
    for (const mark of marks) {
      p.copy(mark.local).applyMatrix4(spin.matrixWorld);
      const facing = p.x * eye.x + p.y * eye.y + p.z * eye.z > 1.06;
      p.project(camera);
      const x = ((p.x + 1) / 2) * width, y = ((1 - p.y) / 2) * height;
      mark.el.style.transform = `translate(${x}px, ${y}px)`;
      mark.el.classList.toggle('is-hidden', !facing);
      if (!facing) continue;
      // Leave out a name that would cover another one. Its dot and card stay.
      const [dx, dy] = LABEL_SPOT[mark.city.id];
      const w = mark.label.offsetWidth, cx = x + dx * (w / 2 + 10), cy = y + dy * 21;
      const box: [number, number, number, number] = [cx - w / 2, cy - 11, cx + w / 2, cy + 11];
      const clash = taken.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]);
      mark.el.classList.toggle('no-name', clash);
      if (!clash) taken.push(box);
    }
    p.copy(sunBall.position).project(camera);
    const sx = ((p.x + 1) / 2) * width, sy = ((1 - p.y) / 2) * height;
    sunLabel.style.transform = `translate(${sx}px, ${sy}px)`;
    sunLabel.style.opacity = String(fade.value);
  }

  new ResizeObserver(() => {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const t = Math.tan(15 * RAD);
    // On a phone the Earth gets as much of the width as the Sun can spare.
    const phone = width < 560;
    shift = phone ? 0.135 : 0.12;
    distance = Math.max((phone ? 1.24 : 1.32) / t, (phone ? 1.62 : 1.9) / (t * camera.aspect));
    request();
  }).observe(host);

  // Clouds and the Sun move slowly, but only while someone can see them.
  let seen = true, before = 0;
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; }).observe(host);
  const loop = (now: number): void => {
    requestAnimationFrame(loop);
    if (!seen || still.matches || now - before < FRAME_MS) return;
    time.value += Math.min(now - before, 100) / 1000;
    before = now;
    request();
  };
  requestAnimationFrame(loop);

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
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const ink = dot.getContext('2d')!;
  ink.fillStyle = '#fff';
  ink.arc(16, 16, 14, 0, Math.PI * 2);
  ink.fill();
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  return new Points(g, new PointsMaterial({ map: new CanvasTexture(dot), size: 1.5 * Math.min(devicePixelRatio, 2.5), sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false }));
}
