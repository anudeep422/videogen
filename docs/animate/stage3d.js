// VideoGen Animator – 3D Stage: a whole place built in 3D with code (three.js, MIT). No AI, no downloaded models.
// The ground, trees, houses, temple, river and sky are made from simple smooth shapes. The 3D characters
// (char3d.js) stand inside this world with real sunlight and shadows, and a 3D camera can move around them.
// The finished picture is drawn into the normal 2D canvas, so text, effects, sound and MP4 export work as before.
import * as THREE from '../lib/three.module.min.js';
import { build3d, pose3d, PRESETS3D } from './char3d.js';

const D2R = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u;
const rnd = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

export const PLACES = {village:'🏡 Village', forest:'🌳 Forest', temple:'🛕 Temple', river:'🌊 Riverside', field:'🌼 Open field'};
export const LIGHTS = {
  morning:{name:'🌅 Morning', az:-60, el:16, sun:'#FFD49A', sunI:3.1, hemiSky:'#C4DCFF', hemiGround:'#6E7F4C', hemiI:0.85, top:'#6FA6E6', mid:'#FCE2B6', bot:'#D9C9A4',
           glow:1.0, disc:0.0016, fog:[70, 430], exp:1.0, env:0.55, rays:true},
  day:    {name:'☀️ Day', az:-30, el:52, sun:'#FFF4E2', sunI:3.3, hemiSky:'#D2E7FF', hemiGround:'#7C8B57', hemiI:1.0, top:'#3C7CD8', mid:'#BFE0FA', bot:'#CFE3EE',
           glow:0.6, disc:0.0012, fog:[90, 480], exp:0.95, env:0.6},
  golden: {name:'🌇 Golden evening', az:150, el:7, sun:'#FF9A55', sunI:3.0, hemiSky:'#FFC29A', hemiGround:'#5C4A3A', hemiI:0.8, top:'#33498A', mid:'#FFB077', bot:'#E9926A',
           glow:1.5, disc:0.0025, fog:[60, 400], exp:1.08, env:0.55, rays:true, fill:['#FFB685', 1.1]},
  night:  {name:'🌙 Night', az:-158, el:22, sun:'#A9C0FF', sunI:0.75, hemiSky:'#4A62A0', hemiGround:'#141A28', hemiI:0.8, top:'#040A1C', mid:'#1A2A4C', bot:'#0E1626',
           glow:0.35, disc:0.0018, fog:[40, 330], exp:1.2, env:0.6, night:true, fill:['#8FA8EC', 1.0]},
};
// camera moves: id, button text
export const SHOTS = [['wide', '🎥 Wide'], ['push', '🔍 Push in'], ['pull', '↩️ Pull back'], ['orbit', '🔄 Orbit'], ['crane', '🏗️ Crane up'],
  ['low', '⬆️ Low angle'], ['pan', '➡️ Pan'], ['close', '🙂 Close-up'], ['follow', '🏃 Follow']];
const SHOT_NAME = Object.fromEntries(SHOTS);

