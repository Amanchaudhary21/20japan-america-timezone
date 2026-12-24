import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, Mesh, PerspectiveCamera, PlaneGeometry,
  Points, PointsMaterial, Scene, ShaderMaterial, SphereGeometry, TextureLoader, TorusGeometry, Vector3, WebGLRenderer,
} from 'three';
import { CITIES, type CityId } from './cities';
import type { SunPosition } from './sun';

const RAD = Math.PI / 180;
const TURN = Math.PI * 2;
/*
 * World units. The real Sun is 109 times wider than the Earth and 215 of its own radii away,
 * which no screen can show, so the sizes are only in the right order: big Sun, small Earth, wide gap.
 */
const SUN_RADIUS = 1.15;
const EARTH_RADIUS = 0.3;
const ORBIT_RADIUS = 3.9;
/** Tilt of the Earth's axis. It keeps pointing the same way, which is what makes the seasons. */
const TILT = 23.439 * RAD;
/** Seconds for one trip around the Sun in the orbit view. */
const YEAR_SECONDS = 60;
const FLIGHT_SECONDS = 1.6;
const FRAME_MS = 1000 / 30;
const HALF_VIEW = Math.tan(15 * RAD);
const ORBIT_HOME = { az: 270, el: 36 };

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
  uniform vec3 sunDir; uniform vec3 axis; uniform float time;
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
    vec3 east = normalize(cross(axis, n) + 1e-5);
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
  uniform float time;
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
    gl_FragColor = vec4(color, 1.0);
  }`;

const coronaVertex = /* glsl */ `
  varying vec2 vPos;
  void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Light around the Sun: a soft halo with slow, uneven rays. */
const coronaFragment = /* glsl */ `
  uniform float time; varying vec2 vPos;
  ${noise}
  void main() {
    float r = length(vPos) * 2.0;
    vec2 dir = vPos / max(length(vPos), 1e-4);
    float rays = fbm(vec3(dir * 3.2, r * 1.6 - time * 0.10)) * 0.65 + fbm(vec3(dir * 9.0, time * 0.05)) * 0.35;
    float edge = 1.0 - smoothstep(0.35, 0.95, r);
    float halo = exp(-r * 4.6) * 2.1 + exp(-r * 2.3) * rays * 0.95;
    vec3 color = mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.80, 0.40), exp(-r * 3.4) * 1.5);
    gl_FragColor = vec4(color * halo * edge, 1.0);
  }`;

const airFragment = /* glsl */ `
  uniform vec3 sunDir; varying vec3 vNormalW; varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormalW);
    float edge = pow(clamp(dot(-n, vView) * 1.9, 0.0, 1.0), 2.6);
    float lit = smoothstep(-0.35, 0.5, dot(n, sunDir));
    gl_FragColor = vec4(vec3(0.32, 0.60, 1.0) * edge * (0.10 + lit), 1.0);
  }`;

/** The path of the Earth, brightest just behind it. */
const pathFragment = /* glsl */ `
  uniform float head; uniform float fade; varying vec2 vUv;
  void main() {
    float behind = fract(head - vUv.x);
    float glow = 0.26 + 0.74 * exp(-behind * 5.0);
    gl_FragColor = vec4(mix(vec3(0.42, 0.52, 0.86), vec3(0.62, 0.84, 1.0), glow), glow * fade);
  }`;

/** Where each name sits next to its dot: right, left, above or below. */
const LABEL_SPOT: Record<CityId, [number, number]> = {
  jp: [1, 0], ny: [1, 0], ch: [0, -1], dn: [0, 1], la: [-1, 0], np: [1, 0],
};

/** The whole orbit around the Sun, or the Earth close up with the places on it. */
export type View = 'orbit' | 'earth';

export interface Globe {
  update(sun: SunPosition): void;
  focus(id: CityId): void;
  show(view: View): void;
  select(id: CityId): void;
  labels(names: Record<CityId, string>, sun: string, earth: string): void;
}

