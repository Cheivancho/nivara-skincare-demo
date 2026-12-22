import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/* =========================================================
   NIVARA · escenario 3D + scroll
   - Un solo escenario fijo: el scroll mueve la cámara por la gama.
   - Segundo visor (cajas) que se puede girar.
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (v, a, b) => clamp((v - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MODELS = 'assets/models/';
const IS_MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;

/* ---------------- Cabecera, menú, saltos ---------------- */
const nav = $('#nav');
const menu = $('#menu');
const toggle = $('.nav__toggle');
toggle.addEventListener('click', () => {
  const open = menu.hidden;
  menu.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
  document.body.classList.toggle('menu-open', open);
  document.body.style.overflow = open ? 'hidden' : '';
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { toggle.click(); toggle.focus(); } });
matchMedia('(min-width: 981px)').addEventListener('change', (m) => { if (m.matches && !menu.hidden) toggle.click(); });
menu.addEventListener('click', (e) => {
  if (e.target.closest('a')) {
    menu.hidden = true; toggle.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open'); document.body.style.overflow = '';
  }
});
const themed = $$('[data-header]');
const stageEl = $('#inicio');
themed.unshift(stageEl);
function updateHeader() {
  const y = 38;
  let theme = 'dark', solid = '0';
  for (const el of themed) {
    const r = el.getBoundingClientRect();
    if (r.top <= y && r.bottom > y) { theme = el.dataset.header || 'dark'; solid = el.dataset.solid === '0' || el === stageEl || el.id === 'cierre' ? '0' : '1'; }
  }
  if (nav.dataset.theme !== theme) nav.dataset.theme = theme;
  if (nav.dataset.solid !== solid) nav.dataset.solid = solid;
}

/* ---------------- Línea de tiempo del escenario (en vh) ---------------- */
const TL = { hero: 34, pull: 80, lineup: 36, per: 72, travel: 30, end: 44 };
const KP = TL.per / 95; // los tiempos de los paneles se escalan con la duración por producto
const T0 = TL.hero + TL.pull + TL.lineup; // inicio del primer producto
const prodStart = (i) => T0 + i * TL.per;
const TOTAL = T0 + 6 * TL.per + TL.end;
/* unidad estable: lvh (viewport grande) no cambia al ocultar/mostrar la barra del navegador y no deja ver la sección siguiente */
const UNIT = (window.CSS && CSS.supports && CSS.supports('height', '1lvh')) ? 'lvh' : 'vh';
stageEl.style.setProperty('--stage-h', TOTAL + 100 + UNIT);
const pinEl = $('#pin');
const vhPx = () => pinEl.offsetHeight || innerHeight;
let stageY = 0;
const measureStage = () => { stageY = stageEl.getBoundingClientRect().top + scrollY; };
measureStage(); addEventListener('resize', measureStage); addEventListener('load', measureStage);
const stageTop = () => stageY;
const goToVh = (vh) => scrollTo({ top: stageTop() + (vh / 100) * vhPx(), behavior: reduce ? 'auto' : 'smooth' });

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (a) {
    const id = a.getAttribute('href').slice(1);
    if (a.dataset.jump === 'gama' || id === 'gama') { e.preventDefault(); goToVh(prodStart(0) + 48); return; }
    if (id === 'inicio') { e.preventDefault(); scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); return; }
    const t = document.getElementById(id);
    if (t) { e.preventDefault(); scrollTo({ top: t.getBoundingClientRect().top + scrollY, behavior: reduce ? 'auto' : 'smooth' }); }
  }
  const b = e.target.closest('[data-go]');
  if (b) goToVh(prodStart(+b.dataset.go) + 48);
});

/* ---------------- Frase que se enciende con el scroll ---------------- */
const stmt = $('#statement');
const words = [];
if (stmt) {
  const text = stmt.textContent.trim();
  stmt.setAttribute('aria-label', text);
  stmt.textContent = '';
  text.split(/\s+/).forEach((w, i, arr) => {
    const s = document.createElement('span');
    s.className = 'w'; s.textContent = w; s.setAttribute('aria-hidden', 'true');
    stmt.append(s, i < arr.length - 1 ? ' ' : '');
    words.push(s);
  });
}
function updateStatement() {
  if (!words.length || reduce) return;
  const r = stmt.getBoundingClientRect();
  const p = clamp((innerHeight * 0.88 - r.top) / (innerHeight * 0.5));
  const n = words.length;
  words.forEach((w, i) => w.style.setProperty('--k', clamp(p * (n + 6) - i, 0, 1).toFixed(3)));
}

/* ---------------- Rutina ---------------- */
const STEPS = {
  am: [
    { w: 'Limpiar', n: 'Gentle Cleanser', img: 'p-cleanser', t: 'Limpia sin resecar.' },
    { w: 'Equilibrar', n: 'Balance Toner', img: 'p-toner', t: 'Prepara la piel para lo que sigue.' },
    { w: 'Tratar', n: 'Glow Serum', img: 'p-serum', t: 'Una dosis precisa con gotero.' },
    { w: 'Proteger', n: 'Barrier Cream', img: 'p-cream', t: 'Cuida la barrera de la piel.' },
  ],
  pm: [
    { w: 'Limpiar', n: 'Gentle Cleanser', img: 'p-cleanser', t: 'Limpia sin resecar.' },
    { w: 'Equilibrar', n: 'Balance Toner', img: 'p-toner', t: 'Prepara la piel para lo que sigue.' },
    { w: 'Tratar', n: 'Glow Serum', img: 'p-serum', t: 'Una dosis precisa con gotero.' },
    { w: 'Nutrir', n: 'Night Cream', img: 'p-night', t: 'Cierra la rutina antes de dormir.' },
  ],
};
const stepsEl = $('#steps');
const seg = $('.seg');
let routineTimer = 0;
function paintSteps(mode) {
  stepsEl.innerHTML = STEPS[mode].map((s, i) => `
    <li class="step">
      <span class="step__n">${i + 1}</span>
      <div class="step__img"><img src="assets/img/${s.img}.webp" alt="${s.n}" loading="lazy"></div>
      <p class="step__what">${s.w}</p>
      <h3>${s.n}</h3>
      <p>${s.t}</p>
    </li>`).join('');
}
function setMode(mode, focus) {
  if (seg.dataset.mode === mode) return;
  seg.dataset.mode = mode;
  $$('[role=tab]', seg).forEach((b) => {
    const on = b.dataset.mode === mode;
    b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  });
  stepsEl.setAttribute('aria-labelledby', mode === 'am' ? 't-am' : 't-pm');
  clearTimeout(routineTimer);
  if (reduce) { paintSteps(mode); return; }
  $$('.step', stepsEl).forEach((s, i) => { s.style.transitionDelay = i * 35 + 'ms'; s.classList.add('out'); });
  routineTimer = setTimeout(() => {
    paintSteps(mode);
    const items = $$('.step', stepsEl);
    items.forEach((s, i) => { s.style.transitionDelay = i * 45 + 'ms'; s.classList.add('out'); });
    requestAnimationFrame(() => requestAnimationFrame(() => items.forEach((s) => s.classList.remove('out'))));
  }, 240);
}
seg.dataset.mode = 'am';
paintSteps('am');
$$('[role=tab]', seg).forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
seg.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setMode(seg.dataset.mode === 'am' ? 'pm' : 'am', true); }
});

/* =========================================================
   3D común
   ========================================================= */
function makeRenderer(canvas, alpha) {
  /* en móviles reales WebGL puede negar el contexto con MSAA o con "alto rendimiento": se reintenta con opciones más modestas */
  const tries = [
    { antialias: true, powerPreference: 'high-performance' },
    { antialias: false, powerPreference: 'default' },
    { antialias: false, powerPreference: 'low-power', precision: 'mediump' },
  ];
  let r = null, last;
  for (const o of tries) {
    try { r = new THREE.WebGLRenderer({ canvas, alpha, ...o }); if (r.getContext() && !r.getContext().isContextLost()) break; r.dispose(); r = null; } catch (e) { last = e; r = null; }
  }
  if (!r) throw last || new Error('Sin WebGL');
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.NeutralToneMapping;
  r.toneMappingExposure = 1.0;
  return r;
}