// ---------------------------------------------------------------- renderer, lights, sky (one for the whole app)
let R = null, failed = false, scene, camera, sun, hemi, bounce, sky, skyMat, skyScene, stars, lamps = [], pmrem, CAST, placeHolder;
const U = {uTime:{value:0}};
function setup(){
  if(R || failed) return R;
  try{
    const cv = document.createElement('canvas');
    R = new THREE.WebGLRenderer({canvas:cv, antialias:true, preserveDrawingBuffer:true, powerPreference:'high-performance'});
  }catch(e){ failed = true; return null; }
  R.setPixelRatio(1); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.3, 1200);
  hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left:-46, right:46, top:46, bottom:-46, near:1, far:260}); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  bounce = new THREE.DirectionalLight(0xffffff, 0.4); scene.add(bounce);   // soft light bounced back from the ground
  for(let i = 0; i < 3; i++){ const l = new THREE.PointLight(0xffb15a, 0, 34, 1.6); lamps.push(l); scene.add(l); }
  // sky: a big ball with a colour gradient, a glowing sun (or moon) and the same colours as the far haze
  skyMat = new THREE.ShaderMaterial({side:THREE.BackSide, depthWrite:false, fog:false,
    uniforms:{top:{value:new THREE.Color()}, mid:{value:new THREE.Color()}, bot:{value:new THREE.Color()}, sunCol:{value:new THREE.Color()}, sunDir:{value:new THREE.Vector3(0, 1, 0)}, glow:{value:1}, disc:{value:0.002}},
    vertexShader:'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:`uniform vec3 top, mid, bot, sunCol; uniform vec3 sunDir; uniform float glow, disc; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h * 1.6, 0.0, 1.0), 0.75)) : mix(mid, bot, clamp(-h * 5.0, 0.0, 1.0));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunCol * (pow(s, 6.0) * 0.22 + pow(s, 48.0) * 0.5) * glow;
        c = mix(c, sunCol * 2.2 + vec3(0.25), smoothstep(1.0 - disc, 1.0 - disc * 0.55, s));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  sky = new THREE.Mesh(new THREE.SphereGeometry(520, 48, 24), skyMat); sky.frustumCulled = false; scene.add(sky);
  skyScene = new THREE.Scene(); skyScene.add(new THREE.Mesh(sky.geometry, skyMat));
  { const n = 900, pos = new Float32Array(n * 3), r = rnd(7); for(let i = 0; i < n; i++){ const a = r() * Math.PI * 2, y = 0.04 + r() * 0.96, k = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(a) * k * 480; pos[i * 3 + 1] = y * 480; pos[i * 3 + 2] = Math.sin(a) * k * 480; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    stars = new THREE.Points(g, new THREE.PointsMaterial({color:0xffffff, size:1.6, sizeAttenuation:false, fog:false, transparent:true, opacity:0.9})); stars.frustumCulled = false; scene.add(stars); }
  pmrem = new THREE.PMREMGenerator(R);
  CAST = new THREE.Group(); scene.add(CAST); placeHolder = new THREE.Group(); scene.add(placeHolder);
  return R;
}

// ---------------------------------------------------------------- building blocks
const MC = {};
function M(col, rough = 0.85, extra = {}){ const k = col + '|' + rough + '|' + JSON.stringify(extra); return MC[k] || (MC[k] = new THREE.MeshStandardMaterial({color:new THREE.Color(col), roughness:rough, metalness:0, ...extra})); }
// leaves and grass sway gently in the wind (moved in the shader, so it costs almost nothing)
function windy(mat, amt){
  mat.onBeforeCompile = sh => { sh.uniforms.uTime = U.uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
      float hgt = max(position.y + 1.0, 0.0);
      transformed.x += sin(uTime * 1.3 + ph) * ${amt.toFixed(3)} * hgt;
      transformed.z += cos(uTime * 1.05 + ph) * ${(amt * 0.6).toFixed(3)} * hgt;
    #endif`); };
  mat.customProgramCacheKey = () => 'wind' + amt; return mat;
}
const GC = {};
const geo = (k, make) => GC[k] || (GC[k] = make());
// a soft lumpy ball (tree crowns, bushes, clouds)
const blob = () => geo('blob', () => { const g = new THREE.SphereGeometry(1, 30, 20), p = g.attributes.position, v = new THREE.Vector3();
  for(let i = 0; i < p.count; i++){ v.fromBufferAttribute(p, i); const n = 1 + 0.07 * Math.sin(v.x * 5.1 + v.y * 2.3) + 0.05 * Math.sin(v.z * 6.7 - v.x * 3.1) + 0.04 * Math.sin(v.y * 9.3); v.multiplyScalar(n); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g; });
const trunkG = () => geo('trunk', () => new THREE.CylinderGeometry(0.32, 0.5, 1, 10).translate(0, 0.5, 0));
const sphG = () => geo('sph', () => new THREE.SphereGeometry(1, 24, 16));
const boxG = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const rockG = () => geo('rock', () => { const g = new THREE.DodecahedronGeometry(1, 1), p = g.attributes.position, r = rnd(3);
  for(let i = 0; i < p.count; i++){ const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.12 * Math.sin(x * 4.1 + y * 2.7) + 0.08 * Math.sin(z * 5.3 - x * 1.9); p.setXYZ(i, x * k, y * k, z * k); } r(); g.computeVertexNormals(); return g; });
const bladeG = () => geo('blade', () => new THREE.ConeGeometry(0.09, 1, 3).translate(0, 0.5, 0));

function instanced(group, g, mat, items, cast = true, recv = true){
  if(!items.length) return null;
  const m = new THREE.InstancedMesh(g, mat, items.length), o = new THREE.Object3D(), col = new THREE.Color(), colored = items.some(i => i.c);
  items.forEach((it, i) => { o.position.set(it.x, it.y || 0, it.z); o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0, it.order || 'XYZ');
    o.scale.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    if(colored) m.setColorAt(i, col.set(it.c || '#ffffff')); });
  m.castShadow = cast; m.receiveShadow = recv; group.add(m); return m;
}
function add(group, g, mat, x, y, z, sx = 1, sy = 1, sz = 1, opts = {}){
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  if(opts.ry) m.rotation.y = opts.ry; if(opts.rx) m.rotation.x = opts.rx; if(opts.rz) m.rotation.z = opts.rz;
  m.castShadow = opts.cast !== false; m.receiveShadow = opts.recv !== false; group.add(m); return m;
}
function shade(hex, k){ const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); }
function canvasTex(w, h, paint, rep = [1, 1], srgb = true){ const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); if(srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

// a "kit" collects many small things of one kind and turns each kind into one fast instanced mesh
function Kit(r){
  const K = {r, posts:[], trunks:[], leaves:[], palmLeaves:[], bushes:[], rocks:[], grass:[], flowers:[], wood:[], straw:[], stone:[]};
  K.tree = (x, z, h = 10, kind = 'round') => {
    const tw = h * (kind === 'banyan' ? 0.11 : 0.06), lean = (r() - 0.5) * 0.08;
    K.trunks.push({x, z, sx:tw * 2, sy:h * (kind === 'tall' ? 0.75 : 0.58), sz:tw * 2, ry:r() * 6, rz:lean, c:shade('#7A5236', (r() - 0.5) * 0.08)});
    const greens = kind === 'tall' ? ['#3E7D3A', '#4A8C3F', '#356F33'] : ['#5FA843', '#6DB34A', '#4E9A3C', '#78B84F'];
    const n = kind === 'banyan' ? 9 : kind === 'tall' ? 5 : 6, top = h * (kind === 'tall' ? 0.78 : 0.66), sp = kind === 'banyan' ? h * 0.42 : h * 0.2;
    for(let i = 0; i < n; i++){ const a = i / n * Math.PI * 2 + r(), d = i === 0 ? 0 : sp * (0.6 + r() * 0.5), s = h * (i === 0 ? 0.3 : 0.2 + r() * 0.08) * (kind === 'banyan' ? 1.1 : 1);
      K.leaves.push({x:x + Math.cos(a) * d, y:top + (i === 0 ? h * 0.06 : (r() - 0.4) * h * 0.16) * (kind === 'banyan' ? 0.6 : 1), z:z + Math.sin(a) * d,
        sx:s, sy:s * (kind === 'banyan' ? 0.62 : kind === 'tall' ? 1.15 : 0.85), sz:s, ry:r() * 6, c:shade(greens[i % greens.length], (r() - 0.5) * 0.06)}); }
  };
  K.palm = (x, z, h = 12) => {
    const la = r() * Math.PI * 2, lean = 0.12 + r() * 0.14, seg = 8; let px = x, pz = z, py = 0, top = null;
    for(let i = 0; i < seg; i++){ const u = i / seg, tilt = lean * (0.4 + u * 1.4), l = h / seg * 1.06;
      K.trunks.push({x:px, y:py, z:pz, sx:0.62 - u * 0.18, sy:l, sz:0.62 - u * 0.18, rx:Math.sin(la) * tilt, rz:-Math.cos(la) * tilt, order:'XYZ', c:shade('#8A6A48', (i % 2) * 0.05)});
      px += Math.cos(la) * Math.sin(tilt) * l; pz += Math.sin(la) * Math.sin(tilt) * l; py += Math.cos(tilt) * l; }
    top = [px, py, pz];
    for(let i = 0; i < 9; i++){ const a = i / 9 * Math.PI * 2 + r() * 0.3, droop = 0.35 + r() * 0.35, len = h * 0.3;
      K.palmLeaves.push({x:top[0] + Math.sin(a) * Math.cos(droop) * len * 0.5, y:top[1] - Math.sin(droop) * len * 0.5 + 0.2, z:top[2] + Math.cos(a) * Math.cos(droop) * len * 0.5,
        sx:len * 0.13, sy:0.09 * len * 0.3, sz:len * 0.5, ry:a, rx:droop, order:'YXZ', c:shade('#4E9A3C', (r() - 0.5) * 0.08)}); }
    for(let i = 0; i < 3; i++) K.wood.push({x:top[0] + Math.cos(i * 2.1) * 0.5, y:top[1] - 0.5, z:top[2] + Math.sin(i * 2.1) * 0.5, s:0.38, c:'#6B4A2A'});
  };
  K.bush = (x, z, s = 1.4, col = '#4F9A3E') => { for(let i = 0; i < 3; i++) K.bushes.push({x:x + (r() - 0.5) * s, y:s * 0.45, z:z + (r() - 0.5) * s * 0.8, s:s * (0.55 + r() * 0.3), sy:s * (0.45 + r() * 0.2), ry:r() * 6, c:shade(col, (r() - 0.5) * 0.08)}); };
  K.rock = (x, z, s = 1, col = '#8D8A84') => K.rocks.push({x, y:s * 0.25, z, sx:s * (1 + r() * 0.5), sy:s * (0.55 + r() * 0.3), sz:s, ry:r() * 6, c:shade(col, (r() - 0.5) * 0.08)});
  // grass tufts and flowers over an area, keeping clear of "keep" (function x,z -> true to skip)
  K.meadow = (n, x0, x1, z0, z1, keep, cols = ['#6FAE45', '#7CBA4F', '#5E9E3C', '#88C25A'], flowers = 0) => {
    for(let i = 0; i < n; i++){ const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()); if(keep && keep(x, z)) continue;
      for(let k = 0; k < 4; k++) K.grass.push({x:x + (r() - 0.5) * 0.6, z:z + (r() - 0.5) * 0.6, sx:0.8 + r() * 0.5, sy:0.35 + r() * 0.5, sz:0.8, ry:r() * 6, rx:(r() - 0.5) * 0.5, rz:(r() - 0.5) * 0.5, c:cols[(r() * cols.length) | 0]}); }
    const fc = ['#FFFFFF', '#FFD54F', '#F48FB1', '#CE93D8', '#FF8A65'];
    for(let i = 0; i < flowers; i++){ const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()); if(keep && keep(x, z)) continue; K.flowers.push({x, y:0.28 + r() * 0.16, z, s:0.075 + r() * 0.04, sy:0.05, c:fc[(r() * fc.length) | 0]}); K.grass.push({x, z, sx:0.5, sy:0.3 + r() * 0.12, sz:0.5, c:'#5E9E3C'}); }
  };
  K.finish = g => {
    instanced(g, trunkG(), M('#ffffff', 0.9), K.trunks);
    instanced(g, blob(), windy(new THREE.MeshStandardMaterial({color:0xffffff, roughness:0.8}), 0.035), K.leaves);
    instanced(g, sphG(), windy(new THREE.MeshStandardMaterial({color:0xffffff, roughness:0.75, side:THREE.DoubleSide}), 0.02), K.palmLeaves);
    instanced(g, blob(), M('#ffffff', 0.85), K.bushes);
    instanced(g, rockG(), M('#ffffff', 0.95), K.rocks);
    instanced(g, bladeG(), windy(new THREE.MeshStandardMaterial({color:0xffffff, roughness:0.9}), 0.12), K.grass, false, true);
    instanced(g, sphG(), M('#ffffff', 0.5), K.flowers, false, false);
    instanced(g, sphG(), M('#ffffff', 0.6), K.wood);
    instanced(g, boxG(), M('#ffffff', 0.9), K.posts);
  };
  return K;
}

// ground with gentle colour patches
function ground(g, col, size = 700){
  const pg = new THREE.PlaneGeometry(size, size, 70, 70); pg.rotateX(-Math.PI / 2);
  const p = pg.attributes.position, cols = new Float32Array(p.count * 3), base = new THREE.Color(col), c = new THREE.Color();
  for(let i = 0; i < p.count; i++){ const x = p.getX(i), z = p.getZ(i), n = Math.sin(x * 0.08) * Math.cos(z * 0.07) * 0.5 + Math.sin(x * 0.021 + z * 0.03) * 0.5;
    c.copy(base).offsetHSL(n * 0.012, 0, n * 0.045); cols.set([c.r, c.g, c.b], i * 3); }
  pg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const m = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({vertexColors:true, roughness:1})); m.receiveShadow = true; g.add(m); return m;
}
function strip(g, col, w, d, x, z, ry = 0, y = 0.03){ const m = add(g, geo('plane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), M(col, 1), x, y, z, w, 1, d, {cast:false, ry}); return m; }
function hills(g, r, col, n = 7, z0 = -80, z1 = -120){ for(let i = 0; i < n; i++) add(g, sphG(), M(shade(col, (r() - 0.5) * 0.06), 1), lerp(-200, 200, i / (n - 1)) + (r() - 0.5) * 30, -6, lerp(z0, z1, r()), 40 + r() * 30, 12 + r() * 10, 26 + r() * 10, {cast:false}); }
function mountains(g, r, col = '#7C93A8', n = 8){
  const mg = geo('mount', () => { const c = new THREE.ConeGeometry(1, 1, 9, 6), p = c.attributes.position, q = rnd(11);
    for(let i = 0; i < p.count; i++){ const y = p.getY(i); if(y < 0.49){ const k = 1 + (q() - 0.5) * 0.25; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } } c.computeVertexNormals(); return c.translate(0, 0.5, 0); });
  for(let i = 0; i < n; i++){ const h = 22 + r() * 26; add(g, mg, M(shade(col, (r() - 0.5) * 0.08), 1), lerp(-340, 340, i / (n - 1)) + (r() - 0.5) * 50, -2, -270 - r() * 80, h * 2.2, h, h * 1.6, {cast:false, recv:false, ry:r() * 6}); }
}
function clouds(g, r, n = 7){
  const grp = new THREE.Group(), mat = new THREE.MeshStandardMaterial({color:0xffffff, roughness:1, emissive:new THREE.Color('#ffffff'), emissiveIntensity:0.25, fog:false});
  for(let i = 0; i < n; i++){ const c = new THREE.Group(); c.position.set(lerp(-300, 300, r()), 70 + r() * 50, -260 - r() * 120); const s = 8 + r() * 8;
    for(let k = 0; k < 5; k++){ const m = new THREE.Mesh(blob(), mat); m.position.set((k - 2) * s * 0.75, (k === 2 ? s * 0.35 : 0) + r() * s * 0.2, r() * 3); m.scale.set(s * (k === 2 ? 1.2 : 0.8), s * (k === 2 ? 0.9 : 0.6), s * 0.7); c.add(m); }
    grp.add(c); }
  g.add(grp); g.userData.clouds = grp; return grp;
}
// light shafts through trees (only in morning and evening light)
function rays(g, r, n, area){
  const tex = canvasTex(4, 64, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  const mat = new THREE.MeshBasicMaterial({map:tex, transparent:true, opacity:0.16, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide, fog:false, color:0xfff1c8});
  const grp = new THREE.Group();
  for(let i = 0; i < n; i++){ const m = new THREE.Mesh(geo('ray', () => new THREE.CylinderGeometry(1, 2.4, 1, 12, 1, true)), mat); m.position.set(lerp(area[0], area[1], r()), 14, lerp(area[2], area[3], r()));
    m.scale.set(1.2 + r() * 1.5, 34, 1.2 + r() * 1.5); m.rotation.z = 0.45; m.rotation.x = -0.1; grp.add(m); }
  g.add(grp); g.userData.rays = grp; g.userData.rayMat = mat; return grp;
}
function fireflies(g, n, area){
  const pos = new Float32Array(n * 3), seed = new Float32Array(n), r = rnd(5);
  for(let i = 0; i < n; i++){ pos.set([lerp(area[0], area[1], r()), 1 + r() * 5, lerp(area[2], area[3], r())], i * 3); seed[i] = r() * 100; }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const tex = canvasTex(32, 32, (c, w) => { const gr = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,200,1)'); gr.addColorStop(0.3, 'rgba(255,240,120,0.8)'); gr.addColorStop(1, 'rgba(255,220,80,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, w); });
  const pts = new THREE.Points(gg, new THREE.PointsMaterial({map:tex, size:0.9, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, color:0xfff3a0, fog:false}));
  pts.userData = {base:pos.slice(), seed}; g.add(pts); g.userData.fireflies = pts; return pts;
}
// a small flame (diya, lamp): flickers, glows at night
function flame(g, x, y, z, s = 1){
  const m = add(g, geo('flame', () => new THREE.ConeGeometry(0.18, 0.55, 10).translate(0, 0.27, 0)), new THREE.MeshBasicMaterial({color:0xffc04a}), x, y, z, s, s, s, {cast:false, recv:false});
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex(), color:0xffa040, transparent:true, opacity:0.7, depthWrite:false, blending:THREE.AdditiveBlending, fog:false}));
  glow.position.set(x, y + 0.25 * s, z); glow.scale.set(2.2 * s, 2.2 * s, 1); g.add(glow);
  (g.userData.flames = g.userData.flames || []).push({m, glow, s, ph:x * 1.7 + z}); return m;
}
let _glow = null; const glowTex = () => _glow || (_glow = canvasTex(64, 64, (c, w) => { const gr = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, w); }));
// windows and doors that light up at night
function glowMat(g){ return g.userData.glow || (g.userData.glow = new THREE.MeshStandardMaterial({color:new THREE.Color('#3A2A1E'), roughness:0.7, emissive:new THREE.Color('#FFB050'), emissiveIntensity:0})); }

