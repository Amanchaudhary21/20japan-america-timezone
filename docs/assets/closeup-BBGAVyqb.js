import{a as e,d as t,f as n,g as r,i,l as a,m as o,n as s,o as c,p as l,r as u,s as d,t as f,u as p}from"./stars-BG4CL9El.js";import{t as m}from"./index-Bj743_XK.js";var h=Math.PI/180,g=192,_={az:270,el:62},v=`
  varying vec2 vUv; varying vec3 vNormalW; varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`,y=`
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
  }`,b=`
  uniform vec3 sunDir; varying vec3 vNormalW; varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormalW);
    float edge = pow(clamp(dot(-n, vView) * 1.9, 0.0, 1.0), 2.6);
    float lit = smoothstep(-0.35, 0.5, dot(n, sunDir));
    gl_FragColor = vec4(vec3(0.32, 0.60, 1.0) * edge * (0.10 + lit), 1.0);
  }`;async function x(n,i){let l=new u({antialias:!0});l.setClearColor(461592),l.setPixelRatio(Math.min(devicePixelRatio,2));let x=new o,[C,w]=await Promise.all([x.loadAsync(`./earth-day.jpg`),x.loadAsync(`./earth-night.jpg`)]);for(let e of[C,w])e.anisotropy=Math.min(8,l.capabilities.getMaxAnisotropy());let T=l.domElement;T.setAttribute(`aria-hidden`,`true`),n.append(T);let E=new a,D=new d(30,1,.1,100),O=new r(-1,0,0),k=new c(new t(1,96,64),new p({vertexShader:v,fragmentShader:y,uniforms:{dayMap:{value:C},nightMap:{value:w},sunDir:{value:O}}})),A=new e;A.add(k),E.add(A),E.add(new c(new t(1.16,64,48),new p({vertexShader:v,fragmentShader:b,uniforms:{sunDir:{value:O}},side:1,blending:2,transparent:!0,depthWrite:!1}))),E.add(f());let j=S();E.add(j);let M=s(n,i),N={..._},P={..._},F=6,I=1,L=1,R=!1,z=matchMedia(`(prefers-reduced-motion: reduce)`),B=new r,V=new r;function H(){R||(R=!0,requestAnimationFrame(U))}function U(){R=!1;let e=((P.az-N.az+540)%360+360)%360-180,t=P.el-N.el;if(Math.abs(e)+Math.abs(t)>.05){let n=z.matches?1:.14;N.az+=e*n,N.el+=t*n,H()}let n=N.az*h,r=N.el*h;D.position.set(F*Math.cos(r)*Math.cos(n),F*Math.sin(r),-F*Math.cos(r)*Math.sin(n)),D.lookAt(0,0,0),D.setViewOffset(I,L,-I*.12,0,I,L),D.updateMatrixWorld(),j.position.copy(O).multiplyScalar(2);let i=B.copy(D.position).normalize().dot(O);j.material.opacity=1-Math.min(1,Math.max(0,(i-.3)/.25)),l.render(E,D);let a=.21/(D.position.distanceTo(j.position)*Math.tan(15*h))*(L/2);M.placeSun(D,j.position,a,j.material.opacity,I,L),M.place(D,A,V,1,I,L)}new ResizeObserver(()=>{I=Math.max(1,n.clientWidth),L=Math.max(1,n.clientHeight),l.setSize(I,L,!1),D.aspect=I/L;let e=Math.tan(15*h);F=Math.max(1.32/e,1.9/(e*D.aspect)),H()}).observe(n);let W=null;T.addEventListener(`pointerdown`,e=>{W={x:e.clientX,y:e.clientY},T.setPointerCapture(e.pointerId)}),T.addEventListener(`pointermove`,e=>{W&&(P.az-=(e.clientX-W.x)*.4,e.pointerType!==`touch`&&(P.el=Math.max(-60,Math.min(80,P.el+(e.clientY-W.y)*.3))),W={x:e.clientX,y:e.clientY},H())});let G=()=>{W=null};return T.addEventListener(`pointerup`,G),T.addEventListener(`pointercancel`,G),{update(e){let t=e.lat*h,n=g*h;O.set(Math.cos(t)*Math.cos(n),Math.sin(t),-Math.cos(t)*Math.sin(n)),A.rotation.y=(g-e.lon)*h,A.updateMatrixWorld(),H()},focus(e,t){let n=m.find(t=>t.id===e);P.az=n.lon+g-t.lon,P.el=28,H()},home(){Object.assign(P,_),H()},select:M.select,labels(e,t){M.labels(e,t),H()}}}function S(){let e=document.createElement(`canvas`);e.width=e.height=512;let t=e.getContext(`2d`),r=t.createRadialGradient(256,256,0,256,256,256);r.addColorStop(0,`rgba(255,214,120,1)`),r.addColorStop(.3,`rgba(255,170,60,.62)`),r.addColorStop(.55,`rgba(255,120,30,.18)`),r.addColorStop(1,`rgba(255,90,10,0)`),t.fillStyle=r,t.fillRect(0,0,512,512);let a=t.createRadialGradient(256,256,0,256,256,92.16);a.addColorStop(0,`#fffdf0`),a.addColorStop(.6,`#ffe9a6`),a.addColorStop(.92,`#ffc247`),a.addColorStop(1,`rgba(255,180,60,0)`),t.fillStyle=a,t.fillRect(0,0,512,512);let o=new n(new l({map:new i(e),transparent:!0,depthWrite:!1,blending:2}));return o.scale.setScalar(1.2),o}export{x as createCloseup};