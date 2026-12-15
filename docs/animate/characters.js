/* ==========================================================================
   VideoGen Animator – animated characters (bones + ready actions). No AI.
   A character is one object {type:'char', look..., face, actions:[{a, t0, t1}]}.
   Its pose at any time is calculated from the action (walk, run, wave…), then
   the body is drawn joint by joint: hip → knee → foot, shoulder → elbow → hand.
   ========================================================================== */
(function(){
const D2R = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- looks
const PRESETS = {
  man:     {name:'Man', skin:'#9A6340', hair:'#1E1611', top:'#2E86C1', bottom:'#2C3E50', style:'pants', moustache:true},
  woman:   {name:'Woman in saree', skin:'#9A6340', hair:'#1E1611', top:'#1E8449', bottom:'#C8102E', extra:'#E7B416', style:'saree', bun:true, bindi:true},
  boy:     {name:'Boy', skin:'#9A6340', hair:'#1E1611', top:'#E74C3C', bottom:'#2C3E50', style:'shorts', size:0.7},
  girl:    {name:'Girl', skin:'#9A6340', hair:'#1E1611', top:'#F06292', bottom:'#F06292', extra:'#FFEB3B', style:'frock', plait:true, bindi:true, size:0.68},
  farmer:  {name:'Farmer', skin:'#8B5A3C', hair:'#1E1611', top:'#F4F1E8', bottom:'#FFFFFF', extra:'#B03A2E', style:'dhoti', turban:'#C0392B', moustache:true},
  elder:   {name:'Grandfather', skin:'#9A6340', hair:'#9E9E9E', top:'#FDFEFE', bottom:'#FFFFFF', extra:'#D5DBDB', style:'dhoti', bald:true, beard:'#ECECEC', tilak:true},
  office:  {name:'Office person', skin:'#9A6340', hair:'#1E1611', top:'#FDFEFE', bottom:'#2C3E50', style:'pants', tie:'#C0392B', sleeves:true},
  advisor: {name:'Insurance advisor', skin:'#9A6340', hair:'#1E1611', top:'#1B4F72', bottom:'#1B4F72', style:'pants', tie:'#F39C12', sleeves:true},
  rishi:   {name:'Rishi (standing)', skin:'#9A6340', hair:'#6d6d6d', top:'#E67E22', bottom:'#E67E22', style:'robe', beard:'#E0E0E0', topknot:true, tilak:true},
  bean:    {name:'Stick figure (comedy)', bean:true, top:'#A3A3A3', skin:'#A3A3A3', hair:'#1d1d1d', bottom:'#A3A3A3', style:'pants'},
  beanSword: {name:'Stick figure with sword', bean:true, top:'#A3A3A3', skin:'#A3A3A3', hair:'#1d1d1d', bottom:'#A3A3A3', style:'pants', weapon:'sword'},
  warrior: {name:'Warrior (sword)', skin:'#9A6340', hair:'#1E1611', top:'#7F8C8D', bottom:'#6E2C00', extra:'#B7950B', style:'shorts', helmet:'#B7950B', weapon:'sword', moustache:true, sleeves:false},
  archer:  {name:'Archer (bow)', skin:'#8B5A3C', hair:'#1E1611', top:'#1E8449', bottom:'#6E2C00', extra:'#D4AC0D', style:'dhoti', weapon:'bow', turban:'#1E8449'},
  king:    {name:'King', skin:'#9A6340', hair:'#1E1611', top:'#8E44AD', bottom:'#F4D03F', extra:'#F1C40F', style:'dhoti', crown:'#F1C40F', moustache:true},
};
const ACTIONS = [
  ['idle', 'Stand', '🧍'], ['walk', 'Walk', '🚶'], ['run', 'Run', '🏃'], ['jump', 'Jump', '🦘'], ['sit', 'Sit', '🪑'], ['wave', 'Wave', '👋'],
  ['namaste', 'Namaste', '🙏'], ['talk', 'Talk', '🗣️'], ['point', 'Point', '👉'], ['clap', 'Clap', '👏'], ['dance', 'Dance', '💃'], ['bow', 'Bow', '🙇'],
  ['fall', 'Fall', '💫'], ['attack', 'Sword attack', '⚔️'], ['thrust', 'Sword thrust', '🗡️'], ['block', 'Block', '🛡️'], ['dodge', 'Dodge', '↩️'],
  ['hit', 'Get hit', '💥'], ['victory', 'Victory', '🏆'], ['shoot', 'Shoot arrow', '🏹'],
  ['cry', 'Cry', '😭'], ['scream', 'Scream', '😱'], ['flee', 'Run away scared', '💨'],
  ['meditate', 'Meditate (cross-legged)', '🧘'], ['listen', 'Sit and listen', '🙇'], ['teach', 'Teach (sitting)', '🧑‍🏫'], ['bless', 'Bless', '🖐️'],
];
const SPEED = {walk:70, run:210};   // pixels per second at size 1 (used by "move forward")

// ---------------------------------------------------------------- poses (angles in degrees; 0 = hanging down, + = forward)
const P0 = () => ({lean:0, head:0, yOff:0, rot:0, hipF:0, kneeF:0, hipB:0, kneeB:0, shF:6, elF:10, shB:-6, elB:10, mouth:0});
function pose(a, lt, t){
  const p = P0(), br = Math.sin(t * 2.1);
  switch(a){
    case 'idle': p.yOff = br * 0.6; p.shF = 5 + br; p.shB = -5 - br; p.head = Math.sin(t * 0.7) * 2; break;
    case 'walk': { const w = 2 * Math.PI * t / 1.0, s = Math.sin(w), c = Math.cos(w);
      p.hipF = 24 * s; p.hipB = -24 * s; p.kneeF = 5 + 32 * Math.max(0, c); p.kneeB = 5 + 32 * Math.max(0, -c);
      p.shF = -22 * s; p.shB = 22 * s; p.elF = 16 + 10 * Math.max(0, -s); p.elB = 16 + 10 * Math.max(0, s); p.yOff = -3 * Math.abs(c); p.lean = 3; break; }
    case 'run': { const w = 2 * Math.PI * t / 0.62, s = Math.sin(w), c = Math.cos(w);
      p.hipF = 42 * s; p.hipB = -42 * s; p.kneeF = 12 + 78 * Math.max(0, c); p.kneeB = 12 + 78 * Math.max(0, -c);
      p.shF = -48 * s; p.shB = 48 * s; p.elF = p.elB = 88; p.yOff = -8 * Math.abs(c); p.lean = 14; p.head = -6; break; }
    case 'jump': { const ph = (lt % 1.0);
      if(ph < 0.2){ const u = ph / 0.2; p.yOff = 14 * u; p.hipF = p.hipB = 35 * u; p.kneeF = p.kneeB = 70 * u; p.shF = p.shB = -30 * u; }
      else if(ph < 0.8){ const u = (ph - 0.2) / 0.6; p.yOff = -70 * Math.sin(Math.PI * u); p.hipF = 30; p.hipB = 15; p.kneeF = 50; p.kneeB = 40; p.shF = p.shB = 150 - 40 * u; p.elF = p.elB = 10; }
      else { const u = 1 - (ph - 0.8) / 0.2; p.yOff = 12 * u; p.hipF = p.hipB = 30 * u; p.kneeF = p.kneeB = 60 * u; } break; }
    case 'cry': { const sob = Math.sin(t * 24); p.shF = 128; p.elF = 78; p.shB = 120; p.elB = 84; p.head = 12 + sob * 1.5; p.yOff = sob * 0.9; p.lean = 6; p.mouth = 0.55 + 0.25 * Math.abs(sob); break; }
    case 'scream': { const j = Math.sin(t * 38); p.shF = 138 + j * 8; p.shB = -138 - j * 8; p.elF = 22; p.elB = -22; p.head = -8; p.yOff = j * 1.2; p.mouth = 1; break; }
    case 'flee': { const w = 2 * Math.PI * t / 0.5, s2 = Math.sin(w), c2 = Math.cos(w);
      p.hipF = 44 * s2; p.hipB = -44 * s2; p.kneeF = 12 + 80 * Math.max(0, c2); p.kneeB = 12 + 80 * Math.max(0, -c2);
      p.shF = 135 + 30 * s2; p.shB = -135 + 30 * s2; p.elF = 25; p.elB = -25; p.yOff = -9 * Math.abs(c2); p.lean = 18; p.head = -10; p.mouth = 1; break; }
    case 'meditate': p.cross = 1; p.yOff = 75 + br * 0.4; p.hipF = p.hipB = 86; p.kneeF = p.kneeB = 165; p.shF = 24; p.shB = 18; p.elF = p.elB = 52; p.eyesClosed = 1; p.head = 3; break;
    case 'listen': p.cross = 1; p.yOff = 75 + br * 0.4; p.hipF = p.hipB = 86; p.kneeF = p.kneeB = 165; p.shF = 14; p.shB = 10; p.elF = p.elB = 72; p.head = 4 + 3 * Math.max(0, Math.sin(t * 1.3)); break;   // gentle nods
    case 'teach': p.cross = 1; p.yOff = 75 + br * 0.4; p.hipF = p.hipB = 86; p.kneeF = p.kneeB = 165; p.shB = 18; p.elB = 52;
      p.shF = 112 + 8 * Math.sin(t * 1.7); p.elF = 58 + 10 * Math.sin(t * 2.3); p.mouth = Math.abs(Math.sin(t * 11)) * (0.5 + 0.5 * Math.sin(t * 2.9)); p.head = Math.sin(t * 2.2) * 3; break;
    case 'bless': p.shF = 118; p.elF = 34 + 4 * Math.sin(t * 1.5); p.head = 5; p.yOff = br * 0.5; p.eyesClosed = Math.sin(t * 0.9) > 0.2 ? 1 : 0; break;
    case 'sit': p.yOff = 42; p.hipF = p.hipB = 88; p.kneeF = p.kneeB = 88; p.shF = 30 + br; p.shB = 26; p.elF = p.elB = 40; break;
    case 'wave': p.shF = 155; p.elF = 25 + 28 * Math.sin(t * 10); p.head = 4; p.yOff = br * 0.6; break;
    case 'namaste': p.shF = p.shB = 38; p.elF = p.elB = 112; p.head = 10; p.lean = 4; break;
    case 'talk': p.mouth = Math.abs(Math.sin(t * 13)) * (0.6 + 0.4 * Math.sin(t * 3.3)); p.shF = 22 + 14 * Math.sin(t * 2.6); p.elF = 62 + 22 * Math.sin(t * 2.1); p.head = Math.sin(t * 4) * 3; p.yOff = br * 0.6; break;
    case 'point': p.shF = 88; p.elF = 4; p.head = -3; break;
    case 'clap': { const k = 0.5 + 0.5 * Math.sin(2 * Math.PI * t / 0.45); p.shF = 48; p.shB = 48; p.elF = 55 + 45 * k; p.elB = 55 + 45 * k; p.mouth = 0.3; break; }
    case 'dance': { const w = t * 5.5; p.lean = 8 * Math.sin(w); p.shF = 140 + 25 * Math.sin(w * 1.2); p.shB = 140 - 25 * Math.sin(w * 1.2); p.elF = p.elB = 35;
      p.hipF = 14 * Math.sin(w); p.hipB = -14 * Math.sin(w); p.kneeF = 10 + 15 * Math.max(0, Math.sin(w)); p.kneeB = 10 + 15 * Math.max(0, -Math.sin(w)); p.yOff = -5 * Math.abs(Math.sin(w)); p.mouth = 0.2; break; }
    case 'bow': { const u = clamp(lt / 0.6, 0, 1); p.lean = 42 * u; p.head = 10 * u; p.shF = 25; p.shB = 15; p.elF = p.elB = 20; break; }
    case 'fall': { const u = clamp(lt / 0.55, 0, 1), e = u * u; p.rot = -88 * e; p.shF = 6 + 80 * e; p.shB = -6 - 40 * e; p.hipF = 20 * e; p.kneeF = 25 * e; p.mouth = 0.5 * (1 - e); break; }
    case 'attack': { const ph = (lt % 0.9) / 0.9, sw = ph < 0.45 ? ph / 0.45 : 1 - (ph - 0.45) / 0.55, e = sw * sw * (3 - 2 * sw);
      p.shF = lerp(160, 50, e); p.elF = lerp(40, 5, e); p.shB = -20; p.elB = 40; p.lean = 4 + 10 * e; p.hipF = 18; p.hipB = -16; p.kneeF = 14; p.kneeB = 6; p.mouth = e > 0.6 ? 0.6 : 0; break; }
    case 'thrust': { const ph = (lt % 0.8) / 0.8, e = ph < 0.35 ? ph / 0.35 : 1 - (ph - 0.35) / 0.65, k = e * e * (3 - 2 * e);
      p.shF = lerp(60, 92, k); p.elF = lerp(75, 0, k); p.lean = lerp(0, 14, k); p.hipF = lerp(10, 34, k); p.hipB = -22; p.kneeF = lerp(10, 28, k); p.kneeB = 6; p.shB = -30; p.elB = 40; p.mouth = k > 0.7 ? 0.5 : 0; break; }
    case 'block': p.shF = 128; p.elF = 62; p.shB = -25; p.elB = 50; p.lean = -6; p.hipF = 22; p.hipB = -20; p.kneeF = 18; p.kneeB = 8; p.head = -4; p.yOff = 3 + br * 0.5; break;
    case 'dodge': { const k = Math.sin(Math.PI * clamp(lt / 0.8, 0, 1)); p.lean = -30 * k; p.yOff = 12 * k; p.hipF = 30 * k; p.kneeF = 42 * k; p.hipB = -28 * k; p.kneeB = 30 * k; p.shF = 40; p.elF = 30; p.shB = -45; p.elB = 40; p.head = -6 * k; break; }
    case 'hit': { const u = clamp(lt / 0.55, 0, 1), k = Math.sin(Math.PI * u) * (1 - u * 0.3); p.lean = -24 * k; p.head = -16 * k; p.shF = 40 + 55 * k; p.elF = 20; p.shB = -40 - 35 * k;
      p.elB = 20; p.hipF = -12 * k; p.hipB = 10 * k; p.mouth = 0.75 * k; p.yOff = 5 * k; break; }
    case 'victory': p.shF = 172; p.elF = 8; p.shB = -15; p.elB = 30; p.head = -8; p.mouth = 0.45 + 0.3 * Math.abs(Math.sin(t * 5)); p.yOff = br * 0.6; break;
    case 'shoot': { const ph = (lt % 1.4) / 1.4, pull = ph < 0.7 ? ph / 0.7 : 0; p.shF = 88; p.elF = 0; p.shB = 84; p.elB = lerp(20, 150, pull); p.lean = -3; p.hipF = 12; p.hipB = -12; break; }
  }
  return p;
}
function mixPose(a, b, w){ const o = {}; for(const k in a) o[k] = lerp(a[k], b[k], w); return o; }
function poseAt(o, t){
  const acts = o.actions || []; let seg = null;
  for(const s of acts) if(t >= s.t0 && t <= s.t1) seg = s;
  const idle = pose('idle', t, t);
  if(!seg){ const last = acts.filter(s => s.t1 < t && s.a === 'fall' && s.stay).pop(); if(last) return pose('fall', 9, t); return idle; }
  const lt = t - seg.t0, ps = pose(seg.a, lt, t), ramp = 0.18;
  let w = Math.min(1, lt / ramp, (seg.t1 - t) / ramp);
  if(seg.a === 'fall') w = Math.min(1, (seg.t1 - t) / 0.4);   // falls instantly, gets up at the end
  return w >= 1 ? ps : mixPose(idle, ps, clamp(w, 0, 1));
}
function actionAt(o, t){ for(const s of o.actions || []) if(t >= s.t0 && t <= s.t1) return s.a; return 'idle'; }

// ---------------------------------------------------------------- drawing
const dir = a => [Math.sin(a * D2R), Math.cos(a * D2R)];
function shade(c, f){ const n = parseInt(c.slice(1, 7), 16); return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.min(255, Math.round(v * f)).toString(16).padStart(2, '0')).join(''); }
// cartoon style: dark outlines around every part, soft shading, big eyes (look.style = 'simple' gives the old flat look)
const OUT = '#24160f'; let TOON = true, OW = 3;
function limb(c, x, y, a1, l1, a2, l2, w1, w2, col1, col2){
  const [dx1, dy1] = dir(a1), kx = x + dx1 * l1, ky = y + dy1 * l1, [dx2, dy2] = dir(a2), ex = kx + dx2 * l2, ey = ky + dy2 * l2;
  if(TOON){ c.lineCap = 'round'; c.strokeStyle = OUT; c.lineWidth = w1 + OW; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.stroke(); c.lineWidth = w2 + OW; c.beginPath(); c.moveTo(kx, ky); c.lineTo(ex, ey); c.stroke(); }
  c.lineCap = 'round'; c.strokeStyle = col1; c.lineWidth = w1; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.stroke();
  c.strokeStyle = col2 || col1; c.lineWidth = w2; c.beginPath(); c.moveTo(kx, ky); c.lineTo(ex, ey); c.stroke();
  return [kx, ky, ex, ey, a2];
}
// soft pastel version of a colour: lighter and a little greyer (dusty rose, sage, denim…)
function mixHex(a, b, k){ if(!/^#[0-9a-f]{6}/i.test(a || '')) return a; const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); }
function pastel(col){ if(!/^#[0-9a-f]{6}/i.test(col || '')) return col; const [r, g, b] = [1, 3, 5].map(i => parseInt(col.slice(i, i + 2), 16)), m = (r + g + b) / 3;
  const grey = '#' + [r, g, b].map(v => Math.round(v + (m - v) * 0.35).toString(16).padStart(2, '0')).join(''); return mixHex(grey, '#f4eee6', 0.38); }
// ---------------------------------------------------------------- stick figure ("bean") for comedy shorts
// big round head, small bean body, thin line arms and legs, flat grey; very expressive faces
function drawBean(c, o, t, L, p, act, face){
  const sz = L.size || 1, ink = '#1d1d1d', body = L.top || '#A3A3A3', TAU = Math.PI * 2;
  let ex = o.expr || 'happy';
  if(act === 'cry') ex = 'cry'; else if(act === 'scream' || act === 'flee') ex = 'scream'; else if(act === 'hit' || act === 'fall') ex = 'shock';
  else if(['attack', 'thrust', 'block'].includes(act) && ex === 'happy') ex = 'focus';
  const jit = ex === 'scream' || ex === 'shock' ? Math.sin(t * 55) * 1.3 : 0;
  c.save(); c.scale(face * sz, sz);
  c.save(); c.fillStyle = 'rgba(0,0,0,.14)'; c.beginPath(); c.ellipse(0, 2, 24, 4.5, 0, 0, TAU); c.fill(); c.restore();
  if(p.rot) c.rotate(p.rot * D2R); c.translate(jit, p.cross ? p.yOff * 0.6 : p.yOff);
  const Hp = [0, -56], lr = p.lean * D2R, Sh = [Hp[0] + Math.sin(lr) * 36, Hp[1] - Math.cos(lr) * 36];
  const stick = (x, y, a1, l1, a2, l2) => { const [d1x, d1y] = dir(a1), kx = x + d1x * l1, ky = y + d1y * l1, [d2x, d2y] = dir(a2), ex2 = kx + d2x * l2, ey2 = ky + d2y * l2;
    c.strokeStyle = ink; c.lineWidth = 4.5; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.lineTo(ex2, ey2); c.stroke(); return [kx, ky, ex2, ey2, a2]; };
  const foot = (x, y) => { c.fillStyle = ink; c.beginPath(); c.ellipse(x + 4, y + 1, 6, 3, 0, 0, TAU); c.fill(); };
  // back arm and leg
  stick(Sh[0] - 7, Sh[1] + 12, p.shB + p.lean, 25, p.shB + p.lean + p.elB, 23);
  const bl = stick(Hp[0], Hp[1], p.hipB, 28, p.hipB - p.kneeB, 28); foot(bl[2], bl[3]);
  // bean body
  c.save(); c.translate((Hp[0] + Sh[0]) / 2, (Hp[1] + Sh[1]) / 2); c.rotate(lr); c.fillStyle = body; c.strokeStyle = ink; c.lineWidth = 3.5;
  c.beginPath(); c.ellipse(0, 0, 15, 23, 0, 0, TAU); c.fill(); c.stroke(); c.restore();
  const fl = stick(Hp[0], Hp[1], p.hipF, 28, p.hipF - p.kneeF, 28); foot(fl[2], fl[3]);
  // head
  const Hc = [Sh[0] + Math.sin(lr) * 26, Sh[1] - Math.cos(lr) * 26 - 4];
  c.save(); c.translate(Hc[0], Hc[1]); c.rotate((p.head || 0) * D2R);
  c.fillStyle = body; c.strokeStyle = ink; c.lineWidth = 3.5; c.beginPath(); c.arc(0, 0, 27, 0, TAU); c.fill(); c.stroke();
  const blink = ((t + (o.blinkOff || 0)) % 3.4) < 0.12 || !!p.eyesClosed, E1 = [3, -5], E2 = [16, -5], mouthOpen = Math.max(p.mouth || 0, 0);
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 2.6; c.lineCap = 'round';
  const brows = (a, b) => { c.lineWidth = 3.2; c.beginPath(); c.moveTo(E1[0] - 6, E1[1] - 9 + a); c.lineTo(E1[0] + 5, E1[1] - 9 + b); c.moveTo(E2[0] - 5, E2[1] - 9 + b); c.lineTo(E2[0] + 6, E2[1] - 9 + a); c.stroke(); c.lineWidth = 2.6; };
  const bigEyes = (pr) => { for(const E of [E1, E2]){ c.fillStyle = '#fff'; c.beginPath(); c.ellipse(E[0], E[1], 6, 7.5, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(E[0] + 1, E[1], pr, 0, TAU); c.fill(); } };
  if(ex === 'focus' || ex === 'angry'){   // narrow, deadly serious
    brows(-4, 3); for(const E of [E1, E2]){ c.beginPath(); c.moveTo(E[0] - 5, E[1] + 1); c.lineTo(E[0] + 5, E[1] + 1); c.stroke(); }
    if(mouthOpen > 0.15){ c.beginPath(); c.ellipse(10, 13, 5, 2 + 4 * mouthOpen, 0, 0, TAU); c.fill(); } else { c.beginPath(); c.moveTo(5, 14); c.lineTo(16, 13); c.stroke(); }
  } else if(ex === 'shock' || ex === 'surprised'){
    brows(-7, -7); bigEyes(1.6); c.beginPath(); c.ellipse(10, 15, 4.5, 6, 0, 0, TAU); c.fill();
    if(ex === 'shock'){ c.strokeStyle = '#7FC8FF'; c.fillStyle = '#7FC8FF'; c.beginPath(); c.moveTo(-18, -14); c.quadraticCurveTo(-22, -6, -18, -4); c.quadraticCurveTo(-14, -6, -18, -14); c.fill(); }   // sweat drop
  } else if(ex === 'cry'){
    brows(-2, -9); for(const E of [E1, E2]){ c.beginPath(); c.arc(E[0], E[1] + 2, 4.5, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    const w = Math.sin(t * 20) * 1.5; c.beginPath(); c.moveTo(1, 12); c.quadraticCurveTo(6, 8 + w, 10, 11); c.quadraticCurveTo(14, 8 - w, 19, 12); c.quadraticCurveTo(10, 26 + 4 * mouthOpen, 1, 12); c.fill();
    c.fillStyle = '#7FC8FF'; c.globalAlpha = 0.9; for(const E of [E1, E2]) for(let k = 0; k < 4; k++){ const ph = ((t * 2.2 + k * 0.25) % 1), y = E[1] + 4 + ph * 34; c.beginPath(); c.ellipse(E[0] + (E === E1 ? -2 : 2) - ph * 3, y, 2.2, 3, 0, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
  } else if(ex === 'scream'){
    brows(-10, -4); bigEyes(1.3); const w = Math.sin(t * 30) * 1.2; c.beginPath(); c.moveTo(1, 9); c.quadraticCurveTo(10, 6 + w, 19, 9); c.quadraticCurveTo(21, 24, 10, 26 + w); c.quadraticCurveTo(-1, 24, 1, 9); c.fill();
    c.fillStyle = '#e57373'; c.beginPath(); c.ellipse(10, 21, 4, 2.5, 0, 0, TAU); c.fill();
  } else if(ex === 'sad'){
    brows(-2, -7); if(!blink) for(const E of [E1, E2]){ c.beginPath(); c.arc(E[0], E[1], 2.6, 0, TAU); c.fill(); }
    c.beginPath(); c.arc(10, 19, 6, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
  } else {   // happy
    if(blink){ for(const E of [E1, E2]){ c.beginPath(); c.moveTo(E[0] - 3, E[1]); c.lineTo(E[0] + 3, E[1]); c.stroke(); } }
    else for(const E of [E1, E2]){ c.beginPath(); c.arc(E[0], E[1], 2.6, 0, TAU); c.fill(); }
    if(mouthOpen > 0.12){ c.beginPath(); c.ellipse(10, 12, 5, 1.5 + 5 * mouthOpen, 0, 0, TAU); c.fill(); } else { c.beginPath(); c.arc(10, 8, 7, Math.PI * 0.2, Math.PI * 0.8); c.stroke(); }
  }
  c.restore();
  // front arm (+ sword)
  const fa = stick(Sh[0] + 7, Sh[1] + 12, p.shF + p.lean, 25, p.shF + p.lean + p.elF, 23);
  if(L.weapon === 'sword'){ const [dx, dy] = dir(fa[4] + 75);
    if(act === 'attack' || act === 'thrust'){   // cyan slash streak behind the blade
      const pts = []; for(let k = 0; k <= 6; k++){ const pp = k === 0 ? p : poseAt(o, t - k * 0.028), a1 = pp.shF + pp.lean, a2 = a1 + pp.elF, [h1x, h1y] = dir(a1), [h2x, h2y] = dir(a2), [sx, sy] = dir(a2 + 75);
        const hx = Sh[0] + 7 + h1x * 25 + h2x * 23, hy = Sh[1] + 12 + h1y * 25 + h2y * 23; pts.push([hx + sx * 60, hy + sy * 60]); }
      c.strokeStyle = '#7FE3FF'; c.lineCap = 'round'; for(let k = 0; k < 6; k++){ c.globalAlpha = 0.7 * (1 - k / 6); c.lineWidth = 9 * (1 - k / 7); c.beginPath(); c.moveTo(pts[k][0], pts[k][1]); c.lineTo(pts[k + 1][0], pts[k + 1][1]); c.stroke(); } c.globalAlpha = 1; }
    c.strokeStyle = ink; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(fa[2] - dx * 8, fa[3] - dy * 8); c.lineTo(fa[2] + dx * 62, fa[3] + dy * 62); c.stroke();
    c.strokeStyle = '#E8EEF2'; c.lineWidth = 3; c.beginPath(); c.moveTo(fa[2] + dx * 6, fa[3] + dy * 6); c.lineTo(fa[2] + dx * 60, fa[3] + dy * 60); c.stroke();
    const [px, py] = dir(fa[4] - 15); c.strokeStyle = ink; c.lineWidth = 4; c.beginPath(); c.moveTo(fa[2] + dx * 4 - px * 7, fa[3] + dy * 4 - py * 7); c.lineTo(fa[2] + dx * 4 + px * 7, fa[3] + dy * 4 + py * 7); c.stroke(); }
  c.restore();
}
// ---------------------------------------------------------------- "Egg cartoon": big egg-shaped head facing us, short body in real clothes,
// thick clean outlines, soft shading, big shiny eyes and rosy cheeks (story-channel style). Same poses and actions as the other styles.
function drawEgg(c, o, t, L, p, act, face){
  const sz = L.size || 1, ink = '#2a2030', TAU = Math.PI * 2, skin = L.skin, top = L.top, bot = L.bottom;
  const robe = L.style === 'robe', saree = L.style === 'saree', dhoti = L.style === 'dhoti', frock = L.style === 'frock', shorts = L.style === 'shorts';
  let ex = ({focus:'angry', shock:'shock', cry:'cry', scream:'scream'})[o.expr] || o.expr || 'happy';
  if(act === 'cry') ex = 'cry'; else if(act === 'scream' || act === 'flee') ex = 'scream'; else if(act === 'hit' || act === 'fall') ex = 'shock';
  else if(['attack', 'thrust', 'block'].includes(act)) ex = 'angry'; else if((act === 'victory' || act === 'dance') && ex === 'happy') ex = 'laugh';
  const jit = ex === 'scream' || ex === 'shock' ? Math.sin(t * 55) * 1.1 : 0, sway = (act === 'run' ? 5 : act === 'walk' ? 3 : act === 'dance' ? 6 : 1) * Math.sin(t * (act === 'run' ? 10 : act === 'walk' ? 6.3 : 2.4));
  const fillOl = (col, w = 2.6) => { c.fillStyle = col; c.fill(); c.strokeStyle = ink; c.lineWidth = w; c.lineJoin = 'round'; c.stroke(); };
  const vshade = (x0, x1, col) => { const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, shade(col, 1.06)); g.addColorStop(0.55, col); g.addColorStop(1, shade(col, 0.8)); return g; };
  const stick = (x, y, a1, l1, a2, l2, mx, w, c1, c2) => {   // two-part limb; mx mirrors (-1) or squeezes the sideways part
    const d1 = dir(a1), d2 = dir(a2), kx = x + d1[0] * l1 * mx, ky = y + d1[1] * l1, ex2 = kx + d2[0] * l2 * mx, ey2 = ky + d2[1] * l2;
    c.lineCap = c.lineJoin = 'round'; c.strokeStyle = ink; c.lineWidth = w + 4; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.lineTo(ex2, ey2); c.stroke();
    c.strokeStyle = c1; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.stroke(); c.strokeStyle = c2 || c1; c.beginPath(); c.moveTo(kx, ky); c.lineTo(ex2, ey2); c.stroke();
    return [kx, ky, ex2, ey2]; };
  const hand = (x, y) => { c.beginPath(); c.arc(x, y, 5.6, 0, TAU); fillOl(skin, 2.2); };
  const foot = (x, y) => { c.beginPath(); c.ellipse(x + 3, y + 1, 9, 4.6, 0, 0, TAU); fillOl('#5b3b28', 2.2); };
  c.save(); c.scale(face * sz, sz);
  c.save(); c.fillStyle = 'rgba(0,0,0,.16)'; c.beginPath(); c.ellipse(0, 2, 34, 6, 0, 0, TAU); c.fill(); c.restore();   // ground shadow
  if(act === 'sit'){ c.fillStyle = '#9a6a40'; c.strokeStyle = ink; c.lineWidth = 2.2; c.beginPath(); c.rect(-30, -14, 60, 7); c.fill(); c.stroke(); c.beginPath(); c.rect(-26, -7, 5, 7); c.rect(21, -7, 5, 7); c.fill(); c.stroke(); }
  if(p.rot) c.rotate(p.rot * D2R);
  if(p.cross) c.translate(jit, -24 + (p.yOff - 75)); else { c.translate(jit, p.yOff + (act === 'sit' ? -28 : 0)); c.translate(0, -54); }   // origin at the hip (on the floor when cross-legged)
  // ---- legs (front view: steps show as a small side-to-side swing)
  const legC = robe || saree ? skin : (dhoti || frock) ? skin : bot, shinC = shorts || dhoti || frock ? skin : legC;
  const sq = act === 'sit' ? 0.9 : 0.55;
  if(p.cross){   // folded legs: one wide shape in the clothes' colour, feet resting on top
    const lc = saree || robe ? (saree ? bot : top) : dhoti ? bot : frock ? top : bot;
    c.beginPath(); c.moveTo(-46, 16); c.quadraticCurveTo(-50, -6, -24, -8); c.quadraticCurveTo(0, -12, 24, -8); c.quadraticCurveTo(50, -6, 46, 16); c.quadraticCurveTo(0, 26, -46, 16); c.closePath();
    c.fillStyle = vshade(-48, 48, lc); c.fill(); c.strokeStyle = ink; c.lineWidth = 2.6; c.stroke();
    c.strokeStyle = shade(lc, 0.75); c.lineWidth = 1.6; c.beginPath(); c.moveTo(-6, -8); c.quadraticCurveTo(0, 6, 8, 18); c.stroke();
    for(const s2 of [-1, 1]){ c.beginPath(); c.ellipse(s2 * 22, 6, 9, 5, s2 * 0.3, 0, TAU); fillOl(skin, 2); }
  } else {
  const lb = stick(-11, 0, p.hipB, 27, p.hipB - p.kneeB, 25, sq, 8, shade(legC, 0.88), shade(shinC, 0.88)); foot(lb[2] - 4, lb[3]);
  const lf = stick(11, 0, p.hipF, 27, p.hipF - p.kneeF, 25, sq, 8, legC, shinC); foot(lf[2] + 2, lf[3]);
  }
  // ---- skirts that hang from the hip (saree, dhoti, frock, robe) do not lean
  const skirt = (len, col, edge) => { c.beginPath(); c.moveTo(-23, -4); c.lineTo(23, -4); c.quadraticCurveTo(30 + sway, len * 0.6, 29 + sway, len); c.quadraticCurveTo(0 + sway * 1.3, len + 5, -29 + sway * 0.6, len); c.quadraticCurveTo(-30, len * 0.6, -23, -4); c.closePath();
    c.fillStyle = vshade(-29, 29, col); c.fill(); c.strokeStyle = ink; c.lineWidth = 2.6; c.stroke();
    c.save(); c.clip(); c.strokeStyle = shade(col, 0.78); c.lineWidth = 1.6; for(const k of [-9, 5]){ c.beginPath(); c.moveTo(k, 2); c.quadraticCurveTo(k * 1.4 + sway, len * 0.5, k * 1.8 + sway * 1.2, len + 4); c.stroke(); }
    if(edge){ c.fillStyle = edge; c.fillRect(-40, len - 6, 80, 7); } c.restore(); };
  if(!p.cross){ if(saree || robe) skirt(50, saree ? bot : top, saree ? L.extra : null);
  else if(dhoti) skirt(32, bot, null);
  else if(frock) skirt(26, top, L.extra); }
  // ---- upper body leans from the hip
  c.save(); c.rotate(p.lean * D2R);
  const SH = [0, -46], shL = [-23, -40], shR = [23, -40];
  // back arm (mirrored so it lifts outwards on its own side)
  let armUp = L.sleeves || robe || saree ? top : top, armLow = L.sleeves || robe ? top : skin;
  const twoHands = act === 'namaste' || act === 'clap', k = act === 'clap' ? clamp((p.elF - 55) / 45, 0, 1) : 1;
  const towards = (sx, sy, hx, hy, side, col1, col2) => { const ex2 = (sx + hx) / 2 + side * 9, ey2 = (sy + hy) / 2 + 6; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = ink; c.lineWidth = 12; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex2, ey2); c.lineTo(hx, hy); c.stroke();
    c.strokeStyle = col1; c.lineWidth = 8; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex2, ey2); c.stroke(); c.strokeStyle = col2; c.beginPath(); c.moveTo(ex2, ey2); c.lineTo(hx, hy); c.stroke(); return [ex2, ey2, hx, hy]; };
  let ab;
  if(twoHands) ab = towards(shL[0], shL[1], -2 - 12 * (1 - k), -30, -1, shade(armUp, 0.88), shade(armLow, 0.88));
  else ab = stick(shL[0], shL[1], p.shB, 25, p.shB + p.elB, 23, -1, 8, shade(armUp, 0.88), shade(armLow, 0.88));
  hand(ab[2], ab[3]);
  // torso (shirt / blouse / robe / frock top)
  c.beginPath(); c.moveTo(-23, -46); c.quadraticCurveTo(0, -52, 23, -46); c.lineTo(25, -2); c.quadraticCurveTo(0, 3, -25, -2); c.closePath();
  c.fillStyle = vshade(-25, 25, top); c.fill(); c.strokeStyle = ink; c.lineWidth = 2.6; c.stroke();
  if(L.style === 'pants' || shorts){ c.beginPath(); c.moveTo(-25, -8); c.quadraticCurveTo(0, -3, 25, -8); c.lineTo(25, -1); c.quadraticCurveTo(0, 4, -25, -1); c.closePath(); fillOl(bot, 2); }   // trouser waist
  if(!robe && !frock){ c.strokeStyle = shade(top, 0.7); c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -48); c.lineTo(0, -10); c.stroke(); c.fillStyle = shade(top, 0.62); for(const y of [-38, -28, -18]){ c.beginPath(); c.arc(0, y, 1.6, 0, TAU); c.fill(); } }
  if(saree){ c.save(); c.beginPath(); c.moveTo(-23, -46); c.quadraticCurveTo(0, -52, 23, -46); c.lineTo(25, -2); c.quadraticCurveTo(0, 3, -25, -2); c.closePath(); c.clip();
    c.fillStyle = bot; c.beginPath(); c.moveTo(-26, -50); c.lineTo(-6, -50); c.lineTo(28, 2); c.lineTo(8, 4); c.closePath(); c.fill(); c.strokeStyle = L.extra || '#E7B416'; c.lineWidth = 4; c.beginPath(); c.moveTo(-6, -50); c.lineTo(28, 2); c.stroke(); c.restore(); }
  if(L.tie){ c.beginPath(); c.moveTo(-3, -46); c.lineTo(3, -46); c.lineTo(5, -14); c.lineTo(0, -8); c.lineTo(-5, -14); c.closePath(); fillOl(L.tie, 1.6); }
  if(L.extra && dhoti){ c.beginPath(); c.moveTo(10, -50); c.quadraticCurveTo(22, -30, 16, -6); c.lineTo(9, -6); c.quadraticCurveTo(14, -30, 2, -48); c.closePath(); fillOl(L.extra, 1.8); }   // towel on the shoulder
  if(L.weapon === 'sword' || o.preset === 'warrior'){ c.strokeStyle = shade(top, 0.62); c.lineWidth = 3; c.beginPath(); c.moveTo(-20, -30); c.lineTo(20, -30); c.moveTo(-20, -20); c.lineTo(20, -20); c.stroke(); }
  // ---- head: an egg, a little wider at the cheeks
  c.save(); c.translate(0, -50); c.rotate((p.head || 0) * D2R); c.translate(0, -44);
  const HR = 44, HT = 56, egg = () => { c.beginPath(); c.moveTo(0, -HT); c.bezierCurveTo(HR * 0.8, -HT, HR * 1.04, -HT * 0.3, HR, HT * 0.18); c.bezierCurveTo(HR * 0.96, HT * 0.72, HR * 0.55, HT * 0.95, 0, HT * 0.95);
    c.bezierCurveTo(-HR * 0.55, HT * 0.95, -HR * 0.96, HT * 0.72, -HR, HT * 0.18); c.bezierCurveTo(-HR * 1.04, -HT * 0.3, -HR * 0.8, -HT, 0, -HT); c.closePath(); };
  if(L.bun){ c.beginPath(); c.arc(0, -HT - 4, 15, 0, TAU); fillOl(L.hair, 2.4); c.fillStyle = '#F7F2E8'; c.beginPath(); c.arc(-9, -HT - 9, 3, 0, TAU); c.arc(9, -HT - 9, 3, 0, TAU); c.fill(); }
  if(L.topknot){ c.beginPath(); c.arc(0, -HT - 6, 12, 0, TAU); fillOl(L.hair, 2.4); }
  if(L.plait){ c.strokeStyle = ink; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(-HR + 6, 0); c.quadraticCurveTo(-HR - 6 - sway, 30, -HR - 2 - sway * 1.5, 58); c.stroke(); c.strokeStyle = L.hair; c.lineWidth = 7; c.stroke(); }
  egg(); const fg = c.createLinearGradient(-HR, 0, HR, 0); fg.addColorStop(0, shade(skin, 1.05)); fg.addColorStop(0.55, skin); fg.addColorStop(1, shade(skin, 0.84)); c.fillStyle = fg; c.fill(); c.strokeStyle = ink; c.lineWidth = 3; c.stroke();
  // hair
  if(L.bald){ for(const s of [-1, 1]){ c.beginPath(); c.moveTo(s * (HR - 1), 6); c.bezierCurveTo(s * (HR + 7), -10, s * (HR + 2), -26, s * (HR - 7), -30); c.bezierCurveTo(s * (HR - 4), -16, s * (HR - 3), -4, s * (HR - 6), 8); c.closePath(); fillOl(L.hair, 2); } }
  else if(!L.turban && !L.helmet && !L.crown && L.wear !== 'cap' && L.wear !== 'hat'){
    const long = saree || frock || L.plait || L.bun;
    c.save(); egg(); c.clip(); c.fillStyle = L.hair; c.beginPath();
    if(long){ c.moveTo(-HR - 2, 10); c.bezierCurveTo(-HR, -HT * 1.2, HR, -HT * 1.2, HR + 2, 10); c.quadraticCurveTo(HR * 0.7, -HT * 0.5, 2, -HT * 0.62); c.quadraticCurveTo(-HR * 0.7, -HT * 0.5, -HR - 2, 10); }
    else { c.moveTo(-HR - 2, -4); c.bezierCurveTo(-HR, -HT * 1.25, HR, -HT * 1.25, HR + 2, -4); c.quadraticCurveTo(HR * 0.6, -HT * 0.62, HR * 0.15, -HT * 0.5); c.quadraticCurveTo(-HR * 0.2, -HT * 0.75, -HR * 0.55, -HT * 0.5); c.quadraticCurveTo(-HR * 0.85, -HT * 0.4, -HR - 2, -4); }
    c.fill(); c.fillStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.ellipse(-10, -HT + 9, 13, 4, -0.2, 0, TAU); c.fill(); c.restore();
    egg(); c.strokeStyle = ink; c.lineWidth = 3; c.stroke(); }
  // cheeks
  for(const s of [-1, 1]){ const g = c.createRadialGradient(s * 24, 18, 1, s * 24, 18, 12); g.addColorStop(0, 'rgba(255,120,120,.5)'); g.addColorStop(1, 'rgba(255,120,120,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(s * 24, 18, 12, 8, 0, 0, TAU); c.fill(); }
  // eyes
  const blink = ((t + (o.blinkOff || 0)) % 3.6) < 0.13, big = ex === 'shock' || ex === 'surprised' || ex === 'scream', look = 2;
  const E = [[-16, -4], [16, -4]];
  if(p.eyesClosed && ex !== 'laugh' && !blink){ c.strokeStyle = ink; c.lineWidth = 3.2; c.lineCap = 'round'; for(const [x, y] of E){ c.beginPath(); c.moveTo(x - 9, y); c.quadraticCurveTo(x, y + 7, x + 9, y); c.stroke(); } }   // calm closed eyes
  else if(ex === 'laugh' || act === 'namaste' || blink){ c.strokeStyle = ink; c.lineWidth = 3.2; c.lineCap = 'round'; for(const [x, y] of E){ c.beginPath(); if(blink && ex !== 'laugh') { c.moveTo(x - 8, y + 1); c.lineTo(x + 8, y + 1); } else { c.moveTo(x - 9, y + 3); c.quadraticCurveTo(x, y - 7, x + 9, y + 3); } c.stroke(); } }
  else if(ex === 'cry'){ c.strokeStyle = ink; c.lineWidth = 3; for(const [x, y] of E){ c.beginPath(); c.arc(x, y + 3, 7, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    c.fillStyle = '#7FC8FF'; for(const [x, y] of E) for(let q = 0; q < 3; q++){ const ph = ((t * 2.2 + q * 0.33) % 1); c.beginPath(); c.ellipse(x + (x < 0 ? -2 : 2), y + 8 + ph * 34, 2.6, 3.6, 0, 0, TAU); c.fill(); } }
  else for(const [x, y] of E){ const ry = big ? 13 : 11.5, sqz = ex === 'angry' ? 0.75 : 1;
    c.beginPath(); c.ellipse(x, y, 9.5, ry * sqz, 0, 0, TAU); fillOl('#fff', 2.2);
    c.fillStyle = ink; c.beginPath(); c.arc(x + look, y + (big ? -1 : 1), big ? 3.6 : 5, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x + look + 2, y - 2, 1.7, 0, TAU); c.fill(); }
  // eyebrows
  const br = ex === 'angry' ? [[-26, -20, -8, -13], [26, -20, 8, -13]] : big ? [[-25, -25, -8, -28], [25, -25, 8, -28]] : ex === 'sad' || ex === 'cry' ? [[-25, -17, -8, -23], [25, -17, 8, -23]] : [[-25, -19, -8, -22], [25, -19, 8, -22]];
  c.strokeStyle = L.bald || /^#(9E9E9E|6d6d6d)/i.test(L.hair || '') ? '#7d7d7d' : ink; c.lineWidth = 4.2; c.lineCap = 'round'; for(const [a, b, cc, d] of br){ c.beginPath(); c.moveTo(a, b); c.lineTo(cc, d); c.stroke(); }
  // glasses
  if(L.glasses){ c.strokeStyle = '#5a3a22'; c.lineWidth = 2.6; for(const [x, y] of E){ c.beginPath(); c.arc(x, y, 13.5, 0, TAU); c.stroke(); } c.beginPath(); c.moveTo(-3, -4); c.lineTo(3, -4); c.stroke(); }
  // mouth
  const mo = Math.max(p.mouth || 0, ex === 'scream' ? 1 : big ? 0.7 : 0), my = 24;
  if(mo > 0.08 || ex === 'laugh'){ const h = ex === 'laugh' ? 9 : 2 + 10 * mo, w = ex === 'scream' ? 9 : ex === 'laugh' ? 13 : big ? 6 : 9;
    c.beginPath(); if(ex === 'laugh' || (ex === 'happy' && mo > 0.08)){ c.moveTo(-w, my - 2); c.quadraticCurveTo(0, my + h * 1.8, w, my - 2); c.closePath(); } else c.ellipse(0, my + h / 2, w, h, 0, 0, TAU);
    fillOl('#6b1d2a', 2.2); c.save(); c.clip(); c.fillStyle = '#ff8f9b'; c.beginPath(); c.ellipse(0, my + h * 1.1, w * 0.7, h * 0.5, 0, 0, TAU); c.fill(); c.restore(); }
  else { c.strokeStyle = ink; c.lineWidth = 3; c.beginPath();
    if(ex === 'sad') c.arc(0, my + 9, 8, Math.PI * 1.15, Math.PI * 1.85); else if(ex === 'angry') { c.moveTo(-7, my + 2); c.lineTo(7, my); } else c.arc(0, my - 6, 10, Math.PI * 0.18, Math.PI * 0.82);
    c.stroke(); }
  // moustache, beard, bindi, tilak
  if(L.moustache){ c.fillStyle = /^#(9E9E9E|6d6d6d)/i.test(L.hair || '') || L.bald ? '#e8e8ec' : ink; c.beginPath(); c.moveTo(-17, my - 6); c.quadraticCurveTo(-8, my - 13, 0, my - 9); c.quadraticCurveTo(8, my - 13, 17, my - 6); c.quadraticCurveTo(8, my - 4, 0, my - 6); c.quadraticCurveTo(-8, my - 4, -17, my - 6); c.fill(); }
  if(L.beard){ c.beginPath(); c.moveTo(-26, 22); c.quadraticCurveTo(-20, 58, 0, 66); c.quadraticCurveTo(20, 58, 26, 22); c.quadraticCurveTo(14, 36, 0, 34); c.quadraticCurveTo(-14, 36, -26, 22); c.closePath(); fillOl(L.beard, 2.2); }
  if(L.bindi){ c.fillStyle = '#d33a3a'; c.beginPath(); c.arc(0, -20, 2.6, 0, TAU); c.fill(); }
  if(L.tilak){ c.fillStyle = '#fff'; c.fillRect(-2, -32, 4, 13); c.fillStyle = '#C0392B'; c.fillRect(-0.9, -31, 1.8, 11); }
  // head wear
  if(L.turban){ c.beginPath(); c.moveTo(-HR - 2, -16); c.bezierCurveTo(-HR, -HT * 1.25, HR, -HT * 1.25, HR + 2, -16); c.quadraticCurveTo(0, -24, -HR - 2, -16); c.closePath(); fillOl('#f4f1ea', 2.6);
    c.strokeStyle = L.turban; c.lineWidth = 4; for(const y of [-30, -38]){ c.beginPath(); c.moveTo(-HR + 2, y + 6); c.quadraticCurveTo(0, y - 6, HR - 2, y + 6); c.stroke(); }
    c.beginPath(); c.moveTo(HR - 4, -22); c.quadraticCurveTo(HR + 14, -8, HR + 8, 12); c.quadraticCurveTo(HR + 2, -2, HR - 8, -12); c.closePath(); fillOl('#f4f1ea', 2); }
  if(L.wear === 'cap'){ c.beginPath(); c.moveTo(-HR - 3, -18); c.bezierCurveTo(-HR, -HT * 1.2, HR, -HT * 1.2, HR + 3, -18); c.quadraticCurveTo(0, -26, -HR - 3, -18); c.closePath(); fillOl(L.wearCol || '#4a4f63', 2.6);
    c.beginPath(); c.moveTo(-HR - 3, -18); c.quadraticCurveTo(0, -9, HR + 3, -18); c.quadraticCurveTo(0, -18, -HR - 3, -18); fillOl(shade(L.wearCol || '#4a4f63', 0.8), 2.2); c.fillStyle = shade(L.wearCol || '#4a4f63', 0.7); c.beginPath(); c.arc(0, -HT * 0.98, 4, 0, TAU); c.fill(); }
  if(L.wear === 'hat'){ c.beginPath(); c.ellipse(0, -24, HR + 18, 9, 0, 0, TAU); fillOl(L.wearCol || '#8a5a34', 2.6); c.beginPath(); c.moveTo(-HR + 6, -24); c.bezierCurveTo(-HR + 2, -HT * 1.25, HR - 2, -HT * 1.25, HR - 6, -24); c.closePath(); fillOl(L.wearCol || '#8a5a34', 2.6);
    c.fillStyle = shade(L.wearCol || '#8a5a34', 0.7); c.fillRect(-HR + 6, -34, (HR - 6) * 2, 7); }
  if(L.helmet){ c.beginPath(); c.moveTo(-HR - 2, -10); c.bezierCurveTo(-HR, -HT * 1.25, HR, -HT * 1.25, HR + 2, -10); c.closePath(); fillOl(L.helmet, 2.6); c.fillStyle = '#C0392B'; c.beginPath(); c.moveTo(-6, -HT - 4); c.quadraticCurveTo(0, -HT - 30, 14, -HT - 22); c.quadraticCurveTo(6, -HT - 10, 6, -HT); c.fill(); }
  if(L.crown){ c.beginPath(); c.moveTo(-26, -HT + 12); c.lineTo(-28, -HT - 14); c.lineTo(-14, -HT - 2); c.lineTo(0, -HT - 22); c.lineTo(14, -HT - 2); c.lineTo(28, -HT - 14); c.lineTo(26, -HT + 12); c.closePath(); fillOl(L.crown, 2.4); c.fillStyle = '#E74C3C'; c.beginPath(); c.arc(0, -HT - 2, 4, 0, TAU); c.fill(); }
  c.restore();   // head
  // front arm (+ weapon)
  let af;
  if(twoHands) af = towards(shR[0], shR[1], 2 + 12 * (1 - k), -30, 1, armUp, armLow);
  else af = stick(shR[0], shR[1], p.shF, 25, p.shF + p.elF, 23, 1, 8, armUp, armLow);
  if(L.weapon === 'sword'){ const a = p.shF + p.elF + 75, [dx, dy] = dir(a); c.strokeStyle = ink; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(af[2], af[3]); c.lineTo(af[2] + dx * 62, af[3] + dy * 62); c.stroke();
    c.strokeStyle = '#E8EDEF'; c.lineWidth = 3.6; c.beginPath(); c.moveTo(af[2] + dx * 6, af[3] + dy * 6); c.lineTo(af[2] + dx * 60, af[3] + dy * 60); c.stroke(); }
  if(L.weapon === 'bow'){ const a = p.shF + p.elF, [dx, dy] = dir(a), nx = -dy, ny = dx; c.strokeStyle = '#6E2C00'; c.lineWidth = 4; c.beginPath(); c.moveTo(af[2] + nx * 36, af[3] + ny * 36); c.quadraticCurveTo(af[2] + dx * 20, af[3] + dy * 20, af[2] - nx * 36, af[3] - ny * 36); c.stroke(); }
  hand(af[2], af[3]);
  c.restore();   // lean
  c.restore();
}
function draw(c, o, t){
  const L = Object.assign({}, PRESETS[o.preset] || PRESETS.man, o.look || {});
  const p = poseAt(o, t), act = actionAt(o, t);
  TOON = L.style2 !== 'simple' && L.style2 !== 'pastel'; OW = 3;
  if(L.style2 === 'pastel'){ L.top = pastel(L.top); L.bottom = pastel(L.bottom); if(L.hair && !/^#(9E9E9E|6d6d6d)/i.test(L.hair)) L.hair = mixHex(L.hair, '#5a4636', 0.35); }   // soft "Canva" colours
  const sway = (act === 'run' ? 6 : act === 'walk' ? 3.5 : act === 'dance' ? 7 : 1.2) * Math.sin(t * (act === 'run' ? 10 : act === 'walk' ? 6.3 : 2.4));   // hair and cloth swing
  // lip sync: mouth opens with the loudness of the chosen voice recording, head moves a little
  if(o.lip && window.VG_CHAR.lip){ const lv = window.VG_CHAR.lip(o, t); if(lv > 0.06){ p.mouth = Math.max(p.mouth, Math.min(1, lv * 1.15)); p.head = (p.head || 0) + lv * 4 * Math.sin(t * 4.3); } }
  let face = o.face || 1;
  if(o.autoFace !== false && o.keys && o.keys.x && o.keys.x.length > 1 && window.propAt){ const v = window.propAt(o.__base || o, 'x', t + 0.05) - window.propAt(o.__base || o, 'x', t - 0.05); if(Math.abs(v) > 0.3) face = Math.sign(v) * Math.sign(o.scaleX || 1); }
  if(L.bean) return drawBean(c, o, t, L, p, act, face);
  if(L.style2 === 'egg' && !L.animal) return drawEgg(c, o, t, L, p, act, face);
  const sz = L.size || 1; c.save(); c.scale(face * sz, sz);
  if(p.rot) c.rotate(p.rot * D2R);
  c.translate(0, p.yOff);
  const skin = L.skin, top = L.top, bot = L.bottom, sk2 = shade(skin, 0.85), H = [0, -88];
  const robe = L.style === 'saree' || L.style === 'robe', dhoti = L.style === 'dhoti', frock = L.style === 'frock', shorts = L.style === 'shorts';
  // shadow (drawn un-rotated feeling)
  c.save(); c.translate(0, -p.yOff); c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.ellipse(0, 2, 30 - Math.max(0, -p.yOff) * 0.2, 5, 0, 0, Math.PI * 2); c.fill(); c.restore();
  const N = [H[0] + Math.sin(p.lean * D2R) * 58, H[1] - Math.cos(p.lean * D2R) * 58];
  const S = [lerp(H[0], N[0], 0.9), lerp(H[1], N[1], 0.9)];
  const legCol = robe || dhoti || frock ? skin : bot, legColB = shade(legCol, 0.82);
  const thighCol = shorts ? bot : legCol, shinCol = shorts ? skin : legCol;
  const armUp = L.sleeves ? top : top, armLow = L.sleeves ? top : skin;
  const foot = (x, y, a, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x + 6, y + 2, 9, 4.5, 0, 0, Math.PI * 2); if(TOON){ c.strokeStyle = OUT; c.lineWidth = 2.2; c.stroke(); } c.fill(); };
  const ol = (w = 2.6) => { if(TOON){ c.strokeStyle = OUT; c.lineWidth = w; c.lineJoin = 'round'; c.stroke(); } };   // outline the current shape
  if(act === 'sit'){ c.save(); c.translate(0, -p.yOff); c.fillStyle = '#8D6E63'; c.fillRect(-26, -50, 40, 7); c.fillStyle = '#6D4C41'; c.fillRect(-24, -43, 5, 43); c.fillRect(7, -43, 5, 43); c.restore(); }
  // back arm
  const ba = limb(c, S[0] - 2, S[1], p.shB + p.lean, 30, p.shB + p.lean + p.elB, 28, 9, 8, shade(armUp, 0.82), shade(armLow, 0.82));
  c.fillStyle = sk2; c.beginPath(); c.arc(ba[2], ba[3], 5.4, 0, Math.PI * 2); ol(2.2); c.fill();
  // legs
  const bl = limb(c, H[0], H[1], p.hipB, 44, p.hipB - p.kneeB, 44, 12, 10, shade(thighCol, 0.82), shade(shinCol, 0.82)); foot(bl[2], bl[3], bl[4], '#3a2a20');
  const fl = limb(c, H[0], H[1], p.hipF, 44, p.hipF - p.kneeF, 44, 12, 10, thighCol, shinCol); foot(fl[2], fl[3], fl[4], '#4a3428');
  // skirts
  if(robe || dhoti || frock){
    const hem = p.cross ? 74 : robe ? 0 : dhoti ? 28 : 44, bx = Math.min(bl[2], fl[2]) - 6, fx = p.cross ? Math.max(bl[0], fl[0]) + 10 : Math.max(bl[2], fl[2]) + 10, by = (dhoti || frock) ? Math.min(bl[1] + 18, -hem + 2) : -2;
    c.fillStyle = bot; c.beginPath(); c.moveTo(H[0] - 13, H[1] - 4); c.lineTo(H[0] + 13, H[1] - 4);
    c.lineTo(Math.max(fx, 18) + sway, -hem); c.quadraticCurveTo((Math.max(fx, 18) + Math.min(bx, -18)) / 2 + sway * 1.5, -hem + 4, Math.min(bx, -18) + sway * 0.6, -hem); c.closePath(); ol(); c.fill();
    if(TOON){ c.save(); c.clip(); c.strokeStyle = shade(bot, 0.78); c.lineWidth = 1.6; for(const k of [-8, 3]){ c.beginPath(); c.moveTo(H[0] + k, H[1]); c.quadraticCurveTo(H[0] + k * 1.6 + sway, (H[1] - hem) / 2, H[0] + k * 2 + sway * 1.2, -hem); c.stroke(); } c.restore(); }
    if(L.extra && (L.style === 'saree' || frock)){ c.fillStyle = L.extra; c.fillRect(Math.min(bx, -18) + 1, -hem - 7, Math.max(fx, 18) - Math.min(bx, -18) - 2, 6); }
    if(dhoti){ c.strokeStyle = shade(bot, 0.8); c.lineWidth = 1.5; c.beginPath(); c.moveTo(H[0] + 2, H[1]); c.lineTo(H[0] + 6, -hem); c.stroke(); }
  }
  // torso
  const perp = [Math.cos(p.lean * D2R), Math.sin(p.lean * D2R)], tw = 14, hw = robe ? 14 : 12;
  if(TOON){ const g = c.createLinearGradient(H[0] - perp[0] * 16, H[1] - perp[1] * 16, H[0] + perp[0] * 16, H[1] + perp[1] * 16); g.addColorStop(0, shade(top, 0.78)); g.addColorStop(0.45, top); g.addColorStop(1, shade(top, 1.1)); c.fillStyle = g; }
  else c.fillStyle = top;
  c.beginPath();
  c.moveTo(H[0] - perp[0] * hw, H[1] - perp[1] * hw); c.lineTo(N[0] - perp[0] * tw, N[1] - perp[1] * tw + 2);
  c.quadraticCurveTo(N[0], N[1] - 4, N[0] + perp[0] * tw, N[1] + perp[1] * tw + 2); c.lineTo(H[0] + perp[0] * (hw + 1), H[1] + perp[1] * (hw + 1)); c.closePath(); ol(); c.fill();
  if(L.style === 'saree'){ c.fillStyle = bot; c.beginPath(); c.moveTo(N[0] + perp[0] * 6, N[1] + 2); c.lineTo(N[0] - perp[0] * 14, N[1] + 4); c.lineTo(H[0] - perp[0] * 13, H[1] + 14); c.lineTo(H[0] - perp[0] * 2, H[1] + 6); c.closePath(); c.fill();
    c.fillStyle = skin; c.fillRect(H[0] - 11 + perp[0] * 2, H[1] - 8, 22, 5); }
  if(L.tie){ c.fillStyle = L.tie; c.beginPath(); const tx = N[0] + perp[0] * 11, ty = N[1] + 4; c.moveTo(tx, ty); c.lineTo(tx + 3, ty + 6); c.lineTo(tx + 1, ty + 34); c.lineTo(tx - 2, ty + 6); c.closePath(); c.fill(); }
  if(L.extra && (dhoti || L.style === 'shorts' && L.weapon)){ c.strokeStyle = L.extra; c.lineWidth = 6; c.beginPath(); c.moveTo(N[0] + perp[0] * 10, N[1] + 3); c.lineTo(H[0] - perp[0] * 10, H[1] - 6); c.stroke(); }
  if(L.weapon === 'sword' || o.preset === 'warrior'){ c.strokeStyle = shade(top, 0.7); c.lineWidth = 3; c.beginPath(); c.moveTo(H[0] - 12, H[1] - 30); c.lineTo(H[0] + 12, H[1] - 30); c.moveTo(H[0] - 12, H[1] - 18); c.lineTo(H[0] + 12, H[1] - 18); c.stroke(); }
  // head
  const ha = p.lean + p.head, hc = [N[0] + Math.sin(ha * D2R) * 21, N[1] - Math.cos(ha * D2R) * 21];
  c.fillStyle = skin; c.beginPath(); c.rect(N[0] - 4.5, N[1] - 10, 9, 12); ol(2.2); c.fill();
  c.save(); c.translate(hc[0], hc[1]); c.rotate(ha * D2R); if(TOON){ c.translate(0, -3); c.scale(1.16, 1.16); }
  if(L.plait){ if(TOON){ c.strokeStyle = OUT; c.lineWidth = 9; c.beginPath(); c.moveTo(-12, -2); c.quadraticCurveTo(-18 - sway, 14, -14 - sway * 1.6, 30); c.stroke(); }
    c.strokeStyle = L.hair; c.lineWidth = 6; c.beginPath(); c.moveTo(-12, -2); c.quadraticCurveTo(-18 - sway, 14, -14 - sway * 1.6, 30); c.stroke(); }
  if(TOON && !L.bald){ c.fillStyle = L.hair; c.beginPath(); c.ellipse(-1, -5, 16.5, 14, 0, Math.PI * 0.92, Math.PI * 2.08); c.lineWidth = 5; c.strokeStyle = OUT; c.stroke(); }   // hair outline behind the face
  c.fillStyle = skin; c.beginPath(); c.ellipse(0, 0, 16, 18, 0, 0, Math.PI * 2); ol(2.6); c.fill();
  c.beginPath(); c.moveTo(14, -2); c.lineTo(20.5, 4); c.lineTo(14, 6.5); if(TOON){ c.strokeStyle = OUT; c.lineWidth = 1.8; c.stroke(); } c.fill();   // nose
  if(TOON){ c.fillStyle = 'rgba(0,0,0,0.10)'; c.beginPath(); c.ellipse(-6, 3, 9, 13, 0, 0, Math.PI * 2); c.fill(); }   // shadow side of the face
  if(!L.bald){ c.fillStyle = L.hair; c.beginPath(); c.ellipse(-1, -5, 16.5, 14, 0, Math.PI * 0.92, Math.PI * 2.08); c.fill(); c.beginPath(); c.ellipse(-8, 0, 9, 12, 0, 0, Math.PI * 2); c.fill();
    if(TOON){ c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.ellipse(-2, -13, 8, 2.6, -0.2, 0, Math.PI * 2); c.fill(); } }
  else { c.fillStyle = L.hair; c.beginPath(); c.ellipse(-10, 2, 6, 8, 0, 0, Math.PI * 2); c.fill(); }
  if(L.bun){ c.fillStyle = L.hair; c.beginPath(); c.arc(-15, -4, 7, 0, Math.PI * 2); ol(2); c.fill(); c.fillStyle = '#F7F2E8'; c.beginPath(); c.arc(-19, -9, 2.2, 0, 7); c.arc(-20, -2, 2.2, 0, 7); c.fill(); }
  if(L.topknot){ c.fillStyle = L.hair; c.beginPath(); c.arc(-4, -19, 8, 0, Math.PI * 2); ol(2.2); c.fill(); }
  c.fillStyle = sk2; c.beginPath(); c.ellipse(-3, 1, 3.5, 5, 0, 0, Math.PI * 2); c.fill();   // ear
  // eyes (blink every few seconds) and eyebrows by expression
  const ex = act === 'cry' ? 'sad' : act === 'scream' || act === 'flee' ? 'surprised' : ({focus:'angry', shock:'surprised', cry:'sad', scream:'surprised'})[o.expr] || o.expr || 'happy', blink = ((t + (o.blinkOff || 0)) % 3.7) < 0.13;
  c.fillStyle = '#1b1210'; c.strokeStyle = '#1b1210'; c.lineWidth = TOON ? 2.2 : 1.8;
  const fierce = ex === 'angry' || ['attack', 'thrust', 'block'].includes(act);
  if(blink || act === 'namaste' || p.eyesClosed){ c.beginPath(); c.moveTo(4, -2); c.quadraticCurveTo(8, TOON ? 0.5 : -2, 12, -2); c.stroke(); }
  else if(TOON){ const er = ex === 'surprised' ? 1.25 : 1;
    c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(8.2, -3, 4.3 * er, 5.2 * er * (fierce ? 0.8 : 1), 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.4; c.stroke();
    c.fillStyle = '#2d1b12'; c.beginPath(); c.ellipse(9.6, -2.6, 2.6, 3.3, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(10.4, -4, 1.1, 0, Math.PI * 2); c.fill();
    if(L.style === 'saree' || L.style === 'frock'){ c.strokeStyle = OUT; c.lineWidth = 1.3; c.beginPath(); c.moveTo(11.5, -7.2); c.lineTo(13.6, -9); c.moveTo(10, -8); c.lineTo(11.4, -10); c.stroke(); } }
  else { c.beginPath(); c.ellipse(8, -3, ex === 'surprised' ? 2.6 : 2.1, ex === 'surprised' ? 3.4 : 2.7, 0, 0, Math.PI * 2); c.fill(); }
  c.strokeStyle = TOON ? (L.hair === '#9E9E9E' || L.hair === '#6d6d6d' ? '#8a8a8a' : '#1b1210') : '#1b1210'; c.lineWidth = TOON ? 2.6 : 1.8;
  c.beginPath(); const eb = fierce ? [3, -12, 13, -7] : ({happy:[3, -10, 13, -11], sad:[3, -11, 13, -8.5], angry:[3, -12, 13, -7], surprised:[3, -13.5, 13, -13.5]}[ex] || [3, -10, 13, -11]);
  if(!TOON) eb[1] += 2, eb[3] += 2; c.moveTo(eb[0], eb[1]); c.quadraticCurveTo((eb[0] + eb[2]) / 2, Math.min(eb[1], eb[3]) - 1.5, eb[2], eb[3]); c.stroke();
  if(TOON && (L.size || 1) < 0.8){ c.fillStyle = 'rgba(232,96,96,0.28)'; c.beginPath(); c.ellipse(6, 5, 3.6, 2.2, 0, 0, Math.PI * 2); c.fill(); }   // children: rosy cheeks
  // mouth
  c.strokeStyle = '#5a2e1e'; c.fillStyle = '#5a2e1e'; c.lineWidth = 1.8;
  if(p.mouth > 0.08 || ex === 'surprised'){ const mh = 1 + 3.6 * Math.max(p.mouth, ex === 'surprised' ? 0.7 : 0); c.fillStyle = TOON ? '#4a1a12' : '#5a2e1e'; c.beginPath(); c.ellipse(10, 9, 3.4, mh, 0, 0, Math.PI * 2); c.fill();
    if(TOON && mh > 2.4){ c.fillStyle = '#e57373'; c.beginPath(); c.ellipse(10, 9 + mh * 0.45, 2.2, mh * 0.4, 0, 0, Math.PI * 2); c.fill(); } }
  else if(ex === 'sad'){ c.beginPath(); c.arc(10, 12, 4, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
  else if(ex === 'angry'){ c.beginPath(); c.moveTo(6, 10); c.lineTo(13, 9); c.stroke(); }
  else { if(TOON) c.lineWidth = 2.2; c.beginPath(); c.arc(10, 6, 4, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); }
  if(L.bindi){ c.fillStyle = '#C0392B'; c.beginPath(); c.arc(13, -9, 1.6, 0, 7); c.fill(); }
  if(L.tilak){ c.fillStyle = '#fff'; c.fillRect(11, -16, 2, 7); c.fillStyle = '#C0392B'; c.fillRect(12.5, -15, 1.2, 6); }
  if(L.moustache){ c.fillStyle = L.hair === '#9E9E9E' ? '#ddd' : '#1E1611'; c.beginPath(); c.ellipse(12, 6.5, 5, 1.8, -0.15, 0, Math.PI * 2); c.fill(); }
  if(L.beard){ c.fillStyle = L.beard; c.beginPath(); c.moveTo(-2, 2); c.quadraticCurveTo(2, 14, 8, 30); c.quadraticCurveTo(16, 22, 17, 8); c.quadraticCurveTo(10, 12, 4, 8); c.closePath(); ol(2); c.fill(); }
  if(L.turban){ c.fillStyle = L.turban; c.beginPath(); c.ellipse(-1, -12, 18, 10, 0, Math.PI, Math.PI * 2.02); ol(2.2); c.fill(); c.beginPath(); c.ellipse(-1, -10, 17.5, 5, 0, 0, Math.PI * 2); ol(2.2); c.fill(); c.beginPath(); c.arc(-12, -14, 5, 0, 7); c.fill(); }
  if(L.helmet){ c.fillStyle = L.helmet; c.beginPath(); c.ellipse(-1, -6, 18, 16, 0, Math.PI, Math.PI * 2); ol(2.2); c.fill(); c.beginPath(); c.rect(-19, -7, 36, 4); ol(1.6); c.fill(); c.fillStyle = '#C0392B'; c.beginPath(); c.moveTo(-4, -22); c.quadraticCurveTo(-24, -30, -26, -12); c.quadraticCurveTo(-16, -20, -4, -18); c.fill(); }
  if(L.crown){ c.fillStyle = L.crown; c.beginPath(); c.moveTo(-14, -12); c.lineTo(-14, -26); c.lineTo(-7, -19); c.lineTo(0, -30); c.lineTo(7, -19); c.lineTo(13, -26); c.lineTo(13, -12); c.closePath(); ol(2); c.fill(); c.fillStyle = '#E74C3C'; c.beginPath(); c.arc(0, -16, 2.5, 0, 7); c.fill(); }
  c.restore();
  // front arm (+ weapon)
  const fa = limb(c, S[0] + 2, S[1], p.shF + p.lean, 30, p.shF + p.lean + p.elF, 28, 9, 8, armUp, armLow);
  // sword trail: a light swoosh behind the blade while attacking
  if(L.weapon === 'sword' && (act === 'attack' || act === 'thrust')){
    const pts = []; for(let k = 0; k <= 6; k++){ const pp = k === 0 ? p : poseAt(o, t - k * 0.028), a1 = pp.shF + pp.lean, a2 = a1 + pp.elF, [h1x, h1y] = dir(a1), [h2x, h2y] = dir(a2);
      const hx = S[0] + 2 + h1x * 30 + h2x * 28, hy = S[1] + h1y * 30 + h2y * 28, [sx, sy] = dir(a2 + 75); pts.push([hx + sx * 22, hy + sy * 22, hx + sx * 64, hy + sy * 64]); }
    const moved = Math.hypot(pts[0][2] - pts[6][2], pts[0][3] - pts[6][3]);
    if(moved > 18){ c.save(); const g = c.createLinearGradient(pts[0][2], pts[0][3], pts[6][2], pts[6][3]); g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(180,220,255,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(pts[0][2], pts[0][3]); for(const q of pts) c.lineTo(q[2], q[3]); for(let k = pts.length - 1; k >= 0; k--) c.lineTo(pts[k][0], pts[k][1]); c.closePath(); c.fill(); c.restore(); } }
  if(L.weapon === 'sword'){ const [dx, dy] = dir(fa[4] + 75); if(TOON){ c.strokeStyle = OUT; c.lineWidth = 6.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(fa[2], fa[3]); c.lineTo(fa[2] + dx * 63, fa[3] + dy * 63); c.stroke(); } c.strokeStyle = '#E8EDEF'; c.lineWidth = 4; c.lineCap = 'butt'; c.beginPath(); c.moveTo(fa[2], fa[3]); c.lineTo(fa[2] + dx * 62, fa[3] + dy * 62); c.stroke();
    c.strokeStyle = '#7E5109'; c.lineWidth = 3; const [px, py] = dir(fa[4] - 15); c.beginPath(); c.moveTo(fa[2] - px * 8, fa[3] - py * 8); c.lineTo(fa[2] + px * 8, fa[3] + py * 8); c.stroke(); c.lineCap = 'round'; }
  if(L.weapon === 'bow'){ const [dx, dy] = dir(fa[4]); const nx = -dy, ny = dx; c.strokeStyle = '#6E2C00'; c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(fa[2] + nx * 40, fa[3] + ny * 40); c.quadraticCurveTo(fa[2] + dx * 22, fa[3] + dy * 22, fa[2] - nx * 40, fa[3] - ny * 40); c.stroke();
    const sx = act === 'shoot' ? ba[2] : fa[2] - dx * 8, sy = act === 'shoot' ? ba[3] : fa[3] - dy * 8;
    c.strokeStyle = '#ECECEC'; c.lineWidth = 1; c.beginPath(); c.moveTo(fa[2] + nx * 40, fa[3] + ny * 40); c.lineTo(sx, sy); c.lineTo(fa[2] - nx * 40, fa[3] - ny * 40); c.stroke();
    if(act === 'shoot'){ c.strokeStyle = '#8D6E63'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx, sy); c.lineTo(fa[2] + dx * 30, fa[3] + dy * 30); c.stroke(); } }
  c.fillStyle = skin; c.beginPath(); c.arc(fa[2], fa[3], 5.6, 0, Math.PI * 2); ol(2.2); c.fill();
  if(TOON){ const [tx, ty] = dir(fa[4] + 90); c.beginPath(); c.ellipse(fa[2] + tx * 4, fa[3] + ty * 4, 2.4, 3.4, fa[4] * D2R, 0, Math.PI * 2); c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.2; c.stroke(); }   // thumb
  c.restore();
}
const BOX = [-45, -205, 50, 8];
const box = o => { const sz = (Object.assign({}, PRESETS[o.preset] || PRESETS.man, o.look || {})).size || 1; return BOX.map(v => v * sz); };

// ---------------------------------------------------------------- library entries
function make(preset){ const L = PRESETS[preset]; const s = L.size || 1;
  return {type:'char', preset, x:0, y:0, rotation:0, scaleX:1, scaleY:1, opacity:1, face:1, expr:'happy', actions:[], blinkOff:Math.random() * 3}; }
if(window.VG_LIBRARY) Object.keys(PRESETS).reverse().forEach(k => window.VG_LIBRARY.unshift({cat:'Characters', name:PRESETS[k].name, make:() => make(k)}));
window.VG_CHAR = {PRESETS, ACTIONS, SPEED, draw, BOX, box, make, actionAt, poseAt};
})();