function hut(g, x, z, s = 1, face = 0){
  const h = new THREE.Group(); h.position.set(x, 0, z); h.rotation.y = face; h.scale.setScalar(s); g.add(h);
  add(h, geo('hutWall', () => new THREE.CylinderGeometry(2.3, 2.45, 2.8, 22).translate(0, 1.4, 0)), M('#C98B5A', 0.95), 0, 0, 0);
  add(h, geo('hutBand', () => new THREE.CylinderGeometry(2.47, 2.5, 0.35, 22).translate(0, 0.17, 0)), M('#8E5B3A', 0.95), 0, 0, 0);
  add(h, geo('hutRoof', () => { const c = new THREE.ConeGeometry(3.3, 2.9, 22, 3), p = c.attributes.position; for(let i = 0; i < p.count; i++){ const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) + Math.sin(a * 11) * 0.04); } c.computeVertexNormals(); return c.translate(0, 4.2, 0); }), M('#D9B266', 0.9), 0, 0, 0);
  add(h, geo('hutTip', () => new THREE.SphereGeometry(0.3, 10, 8).translate(0, 5.65, 0)), M('#B8904E', 0.9), 0, 0, 0);
  add(h, boxG(), glowMat(g), 0, 1.0, 2.33, 1.1, 2.0, 0.12);
  return h;
}
function house(g, x, z, face = 0, wall = '#F3E3C3', roof = '#C2553A'){
  const h = new THREE.Group(); h.position.set(x, 0, z); h.rotation.y = face; g.add(h);
  add(h, boxG(), M(wall, 0.9), 0, 1.9, 0, 7, 3.8, 5.4);
  add(h, boxG(), M('#B9845A', 0.9), 0, 0.25, 0, 7.3, 0.5, 5.7);
  add(h, geo('roof4', () => new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0)), M(roof, 0.75), 0, 3.8, 0, 5.9, 2.6, 4.6);
  add(h, boxG(), glowMat(g), 0, 1.2, 2.72, 1.2, 2.3, 0.1);
  for(const sx of [-2.3, 2.3]){ add(h, boxG(), glowMat(g), sx, 2.1, 2.72, 1.1, 1.0, 0.1); add(h, boxG(), M('#6B8E4E', 0.8), sx, 2.1, 2.76, 1.3, 0.12, 0.08); }
  return h;
}
function well(g, x, z){
  add(g, geo('wellRing', () => new THREE.CylinderGeometry(1.6, 1.7, 1.4, 20, 1, true).translate(0, 0.7, 0)), M('#A49A8C', 0.95, {side:THREE.DoubleSide}), x, 0, z);
  add(g, geo('wellTop', () => new THREE.TorusGeometry(1.62, 0.2, 8, 24).rotateX(Math.PI / 2).translate(0, 1.4, 0)), M('#8C8378', 0.9), x, 0, z);
  add(g, geo('wellWater', () => new THREE.CircleGeometry(1.55, 20).rotateX(-Math.PI / 2).translate(0, 0.9, 0)), M('#2E5E6E', 0.2), x, 0, z, 1, 1, 1, {cast:false});
  for(const s of [-1, 1]) add(g, boxG(), M('#6E4B2E', 0.9), x + s * 1.5, 1.9, z, 0.22, 3.8, 0.22);
  add(g, geo('wellBar', () => new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8).rotateZ(Math.PI / 2)), M('#6E4B2E', 0.9), x, 3.5, z);
}
function haystack(g, x, z, s = 1){ add(g, geo('hayC', () => new THREE.CylinderGeometry(1.5, 1.6, 1.6, 16).translate(0, 0.8, 0)), M('#D8B45C', 1), x, 0, z, s, s, s);
  add(g, geo('hayT', () => new THREE.ConeGeometry(1.75, 2.3, 16).translate(0, 2.7, 0)), M('#CFA94E', 1), x, 0, z, s, s, s); }