export async function createGlobe(host: HTMLElement, onPick: (id: CityId) => void, onView: (view: View) => void): Promise<Globe> {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setClearColor(0x070b18);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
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
  const camera = new PerspectiveCamera(30, 1, 0.05, 100);
  const sunDir = new Vector3(-1, 0, 0);
  const time = { value: 0 };

  // planet moves along the orbit, tilt leans the axis, spin is the daily turn.
  const planet = new Group(), tilt = new Group(), spin = new Group();
  planet.scale.setScalar(EARTH_RADIUS);
  tilt.rotation.x = -TILT;
  const axis = new Vector3(0, 1, 0).applyEuler(tilt.rotation);
  spin.add(new Mesh(
    new SphereGeometry(1, 96, 64),
    new ShaderMaterial({ vertexShader: earthVertex, fragmentShader: earthFragment, uniforms: { dayMap: { value: dayMap }, nightMap: { value: nightMap }, heightMap: { value: heightMap }, sunDir: { value: sunDir }, axis: { value: axis }, time } }),
  ));
  tilt.add(spin);
  planet.add(tilt, new Mesh(
    new SphereGeometry(1.16, 64, 48),
    new ShaderMaterial({ vertexShader: earthVertex, fragmentShader: airFragment, uniforms: { sunDir: { value: sunDir } }, side: BackSide, blending: AdditiveBlending, transparent: true, depthWrite: false }),
  ));
  scene.add(planet, makeStars());

  const sunBall = new Mesh(
    new SphereGeometry(SUN_RADIUS, 64, 48),
    new ShaderMaterial({ vertexShader: earthVertex, fragmentShader: sunFragment, uniforms: { time } }),
  );
  const corona = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({ vertexShader: coronaVertex, fragmentShader: coronaFragment, uniforms: { time }, transparent: true, depthWrite: false, blending: AdditiveBlending }),
  );
  corona.scale.setScalar(SUN_RADIUS * 7);
  corona.renderOrder = -1;
  const head = { value: 0 }, pathFade = { value: 1 };
  const path = new Mesh(
    new TorusGeometry(ORBIT_RADIUS, 0.016, 8, 240),
    new ShaderMaterial({ vertexShader: earthVertex, fragmentShader: pathFragment, uniforms: { head, fade: pathFade }, transparent: true, depthWrite: false }),
  );
  path.rotation.x = -Math.PI / 2;
  scene.add(corona, sunBall, path);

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
  const earthLabel = document.createElement('button');
  earthLabel.type = 'button';
  earthLabel.className = 'earth-label';
  earthLabel.tabIndex = -1;
  earthLabel.addEventListener('click', () => show('earth'));
  layer.append(sunLabel, earthLabel);

  const orbitCam = { ...ORBIT_HOME };
  const earthCam = { az: 0, el: 20 };
  let mode: View = 'orbit';
  /** 0 is the orbit view, 1 is the Earth close up. */
  let flight = 0;
  /** How far the shown Earth has run ahead of its real place on the orbit, in radians. */
  let ahead = 0, aheadAtStart = 0;
  let now: SunPosition = { lat: 0, lon: 0, path: 0 };
  let tracked: CityId | null = null;
  let width = 1, height = 1;
  let queued = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const p = new Vector3(), from = new Vector3(), to = new Vector3(), look = new Vector3();
  const right = new Vector3(), up = new Vector3();

  function request(): void {
    if (!queued) { queued = true; requestAnimationFrame(render); }
  }

  function direction(out: Vector3, cam: { az: number; el: number }): Vector3 {
    const az = cam.az * RAD, el = cam.el * RAD;
    return out.set(Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az));
  }

  /** Puts the Earth on its orbit and turns it so that the real place has the Sun overhead. */
  function place(): void {
    const angle = now.path + Math.PI + ahead;
    planet.position.set(Math.cos(angle), 0, -Math.sin(angle)).multiplyScalar(ORBIT_RADIUS);
    sunDir.copy(planet.position).normalize().negate();
    p.copy(sunDir).applyAxisAngle(right.set(1, 0, 0), TILT);
    spin.rotation.y = Math.atan2(-p.z, p.x) - now.lon * RAD;
    planet.updateMatrixWorld();
    head.value = angle / TURN;
  }

  /** The nearest distance from which the whole orbit fits on the screen. */
  function orbitDistance(dir: Vector3): number {
    right.set(-dir.z, 0, dir.x).normalize().negate();
    up.crossVectors(dir, right);
    const room = EARTH_RADIUS + 0.12;
    let far = 0;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TURN;
      p.set(Math.cos(a) * ORBIT_RADIUS, 0, Math.sin(a) * ORBIT_RADIUS);
      const toward = p.dot(dir);
      far = Math.max(far,
        (Math.abs(p.dot(right)) + room) / (HALF_VIEW * camera.aspect) + toward,
        (Math.abs(p.dot(up)) + room + 0.35) / HALF_VIEW + toward);
    }
    return far;
  }

  function render(): void {
    queued = false;
    place();
    if (tracked) {
      const mark = marks.find((m) => m.city.id === tracked)!;
      p.copy(mark.local).applyMatrix4(spin.matrixWorld).sub(planet.position).normalize();
      earthCam.az = Math.atan2(-p.z, p.x) / RAD;
      earthCam.el = Math.max(-10, Math.min(40, Math.asin(p.y) / RAD));
      if (flight === 1) tracked = null;
    }
    const s = flight * flight * (3 - 2 * flight);
    direction(from, orbitCam);
    from.multiplyScalar(orbitDistance(from));
    direction(to, earthCam).multiplyScalar(EARTH_RADIUS * 1.3 / (HALF_VIEW * Math.min(1, camera.aspect))).add(planet.position);
    camera.position.lerpVectors(from, to, s);
    camera.lookAt(look.copy(planet.position).multiplyScalar(s));
    camera.updateMatrixWorld();
    corona.quaternion.copy(camera.quaternion);
    pathFade.value = 1 - s;
    path.visible = s < 1;
    renderer.render(scene, camera);

    const near = s > 0.85;
    layer.classList.toggle('is-near', near);
    if (near) placeMarks();
    else {
      under(sunLabel, sunBall.position, SUN_RADIUS);
      under(earthLabel, planet.position, EARTH_RADIUS);
    }
  }

  /** Writes a name just below a ball. */
  function under(el: HTMLElement, centre: Vector3, radius: number): void {
    p.copy(centre).project(camera);
    const size = (radius / (camera.position.distanceTo(centre) * HALF_VIEW)) * (height / 2);
    el.style.transform = `translate(${((p.x + 1) / 2) * width}px, ${((1 - p.y) / 2) * height + size}px)`;
  }

  function placeMarks(): void {
    const eye = p.copy(camera.position).sub(planet.position).divideScalar(EARTH_RADIUS).clone();
    const taken: Array<[number, number, number, number]> = [];
    for (const mark of marks) {
      p.copy(mark.local).applyMatrix4(spin.matrixWorld);
      const facing = look.copy(p).sub(planet.position).divideScalar(EARTH_RADIUS).dot(eye) > 1.06;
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
  }

  function show(view: View): void {
    if (view === 'earth' && mode === 'orbit') {
      // Fly back to the real place on the orbit, the short way round.
      ahead = Math.atan2(Math.sin(ahead), Math.cos(ahead));
      aheadAtStart = ahead / (1 - flight * flight * (3 - 2 * flight) || 1);
      if (!tracked) {
        // Look from the side, so that both day and night can be seen.
        const angle = now.path / RAD;
        earthCam.az = angle + 55;
        earthCam.el = 18;
      }
    }
    if (view === 'orbit') Object.assign(orbitCam, ORBIT_HOME);
    mode = view;
    if (still.matches) { flight = view === 'earth' ? 1 : 0; ahead = 0; }
    onView(view);
    request();
  }

  new ResizeObserver(() => {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    request();
  }).observe(host);

  // The orbit, clouds and Sun move only while someone can see them.
  let seen = true, before = 0;
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; }).observe(host);
  const loop = (at: number): void => {
    requestAnimationFrame(loop);
    const goal = mode === 'earth' ? 1 : 0;
    const flying = flight !== goal;
    if (!seen || still.matches || (!flying && at - before < FRAME_MS)) return;
    const dt = Math.min(at - before, 100) / 1000;
    before = at;
    time.value += dt;
    if (flying) {
      const step = dt / FLIGHT_SECONDS;
      flight = goal ? Math.min(1, flight + step) : Math.max(0, flight - step);
    }
    if (goal) ahead = aheadAtStart * (1 - flight * flight * (3 - 2 * flight));
    else ahead += (dt / YEAR_SECONDS) * TURN * (1 - flight);
    request();
  };
  requestAnimationFrame(loop);

  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    tracked = null;
    const cam = mode === 'earth' ? earthCam : orbitCam;
    cam.az -= (e.clientX - drag.x) * 0.4;
    // Vertical finger swipes scroll the page, so only a mouse or pen tilts the view.
    if (e.pointerType !== 'touch') cam.el = Math.max(mode === 'earth' ? -60 : 12, Math.min(80, cam.el + (e.clientY - drag.y) * 0.3));
    drag = { x: e.clientX, y: e.clientY };
    request();
  });
  const stop = (): void => { drag = null; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);

  return {
    update(sun) { now = sun; request(); },
    focus(id) { tracked = id; show('earth'); },
    show,
    select(id) { for (const m of marks) m.el.classList.toggle('is-base', m.city.id === id); },
    labels(names, sun, earthName) {
      for (const m of marks) { m.label.textContent = names[m.city.id]; m.el.title = m.city.en; }
      sunLabel.textContent = sun;
      earthLabel.textContent = earthName;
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
  return new Points(g, new PointsMaterial({ map: new CanvasTexture(dot), size: 1.5 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false }));
}