/* Entorno de estudio: cuarto navy, ventanas blancas y paneles en los dos colores de la marca. */
function makeEnv(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(12, 7, 12), new THREE.MeshBasicMaterial({ color: 0x0a1c70, side: THREE.BackSide })));
  const panel = (hex, w, h, pos, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(...pos); m.lookAt(0, 0.4, 0); s.add(m);
  };
  panel(0xffffff, 3.4, 2.6, [-3.6, 2.0, 3.2], 7);   // ventana principal izquierda
  panel(0xffffff, 2.2, 3.2, [4.0, 1.2, 3.0], 3.2);  // relleno derecha
  panel(0xffffff, 7.0, 1.4, [0.0, 3.2, 0.5], 3.4);  // tira superior
  panel(0xff2a24, 3.2, 3.2, [4.6, 0.6, -3.0], 3.0); // rojo detrás
  panel(0x3f78ff, 3.6, 3.2, [-4.6, 0.4, -3.2], 3.4);// cobalto detrás
  panel(0x2c58e0, 5.0, 2.0, [0, -2.6, 2.0], 1.0);   // rebote del suelo
  /* algunas GPU móviles no pueden renderizar a texturas de coma flotante: sin entorno, la escena sigue viéndose con las luces */
  try { const rt = pm.fromScene(s, 0.035); pm.dispose(); return rt.texture; } catch (e) { console.warn('Entorno no disponible', e); try { pm.dispose(); } catch (_) {} return null; }
}

function addLights(scene, noEnv) {
  if (noEnv) { scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a2a80, 1.6)); }
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-0.6, 0.9, 1.4); scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.7); fill.position.set(1.2, 0.3, 1.0); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x6f9bff, 2.4); rimL.position.set(-1.0, 0.5, -0.9); scene.add(rimL);
  const rimR = new THREE.DirectionalLight(0xff4a44, 1.6); rimR.position.set(1.0, 0.5, -0.9); scene.add(rimR);
}

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const modelCache = new Map();
/* Descarga con progreso, tiempo límite y reintentos: en datos móviles lentos una petición puede quedarse colgada para siempre. */
async function fetchBuffer(url, onProgress, timeout) {
  const ctl = new AbortController();
  let timer; const arm = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), timeout); }; arm();
  try {
    const res = await fetch(url, { signal: ctl.signal, cache: 'force-cache' });
    if (!res.ok) throw new Error(res.status + ' ' + url);
    const total = +res.headers.get('content-length') || 0;
    if (!res.body || !res.body.getReader) { const b = await res.arrayBuffer(); onProgress && onProgress(1); return b; }
    const rd = res.body.getReader(); const parts = []; let got = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value); got += value.length;
      arm();
      if (onProgress && total) onProgress(Math.min(0.99, got / total));
    }
    const out = new Uint8Array(got); let o = 0; for (const c of parts) { out.set(c, o); o += c.length; }
    onProgress && onProgress(1);
    return out.buffer;
  } finally { clearTimeout(timer); }
}
async function loadGlb(file, onProgress) {
  let err;
  for (let a = 0; a < 3; a++) {
    try {
      const buf = await fetchBuffer(MODELS + file, onProgress, a === 0 ? 25000 : 40000);
      return await loader.parseAsync(buf, MODELS);
    } catch (e) { err = e; onProgress && onProgress(0); await new Promise((r) => setTimeout(r, 600 * (a + 1))); }
  }
  throw err;
}
const loadModel = (file, onProgress) => {
  if (!modelCache.has(file)) {
    const p = loadGlb(file, onProgress);
    p.catch(() => modelCache.delete(file)); // un fallo no queda en caché: se puede reintentar
    modelCache.set(file, p);
  }
  return modelCache.get(file);
};

/* Reflejo: espejo vertical fiel del producto (mismo material y etiqueta), solo cara frontal con profundidad
   para que no se superpongan caras internas, y degradado de opacidad que se apaga hacia abajo. */
function reflectMat(src, fade) {
  const m = src.clone();
  const glass = !!(src.userData && src.userData.isGlass);
  m.transparent = true; m.opacity = glass ? 0.3 : 0.4; m.depthWrite = true; m.side = THREE.FrontSide;
  m.transmission = 0; m.envMapIntensity = (src.envMapIntensity || 1) * 0.8;
  const prev = src.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uFade = { value: fade };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFy = (modelMatrix * vec4(transformed,1.0)).y;');
    sh.fragmentShader = ('uniform float uFade;\n' + sh.fragmentShader)
      .replace('#include <common>', '#include <common>\nvarying float vFy;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= pow(1.0 - smoothstep(0.0, uFade, -vFy), 1.6);');
  };
  m.customProgramCacheKey = () => 'nvr' + (src.customProgramCacheKey ? src.customProgramCacheKey() : '');
  m.needsUpdate = true;
  return m;
}
function mirrorOf(obj, height) {
  const fade = Math.max(0.05, (height || 0.15) * 0.62);
  const c = obj.clone(true);
  c.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((x) => reflectMat(x, fade)) : reflectMat(o.material, fade);
    o.renderOrder = 1; o.castShadow = false;
  });
  const wrap = new THREE.Group(); c.scale.y = -1; wrap.add(c);
  return wrap;
}
let shadowTex;
function shadowPlane(radius) {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(0,4,30,.85)'); gr.addColorStop(0.55, 'rgba(0,4,30,.35)'); gr.addColorStop(1, 'rgba(0,4,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    shadowTex = new THREE.CanvasTexture(c); shadowTex.colorSpace = THREE.SRGBColorSpace;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 3.6, radius * 3.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.0006; m.renderOrder = 0;
  return m;
}
const labelCache = new Map();
function labelTex(name) {
  if (!labelCache.has(name)) {
    const t = new THREE.TextureLoader().load('assets/tex/' + name);
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
    labelCache.set(name, t);
  }
  return labelCache.get(name);
}
/* Los .blend no traen UV: las etiquetas se proyectan en Blender (script) y aquí se mezclan con el color del envase. */
function tuneMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach((m) => {
      const ud = m.userData || {};
      const wasGlass = m.transmission > 0;
      m.envMapIntensity = wasGlass ? 1.15 : 1.0;
      /* La transmisión real obliga a renderizar la escena dos veces: se sustituye por vidrio oscuro con barniz. */
      if (wasGlass) { m.userData.isGlass = true; m.transmission = 0; m.thickness = 0; m.clearcoat = 1; m.clearcoatRoughness = 0.08; m.roughness = Math.min(m.roughness ?? 0.2, 0.22); m.color.setRGB(0.05, 0.08, 0.24); }
      if (!ud.nv_label) return;
      if (!ud.nv_body) { // vidrio esmerilado: el exportador solo dejó la capa de la etiqueta
        m.userData.isGlass = true; m.transmission = 0; m.clearcoat = 1; m.clearcoatRoughness = 0.08; m.roughness = 0.2; m.metalness = 0;
        m.color.setRGB(0.05, 0.08, 0.24); m.envMapIntensity = 1.2;
      }
      m.map = labelTex(ud.nv_label); m.roughnessMap = null; m.metalnessMap = null;
      const body = ud.nv_body; const r0 = ud.nv_r0 ?? 0.4, r1 = ud.nv_r1 ?? 0.4;
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uBody = { value: new THREE.Vector3(...(body || [1, 1, 1])) };
        sh.uniforms.uHasBody = { value: body ? 1 : 0 };
        sh.uniforms.uR = { value: new THREE.Vector2(r0, r1) };
        sh.fragmentShader = 'uniform vec3 uBody; uniform float uHasBody; uniform vec2 uR;\n' + sh.fragmentShader
          .replace('#include <map_fragment>', `float nvA = 0.0;
            #ifdef USE_MAP
              vec4 nvT = texture2D( map, vMapUv );
              nvA = nvT.a;
              vec3 nvBase = uHasBody > 0.5 ? uBody : diffuseColor.rgb;
              diffuseColor.rgb = mix( nvBase, nvT.rgb, nvA );
            #endif`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( uR.x, uR.y, nvA );')
          .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_TRANSMISSION\n material.transmission *= ( 1.0 - nvA );\n#endif');
      };
      m.customProgramCacheKey = () => 'nv' + (body ? 'b' : 'g');
      m.needsUpdate = true;
    });
  });
}
function sizeOf(obj) { const b = new THREE.Box3().setFromObject(obj); return b; }