function lamppost(g, x, z){ add(g, geo('post', () => new THREE.CylinderGeometry(0.12, 0.16, 4.6, 8).translate(0, 2.3, 0)), M('#4A3A2E', 0.7), x, 0, z);
  add(g, boxG(), M('#3A2E24', 0.6), x, 4.75, z, 0.7, 0.12, 0.7); flame(g, x, 4.3, z, 1.1); (g.userData.lamps = g.userData.lamps || []).push(new THREE.Vector3(x, 4.6, z)); }

// ---------------------------------------------------------------- the places
const BUILD = {
  village(g){ const r = rnd(101), K = Kit(r);
    ground(g, '#8DB556'); strip(g, '#C9A26A', 400, 6.5, 0, 4.5); strip(g, '#C9A26A', 5, 30, -4, -12, 0.25, 0.025);
    hills(g, r, '#7DAA55'); mountains(g, r); clouds(g, r);
    hut(g, -17, -14, 1, 0.6); hut(g, -7, -24, 1.05, 0.2); hut(g, 9, -22, 0.95, -0.3); hut(g, 25, -26, 1.1, -0.6); hut(g, -30, -26, 1, 0.8);
    house(g, 3, -38, 0.05); house(g, -20, -42, 0.3, '#F7D9A8', '#B84A33');
    well(g, 15, -8); haystack(g, -14, -5.5, 1); haystack(g, -18.5, -8, 0.85); lamppost(g, 11.5, -6); lamppost(g, -11, -10); lamppost(g, 19, -18);
    for(let x = -34; x <= -15; x += 2.2){ K.posts.push({x, y:0.8, z:-2.5, sx:0.2, sy:1.6, sz:0.2, c:'#7A5A3A'}); }
    add(g, boxG(), M('#7A5A3A', 0.9), -24.5, 1.1, -2.5, 19, 0.14, 0.12);
    for(let i = 0; i < 26; i++){ const x = lerp(-90, 90, r()), z = -48 - r() * 40; if(Math.abs(x) < 6 && z > -60) continue; K.tree(x, z, 10 + r() * 8, r() < 0.15 ? 'banyan' : 'round'); }
    K.tree(-36, -30, 15, 'banyan'); K.tree(30, -36, 12); K.tree(13, 6, 11); K.tree(-28, -12, 10);
    K.palm(-24, -9, 13); K.palm(23, -4, 12); K.palm(32, -14, 14); K.palm(-40, -20, 13);
    K.bush(-10.5, 8, 1.5); K.bush(19, 0, 1.6); K.bush(-21, 2, 1.4); K.bush(6, -15, 1.2);
    K.rock(9, -3, 0.7); K.rock(-6, -6, 0.5); K.rock(20, 6, 0.9);
    K.meadow(700, -60, 60, -45, 16, (x, z) => Math.abs(z - 4.5) < 3.6 || (Math.abs(x + 4 + (z + 12) * 0.25) < 3 && z < 0 && z > -27), undefined, 160);
    K.finish(g); fireflies(g, 40, [-30, 30, -20, 10]); },

  forest(g){ const r = rnd(202), K = Kit(r);
    ground(g, '#6E9A45'); strip(g, '#9C8256', 400, 5, 0, 3.5);
    hills(g, r, '#5E8F42', 7, -70, -100); mountains(g, r, '#6F8A9A'); clouds(g, r, 5);
    const clear = (x, z) => Math.abs(x) < 15 && z > -12;
    for(let i = 0; i < 70; i++){ const x = lerp(-80, 80, r()), z = lerp(-90, 14, r()); if(clear(x, z) || (Math.abs(x) < 9 && z > -16)) continue; K.tree(x, z, 12 + r() * 10, r() < 0.45 ? 'tall' : r() < 0.15 ? 'banyan' : 'round'); }
    K.tree(-13, 7, 15, 'tall'); K.tree(14, 4, 13, 'round'); K.tree(-18, -8, 17, 'banyan');
    for(let i = 0; i < 40; i++){ const x = lerp(-60, 60, r()), z = lerp(-60, 12, r()); if(clear(x, z)) continue; K.bush(x, z, 1 + r() * 1.2, r() < 0.5 ? '#3F8A3A' : '#5A9E3E'); }
    for(let i = 0; i < 16; i++){ const x = lerp(-40, 40, r()), z = lerp(-40, 10, r()); if(clear(x, z) && Math.abs(z - 3.5) < 4) continue; K.rock(x, z, 0.5 + r() * 1.2, '#7F8A7A'); }
    add(g, geo('log', () => new THREE.CylinderGeometry(0.6, 0.7, 7, 12).rotateZ(Math.PI / 2)), M('#6B4A2E', 0.95), -9, 0.55, -6, 1, 1, 1, {ry:0.4});
    for(let i = 0; i < 9; i++){ const x = lerp(-14, 14, r()), z = lerp(-10, 9, r()); if(Math.abs(z - 3.5) < 3) continue;
      add(g, geo('mushS', () => new THREE.CylinderGeometry(0.08, 0.1, 0.4, 8).translate(0, 0.2, 0)), M('#F2E8D8', 0.8), x, 0, z, 1, 1, 1, {cast:false});
      add(g, geo('mushC', () => new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.38, 0)), M('#D84A3A', 0.6), x, 0, z, 1, 1, 1, {cast:false}); }
    K.meadow(800, -60, 60, -50, 16, (x, z) => Math.abs(z - 3.5) < 2.8, ['#4F8F3A', '#5E9E3C', '#6AA845', '#3F7F34'], 70);
    K.finish(g); rays(g, r, 7, [-30, 30, -40, -8]); fireflies(g, 90, [-35, 35, -30, 12]); },

  temple(g){ const r = rnd(303), K = Kit(r);
    ground(g, '#86AE58');
    const tiles = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#D9C39E'; c.fillRect(0, 0, w, h); const q = rnd(9);
      for(let y = 0; y < 4; y++) for(let x = 0; x < 4; x++){ const k = (q() - 0.5) * 22; c.fillStyle = `rgb(${217 + k},${195 + k},${158 + k})`; c.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); } }, [24, 16]);
    { const m = new THREE.Mesh(new THREE.PlaneGeometry(96, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({map:tiles, roughness:0.85})); m.position.set(0, 0.03, -12); m.receiveShadow = true; g.add(m); }
    hills(g, r, '#7AA552'); mountains(g, r); clouds(g, r, 6);
    // gopuram (tower over the gate)
    const T = new THREE.Group(); T.position.set(0, 0, -36); g.add(T);
    const ochre = ['#E8C27A', '#E3B66A', '#EBCB8A', '#DDAE62', '#F0D49A', '#E6BE72'];
    add(T, boxG(), M('#D9B98A', 0.9), 0, 3.2, 0, 18, 6.4, 9);
    add(T, boxG(), glowMat(g), 0, 2.6, 4.56, 3.4, 5.2, 0.1);
    let y = 6.4, w = 17, d = 8.4;
    for(let i = 0; i < 6; i++){ const hgt = 2.6 - i * 0.12;
      add(T, boxG(), M(ochre[i], 0.85), 0, y + 0.18, 0, w + 0.8, 0.36, d + 0.8);
      add(T, boxG(), M(ochre[(i + 3) % 6], 0.85), 0, y + hgt / 2 + 0.36, 0, w, hgt, d);
      for(let k = -2; k <= 2; k++) add(T, boxG(), M('#C44A3A', 0.8), k * w / 5.5, y + hgt / 2 + 0.36, d / 2 + 0.05, w / 9, hgt * 0.6, 0.1, {cast:false});
      y += hgt + 0.36; w *= 0.84; d *= 0.86; }
    add(T, geo('barrel', () => new THREE.CylinderGeometry(1.6, 1.6, 1, 20).rotateZ(Math.PI / 2)), M('#E0A85A', 0.8), 0, y + 1.2, 0, w * 0.95, 1, 1);
    for(const k of [-1, 0, 1]){ add(T, sphG(), M('#E8B330', 0.3, {metalness:0.7}), k * w * 0.32, y + 3.1, 0, 0.55, 0.65, 0.55); add(T, geo('kTip', () => new THREE.ConeGeometry(0.2, 0.9, 10).translate(0, 0.45, 0)), M('#E8B330', 0.3, {metalness:0.7}), k * w * 0.32, y + 3.6, 0); }
    // walls with red and white stripes
    const stripes = canvasTex(64, 8, (c, w, h) => { c.fillStyle = '#F4EDE0'; c.fillRect(0, 0, w, h); c.fillStyle = '#B9472F'; c.fillRect(0, 0, w / 2, h); }, [12, 1]);
    for(const s of [-1, 1]){ const m = new THREE.Mesh(boxG(), new THREE.MeshStandardMaterial({map:stripes, roughness:0.9})); m.position.set(s * 32, 2.6, -35); m.scale.set(46, 5.2, 1.6); m.castShadow = m.receiveShadow = true; g.add(m); }
    // pillared halls on both sides
    for(const s of [-1, 1]){ for(let z = -26; z <= -2; z += 4.8) for(const dx of [0, 4.2]){
        add(g, geo('pillar', () => new THREE.CylinderGeometry(0.42, 0.48, 5.6, 12).translate(0, 2.8, 0)), M('#CDB894', 0.9), s * (19 + dx), 0, z);
        add(g, boxG(), M('#BFA984', 0.9), s * (19 + dx), 0.3, z, 1.3, 0.6, 1.3); }
      add(g, boxG(), M('#C9B28C', 0.9), s * 21.1, 5.85, -14, 6.8, 0.6, 27.5); add(g, boxG(), M('#B23F2E', 0.85), s * 21.1, 6.35, -14, 6.3, 0.4, 27); }
    // flag post, lamp pillars, tulasi
    add(g, geo('dhwaja', () => new THREE.CylinderGeometry(0.18, 0.3, 13, 12).translate(0, 6.5, 0)), M('#E2B13A', 0.3, {metalness:0.75}), 0, 0, -21);
    add(g, boxG(), M('#C9B28C', 0.9), 0, 0.5, -21, 2.2, 1, 2.2);
    for(const s of [-1, 1]){ const x = s * 8.5, z = -15;
      add(g, geo('stambha', () => new THREE.CylinderGeometry(0.35, 0.6, 6, 10).translate(0, 3, 0)), M('#9A8E7E', 0.9), x, 0, z);
      for(let k = 0; k < 4; k++) add(g, geo('ring', () => new THREE.CylinderGeometry(1, 1, 0.12, 14)), M('#8A7F70', 0.9), x, 1.6 + k * 1.3, z, 0.9 - k * 0.12, 1, 0.9 - k * 0.12);
      flame(g, x, 6.05, z, 1.3); (g.userData.lamps = g.userData.lamps || []).push(new THREE.Vector3(x, 6.5, z)); }
    add(g, boxG(), M('#E9DCC4', 0.9), -13.5, 0.9, -1, 2.2, 1.8, 2.2); add(g, boxG(), M('#C0503C', 0.9), -13.5, 1.85, -1, 2.4, 0.15, 2.4); K.bush(-13.5, -1, 0.9, '#3F8F3A');
    K.bushes.forEach(b => b.y += 1.7);
    for(let i = 0; i < 8; i++){ const x = (i % 2 ? 1 : -1) * (6 + (i >> 1) * 0.9), z = -9 - (i >> 1) * 0.9; flame(g, x, 0.18, z, 0.45); add(g, geo('diya', () => new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(0, 0.2, 0)), M('#B5652E', 0.8), x, 0, z, 1, 1, 1, {cast:false}); }
    (g.userData.lamps = g.userData.lamps || []).push(new THREE.Vector3(0, 3, -30));
    for(let i = 0; i < 14; i++){ const s = i % 2 ? 1 : -1; K.palm(s * (34 + r() * 30), -44 - r() * 26, 13 + r() * 5); }
    for(let i = 0; i < 14; i++){ const x = lerp(-100, 100, r()), z = -60 - r() * 30; K.tree(x, z, 10 + r() * 7); }
    K.palm(-27, 2, 13); K.palm(28, -1, 12);
    K.meadow(500, -70, 70, -60, 16, (x, z) => Math.abs(x) < 48 && z > -44 && z < 20, undefined, 60);
    K.finish(g); },

  river(g){ const r = rnd(404), K = Kit(r);
    ground(g, '#94B85A'); strip(g, '#D9C18C', 400, 22, 0, 2, 0, 0.02);
    // river with moving ripples that shine in the sun
    const nrm = canvasTex(256, 256, (c, w, h) => { const im = c.createImageData(w, h), hgt = (x, y) => Math.sin(x * 0.098) * 0.5 + Math.sin(y * 0.147 + x * 0.04) * 0.6 + Math.sin((x + y) * 0.21) * 0.25 + Math.sin(x * 0.27 - y * 0.12) * 0.2;
      for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1), i = (y * w + x) * 4; im.data[i] = 128 + dx * 90; im.data[i + 1] = 128 + dy * 90; im.data[i + 2] = 255; im.data[i + 3] = 255; }
      c.putImageData(im, 0, 0); }, [18, 6], false);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(600, 36).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({color:new THREE.Color('#2F7F95'), roughness:0.1, metalness:0.15, normalMap:nrm, normalScale:new THREE.Vector2(0.35, 0.35)}));
    water.position.set(0, 0.08, -27); water.receiveShadow = true; g.add(water); g.userData.water = nrm;
    strip(g, '#B89F6E', 600, 3, 0, -9.2, 0, 0.04);
    // ghat steps going into the water
    for(let i = 0; i < 4; i++) add(g, boxG(), M(shade('#CDBB98', -i * 0.03), 0.9), 0, 0.25 - i * 0.22, -10 - i * 1.3, 22, 0.5, 1.3);
    for(const s of [-1, 1]) add(g, boxG(), M('#BBA680', 0.9), s * 11.6, 0.6, -11.5, 1.2, 1.2, 5);
    // a little boat that bobs on the water
    const boat = new THREE.Group(); boat.position.set(10, 0.2, -22); boat.rotation.y = 0.5; g.add(boat);
    add(boat, geo('hull', () => new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), M('#7A4A2A', 0.8, {side:THREE.DoubleSide}), 0, 0.5, 0, 1.4, 0.9, 4.2);
    add(boat, boxG(), M('#9A6A3A', 0.85), 0, 0.45, 0, 2.2, 0.15, 0.5); add(boat, geo('canopy', () => new THREE.CylinderGeometry(1.2, 1.2, 2.2, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2)), M('#C8A060', 0.9, {side:THREE.DoubleSide}), 0, 0.8, -0.6, 1, 1, 1);
    g.userData.boat = boat;
    // far bank
    strip(g, '#7FA24E', 600, 60, 0, -75, 0, 0.05);
    for(let i = 0; i < 30; i++){ const x = lerp(-110, 110, r()), z = -50 - r() * 40; r() < 0.5 ? K.palm(x, z, 12 + r() * 6) : K.tree(x, z, 10 + r() * 8); }
    hills(g, r, '#6E9A4E', 7, -100, -130); mountains(g, r, '#8098AC'); clouds(g, r, 7);
    K.palm(-16, -4, 13); K.palm(17, -6, 14); K.palm(-26, 4, 12); K.palm(25, 6, 13);
    for(let i = 0; i < 40; i++){ const x = lerp(-60, 60, r()); if(Math.abs(x) < 13) continue; for(let k = 0; k < 4; k++) K.grass.push({x:x + (r() - 0.5), z:-8.6 - r() * 1.2, sx:0.6, sy:2 + r() * 1.5, sz:0.6, rx:(r() - 0.5) * 0.3, rz:(r() - 0.5) * 0.3, c:'#6F9A3E'}); }
    K.rock(-12, -8, 1.1, '#8E8678'); K.rock(14, -8.5, 0.8, '#8E8678'); K.rock(-20, -7, 0.6);
    K.bush(-20, -2, 1.4); K.bush(21, 0, 1.2);
    K.meadow(600, -70, 70, -8, 20, (x, z) => Math.abs(x) < 26 && z < 14, undefined, 50);
    // floating lamps (they glow at night)
    const fl = new THREE.Group(); g.add(fl); g.userData.floatLamps = fl;
    for(let i = 0; i < 5; i++){ const d = new THREE.Group(); d.position.set(-14 + i * 6.5 + r() * 2, 0.1, -16 - r() * 8); fl.add(d);
      add(d, geo('leafBoat', () => new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), M('#4E8A3A', 0.8), 0, 0.3, 0, 1, 0.5, 1, {cast:false}); flame(d, 0, 0.25, 0, 0.6); }
    g.userData.lamps = [new THREE.Vector3(-2, 1.5, -17), new THREE.Vector3(12, 1.5, -20), new THREE.Vector3(-13, 1.5, -18)];
    K.finish(g); fireflies(g, 40, [-30, 30, -12, 10]); },

  field(g){ const r = rnd(505), K = Kit(r);
    ground(g, '#92BC58');
    for(let i = 0; i < 9; i++) add(g, sphG(), M(shade('#88B552', (r() - 0.5) * 0.06), 1), lerp(-120, 120, i / 8) + (r() - 0.5) * 20, -5, -45 - r() * 30, 30 + r() * 20, 7 + r() * 5, 18 + r() * 8, {cast:false});
    hills(g, r, '#77A650', 7, -90, -130); mountains(g, r, '#7890A8', 9); clouds(g, r, 9);
    K.tree(-17, -15, 16, 'banyan'); K.tree(22, -30, 11); K.tree(-40, -40, 12); K.tree(46, -52, 13); K.tree(13, 7, 10);
    house(g, 30, -46, -0.4, '#FFF1D6', '#C65A3E');
    for(let i = 0; i < 12; i++){ const x = lerp(-90, 90, r()), z = -70 - r() * 30; K.tree(x, z, 9 + r() * 6); }
    K.bush(-9, 9, 1.3, '#5FA243'); K.bush(16, -3, 1.4); K.rock(-6, -8, 0.8); K.rock(7, -12, 0.6);
    K.meadow(1100, -70, 70, -60, 18, null, ['#7CBA4F', '#8CC65A', '#6FAE45', '#9ACB60'], 420);
    K.finish(g); fireflies(g, 70, [-30, 30, -25, 10]); },
};
const placeCache = {};
function placeGroup(key){ if(!BUILD[key]) key = 'village'; if(placeCache[key]) return placeCache[key]; const g = new THREE.Group(); g.userData = {}; BUILD[key](g); return placeCache[key] = g; }

