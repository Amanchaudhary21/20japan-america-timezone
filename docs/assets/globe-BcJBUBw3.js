import{a as e,c as t,d as n,g as r,h as i,l as a,m as o,n as s,o as c,r as l,s as u,t as d,u as f}from"./stars-BG4CL9El.js";var p=Math.PI/180,m=Math.PI*2,h=.6,g=.9,_=4.7,v=3.1,ee=23.439*p,te=1e3/30,y=Math.tan(15*p),b={az:90,el:58},x=`
  varying vec2 vUv; varying vec3 vNormalW; varying vec3 vView; varying vec3 vLocal;
  void main() {
    vUv = uv;
    vLocal = position;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`,S=`
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float value(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * value(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }`,ne=`
  uniform sampler2D dayMap; uniform sampler2D nightMap; uniform sampler2D heightMap;
  uniform vec3 sunDir; uniform vec3 axis; uniform float time;
  varying vec2 vUv; varying vec3 vNormalW; varying vec3 vView; varying vec3 vLocal;
  ${S}
  float cloudAt(vec3 p) {
    vec3 q = p * vec3(2.6, 4.2, 2.6) + vec3(time * 0.006, 0.0, time * 0.004);
    float warp = fbm(q);
    return smoothstep(0.46, 0.76, fbm(q * 1.4 + warp * 1.7));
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
    // Colours of a real photo from space: brown and olive land, dark navy sea.
    vec3 land = pow(tex, vec3(0.74)) * vec3(1.06, 0.96, 0.84);
    vec3 sea = vec3(0.055, 0.135, 0.245) + tex * vec3(0.10, 0.22, 0.24);
    vec3 ground = mix(land, sea, water);
    vec3 dayColor = ground * (0.42 + 1.02 * shade);

    vec3 lights = texture2D(nightMap, vUv).rgb;
    float glow = smoothstep(0.10, 0.75, lights.r);
    vec3 nightColor = ground * vec3(0.24, 0.27, 0.36) + vec3(0.0, 0.012, 0.035) + vec3(1.0, 0.72, 0.36) * glow * 1.5;

    float shine = pow(max(dot(reflect(-sunDir, n), vView), 0.0), 60.0);
    dayColor += vec3(1.0, 0.88, 0.68) * shine * water * 0.5;

    float cloud = cloudAt(vLocal) * 0.9;
    float shadow = cloudAt(normalize(vLocal + vec3(0.012, 0.006, 0.0))) * 0.25;
    dayColor = mix(dayColor * (1.0 - shadow), vec3(0.95, 0.96, 0.97) * (0.40 + 0.62 * max(light, 0.0)), cloud);
    nightColor = mix(nightColor, vec3(0.055, 0.075, 0.125), cloud * 0.6);

    vec3 color = mix(nightColor, dayColor, day);
    float dusk = smoothstep(-0.14, 0.02, light) * (1.0 - smoothstep(0.02, 0.26, light));
    color += vec3(0.34, 0.15, 0.06) * dusk * (0.35 + 0.5 * cloud);
    float rim = pow(1.0 - max(dot(n, vView), 0.0), 2.8);
    color += vec3(0.36, 0.54, 0.80) * rim * (0.12 + 0.55 * day);
    gl_FragColor = vec4(color, 1.0);
  }`,re=`
  uniform float time;
  varying vec3 vNormalW; varying vec3 vView; varying vec3 vLocal;
  ${S}
  void main() {
    vec3 p = normalize(vLocal);
    float flow = fbm(p * 4.0 + vec3(0.0, time * 0.05, 0.0));
    float cells = fbm(p * 15.0 + flow * 3.0 + time * 0.07);
    float heat = smoothstep(0.12, 0.72, cells);
    float spots = smoothstep(0.24, 0.18, fbm(p * 3.1 + 9.0 + time * 0.01));
    float face = max(dot(normalize(vNormalW), vView), 0.0);
    // Deep red-orange in the middle, golden towards the edge, as in NASA photos of the Sun.
    float r = sqrt(max(1.0 - face * face, 0.0));
    vec3 color = mix(vec3(0.68, 0.17, 0.03), vec3(0.77, 0.28, 0.06), smoothstep(0.0, 0.5, r));
    color = mix(color, vec3(0.84, 0.47, 0.08), smoothstep(0.45, 0.80, r));
    color = mix(color, vec3(0.89, 0.66, 0.23), smoothstep(0.78, 0.94, r));
    color = mix(color, vec3(0.98, 0.86, 0.53), smoothstep(0.92, 1.0, r));
    color *= 0.86 + 0.28 * heat;
    color += vec3(0.30, 0.17, 0.03) * pow(heat, 3.0) * (1.0 - r * 0.6);
    color = mix(color, vec3(0.42, 0.08, 0.01), spots * 0.3);
    gl_FragColor = vec4(color, 1.0);
  }`,ie=`
  varying vec2 vPos;
  void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,ae=`
  uniform float time; varying vec2 vPos;
  ${S}
  void main() {
    float r = length(vPos) * 2.0;
    vec2 dir = vPos / max(length(vPos), 1e-4);
    float rays = fbm(vec3(dir * 3.2, r * 1.6 - time * 0.10)) * 0.65 + fbm(vec3(dir * 9.0, time * 0.05)) * 0.35;
    float edge = 1.0 - smoothstep(0.35, 0.95, r);
    float halo = exp(-r * 4.6) * 2.1 + exp(-r * 2.3) * rays * 0.95;
    vec3 color = mix(vec3(0.72, 0.15, 0.07), vec3(0.95, 0.36, 0.12), exp(-r * 3.4) * 1.5);
    gl_FragColor = vec4(color * halo * edge, 1.0);
  }`,oe=`
  uniform vec3 sunDir; varying vec3 vNormalW; varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormalW);
    float edge = pow(clamp(dot(-n, vView) * 1.9, 0.0, 1.0), 2.6);
    float lit = smoothstep(-0.35, 0.5, dot(n, sunDir));
    gl_FragColor = vec4(vec3(0.34, 0.52, 0.80) * edge * (0.08 + 0.62 * lit), 1.0);
  }`,se=`
  uniform float head; varying vec2 vUv;
  void main() {
    float behind = fract(head - vUv.x);
    float glow = 0.26 + 0.74 * exp(-behind * 5.0);
    gl_FragColor = vec4(mix(vec3(0.42, 0.52, 0.86), vec3(0.62, 0.84, 1.0), glow), glow);
  }`;async function C(S,C){let w=new l({antialias:!0});w.setClearColor(461592),w.setPixelRatio(Math.min(devicePixelRatio,2));let T=new o,[E,D,O]=await Promise.all([T.loadAsync(`./earth-day.jpg`),T.loadAsync(`./earth-night.jpg`),T.loadAsync(`./earth-height.jpg`)]);for(let e of[E,D,O])e.anisotropy=Math.min(8,w.capabilities.getMaxAnisotropy());let k=w.domElement;k.setAttribute(`aria-hidden`,`true`),S.append(k);let A=new a,j=new u(30,1,.05,100),M=new r(-1,0,0),N={value:0},P=new e,F=new e,I=new e;P.scale.setScalar(g),F.rotation.x=-ee;let ce=new r(0,1,0).applyEuler(F.rotation);I.add(new c(new n(1,96,64),new f({vertexShader:x,fragmentShader:ne,uniforms:{dayMap:{value:E},nightMap:{value:D},heightMap:{value:O},sunDir:{value:M},axis:{value:ce},time:N}}))),F.add(I),P.add(F,new c(new n(1.16,64,48),new f({vertexShader:x,fragmentShader:oe,uniforms:{sunDir:{value:M}},side:1,blending:2,transparent:!0,depthWrite:!1}))),A.add(P,d());let le=new c(new n(h,64,48),new f({vertexShader:x,fragmentShader:re,uniforms:{time:N}})),L=new c(new t(1,1),new f({vertexShader:ie,fragmentShader:ae,uniforms:{time:N},transparent:!0,depthWrite:!1,blending:2}));L.scale.setScalar(h*7),L.renderOrder=-1;let R={value:0},z=new c(new i(1,.0045,8,240),new f({vertexShader:x,fragmentShader:se,uniforms:{head:R},transparent:!0,depthWrite:!1}));z.scale.set(_,v,4),z.rotation.x=-Math.PI/2,A.add(L,le,z);let B=s(S,C),V={...b},H={lat:0,lon:0,path:0},U=1,W=1,G=!1,ue=matchMedia(`(prefers-reduced-motion: reduce)`),K=new r,q=new r,J=new r,Y=new r,X=new r;function Z(){G||(G=!0,requestAnimationFrame(tt))}function de(){let e=H.path+Math.PI;M.set(-Math.cos(e),0,Math.sin(e));let t=1/Math.hypot(Math.cos(e)/_,Math.sin(e)/v);P.position.copy(M).multiplyScalar(-t),K.copy(M).applyAxisAngle(Y.set(1,0,0),ee),I.rotation.y=Math.atan2(-K.z,K.x)-H.lon*p,P.updateMatrixWorld(),R.value=Math.atan2(-P.position.z/v,P.position.x/_)/m}function et(){Y.set(0,1,0).cross(q).normalize(),X.crossVectors(q,Y);let e=Math.min(84,U*.2),t=e=>({x:e.dot(Y),y:e.dot(X),z:e.dot(q)}),n=Array.from({length:48},(e,n)=>{let r=n/48*m;return t(K.set(Math.cos(r)*_,0,Math.sin(r)*v))}),r=t(P.position),i=_*1.5,a=120,o=0,s=0;for(let t=0;t<18;t++){let t=(i+a)/2,c=1/0,l=-1/0,u=1/0,d=-1/0,f=(e,n,r,i)=>{let a=W/2/y/(t-e.z);c=Math.min(c,e.x*a-n*a-r),l=Math.max(l,e.x*a+n*a+r),u=Math.min(u,e.y*a-n*a-i),d=Math.max(d,e.y*a+n*a+i)};for(let e of n)f(e,0,4,4);f(r,g,e,24),l-c<U-12&&d-u<W-12?(a=t,o=(c+l)/2,s=(u+d)/2):i=t}return{far:a,x:o,y:s}}function tt(){G=!1,de(),function(e,t){let n=t.az*p,r=t.el*p;return e.set(Math.cos(r)*Math.cos(n),Math.sin(r),-Math.cos(r)*Math.sin(n))}(q,V);let e=et();j.position.copy(q).multiplyScalar(e.far),j.lookAt(J),j.setViewOffset(U,W,e.x,-e.y,U,W),j.updateMatrixWorld(),L.quaternion.copy(j.quaternion),w.render(A,j);let t=h/(e.far*y)*(W/2);B.placeSun(j,J,t,1,U,W),B.place(j,I,P.position,g,U,W)}new ResizeObserver(()=>{U=Math.max(1,S.clientWidth),W=Math.max(1,S.clientHeight),w.setSize(U,W,!1),j.aspect=U/W,j.updateProjectionMatrix(),Z()}).observe(S);let nt=!0,Q=0;new IntersectionObserver(([e])=>{nt=e.isIntersecting}).observe(S);let rt=e=>{if(requestAnimationFrame(rt),!nt||S.hidden||ue.matches||e-Q<te)return;let t=Math.min(e-Q,100)/1e3;Q=e,N.value+=t,Z()};requestAnimationFrame(rt);let $=null;k.addEventListener(`pointerdown`,e=>{$={x:e.clientX,y:e.clientY},k.setPointerCapture(e.pointerId)}),k.addEventListener(`pointermove`,e=>{$&&(V.az-=(e.clientX-$.x)*.4,e.pointerType!==`touch`&&(V.el=Math.max(35,Math.min(80,V.el+(e.clientY-$.y)*.3))),$={x:e.clientX,y:e.clientY},Z())});let it=()=>{$=null};return k.addEventListener(`pointerup`,it),k.addEventListener(`pointercancel`,it),{update(e){H=e,Z()},home(){Object.assign(V,b),Z()},select:B.select,labels(e,t){B.labels(e,t),Z()}}}export{C as createGlobe};