/* Fondo floral: pantalla completa, con paralaje y zoom según la cámara. */
function makeBackdrop(tex, aspectTex) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: { map: { value: tex }, uFrac: { value: 0.56 }, uCx: { value: 0.5 }, uCy: { value: 0.5 }, uZoom: { value: 1.1 }, uDim: { value: 1 }, uTime: { value: 0 }, uRaw: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float uFrac,uCx,uCy,uZoom,uDim,uTime,uRaw; varying vec2 vUv;
      void main(){ vec2 uv = vec2(uCx + (vUv.x-.5)*uFrac/uZoom, uCy + (vUv.y-.5)/uZoom);
        uv += 0.0006 * vec2(sin(uv.y*7.0 + uTime*0.16) + sin(uv.y*13.0 - uTime*0.23)*0.4, cos(uv.x*6.0 + uTime*0.14) + cos(uv.x*11.0 + uTime*0.2)*0.4);
        vec3 c = texture2D(map, uv).rgb; vec4 o = vec4(c*uDim, 1.0);
        gl_FragColor = uRaw > 0.5 ? o : linearToOutputTexel(o);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  mesh.userData.aspectTex = aspectTex;
  return mesh;
}

/* =========================================================
   Escenario principal
   ========================================================= */
const PRODUCTS = [
  { file: 'Gentle_Cleanser_dispensador.glb', x: -0.3125, h: 0.21, r: 0.042, img: 'p-cleanser' },
  { file: 'Barrier_Cream_tubo.glb', x: -0.1875, h: 0.16, r: 0.031, img: 'p-cream' },
  { file: 'Glow_Serum_gotero.glb', x: -0.0625, h: 0.158, r: 0.027, img: 'p-serum' },
  { file: 'Balance_Toner_frasco.glb', x: 0.0625, h: 0.146, r: 0.03, img: 'p-toner' },
  { file: 'Hydra_Mist_spray.glb', x: 0.1875, h: 0.21, r: 0.028, img: 'p-hydra' },
  { file: 'Night_Cream_pote.glb', x: 0.3125, h: 0.076, r: 0.053, img: 'p-night' },
];
const panels = {
  hero: $('#p-hero'), range: $('#p-range'), prod: $$('.panel--prod'), rail: $('#rail'),
};
const railBtns = $$('button', panels.rail);
const scrimEl = $('.stage__scrim');
const fadeEl = $('.stage__fade');
const cueEl = $('#cue');

const root = document.documentElement;
const fbEl = $('#fb'), loadEl = $('#load'), loadTxt = $('#load-txt');
const fbImgs = $$('.fb__one img', fbEl);
let fallbackOn = false, glBroken = false, staticRaf = 0, lastScrollY = -1;

const panelState = (el, a, y) => {
  const ka = a.toFixed(3), ky = y.toFixed(1);
  if (el._ka === ka && el._ky === ky) return;
  el._ka = ka; el._ky = ky;
  el.style.setProperty('--a', ka); el.style.setProperty('--y', ky + 'px');
  el.classList.toggle('on', a > 0.02);
  const h = a > 0.5 ? 'false' : 'true'; if (el._h !== h) { el._h = h; el.setAttribute('aria-hidden', h); }
};
/* textos, riel y velo según la posición del scroll (compartido por el escenario 3D y la versión sin WebGL) */
function updatePanels(sv) {
  const heroA = 1 - ramp(sv, 6, 34);
  panelState(panels.hero, heroA, -ramp(sv, 6, 34) * 40);
  const rA = ramp(sv, TL.hero + TL.pull - 20, TL.hero + TL.pull + 6) * (1 - ramp(sv, T0 - 8, T0 + 6));
  panelState(panels.range, rA, (1 - rA) * 24);
  let prodA = 0;
  panels.prod.forEach((el, i) => {
    const s = prodStart(i);
    const a = ramp(sv, s + 30 * KP, s + 46 * KP) * (1 - ramp(sv, s + 82 * KP, s + 94 * KP));
    prodA = Math.max(prodA, a);
    panelState(el, a, (1 - ramp(sv, s + 30 * KP, s + 46 * KP)) * 28 - ramp(sv, s + 82 * KP, s + 94 * KP) * 20);
  });
  const railA = ramp(sv, T0 - 10, T0 + 12) * (1 - ramp(sv, prodStart(5) + 88 * KP, prodStart(5) + 96 * KP));
  const kr = railA.toFixed(3);
  if (panels.rail._k !== kr) { panels.rail._k = kr; panels.rail.style.setProperty('--ra', kr); panels.rail.style.setProperty('--ry', (1 - railA) * 18 + 'px'); }
  panels.rail.classList.toggle('on', railA > 0.02);
  /* el producto "actual" cambia a mitad del viaje entre un panel y el siguiente (coincide con lo que se ve) */
  const cur = clamp(Math.floor((sv - T0 - 11) / TL.per), 0, 5);
  if (railBtns._cur !== cur) {
    if (railBtns._cur !== undefined && sv > T0 - 10 && window.__burst) window.__burst(IS_MOBILE ? 14 : 34);
    railBtns._cur = cur; railBtns.forEach((b, i) => b.setAttribute('aria-current', i === cur ? 'true' : 'false'));
    /* en pantallas estrechas el riel se desplaza: el botón activo siempre queda a la vista */
    const rb = railBtns[cur], rl = panels.rail;
    if (rl.scrollWidth > rl.clientWidth + 2) rl.scrollTo({ left: rb.offsetLeft - (rl.clientWidth - rb.offsetWidth) / 2, behavior: reduce || !rl._seen ? 'auto' : 'smooth' });
    rl._seen = true;
  }
  const kf = ramp(sv, TOTAL - 36, TOTAL - 4).toFixed(3);
  if (fadeEl._k !== kf) { fadeEl._k = kf; fadeEl.style.setProperty('--fade', kf); }
  const kc = (1 - ramp(sv, 2, 14)).toFixed(3);
  if (cueEl._k !== kc) { cueEl._k = kc; cueEl.style.setProperty('--cue', kc); }
  const ksc = Math.max(heroA, prodA).toFixed(3);
  if (scrimEl._k !== ksc) { scrimEl._k = ksc; scrimEl.style.setProperty('--scrim', ksc); }
  return cur;
}

/* Versión sin WebGL (o mientras el 3D carga muy lento / se pierde el contexto): mismas pantallas y mismo scroll,
   con la imagen de cada producto en lugar del modelo. Nunca queda un hueco vacío. */
function staticFrame() {
  if (!fallbackOn) { staticRaf = 0; return; }
  staticRaf = requestAnimationFrame(staticFrame);
  const sv = clamp(((scrollY - stageTop()) / vhPx()) * 100, 0, TOTAL);
  const cur = updatePanels(sv);
  const one = sv > T0 - 6 && sv < prodStart(5) + TL.per - 6;
  const mode = one ? 'one' : 'line';
  if (fbEl.dataset.mode !== mode) fbEl.dataset.mode = mode;
  if (fbEl._cur !== cur) { fbEl._cur = cur; fbImgs.forEach((im, i) => im.classList.toggle('on', i === cur)); }
  if (scrollY !== lastScrollY) { lastScrollY = scrollY; updateHeader(); updateStatement(); }
}
function setFallback(on) {
  if (on === fallbackOn) return;
  fallbackOn = on;
  root.classList.toggle('no-gl', on);
  if (on) {
    stageEl.classList.add('is-ready'); loadEl.classList.add('is-done');
    if (!staticRaf) staticRaf = requestAnimationFrame(staticFrame);
  }
}

async function initStage() {
  const canvas = $('#gl');
  let revealed = false;
  /* red muy lenta: tras unos segundos se muestra la versión con imágenes y el 3D entra solo cuando llega */
  setTimeout(() => { if (!revealed && !glBroken) setFallback(true); }, Math.max(1500, 9000 - performance.now()));
  let renderer;
  try { renderer = makeRenderer(canvas, false); } catch (e) { console.warn('WebGL no disponible', e); glBroken = true; return setFallback(true); }

  const scene = new THREE.Scene();
  const VFOV = 13.6;
  const camera = new THREE.PerspectiveCamera(VFOV, 1, 0.05, 40);
  const envTex = makeEnv(renderer);
  scene.environment = envTex;
  addLights(scene, !envTex);
  /* si un shader no compila en esta GPU, el 3D se abandona y se queda la versión con imágenes */
  renderer.debug.onShaderError = () => { glBroken = true; setFallback(true); };

  const texLoader = new THREE.TextureLoader();
  let bgTex;
  try { bgTex = await texLoader.loadAsync('assets/img/fondo-wide.jpg'); }
  catch (e) { try { bgTex = await texLoader.loadAsync('assets/img/fondo-1600.jpg'); } catch (e2) { bgTex = new THREE.DataTexture(new Uint8Array([2, 24, 97, 255]), 1, 1); bgTex.needsUpdate = true; } }
  bgTex.colorSpace = THREE.SRGBColorSpace; bgTex.wrapS = bgTex.wrapT = THREE.MirroredRepeatWrapping;
  /* sin mipmaps: en WebKit (iPhone) generarlos para esta imagen de 2560 px dejaba el fondo negro */
  bgTex.generateMipmaps = false; bgTex.minFilter = bgTex.magFilter = THREE.LinearFilter;
  const ASPECT_TEX = bgTex.image && bgTex.image.width ? bgTex.image.width / bgTex.image.height : 2.5;
  const backdrop = makeBackdrop(bgTex, ASPECT_TEX);
  scene.add(backdrop);
  /* fondo animado: bucle renderizado desde el .blend del fondo (los pétalos se mecen de verdad).
     Se pide después de cargar los modelos para no competir con ellos por la red del móvil, y la
     textura solo se cambia cuando el vídeo ya entrega fotogramas reales (si no, iOS pinta negro). */
  let vid = null, vidOn = false;
  const saveData = navigator.connection && (navigator.connection.saveData || /(^|-)2g$/.test(navigator.connection.effectiveType || ''));
  function startVideo() {
    if (reduce || saveData || vid) return;
    vid = document.createElement('video');
    vid.muted = true; vid.defaultMuted = true; vid.loop = true; vid.playsInline = true; vid.preload = 'auto';
    vid.setAttribute('playsinline', ''); vid.setAttribute('webkit-playsinline', ''); vid.setAttribute('muted', '');
    vid.src = vid.canPlayType('video/mp4; codecs="avc1.42E01E"') ? 'assets/video/fondo.mp4' : 'assets/video/fondo.webm';
    let swapped = false, tries = 0;
    const probe = document.createElement('canvas'); probe.width = 16; probe.height = 9;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    /* comprueba que el fotograma tenga imagen real: algunos navegadores dan fotogramas negros si no pueden decodificar */
    const hasPicture = () => {
      try { pctx.drawImage(vid, 0, 0, 16, 9); const d = pctx.getImageData(0, 0, 16, 9).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]; return sum / (d.length / 4) > 18; } catch (e) { return false; }
    };
    const swap = () => {
      if (swapped || !vid || vid.readyState < 2 || !vid.videoWidth || vid.currentTime <= 0) return;
      if (!hasPicture()) { if (++tries > 8) vid.removeEventListener('timeupdate', swap); return; }
      swapped = true;
      const vt = new THREE.VideoTexture(vid);
      vt.colorSpace = THREE.SRGBColorSpace; vt.wrapS = vt.wrapT = THREE.MirroredRepeatWrapping; vt.minFilter = vt.magFilter = THREE.LinearFilter; vt.generateMipmaps = false;
      backdrop.material.uniforms.map.value = vt; backdrop.material.uniforms.uRaw.value = 1; vidOn = true;
    };
    vid.addEventListener('timeupdate', swap);
    vid.addEventListener('error', () => { vid = null; vidOn = false; });
    vid.play().catch(() => { /* modo ahorro de batería: se reintenta con el primer toque */ });
    const retry = () => { if (vid && !vidOn && vid.paused) vid.play().catch(() => {}); };
    addEventListener('pointerdown', retry, { passive: true, once: true });
  }

  const range = new THREE.Group(); scene.add(range);
  const items = PRODUCTS.map((p) => {
    const holder = new THREE.Group(); holder.position.x = p.x; holder.visible = false;
    const spin = new THREE.Group(); holder.add(spin); range.add(holder);
    return { holder, spin, rot: 0, loaded: false, born: 0, ...p };
  });
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const place = (it, gltf) => {
    const g = new THREE.Group();
    const model = gltf.scene.clone(true);
    tuneMaterials(model);
    g.add(model); it.spin.add(g); it.spin.add(mirrorOf(model, it.h)); it.holder.add(shadowPlane(it.r));
  };
  /* si un modelo no se puede cargar o leer, esa pieza se dibuja con su imagen en el mismo sitio y tamaño */
  const placeSprite = (it) => new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, w, h).data;
      let x0 = w, x1 = 0, y0 = h, y1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 <= x0 || y1 <= y0) return resolve();
      const bh = y1 - y0 + 1, ph = it.h * (h / bh), pw = ph * (w / h);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
      m.position.set(-(((x0 + x1) / 2) / w - 0.5) * pw, -((h - 1 - y1) / h) * ph + ph / 2, 0);
      it.spin.add(m); it.holder.add(shadowPlane(it.r)); it.sprite = true;
      resolve();
    };
    img.src = 'assets/img/' + it.img + '.webp';
  });
  const prog = items.map(() => 0);
  const setProg = () => {
    const v = prog.reduce((a, b) => a + b, 0) / prog.length;
    loadEl.style.setProperty('--p', v.toFixed(3));
    loadTxt.textContent = 'Cargando la gama 3D · ' + Math.round(v * 100) + ' %';
  };
  setProg();
  const loadItem = async (i) => {
    const it = items[i];
    try { place(it, await loadModel(it.file, (v) => { prog[i] = v * 0.95; setProg(); })); }
    catch (e) { console.warn('Modelo no disponible: ' + it.file, e); await placeSprite(it); }
    it.loaded = true; it.born = performance.now(); it.holder.visible = true; prog[i] = 1; setProg();
  };

  async function reveal() {
    if (revealed) return; revealed = true;
    /* los shaders se compilan ahora, con el indicador de carga a la vista, y no en el primer fotograma */
    await delay(30);
    try { renderer.compile(scene, camera); } catch (e) { /* se compila al pintar */ }
    if (glBroken) return;
    setFallback(false);
    stageEl.classList.add('is-ready'); loadEl.classList.add('is-done');
    startVideo();
    if (window.__nivara) window.__nivara.ready = true;
  }
  const first = loadItem(0);
  first.then(reveal);
  (async () => {
    await Promise.race([first, delay(2500)]);
    const queue = [1, 2, 3, 4, 5]; const CONC = IS_MOBILE ? 2 : 3;
    await Promise.all(Array.from({ length: CONC }, async () => { while (queue.length) await loadItem(queue.shift()); }));
  })();

  let W = 0, H = 0;
  /* --- poses de cámara --- */
  function poseFor(kind, i = 0) {
    const asp = W && H ? W / H : innerWidth / innerHeight; const pt = asp < 0.9;
    if (kind === 'hero') {
      const p = items[0];
      return pt ? { tx: p.x, ty: 0.1, h: 0.5, ox: 0, oy: -0.2, f: 0 } : { tx: p.x, ty: 0.105, h: 0.31, ox: 0.2, oy: 0, f: 0 };
    }
    if (kind === 'lineup') return { tx: 0, ty: 0.095, h: pt ? 1.25 : 0.47, ox: 0, oy: pt ? 0.04 : -0.1, minW: 0.92 };
    const p = items[i];
    const hh = Math.max(p.h * 1.3, 0.19);
    return pt ? { tx: p.x, ty: p.h * 0.5, h: hh * 1.7, ox: 0, oy: 0.2, f: 1 } : { tx: p.x, ty: p.h * 0.5 + 0.004, h: hh * 1.02, ox: 0.2, oy: 0, f: 1 };
  }
  const mixPose = (a, b, t) => {
    const o = {}; for (const k of ['tx', 'ty', 'h', 'ox', 'oy', 'f']) o[k] = lerp(a[k] ?? 0, b[k] ?? 0, t);
    o.minW = lerp(a.minW ?? 0, b.minW ?? 0, t); return o;
  };
  function poseAt(sv) {
    if (sv <= TL.hero) return poseFor('hero');
    if (sv <= TL.hero + TL.pull) return mixPose(poseFor('hero'), poseFor('lineup'), ease((sv - TL.hero) / TL.pull));
    if (sv <= T0) return poseFor('lineup');
    const rel = sv - T0; let i = Math.min(5, Math.floor(rel / TL.per)); const local = rel - i * TL.per;
    if (rel >= 6 * TL.per) {
      return mixPose(poseFor('prod', 5), poseFor('lineup'), ease(clamp((rel - 6 * TL.per) / TL.end)));
    }
    const from = i === 0 ? poseFor('lineup') : poseFor('prod', i - 1);
    const to = poseFor('prod', i);
    return local < TL.travel ? mixPose(from, to, ease(local / TL.travel)) : to;
  }

  /* --- tamaño --- */
  /* gama media/baja: se empieza con menos píxeles; la calidad adaptable ajusta después */
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3;
  let quality = IS_MOBILE && weak ? 0.8 : 1;
  let rW = -1, rH = -1, rQ = -1;
  function resize() {
    const dpr = Math.max(0.6, Math.min(devicePixelRatio || 1, IS_MOBILE ? 1.35 : 1.5) * quality);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    /* la barra de direcciones del móvil dispara "resize" al hacer scroll: si el lienzo no cambió, no se reasigna */
    if (W !== rW || H !== rH || quality !== rQ) {
      rW = W; rH = H; rQ = quality;
      renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
      camera.aspect = W / H; camera.updateProjectionMatrix();
      const frac = Math.min(1, (W / H) / ASPECT_TEX);
      backdrop.material.uniforms.uFrac.value = frac;
    }
  }
  resize(); addEventListener('resize', () => { resize(); });
  /* iOS puede soltar el contexto WebGL si falta memoria: se vuelve a la imagen y se recupera sola */
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setFallback(true); });
  canvas.addEventListener('webglcontextrestored', () => { rW = -1; resize(); if (revealed && !glBroken) setFallback(false); });

  /* --- bucle --- */
  const state = { tx: 0, ty: 0, h: 0.34, ox: 0, oy: 0, f: 0, minW: 0, init: false };
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener('pointermove', (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; }, { passive: true });
  let last = performance.now(); let visible = true; let lastY = -1; const perf = { n: 0, sum: 0, warm: 0 };
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; }, { rootMargin: '100px' }).observe(stageEl);

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (fallbackOn) { last = now; return; }
    if (!visible) { if (vid && !vid.paused) vid.pause(); updateHeader(); return; }
    if (vid && vidOn && vid.paused) vid.play().catch(() => {});
    /* calidad adaptativa: si los fotogramas tardan, baja la resolución del canvas */
    if (++perf.warm < 90) { last = now; } else { perf.n++; perf.sum += dt; }
    if (perf.n === 40) {
      const avg = perf.sum / perf.n;
      if (avg > 0.026 && quality > 0.45) { quality = Math.max(0.45, quality * 0.78); resize(); }
      perf.n = 0; perf.sum = 0;
    }
    const vh = vhPx();
    const sv = clamp(((scrollY - stageTop()) / vh) * 100, 0, TOTAL);
    const target = poseAt(sv);
    const k = state.init ? 1 - Math.exp(-dt * (reduce ? 30 : 11)) : 1;
    for (const key of ['tx', 'ty', 'h', 'ox', 'oy', 'f', 'minW']) state[key] = lerp(state[key], target[key] ?? 0, k);
    state.init = true;

    pointer.sx = lerp(pointer.sx, pointer.x, 1 - Math.exp(-dt * 4)); pointer.sy = lerp(pointer.sy, pointer.y, 1 - Math.exp(-dt * 4));
    const asp = W / H;
    let h = Math.max(state.h, state.minW / asp);
    const visW = h * asp;
    const dist = h / 2 / Math.tan((VFOV * Math.PI) / 360);
    const px = reduce ? 0 : pointer.sx * 0.018, py = reduce ? 0 : -pointer.sy * 0.01;
    camera.position.set(state.tx - state.ox * visW + px, state.ty - state.oy * h + py, dist);
    camera.lookAt(camera.position.x, camera.position.y, 0);

    /* fondo: paralaje por posición y zoom por distancia */
    const u = backdrop.material.uniforms;
    u.uCx.value = 0.5 + camera.position.x * 0.2;
    u.uCy.value = 0.5 - (camera.position.y - 0.1) * 0.2;
    u.uZoom.value = 1.0 + clamp(1.55 - dist, -0.3, 1) * 0.16 + 0.12 + (reduce ? 0 : Math.sin(now / 1000 * 0.21) * 0.012);
    u.uTime.value = reduce ? 0 : now / 1000;
    u.uCx.value += reduce ? 0 : pointer.sx * 0.012 + Math.sin(now / 1000 * 0.13) * 0.006;

    /* productos: giro por scroll en su tramo, calma en el resto */
    const t = now / 1000;
    items.forEach((it, i) => {
      const s0 = prodStart(i);
      const local = (sv - s0) / TL.per;
      let target = Math.sin(t * 0.25 + i * 1.3) * 0.06 - 0.1;
      if (local > -0.05 && local < 1.05) target = lerp(-0.62, 0.62, clamp(local)) ;
      if (reduce) target = -0.12;
      it.rot = lerp(it.rot, target, 1 - Math.exp(-dt * 5));
      it.spin.rotation.y = it.rot;
      /* en el plano de un producto, los vecinos se apartan hacia fuera del encuadre: nunca quedan detrás del texto */
      const d = it.x - state.tx, ad = Math.abs(d), w = ramp(ad, 0.02, 0.1);
      it.holder.position.x = it.x + Math.sign(d) * state.f * ease(w) * (W / H < 0.9 ? 0.16 : 0.34);
      if (it.born && now - it.born < 900) { const k = ease(clamp((now - it.born) / 900)); it.holder.scale.setScalar(0.9 + 0.1 * k); } else if (it.born) { it.holder.scale.setScalar(1); it.born = 0; }
    });

    updatePanels(sv);

    renderer.render(scene, camera);
    if (scrollY !== lastY) { lastY = scrollY; updateHeader(); updateStatement(); }
  }
  requestAnimationFrame(frame);
  window.__nivara = { camera, state, items, TL, TOTAL, ready: revealed, renderer, scene, backdrop };
}