// ---------------------------------------------------------------- light
const envCache = {};
let curLight = null, curPlace = null;
function applyLight(key, g){
  const L = LIGHTS[key] || LIGHTS.morning, dir = new THREE.Vector3(Math.sin(L.az * D2R) * Math.cos(L.el * D2R), Math.sin(L.el * D2R), Math.cos(L.az * D2R) * Math.cos(L.el * D2R)).normalize();   // az 0 = behind the camera
  if(curLight !== key){
    curLight = key;
    sun.color.set(L.sun); sun.intensity = L.sunI; sun.position.copy(dir).multiplyScalar(120); sun.target.position.set(0, 0, -6);
    hemi.color.set(L.hemiSky); hemi.groundColor.set(L.hemiGround); hemi.intensity = L.hemiI;
    if(L.fill){ bounce.color.set(L.fill[0]); bounce.intensity = L.fill[1]; } else { bounce.color.set(L.hemiGround).lerp(new THREE.Color(L.sun), 0.4); bounce.intensity = 0.45; }
    bounce.position.set(-dir.x * 50, 18, Math.max(30, -dir.z * 50 + 20));
    skyMat.uniforms.top.value.set(L.top); skyMat.uniforms.mid.value.set(L.mid); skyMat.uniforms.bot.value.set(L.bot);
    skyMat.uniforms.sunCol.value.set(L.night ? '#DDE6FF' : L.sun); skyMat.uniforms.sunDir.value.copy(dir); skyMat.uniforms.glow.value = L.glow; skyMat.uniforms.disc.value = L.disc;
    scene.fog = new THREE.Fog(new THREE.Color(L.mid), L.fog[0], L.fog[1]);
    R.toneMappingExposure = L.exp; stars.visible = !!L.night;
    if(!envCache[key]){ sky.visible = false; envCache[key] = pmrem.fromScene(skyScene, 0.035).texture; sky.visible = true; }
    scene.environment = envCache[key]; scene.environmentIntensity = L.env;
  }
  // things in the place that change with the light
  const u = g.userData;
  if(u.glow) u.glow.emissiveIntensity = L.night ? 2.2 : key === 'golden' ? 0.35 : 0;
  if(u.rays) u.rays.visible = !!L.rays; if(u.rayMat) u.rayMat.color.set(key === 'golden' ? '#FFC890' : '#FFF1C8');
  if(u.fireflies) u.fireflies.visible = !!L.night || key === 'golden';
  if(u.floatLamps) u.floatLamps.visible = !!L.night || key === 'golden';
  (u.flames || []).forEach(f => { f.glow.material.opacity = L.night ? 0.85 : key === 'golden' ? 0.55 : 0.3; });
  const lp = u.lamps || [];
  lamps.forEach((l, i) => { const p = lp[i]; l.intensity = p && L.night ? 26 : p && key === 'golden' ? 6 : 0; if(p) l.position.copy(p); });
  if(u.clouds) u.clouds.children.forEach(c => c.children.forEach(m => { m.material.color.set(L.night ? '#6A7898' : key === 'golden' ? '#FFD2B0' : '#FFFFFF'); m.material.emissive.set(L.night ? '#1A2238' : key === 'golden' ? '#FF9A70' : '#FFFFFF'); m.material.emissiveIntensity = L.night ? 0.4 : 0.3; }));
}
// small moving things: clouds, water, fireflies, flames, the boat
function animatePlace(g, t){
  const u = g.userData;
  if(u.clouds) u.clouds.children.forEach((c, i) => { c.position.x = ((c.userData.x0 ?? (c.userData.x0 = c.position.x)) + t * (1.2 + i * 0.15) + 360) % 720 - 360; });
  if(u.water){ u.water.offset.set(t * 0.012, t * 0.02); }
  if(u.boat){ u.boat.position.y = 0.2 + Math.sin(t * 1.3) * 0.08; u.boat.rotation.z = Math.sin(t * 1.1) * 0.03; u.boat.rotation.x = Math.sin(t * 0.9) * 0.02; }
  if(u.floatLamps) u.floatLamps.children.forEach((d, i) => { d.position.y = 0.1 + Math.sin(t * 1.5 + i) * 0.05; d.position.x = (d.userData.x0 ?? (d.userData.x0 = d.position.x)) + Math.sin(t * 0.2 + i) * 1.2; });
  (u.flames || []).forEach(f => { const k = 1 + Math.sin(t * 13 + f.ph) * 0.08 + Math.sin(t * 23 + f.ph * 2) * 0.05; f.m.scale.set(f.s * (2 - k), f.s * k, f.s * (2 - k)); f.glow.scale.set(2.2 * f.s * k, 2.2 * f.s * k, 1); });
  if(u.fireflies && u.fireflies.visible){ const P0 = u.fireflies.userData.base, sd = u.fireflies.userData.seed, pa = u.fireflies.geometry.attributes.position;
    for(let i = 0; i < sd.length; i++){ const s = sd[i]; pa.setXYZ(i, P0[i * 3] + Math.sin(t * 0.5 + s) * 1.5, P0[i * 3 + 1] + Math.sin(t * 0.8 + s * 1.3) * 0.8, P0[i * 3 + 2] + Math.cos(t * 0.45 + s) * 1.5); }
    pa.needsUpdate = true; u.fireflies.material.opacity = 0.6 + 0.4 * Math.sin(t * 3); }
}

// ---------------------------------------------------------------- the camera
// A camera "state" looks at a point (tx,ty,tz) from a distance r, turned az degrees around and el degrees up.
function baseState(aspect){ const fov = aspect >= 1.3 ? 34 : aspect >= 0.9 ? 44 : 60; return {tx:0, ty:3, tz:0, r:24.1, az:0, el:4.75, fov}; }
function placeCam(cam, s, aspect){
  const a = s.az * D2R, e = s.el * D2R;
  cam.position.set(s.tx + Math.sin(a) * Math.cos(e) * s.r, Math.max(0.5, s.ty + Math.sin(e) * s.r), s.tz + Math.cos(a) * Math.cos(e) * s.r);
  cam.fov = s.fov; cam.aspect = aspect; cam.updateProjectionMatrix(); cam.lookAt(s.tx, s.ty, s.tz); cam.updateMatrixWorld();
}
const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
function mixState(a, b, u){ const o = {}; for(const k in a) o[k] = lerp(a[k], b[k], u); return o; }
// where the camera ends up for one move, starting from s0
function shotTarget(sh, s0, t, ctx){
  const b = ctx.base, s = {...s0};
  switch(sh.k){
    case 'wide': return {...b};
    case 'push': s.r = s0.r * 0.58; s.fov = s0.fov * 0.95; return s;
    case 'pull': return {tx:lerp(s0.tx, b.tx, 0.7), ty:lerp(s0.ty, b.ty, 0.7), tz:lerp(s0.tz, b.tz, 0.7), r:Math.max(s0.r * 1.45, b.r * 1.15), az:s0.az * 0.5, el:Math.max(s0.el, b.el) + 3, fov:b.fov};   // always ends wide
    case 'orbit': s.az = s0.az + (s0.az > 5 ? -38 : 38); return s;
    case 'crane': s.el = 32; s.r = s0.r * 1.25; s.ty = s0.ty - 1; return s;
    case 'low': s.el = -7; s.r = s0.r * 0.7; s.ty = s0.ty + 0.6; return s;
    case 'pan': s.tx = s0.tx + (sh.dir || 1) * 12; return s;
    case 'close': case 'follow': {
      const c = ctx.who(sh.who, t); if(!c) return s;
      if(sh.k === 'close') return {tx:c.x, ty:c.head, tz:c.z, r:c.h * 1.5, az:clamp(c.yaw / D2R * 0.55, -40, 40), el:3, fov:b.fov};
      return {tx:c.x, ty:c.h * 0.6, tz:c.z, r:Math.min(s0.r, 18), az:s0.az, el:8, fov:b.fov}; }
  }
  return s;
}
function camState(shots, i, t, ctx){
  if(i < 0) return ctx.base;
  const sh = shots[i], s0 = camState(shots, i - 1, sh.t0, ctx), s1 = shotTarget(sh, s0, t, ctx);
  return mixState(s0, s1, ease(clamp((t - sh.t0) / Math.max(0.05, sh.t1 - sh.t0), 0, 1)));
}
export function camAt(o, t, ctx){
  const shots = (o.shots || []).slice().sort((a, b) => a.t0 - b.t0); let i = -1; while(i + 1 < shots.length && shots[i + 1].t0 <= t) i++;
  const s = camState(shots, i, t, ctx); s.az += Math.sin(t * 0.47) * 0.35; s.el += Math.sin(t * 0.31 + 1) * 0.2;   // a little hand-held life
  return s;
}