/* =========================================================
   Visor de cajas
   ========================================================= */
const MM = 0.001;
/* Medidas reales en mm (ancho × fondo × alto). Caja = envase + 3 mm por lado y +6 mm en alto. Orden = orden de la gama. */
const BOXES = [
  { box: 'Caja_Gentle_Cleanser.glb', pfile: 'Gentle_Cleanser_dispensador.glb', w: 90 },
  { box: 'Caja_Barrier_Cream.glb', pfile: 'Barrier_Cream_tubo.glb', w: 68 },
  { box: 'Caja_Glow_Serum.glb', pfile: 'Glow_Serum_gotero.glb', w: 60 },
  { box: 'Caja_Balance_Toner.glb', pfile: 'Balance_Toner_frasco.glb', w: 66 },
  { box: 'Caja_Hydra_Mist.glb', pfile: 'Hydra_Mist_spray.glb', w: 62 },
  { box: 'Caja_Night_Cream.glb', pfile: 'Night_Cream_pote.glb', w: 112 },
];
async function initBoxes() {
  const canvas = $('#gl2'); const view = canvas.parentElement; const hint = $('#hint');
  const note = $('#cajas-load'); const fitBtn = $('#fit');
  /* sin WebGL o sin modelos: se muestra la foto de las cajas en lugar de un hueco */
  const toFallback = () => { view.classList.add('is-fb'); if (note) note.hidden = true; if (hint) hint.hidden = true; if (fitBtn) fitBtn.hidden = true; };
  let renderer;
  try { renderer = makeRenderer(canvas, true); } catch (e) { console.warn('Cajas sin WebGL', e); return toFallback(); }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); toFallback(); });
  canvas.addEventListener('webglcontextrestored', () => { view.classList.remove('is-fb'); if (hint) hint.hidden = false; if (fitBtn) fitBtn.hidden = false; });
  renderer.debug.onShaderError = toFallback;
  const scene = new THREE.Scene();
  const envTex = makeEnv(renderer);
  scene.environment = envTex;
  addLights(scene, !envTex);
  const camera = new THREE.PerspectiveCamera(15, 1, 0.05, 30);
  const group = new THREE.Group(); scene.add(group);
  /* fila a escala real: separación de 16 mm entre cajas, centrada */
  const GAP = 16 * MM; const n = BOXES.length;
  const total = BOXES.reduce((a, b) => a + b.w * MM, 0) + GAP * (n - 1);
  let cursor = -total / 2;
  const slots = BOXES.map((b) => { const w = b.w * MM; const holder = new THREE.Group(); holder.position.x = cursor + w / 2; cursor += w + GAP; group.add(holder); return { ...b, holder, mats: [], prod: null }; });
  const setNote = (txt) => { if (note) note.textContent = txt; };
  /* las cajas se cargan de una en una, con el avance a la vista */
  let loaded = 0;
  for (let i = 0; i < n; i++) {
    const s = slots[i];
    try {
      setNote('Cargando cajas 3D · ' + loaded + '/' + n);
      const g = await loadModel(s.box, (v) => setNote('Cargando cajas 3D · ' + loaded + '/' + n + ' · ' + Math.round(v * 100) + ' %'));
      const model = g.scene.clone(true); tuneMaterials(model);
      model.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); s.mats.push(o.material); } });
      s.holder.add(model); s.holder.add(mirrorOf(model, new THREE.Box3().setFromObject(model).max.y)); s.holder.add(shadowPlane(s.w * MM * 0.62));
      loaded++;
    } catch (e) { console.warn('Caja no disponible: ' + s.box, e); return toFallback(); }
  }
  if (note) note.hidden = true;
  if (fitBtn) fitBtn.disabled = false;

  /* "Ver el envase dentro": la caja se vuelve translúcida y se muestra el envase a escala 1:1 en su interior */
  let gt = 0, gk = 0, prodState = 0; // prodState: 0 sin cargar, 1 cargando, 2 listo
  async function loadProducts() {
    prodState = 1; let k = 0;
    for (const s of slots) {
      try {
        const g = await loadModel(s.pfile);
        const m = g.scene.clone(true); tuneMaterials(m); m.visible = false; s.holder.add(m); s.prod = m;
      } catch (e) { console.warn('Envase no disponible: ' + s.pfile, e); }
      k++; if (fitBtn) fitBtn.dataset.progress = k;
    }
    prodState = 2;
  }
  async function setFit(on) {
    if (on && prodState === 0) {
      fitBtn.disabled = true; const t0 = fitBtn.textContent; fitBtn.textContent = 'Cargando envases…';
      await loadProducts(); fitBtn.disabled = false; fitBtn.textContent = t0;
    }
    if (prodState === 1) return;
    gt = on ? 1 : 0;
    if (fitBtn) { fitBtn.setAttribute('aria-pressed', String(on)); fitBtn.textContent = on ? 'Ocultar el envase' : 'Ver el envase dentro'; }
    if (on) slots.forEach((s) => { if (s.prod) s.prod.visible = true; });
  }
  if (fitBtn) fitBtn.addEventListener('click', () => setFit(gt < 0.5));
  let lastGhost = -1;
  function applyGhost() {
    const q = Math.round(gk * 100);
    if (q === lastGhost) return; lastGhost = q;
    slots.forEach((s) => {
      s.mats.forEach((m) => {
        const ghost = gk > 0.01;
        if (m.transparent !== ghost) { m.transparent = ghost; m.needsUpdate = true; }
        const side = ghost ? THREE.DoubleSide : THREE.FrontSide;
        if (m.side !== side) { m.side = side; m.needsUpdate = true; }
        m.opacity = 1 - 0.86 * gk; m.depthWrite = gk < 0.5;
      });
      if (s.prod && gk <= 0.01 && gt === 0) s.prod.visible = false;
    });
  }

  let W = 0, H = 0, quality = 1;
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, IS_MOBILE ? 1.5 : 2);
    const nW = canvas.clientWidth, nH = canvas.clientHeight;
    if (!nW || !nH || (nW === W && nH === H)) return;
    W = nW; H = nH; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    const tanH = Math.tan((15 * Math.PI) / 360);
    const needW = total + 0.05, needH = 0.216 + 0.07;
    const d = Math.max(needH / 2 / tanH, needW / 2 / (tanH * camera.aspect));
    camera.position.set(0, 0.19, d); camera.lookAt(0, 0.108, 0);
  }
  resize(); addEventListener('resize', resize);

  let rot = -0.45, vel = 0, drag = false, lastX = 0, touched = false, visible = false, auto = 0;
  canvas.addEventListener('pointerdown', (e) => { drag = true; lastX = e.clientX; touched = true; canvas.setPointerCapture(e.pointerId); hint.classList.add('is-gone'); });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - lastX; lastX = e.clientX; vel = dx * 0.008; rot += vel; });
  const up = () => { drag = false; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') rot -= 0.2; if (e.key === 'ArrowRight') rot += 0.2; });
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; }, { rootMargin: '120px' }).observe(canvas);
  let last = performance.now();
  (function loop(now) {
    requestAnimationFrame(loop);
    if (!visible) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!drag) { rot += vel; vel *= Math.exp(-dt * 3.2); }
    if (!touched && !reduce) { auto += dt; rot = -0.45 + Math.sin(auto * 0.55) * 0.35; }
    if (Math.abs(gt - gk) > 0.002) { gk += (gt - gk) * Math.min(1, reduce ? 1 : dt * 6); if (Math.abs(gt - gk) <= 0.002) gk = gt; applyGhost(); }
    group.rotation.y = rot;
    renderer.render(scene, camera);
  })(performance.now());
  window.__nivaraBoxes = { ready: true, fit: setFit, slots, total };
}