// ---------------------------------------------------------------- characters in the world
// A 3D character's 2D position (its feet) is turned into a spot on the 3D ground, as seen by the Wide camera,
// so what you place in the editor stands in the same spot, at the same size, in the 3D world.
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), baseCam = new THREE.PerspectiveCamera(), v3 = new THREE.Vector3(), v3b = new THREE.Vector3();
const K2D = 30.9;   // 2D drawing units per character unit (same size as the 3D character pictures)
function toGround(x, y, W, H){
  ray.setFromCamera({x:x / W * 2 - 1, y:-(y / H * 2 - 1)}, baseCam);
  const hit = ray.ray.intersectPlane(plane, v3);
  if(!hit || hit.distanceTo(baseCam.position) > 160){ const d = ray.ray.direction.clone(); d.y = Math.min(d.y, -0.001); const p = ray.ray.origin.clone().addScaledVector(ray.ray.direction, 160); return [p.x, p.z]; }
  return [hit.x, hit.z];
}
function sizeAt(x, z, H){   // 2D units per 3D unit, standing at x,z
  v3.set(x, 0, z).project(baseCam); v3b.set(x, 1, z).project(baseCam); return Math.abs(v3b.y - v3.y) * H / 2;
}
const castCache = {};
function castOf(o){
  const look = o.look ? {skin:o.look.skin, hair:o.look.hair, top:o.look.top, bottom:o.look.bottom} : null, k = o.id + '|' + o.preset + JSON.stringify(look || {});
  let c = castCache[k]; if(c) return c;
  const ch = build3d(o.preset, look); ch.root.traverse(m => { if(m.isMesh){ m.castShadow = true; } });
  const holder = new THREE.Group(); holder.add(ch.root);
  ch.root.rotation.y = 0; const box = new THREE.Box3().setFromObject(ch.root);
  return castCache[k] = {ch, holder, height:box.max.y};
}
function castList(t){
  const out = [];
  for(const L of P.layers){ if(!L.visible) continue; for(const o of L.objects) if(o.type === 'char' && PRESETS3D[o.preset] && shownAt(o, t)) out.push(o); }
  return out;
}
// where a character stands at time t, which way it faces, and how big it is in the 3D world
function charInfo(o0, t, W, H){
  const o = E(o0, t), c = castOf(o0), [x, z] = toGround(o.x, o.y, W, H), s = K2D * Math.abs(o.scaleY || 1) / sizeAt(x, z, H);
  // which way it faces: where it is walking, or left / right like in 2D (turned a little towards the camera)
  const pa = toGround(propAt(o0, 'x', t - 0.25), propAt(o0, 'y', t - 0.25), W, H), pb = toGround(propAt(o0, 'x', t + 0.25), propAt(o0, 'y', t + 0.25), W, H);
  const vx = pb[0] - pa[0], vz = pb[1] - pa[1], sp = Math.hypot(vx, vz) / 0.5, side = (o.face || 1) * Math.sign(o.scaleX || 1);
  const idle = side * 0.8, move = sp > 0.05 ? Math.atan2(vx, vz) : idle, k = clamp(sp / 1.5, 0, 1);
  let d = move - idle; while(d > Math.PI) d -= 2 * Math.PI; while(d < -Math.PI) d += 2 * Math.PI;
  const yaw = o0.autoFace === false ? idle : idle + d * k;
  return {o, c, x, z, s, yaw, h:c.height * s, head:c.height * s * 0.86};
}
function placeCast(list, t, W, H){
  for(const o0 of list){
    const I = charInfo(o0, t, W, H), o = I.o, c = I.c; if((o.opacity ?? 1) < 0.05) continue;
    const p = VG_CHAR.poseAt(o, t), act = VG_CHAR.actionAt(o, t);
    if(o.lip && VG_CHAR.lip){ const lv = VG_CHAR.lip(o, t); if(lv > 0.06) p.mouth = Math.max(p.mouth, Math.min(1, lv * 1.15)); }
    pose3d(c.ch, p, t, act, o); c.ch.root.rotation.y = 0;
    c.holder.position.set(I.x, 0, I.z); c.holder.scale.setScalar(I.s); c.holder.rotation.y = I.yaw; CAST.add(c.holder);
  }
}

// ---------------------------------------------------------------- draw a 3D stage into the 2D canvas
const state = {P:null, t:-1, ids:new Set()};
function fallback(c, W, H, msg){ const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#8EC5FF'); g.addColorStop(0.55, '#FDE6B8'); g.addColorStop(0.56, '#8DB556'); g.addColorStop(1, '#6E9A45');
  c.fillStyle = g; c.fillRect(0, 0, W, H); c.fillStyle = '#1B2A4A'; c.font = `700 ${Math.round(H * 0.035)}px "Noto Sans", sans-serif`; c.textAlign = 'center'; c.fillText(msg, W / 2, H * 0.3); }
export function draw(c, o, t){
  const W = P.width, H = P.height;
  // the stage always fills the whole canvas, whatever its own position
  c.save(); c.scale(1 / (o.scaleX || 1), 1 / (o.scaleY || 1)); c.rotate(-(o.rotation || 0) * D2R); c.translate(-o.x, -o.y);
  try{
    if(!setup()){ fallback(c, W, H, '3D needs WebGL, which this browser does not have'); return; }
    const m = c.getTransform(), cap = c.canvas && c.canvas.id === 'cv' ? (playing ? 960 : 1280) : 1920;
    const rw = Math.round(clamp(Math.hypot(m.a, m.b) * W, 160, Math.min(cap, W * 1.5))), rh = Math.max(90, Math.round(rw * H / W));
    if(R.domElement.width !== rw || R.domElement.height !== rh) R.setSize(rw, rh, false);
    const g = placeGroup(o.place);
    if(curPlace !== g){ placeHolder.clear(); placeHolder.add(g); curPlace = g; curLight = null; }
    applyLight(o.light, g); U.uTime.value = t; animatePlace(g, t);
    const aspect = W / H, base = baseState(aspect); placeCam(baseCam, base, aspect);
    CAST.clear(); const list = castList(t); placeCast(list, t, W, H);
    state.P = P; state.t = t; state.ids = new Set(list.map(x => x.id));
    const camOn = window.VG_CAMON || !(c.canvas && c.canvas.id === 'cv');
    const all = chars3d(), ctx = {base, who:(id, tt) => { const o = all.find(x => x.id === id) || list[0] || all[0]; return o ? charInfo(o, tt, W, H) : null; }};
    placeCam(camera, camOn ? camAt(o, t, ctx) : base, aspect);
    R.render(scene, camera);
    c.drawImage(R.domElement, 0, 0, W, H);
    // soft dark edges, like a film camera
    const vg = c.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,5,0,0.32)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
    if(!camOn && (o.shots || []).length && c.canvas && c.canvas.id === 'cv'){ const fs = Math.round(H * 0.026); c.font = `700 ${fs}px "Noto Sans", sans-serif`; c.textAlign = 'left';
      const txt = '🎥 3D camera moves show when you press ▶ Play', tw = c.measureText(txt).width; c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(fs * 0.5, fs * 0.5, tw + fs, fs * 1.7); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(txt, fs, fs * 1.35); }
  }catch(e){ console.error(e); fallback(c, W, H, '3D stage error: ' + e.message); }
  finally{ c.restore(); }
}
// true when this 3D character is already drawn inside a 3D stage (so the flat picture is skipped)
export function covers(o, t){ return state.P === P && Math.abs(state.t - t) < 1e-6 && state.ids.has(o.id); }

export function make(place = 'village', light = 'morning', W = 1280, H = 720){
  return {type:'stage3d', place, light, shots:[], x:0, y:0, w:W, h:H, rotation:0, scaleX:1, scaleY:1, opacity:1};   // always drawn over the whole canvas
}

// ---------------------------------------------------------------- side panel (shown when a 3D stage is selected)
const $ = id => document.getElementById(id);
function selStage(){ const s = selId && findObj(selId); return s && s.o.type === 'stage3d' ? s.o : null; }
function chars3d(){ const out = []; for(const L of P.layers) for(const o of L.objects) if(o.type === 'char' && PRESETS3D[o.preset]) out.push(o); return out; }
const charName = (o, i) => (o.name || PRESETS3D[o.preset].name) + ' ' + (i + 1);
function syncUI(){
  const sec = $('stageSec'); if(!sec) return; const o = selStage(); sec.style.display = o ? '' : 'none'; if(!o) return;
  $('stPlace').value = o.place; $('stLight').value = o.light;
  const cs = chars3d(), who = $('stWho'), prev = who.value;
  who.innerHTML = cs.length ? cs.map((c, i) => `<option value="${c.id}">${charName(c, i)}</option>`).join('') : '<option value="">(add a 3D character first)</option>';
  if(cs.some(c => c.id === prev)) who.value = prev;
  const shots = (o.shots || []).slice().sort((a, b) => a.t0 - b.t0);
  $('stList').innerHTML = shots.length ? shots.map(s => { const c = cs.find(x => x.id === s.who), n = c ? ' · ' + charName(c, cs.indexOf(c)) : '';
      return `<div class="layer${T >= s.t0 - 1e-6 && T <= s.t1 + 1e-6 ? ' sel' : ''}"><span class="nm" data-t="${s.t0}">${SHOT_NAME[s.k]}${n} <span class="hint">${s.t0.toFixed(1)}–${s.t1.toFixed(1)} s</span></span><button data-del="${(o.shots || []).indexOf(s)}" title="Remove">✕</button></div>`; }).join('')
    : '<div class="hint">No camera moves yet. The camera stays on Wide.</div>';
  $('stList').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { pushUndo(); o.shots.splice(+b.dataset.del, 1); window.draw(); autosave(); syncUI(); });
  $('stList').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { setTime(+b.dataset.t); });
}
function initUI(){
  if(!$('stageSec')) return;
  $('stPlace').innerHTML = Object.entries(PLACES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  $('stLight').innerHTML = Object.entries(LIGHTS).map(([k, L]) => `<option value="${k}">${L.name}</option>`).join('');
  $('stPlace').onchange = e => { const o = selStage(); if(!o) return; pushUndo(); o.place = e.target.value; window.draw(); autosave(); };
  $('stLight').onchange = e => { const o = selStage(); if(!o) return; pushUndo(); o.light = e.target.value; window.draw(); autosave(); };
  $('stShots').innerHTML = SHOTS.map(([k, n]) => `<button data-shot="${k}">${n}</button>`).join('');
  $('stShots').querySelectorAll('button').forEach(b => b.onclick = () => {
    const o = selStage(); if(!o) return; const k = b.dataset.shot, d = +$('stDur').value, t0 = Math.round(T * 30) / 30, t1 = Math.min(P.duration, t0 + d);
    if(t1 - t0 < 0.2) return toast('Move the time back a little: the video ends here', true);
    if((k === 'close' || k === 'follow') && !chars3d().length) return toast('Add a 3D character first (Library → 3D characters)', true);
    pushUndo(); o.shots = o.shots || []; const sh = {k, t0:+t0.toFixed(2), t1:+t1.toFixed(2)};
    if(k === 'close' || k === 'follow') sh.who = $('stWho').value; if(k === 'pan') sh.dir = o.shots.filter(s => s.k === 'pan').length % 2 ? -1 : 1;
    o.shots.push(sh); autosave(); setTime(t1); syncUI(); toast(SHOT_NAME[k] + ' added from ' + t0.toFixed(1) + ' to ' + t1.toFixed(1) + ' s. Press ▶ Play to see it');
  });
  $('stClear').onclick = () => { const o = selStage(); if(!o || !(o.shots || []).length) return; pushUndo(); o.shots = []; window.draw(); autosave(); syncUI(); };
}

// ---------------------------------------------------------------- plug into the Animator
window.VG_STAGE = {make, draw, covers, camAt, syncUI, PLACES, LIGHTS, SHOTS};
{
  const C = window.VG_CHAR;
  if(C){ const draw0 = C.draw; C.draw = function(c, o, t){ if(C.PRESETS[o.preset] && C.PRESETS[o.preset].is3d && covers(o, t)) return; return draw0(c, o, t); }; }
  const LIB = window.VG_LIBRARY;
  if(LIB) Object.keys(PLACES).reverse().forEach(k => LIB.unshift({cat:'3D places', name:PLACES[k].replace(/^\S+\s/, '') + ' (3D)', bg:true, make:(W, H) => make(k, 'morning', W, H)}));
  initUI();
  window.VG_STAGE_READY = true; if(window.draw) try{ window.draw(); }catch(e){}
}