/* ---------------- Arranque ---------------- */
updateHeader();
addEventListener('scroll', updateHeader, { passive: true });
initStage().catch((e) => { console.error(e); glBroken = true; setFallback(true); });
const boxIO = new IntersectionObserver((en) => { if (en[0].isIntersecting) { boxIO.disconnect(); initBoxes().catch((e) => { console.error(e); const v = $('#gl2').parentElement; v.classList.add('is-fb'); }); } }, { rootMargin: '600px' });
boxIO.observe($('#cajas'));


/* =========================================================
   Pétalos que cruzan la página al hacer scroll
   ========================================================= */
function initPetals2D() {
  if (reduce) return;
  const cv = document.createElement('canvas');
  cv.id = 'petals'; cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  /* Los pétalos son los mismos del fondo floral: sprites renderizados desde el .blend del fondo */
  const atlas = new Image(); let atlasOk = false;
  atlas.onload = () => { atlasOk = true; }; atlas.src = 'assets/img/petalos.png';
  const CELL = 224;
  const CELLS = Array.from({ length: 33 }, (_, i) => [(i / 3) | 0, i % 3]);
  const REDS = CELLS.filter((c) => c[0] >= 7), BLUES = CELLS.filter((c) => c[0] < 7);
  const pick = () => { const l = Math.random() < 0.5 ? REDS : BLUES; return l[(Math.random() * l.length) | 0]; };
  const dsp = (c, sz) => ctx.drawImage(atlas, c[0] * CELL, c[1] * CELL, CELL, CELL, -sz / 2, -sz / 2, sz, sz);
  /* en móvil: menos pétalos, más pequeños y más tenues, para que no tapen el texto ni pesen */
  const SM = Math.min(innerWidth, innerHeight) < 700;
  const N = SM ? 3 : 6, SZ = SM ? 0.5 : 0.8, AL = SM ? 0.5 : 0.7;
  const rnd = (a, b) => a + Math.random() * (b - a);
  let W = 0, H = 0;
  const size = () => { if (W === innerWidth && H === innerHeight) return; const d = Math.min(devicePixelRatio || 1, SM ? 1 : 1.5); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  size(); addEventListener('resize', size);
  const P = Array.from({ length: N }, (_, i) => {
    const depth = rnd(0.3, 1);
    return { x: rnd(0, 1) * innerWidth, y: rnd(-0.1, 1.1) * innerHeight, d: depth, sp: pick(), rot: rnd(0, 6.28), vr: rnd(-0.8, 0.8), ph: rnd(0, 6.28), fl: rnd(0.8, 1.8), sw: rnd(0.4, 1) };
  });
  /* ráfagas: muchos pétalos que cruzan la pantalla rápido al entrar a una sección */
  const B = []; let lastBurst = 0, dirB = 1;
  window.__burst = (n = 30) => {
    const t = performance.now(); if (t - lastBurst < 5000) return; lastBurst = t;
    dirB = -dirB;
    for (let i = 0; i < Math.min(n, SM ? 4 : 8) && B.length < (SM ? 4 : 8); i++) {
      const dep = rnd(0.35, 1);
      B.push({ x: dirB > 0 ? rnd(-260, -30) : W + rnd(30, 260), y: rnd(-0.05, 0.9) * H, vx: dirB * rnd(480, 860) * (0.6 + dep * 0.5), vy: rnd(-90, 150), d: dep,
        sp: pick(), rot: rnd(0, 6.28), vr: rnd(-2.4, 2.4), ph: rnd(0, 6.28), t0: t + rnd(0, 700) });
    }
  };
  let lastY = scrollY, vel = 0, last = performance.now();
  const loop = (now) => {
    requestAnimationFrame(loop);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const dy = scrollY - lastY; lastY = scrollY;
    vel += (Math.max(-90, Math.min(90, dy)) - vel) * Math.min(1, dt * 9);
    ctx.clearRect(0, 0, W, H);
    for (const p of P) {
      p.ph += dt * p.fl;
      p.y += (16 * p.d + 4) * dt - vel * p.d * 0.55;
      p.x += Math.sin(p.ph) * 22 * p.sw * dt * p.d + vel * 0.12 * p.d * Math.sin(p.ph * 0.7);
      p.rot += (p.vr + vel * 0.02 * p.d) * dt;
      if (p.y > H + 60) { p.y = -60; p.x = rnd(0, W); }
      else if (p.y < -60) { p.y = H + 60; p.x = rnd(0, W); }
      if (p.x < -60) p.x = W + 50; else if (p.x > W + 60) p.x = -50;
      const sz = (42 + 72 * p.d) * SZ;
      if (!atlasOk) continue;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(Math.cos(p.ph * 1.3) * 0.45 + 0.65, 1);
      ctx.globalAlpha = (0.55 + 0.4 * p.d) * AL; dsp(p.sp, sz); ctx.restore();
    }
    const tn = performance.now();
    for (let i = B.length - 1; i >= 0; i--) {
      const p = B[i]; if (tn < p.t0) continue;
      p.ph += dt * 2.6; p.x += p.vx * dt; p.y += (p.vy + Math.sin(p.ph) * 60) * dt; p.vy += 35 * dt; p.rot += p.vr * dt;
      if (p.x < -320 || p.x > W + 320 || p.y > H + 120) { B.splice(i, 1); continue; }
      const sz = (52 + 84 * p.d) * SZ;
      if (!atlasOk) continue;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(Math.cos(p.ph * 0.8) * 0.35 + 0.7, 1);
      ctx.globalAlpha = (0.75 + 0.25 * p.d) * AL; dsp(p.sp, sz); ctx.restore();
    }
  };
  requestAnimationFrame(loop);
}

/* =========================================================
   Pétalos 3D reales (WebGL): malla curva con grosor, sombreado y translucidez,
   giran en los 3 ejes con perspectiva. Si no hay WebGL se usa la versión 2D.
   ========================================================= */
function makePetalGeometry() {
  const NU = 12, NV = 6, TH = 0.014;
  const grid = [], uvt = [];
  for (let i = 0; i <= NU; i++) {
    const t = i / NU;
    const w = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.8) * 0.5;      /* contorno: base estrecha, panza, punta suave */
    for (let j = 0; j <= NV; j++) {
      const s = (j / NV) * 2 - 1;
      const x = s * w;
      const y = t - 0.5;
      const z = 0.2 * s * s * (w / 0.5) * (1 - 0.5 * t) + 0.22 * t * t - 0.05 * Math.sin(t * Math.PI) * 0; /* copa transversal + curvatura hacia la punta */
      grid.push(x, y, z); uvt.push(t, s);
    }
  }
  const idx = [];
  const at = (i, j) => i * (NV + 1) + j;
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1); idx.push(a, c, b, b, c, d); }
  /* normales de la superficie media */
  const g0 = new THREE.BufferGeometry();
  g0.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3)); g0.setIndex(idx); g0.computeVertexNormals();
  const n0 = g0.getAttribute('normal').array;
  const n = grid.length / 3;
  const pos = [], col = [], ind = [];
  const shade = (k) => { const t = uvt[k * 2], s = Math.abs(uvt[k * 2 + 1]); return 0.74 + 0.26 * Math.min(1, 0.55 * t + 0.9 * s * s); }; /* más claro hacia el borde y la punta: luz que atraviesa */
  const push = (k, sgn) => { pos.push(grid[k * 3] + n0[k * 3] * TH * sgn, grid[k * 3 + 1] + n0[k * 3 + 1] * TH * sgn, grid[k * 3 + 2] + n0[k * 3 + 2] * TH * sgn); const c = shade(k); col.push(c, c, c); };
  for (let k = 0; k < n; k++) push(k, 1);          /* cara superior */
  for (let k = 0; k < n; k++) push(k, -1);         /* cara inferior */
  for (let q = 0; q < idx.length; q += 3) { ind.push(idx[q], idx[q + 1], idx[q + 2]); ind.push(n + idx[q], n + idx[q + 2], n + idx[q + 1]); }
  /* canto con grosor: bordes laterales */
  let base = 2 * n;
  for (const j of [0, NV]) {
    for (let i = 0; i <= NU; i++) { const k = at(i, j); for (const sgn of [1, -1]) { pos.push(grid[k * 3] + n0[k * 3] * TH * sgn, grid[k * 3 + 1] + n0[k * 3 + 1] * TH * sgn, grid[k * 3 + 2] + n0[k * 3 + 2] * TH * sgn); col.push(1, 1, 1); } }
    for (let i = 0; i < NU; i++) { const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3; if (j === 0) ind.push(a, b, c, c, b, d); else ind.push(a, c, b, b, c, d); }
    base += (NU + 1) * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(ind); geo.computeVertexNormals();
  return geo;
}

function initPetals3D() {
  const SM = Math.min(innerWidth, innerHeight) < 700;
  const cv = document.createElement('canvas');
  cv.id = 'petals'; cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  let renderer;
  try { renderer = makeRenderer(cv, true); } catch (e) { cv.remove(); throw e; }
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, 10, 6000);
  /* luces: ambiente suave + luz principal + contraluz que hace "brillar" el pétalo por detrás */
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8aa2e0, 1.35));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-0.6, 0.9, 1); scene.add(key);
  const back = new THREE.DirectionalLight(0xbcd0ff, 1.1); back.position.set(0.7, -0.4, -1); scene.add(back);
  const geo = makePetalGeometry();
  const REDS = [0xde1110, 0xe8483f, 0xc20f18], BLUES = [0x255dce, 0x4a82ea, 0x1a45a8];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const mkMat = (hex) => {
    const c = new THREE.Color(hex);
    return new THREE.MeshPhysicalMaterial({ color: c, vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.9, roughness: 0.42, metalness: 0,
      sheen: 1, sheenRoughness: 0.45, sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.55), emissive: c.clone().multiplyScalar(0.22), clearcoat: 0.25, clearcoatRoughness: 0.5 });
  };
  const meshes = [];
  const newMesh = () => { const m = new THREE.Mesh(geo, mkMat(Math.random() < 0.5 ? REDS[(Math.random() * 3) | 0] : BLUES[(Math.random() * 3) | 0])); m.visible = false; m.frustumCulled = false; scene.add(m); meshes.push(m); return m; };
  const pool = [];
  const take = () => { const m = pool.pop() || newMesh(); m.visible = true; return m; };
  const give = (m) => { m.visible = false; pool.push(m); };

  const N = SM ? 3 : 6, SZ = SM ? 0.34 : 0.55, AL = SM ? 0.4 : 0.7;
  let W = 0, H = 0;
  const size = () => {
    if (W === innerWidth && H === innerHeight) return;
    W = innerWidth; H = innerHeight;
    const d = Math.min(devicePixelRatio || 1, SM ? 1 : 1.5);
    renderer.setPixelRatio(d); renderer.setSize(W, H, false);
    cam.aspect = W / H; cam.position.set(0, 0, (H / 2) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))); cam.updateProjectionMatrix();
  };
  size(); addEventListener('resize', size);
  const place = (p) => { p.m.position.set(p.x - W / 2, H / 2 - p.y, (p.d - 0.65) * 260); p.m.rotation.set(p.rx, p.ry, p.rz); };
  const P = Array.from({ length: N }, () => {
    const d = rnd(0.3, 1);
    const p = { m: take(), x: rnd(0, 1) * innerWidth, y: rnd(-0.1, 1.1) * innerHeight, d, rx: rnd(0, 6.28), ry: rnd(0, 6.28), rz: rnd(0, 6.28),
      wx: rnd(-0.9, 0.9), wy: rnd(-1.0, 1.0), wz: rnd(-0.6, 0.6), ph: rnd(0, 6.28), fl: rnd(0.8, 1.8), sw: rnd(0.4, 1) };
    p.sz = (50 + 80 * d) * SZ; p.m.scale.setScalar(p.sz); p.m.material.opacity = (0.55 + 0.4 * d) * AL; return p;
  });
  const B = []; let lastBurst = 0, dirB = 1;
  window.__burst = (n = 30) => {
    const t = performance.now(); if (t - lastBurst < 5000) return; lastBurst = t;
    dirB = -dirB;
    for (let i = 0; i < Math.min(n, SM ? 4 : 8) && B.length < (SM ? 4 : 8); i++) {
      const dep = rnd(0.35, 1);
      const m = take(); const sz = (60 + 90 * dep) * SZ; m.scale.setScalar(sz); m.material.opacity = (0.75 + 0.25 * dep) * AL;
      B.push({ m, x: dirB > 0 ? rnd(-260, -30) : W + rnd(30, 260), y: rnd(-0.05, 0.9) * H, vx: dirB * rnd(480, 860) * (0.6 + dep * 0.5), vy: rnd(-90, 150), d: dep,
        rx: rnd(0, 6.28), ry: rnd(0, 6.28), rz: rnd(0, 6.28), wx: rnd(-2.6, 2.6), wy: rnd(-3, 3), wz: rnd(-2, 2), ph: rnd(0, 6.28), t0: t + rnd(0, 700) });
      m.visible = false;
    }
  };
  let lastY = scrollY, vel = 0, last = performance.now(), lost = false;
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  cv.addEventListener('webglcontextrestored', () => { lost = false; });
  const loop = (now) => {
    requestAnimationFrame(loop);
    if (document.hidden || lost) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const dy = scrollY - lastY; lastY = scrollY;
    vel += (Math.max(-90, Math.min(90, dy)) - vel) * Math.min(1, dt * 9);
    for (const p of P) {
      p.ph += dt * p.fl;
      p.y += (16 * p.d + 4) * dt - vel * p.d * 0.55;
      p.x += Math.sin(p.ph) * 22 * p.sw * dt * p.d + vel * 0.12 * p.d * Math.sin(p.ph * 0.7);
      p.rx += (p.wx + vel * 0.012 * p.d) * dt; p.ry += (p.wy + Math.sin(p.ph) * 0.35) * dt; p.rz += (p.wz + vel * 0.02 * p.d) * dt;
      if (p.y > H + 70) { p.y = -70; p.x = rnd(0, W); } else if (p.y < -70) { p.y = H + 70; p.x = rnd(0, W); }
      if (p.x < -70) p.x = W + 60; else if (p.x > W + 70) p.x = -60;
      place({ ...p, m: p.m });
    }
    const tn = performance.now();
    for (let i = B.length - 1; i >= 0; i--) {
      const p = B[i]; if (tn < p.t0) continue; p.m.visible = true;
      p.ph += dt * 2.6; p.x += p.vx * dt; p.y += (p.vy + Math.sin(p.ph) * 60) * dt; p.vy += 35 * dt;
      p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
      if (p.x < -340 || p.x > W + 340 || p.y > H + 140) { give(p.m); B.splice(i, 1); continue; }
      place(p);
    }
    renderer.render(scene, cam);
  };
  requestAnimationFrame(loop);
  window.__petalsMode = '3d';
}

function initPetals() {
  if (reduce) return;
  try { initPetals3D(); } catch (e) { console.warn('Pétalos 3D no disponibles, uso 2D', e); window.__petalsMode = '2d'; initPetals2D(); }
}

/* Entradas por scroll */
function initReveal() {
  document.documentElement.classList.add('js');
  if (reduce) return;
  const groups = ['#principios .h-title', '#principios .pillars li', '#rutina .rutina__head', '#rutina .steps', '#rutina .anytime', '#cajas .cajas__copy > *', '#cajas .cajas__view', '#cierre .close__in > *', '.foot__in'];
  groups.forEach((sel) => $$(sel).forEach((el, i) => { el.classList.add('rv'); el.style.setProperty('--d', (sel.includes('li') || sel.includes('>') ? i * 90 : 0) + 'ms'); }));
  const io = new IntersectionObserver((en) => en.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
  $$('.rv').forEach((el) => io.observe(el));
  const sIO = new IntersectionObserver((en) => en.forEach((e) => { if (e.isIntersecting) { if (e.target.dataset.seen) return; e.target.dataset.seen = '1'; if (window.__burst) window.__burst(); } }), { threshold: 0.3 });
  ['#principios', '#rutina', '#cajas', '#cierre'].forEach((sel) => { const el = $(sel); if (el) sIO.observe(el); });
}
initReveal();
initPetals();
function initPetalSoft() {
  const pv = $('#petals');
  if (!pv) return;
  const zones = [stageEl, $('#cierre')].filter(Boolean); const on = new Set();
  const zIO = new IntersectionObserver((en) => { en.forEach((e) => (e.isIntersecting ? on.add(e.target) : on.delete(e.target))); pv.classList.toggle('is-soft', !on.size); }, { threshold: 0, rootMargin: '-48px 0px -48px 0px' });
  zones.forEach((z) => zIO.observe(z));
}
initPetalSoft();
