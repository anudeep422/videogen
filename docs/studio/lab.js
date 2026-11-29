// 🔬 Sound Lab — every number of the code-made Veena, Bansuri and Harmonium, for the owner's phone only.
// Sliders, test sounds, A/B compare, picture of the sound, smart mixing (explore → ❤️ → mix), blend, presets.
// Nothing here changes the sound for other people: presets live in this phone's storage (key vg_lab2).
(() => {
const SY = window.VG_SYNTH, P = SY.PARAMS, SR = SY.SR, KEY = 'vg_lab2', OLD = 'vg_soundlab';
const INSTS = [['veena', 'Veena'], ['bansuri', 'Bansuri'], ['harmonium', 'Harmonium']];
const SW = [['Sa', 0], ['Ri', 2], ['Ga', 4], ['Ma', 5], ['Pa', 7], ['Da', 9], ['Ni', 11]];
const TESTS = [['note', 'One note'], ['scale', 'Scale'], ['phrase', 'Raga phrase'], ['chord', 'Chord'], ['song', 'Short song']];
const store = () => { try{ const s = JSON.parse(localStorage.getItem(KEY)); if(s && s.presets) return s; }catch(e){} return {active:{}, presets:{}}; };
const keep = s => localStorage.setItem(KEY, JSON.stringify(s));
const defaults = inst => Object.fromEntries(Object.entries(P[inst]).map(([k, d]) => [k, d.v]));
const clampP = (inst, k, v) => { const d = P[inst][k]; v = Math.max(d.min, Math.min(d.max, +v)); return +v.toFixed(6); };
const diff = (inst, p) => Object.fromEntries(Object.entries(p).filter(([k, v]) => P[inst][k] && Math.abs(v - P[inst][k].v) > 1e-9));
const full = (inst, p) => Object.assign(defaults(inst), p || {});

// copy the chosen presets into the synth (old Lab's sitar/santoor multipliers are kept)
function labApply(){ const T = SY.TUNE; for(const k of Object.keys(T)) delete T[k];
  try{ const old = JSON.parse(localStorage.getItem(OLD)) || {}; for(const k of ['sitar', 'santoor']) if(old[k]) T[k] = old[k]; }catch(e){}
  const s = store(); for(const [inst] of INSTS){ const n = s.active[inst], p = n && s.presets[inst] && s.presets[inst][n]; if(p) T[inst] = diff(inst, p); }
  if(window.S && S.clearSynth) S.clearSynth(); }
window.labApply = labApply;

let L = {inst:'veena', A:null, B:null, edit:'A', test:'note', sw:0, oct:0, vel:0.8, mood:'spiritual', cands:[], favs:new Set(), gen:0, blend:50, src:null, last:null};
const startFor = inst => { const s = store(), n = s.active[inst]; return full(inst, n && s.presets[inst] ? s.presets[inst][n] : null); };
function pick(inst){ L.inst = inst; L.A = startFor(inst); L.B = null; L.edit = 'A'; L.cands = []; L.favs = new Set(); L.gen = 0; }

// ---------- test sounds (mono Float32Array) ----------
const SA = 261.63;
function withParams(inst, p, fn){ const T = SY.TUNE, was = T[inst]; T[inst] = diff(inst, p); try{ return fn(); } finally{ if(was) T[inst] = was; else delete T[inst]; } }
function mixNotes(inst, list){ // list: [start s, semitones, dur, opts]
  const end = Math.max(...list.map(n => n[0] + n[2])) + 1.6, out = new Float32Array(Math.ceil(end * SR));
  list.forEach(([t, st, d, o], i) => { const x = SY.note(inst, SA * Math.pow(2, L.oct + st / 12), d, {vel:L.vel, seed:i + 1, ...o}), at = Math.floor(t * SR);
    for(let j = 0; j < x.length && at + j < out.length; j++) out[at + j] += x[j]; });
  return out; }
function testNotes(test, inst){ const st = SW[L.sw][1];
  if(test === 'note') return [[0, st, 1.6, {}]];
  if(test === 'scale'){ const up = [0, 2, 4, 5, 7, 9, 11, 12], seq = up.concat(up.slice(0, -1).reverse()); return seq.map((s, i) => [i * 0.38, s, 0.36, {}]); }
  if(test === 'phrase') return [[0, 0, 0.5, {}], [0.5, 2, 0.45, {}], [0.95, 4, 0.8, {from:-2, slide:0.18}], [1.75, 7, 0.5, {}], [2.25, 9, 0.9, {kampita:1, kStart:0.15, rate:5}], [3.15, 7, 0.5, {from:2}], [3.65, 4, 0.5, {}], [4.15, 2, 0.45, {}], [4.6, 0, 1.4, {from:-1, slide:0.25}]];
  if(test === 'chord'){ const gap = inst === 'harmonium' ? 0 : 0.045; return [0, 4, 7, 12].map((s, i) => [i * gap, st + s, 2.2, {}]); }
  return null; }
async function renderTest(p, test = L.test, inst = L.inst){
  if(test === 'song'){ return withParams(inst, p, async () => { S.clearSynth(); try{ const sg = S.compose({mood:L.mood, lead:'s:' + inst, seconds:12, seed:7}), b = await S.render(sg); return b.getChannelData(0).slice(); } finally{ S.clearSynth(); } }); }
  return withParams(inst, p, () => mixNotes(inst, testNotes(test, inst))); }
async function play(x){ const ctx = player.ensure(song).ctx; try{ L.src && L.src.stop(); }catch(e){}
  let pk = 0; for(let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i])); const g = pk > 0.95 ? 0.95 / pk : 1;
  const b = ctx.createBuffer(1, x.length, SR), ch = b.getChannelData(0); for(let i = 0; i < x.length; i++) ch[i] = x[i] * g;
  const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); await ctx.resume(); s.start(); L.src = s; }
async function hear(p, label){ try{ const t0 = performance.now(), x = await renderTest(p); L.last = {x, label, f:SA * Math.pow(2, L.oct + SW[L.sw][1] / 12)}; await play(x); draw();
    const m = $('labMade'); if(m) m.textContent = `${label} · made in ${Math.round(performance.now() - t0)} ms`; }
  catch(e){ logProblem('sound lab: ' + e.message); toast('Could not play: ' + e.message, true); } }

// ---------- picture: waveform + overtone bars ----------
function harmonics(x, f, n = 16, at = 0.12){ const N = 4096, s0 = Math.min(Math.floor(at * SR), Math.max(0, x.length - N)), out = [];
  for(let k = 1; k <= n; k++){ const w = 2 * Math.PI * f * k / SR; let re = 0, im = 0; for(let i = 0; i < N && s0 + i < x.length; i++){ const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N), v = x[s0 + i] * h; re += v * Math.cos(w * i); im -= v * Math.sin(w * i); } out.push(Math.hypot(re, im)); }
  return out; }
function draw(){ const c = $('labPic'); if(!c || !L.last) return; const g = c.getContext('2d'), W = c.width = c.clientWidth * 2, H = c.height = 240, x = L.last.x;
  g.fillStyle = '#0d1117'; g.fillRect(0, 0, W, H); const half = W * 0.55, step = Math.max(1, Math.floor(Math.min(x.length, SR * 3) / half));
  g.strokeStyle = '#58a6ff'; g.beginPath(); for(let px = 0; px < half; px++){ let mn = 0, mx = 0; for(let i = px * step; i < (px + 1) * step && i < x.length; i++){ mn = Math.min(mn, x[i]); mx = Math.max(mx, x[i]); } g.moveTo(px, H / 2 - mx * H * 0.45); g.lineTo(px, H / 2 - mn * H * 0.45); } g.stroke();
  const hm = harmonics(x, L.last.f), top = Math.max(...hm, 1e-9), bw = (W - half - 20) / hm.length;
  g.fillStyle = '#f0b429'; hm.forEach((v, i) => { const db = Math.max(0, 1 + Math.log10(v / top + 1e-9) / 3), h = db * (H - 30); g.fillRect(half + 14 + i * bw, H - 16 - h, bw * 0.7, h); });
  g.fillStyle = '#8b949e'; g.font = '20px sans-serif'; g.fillText('wave (3 s)', 8, 22); g.fillText('overtones 1–16', half + 14, 22); }

// ---------- quality check used by smart mixing ----------
function features(x, f){ let fin = true, pk = 0, e = 0, de = 0, jump = 0;
  for(let i = 0; i < x.length; i++){ const v = x[i]; if(!Number.isFinite(v)){ fin = false; break; } pk = Math.max(pk, Math.abs(v)); e += v * v; if(i){ const d = v - x[i - 1]; de += d * d; jump = Math.max(jump, Math.abs(d)); } }
  if(!fin) return {ok:false}; const rms = Math.sqrt(e / x.length), drms = Math.sqrt(de / x.length), hm = harmonics(x, f, 10), he = hm.reduce((a, v) => a + v * v, 0);
  const N = 4096, tot = (() => { let t = 0; const s0 = Math.min(Math.floor(0.12 * SR), Math.max(0, x.length - N)); for(let i = 0; i < N && s0 + i < x.length; i++){ const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N); t += (x[s0 + i] * h) ** 2; } return t * N / 2; })();
  return {ok:true, pk, rms, bright:drms / (rms + 1e-9), click:jump / (drms + 1e-9), harm:he / (tot + 1e-12)}; }
let REF = {};
function refFor(inst){ if(!REF[inst]) REF[inst] = withParams(inst, defaults(inst), () => features(SY.note(inst, 262, 1, {vel:0.8, seed:1}), 262)); return REF[inst]; }
function judge(inst, p){ const r = refFor(inst), q = withParams(inst, p, () => features(SY.note(inst, 262, 1, {vel:0.8, seed:1}), 262));
  if(!q.ok) return 'broken'; if(q.pk > 2.5 || q.rms > r.rms * 4) return 'too loud'; if(q.rms < r.rms * 0.3) return 'too quiet';
  if(q.bright > r.bright * 1.7) return 'harsh'; if(q.bright < r.bright * 0.6) return 'dull'; if(q.click > r.click * 1.6) return 'clicking'; if(q.harm < r.harm * 0.8) return 'noisy'; return ''; }

// ---------- smart mixing: explore, ❤️, mix (crossover + mutation), keep 8 different ones ----------
const keys = inst => Object.keys(P[inst]);
const norm = (inst, k, v) => { const d = P[inst][k]; return (v - d.min) / (d.max - d.min || 1); };
function randomFrom(inst, base, wild){ const p = {...base}; for(const k of keys(inst)){ const d = P[inst][k]; if(Math.random() < wild) p[k] = clampP(inst, k, d.min + Math.random() * (d.max - d.min)); else p[k] = clampP(inst, k, base[k] + (Math.random() * 2 - 1) * 0.15 * (d.max - d.min)); } return p; }
function mixTwo(inst, a, b, step){ const p = {}; for(const k of keys(inst)){ const d = P[inst][k]; p[k] = Math.random() < 0.5 ? a[k] : b[k]; if(Math.random() < 0.25) p[k] = clampP(inst, k, p[k] + (Math.random() * 2 - 1) * step * (d.max - d.min)); } return p; }
function spread(inst, list, n){ if(list.length <= n) return list; const out = [list[0]], dist = (a, b) => keys(inst).reduce((s, k) => s + (norm(inst, k, a[k]) - norm(inst, k, b[k])) ** 2, 0);
  while(out.length < n){ let best = null, bd = -1; for(const c of list){ if(out.includes(c)) continue; const d = Math.min(...out.map(o => dist(o, c))); if(d > bd){ bd = d; best = c; } } out.push(best); } return out; }
async function breed(make, count, msg){ const inst = L.inst, good = [], bad = {}; let done = 0;
  await busy(msg, async set => { for(let i = 0; i < count; i++){ const p = make(i), why = judge(inst, p); if(why) bad[why] = (bad[why] || 0) + 1; else good.push(p); done++;
      if(i % 6 === 5){ set && set(done / count); $('busyBar') && ($('busyBar').style.width = Math.round(100 * done / count) + '%'); await new Promise(r => setTimeout(r, 0)); } } });
  L.cands = spread(inst, good, 8); L.favs = new Set(); L.gen++;
  const b = Object.entries(bad).map(([k, v]) => v + ' ' + k).join(', ');
  toast(`Tried ${count}: ${good.length} good${b ? ' · threw away ' + b : ''}`); }
const explore = () => breed(i => randomFrom(L.inst, L.A, 0.35 + 0.4 * (i % 3) / 2), 240, 'Trying 240 mixes…');
function mixFavs(){ const f = [...L.favs].map(i => L.cands[i]); if(!f.length) return toast('Tap ❤️ on the ones you like first', true);
  const step = Math.max(0.03, 0.15 * Math.pow(0.8, L.gen));
  return breed(() => mixTwo(L.inst, f[Math.floor(Math.random() * f.length)], f[Math.floor(Math.random() * f.length)], step), 90, 'Mixing your ❤️ ones…'); }

// ---------- screen ----------
const fmt = (d, v) => { const s = d.step >= 1 ? 0 : Math.max(0, Math.ceil(-Math.log10(d.step))); return (+v).toFixed(s); };
function sliders(){ const p = L[L.edit] || L.A, groups = {};
  for(const [k, d] of Object.entries(P[L.inst])) (groups[d.g] = groups[d.g] || []).push([k, d]);
  return Object.entries(groups).map(([g, list], gi) => `<details ${gi === 0 ? 'open' : ''}><summary style="cursor:pointer;padding:6px 0;font-weight:600">${g}</summary>${list.map(([k, d]) => {
    const ch = Math.abs(p[k] - d.v) > 1e-9;
    return `<div style="display:grid;grid-template-columns:1fr 70px 26px;gap:6px;align-items:center;margin:4px 0"><label style="font-size:12.5px">${d.label}${ch ? ' <b style="color:var(--acc)">•</b>' : ''}<br><input type="range" data-pk="${k}" min="${d.min}" max="${d.max}" step="${d.step}" value="${p[k]}" style="width:100%"></label>
      <input type="number" data-pn="${k}" min="${d.min}" max="${d.max}" step="${d.step}" value="${fmt(d, p[k])}" style="width:70px"><button data-pr="${k}" title="Back to original (${fmt(d, d.v)})" style="padding:2px">↺</button></div>`; }).join('')}</details>`).join(''); }
function labSheet(){ if(!L.A || !P[L.inst]) pick(L.inst in P ? L.inst : 'veena');
  const s = store(), mine = s.presets[L.inst] || {}, act = s.active[L.inst], moods = Object.keys(S.MOODS || {});
  sheet('🔬 Sound Lab', `<p class="hint" style="margin-top:0">Only on this phone. Use headphones. Every number of the app's own ${INSTS.find(i => i[0] === L.inst)[1]}.</p>
    <div class="opts">${INSTS.map(([k, l]) => `<button data-li="${k}" class="${k === L.inst ? 'on' : ''}">${l}${s.active[k] ? ' ✓' : ''}</button>`).join('')}</div>
    <h4>Test sound</h4>
    <div class="opts">${TESTS.map(([k, l]) => `<button data-lt="${k}" class="${k === L.test ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="opts" style="margin-top:6px;align-items:center">
      <select id="labSw">${SW.map(([n], i) => `<option value="${i}" ${i === L.sw ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <select id="labOct">${[[-1, 'Low'], [0, 'Middle'], [1, 'High']].map(([v, n]) => `<option value="${v}" ${v === L.oct ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <label style="font-size:12.5px">Soft <input id="labVel" type="range" min="0.2" max="1" step="0.05" value="${L.vel}" style="width:90px"> Loud</label>
      ${L.test === 'song' ? `<select id="labMood">${moods.map(m => `<option ${m === L.mood ? 'selected' : ''}>${m}</option>`).join('')}</select>` : ''}</div>
    <h4>Compare</h4>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div style="border:1px solid ${L.edit === 'A' ? 'var(--acc)' : 'var(--line)'};border-radius:10px;padding:8px;text-align:center"><button data-ls="A" style="width:100%;padding:12px;font-size:16px">▶ A</button><button data-le="A" style="width:100%;margin-top:6px">${L.edit === 'A' ? '✏️ editing A' : 'Edit A'}</button></div>
      <div style="border:1px solid ${L.edit === 'B' ? 'var(--acc)' : 'var(--line)'};border-radius:10px;padding:8px;text-align:center"><button data-ls="B" style="width:100%;padding:12px;font-size:16px" ${L.B ? '' : 'disabled'}>▶ B</button><button data-le="B" style="width:100%;margin-top:6px">${L.B ? (L.edit === 'B' ? '✏️ editing B' : 'Edit B') : 'Copy A → B'}</button></div></div>
    <div class="opts" style="margin-top:6px"><button id="labOrig">▶ Original sound</button><button id="labSwap">⇄ Swap A/B</button></div>
    <canvas id="labPic" style="width:100%;height:120px;margin-top:8px;border-radius:8px;background:#0d1117"></canvas><div id="labMade" class="hint"></div>
    ${L.B ? `<h4>Blend A and B</h4><div class="opts" style="align-items:center"><span>A</span><input id="labBl" type="range" min="0" max="100" value="${L.blend}" style="flex:1"><span>B</span><b id="labBlV">${100 - L.blend}/${L.blend}</b></div>
      <div class="opts" style="margin-top:6px"><button id="labBlP">▶ Play blend</button><button id="labBlA">Blend → A</button></div>` : ''}
    <h4>Smart mixing ${L.gen ? '· round ' + L.gen : ''}</h4>
    <p class="hint" style="margin:0 0 6px">Explore tries hundreds of mixes around A, throws away harsh, noisy, clicking, dull ones, and shows 8 different ones. Tap ❤️ on the ones you like, then Mix my ❤️.</p>
    <div class="opts"><button id="labEx">🎲 Explore</button><button id="labMix" ${L.favs.size ? '' : 'disabled'}>🧬 Mix my ❤️ (${L.favs.size})</button></div>
    ${L.cands.length ? `<div style="display:grid;grid-template-columns:1fr;gap:6px;margin-top:8px">${L.cands.map((c, i) => `<div style="border:1px solid var(--line);border-radius:10px;padding:6px;display:flex;gap:6px"><button data-cp="${i}" style="flex:1">▶ ${i + 1}</button><button data-cf="${i}">${L.favs.has(i) ? '❤️' : '🤍'}</button><button data-ca="${i}" title="Put in A">→A</button><button data-cb="${i}" title="Put in B">→B</button></div>`).join('')}</div>` : ''}
    <h4>Numbers (${L.edit})</h4>${sliders()}
    <h4>My presets</h4>
    <div class="opts"><input id="labName" placeholder="Name for A" style="flex:1;min-width:120px"><button id="labSave">💾 Save A</button></div>
    ${Object.keys(mine).length ? Object.keys(mine).map(n => `<div class="opts" style="margin-top:6px;align-items:center"><b style="flex:1">${esc(n)}${n === act ? ' ✅' : ''}</b><button data-pl="${esc(n)}">Load → A</button><button data-pu="${esc(n)}" class="${n === act ? 'on' : ''}">${n === act ? 'In my songs' : 'Use in my songs'}</button><button data-pm="${esc(n)}">✏️</button><button data-pd="${esc(n)}">🗑</button></div>`).join('') : '<p class="hint">No presets yet.</p>'}
    <div class="opts" style="margin-top:8px"><button id="labReset">↩️ Original sound in my songs</button><button id="labExp">📤 Export</button><button id="labImp">📥 Import</button></div>
    <p class="hint">${act ? `Your songs use "${esc(act)}" for the code-made ${INSTS.find(i => i[0] === L.inst)[1]}.` : 'Your songs use the original sound.'} Other people always hear the original.</p>`, box => {
    const re = () => { const y = $('sheetBox').scrollTop; labSheet(); $('sheetBox').scrollTop = y; };
    const cur = () => L[L.edit];
    box.querySelectorAll('[data-li]').forEach(b => b.onclick = () => { pick(b.dataset.li); re(); });
    box.querySelectorAll('[data-lt]').forEach(b => b.onclick = () => { L.test = b.dataset.lt; re(); hear(cur(), L.edit); });
    $('labSw').onchange = e => { L.sw = +e.target.value; hear(cur(), L.edit); };
    $('labOct').onchange = e => { L.oct = +e.target.value; hear(cur(), L.edit); };
    $('labVel').onchange = e => { L.vel = +e.target.value; hear(cur(), L.edit); };
    if($('labMood')) $('labMood').onchange = e => { L.mood = e.target.value; hear(cur(), L.edit); };
    box.querySelectorAll('[data-ls]').forEach(b => b.onclick = () => hear(L[b.dataset.ls], b.dataset.ls));
    box.querySelectorAll('[data-le]').forEach(b => b.onclick = () => { if(b.dataset.le === 'B' && !L.B) L.B = {...L.A}; L.edit = b.dataset.le; re(); });
    $('labOrig').onclick = () => hear(defaults(L.inst), 'Original');
    $('labSwap').onclick = () => { if(!L.B) return; [L.A, L.B] = [L.B, L.A]; re(); };
    if($('labBl')){ const mixAB = () => { const t = L.blend / 100, p = {}; for(const k of keys(L.inst)) p[k] = clampP(L.inst, k, L.A[k] * (1 - t) + L.B[k] * t); return p; };
      $('labBl').oninput = e => { L.blend = +e.target.value; $('labBlV').textContent = `${100 - L.blend}/${L.blend}`; };
      $('labBlP').onclick = () => hear(mixAB(), `Blend ${100 - L.blend}/${L.blend}`);
      $('labBlA').onclick = () => { L.A = mixAB(); L.edit = 'A'; toast('Blend is now A'); re(); }; }
    $('labEx').onclick = async () => { await explore(); re(); };
    $('labMix').onclick = async () => { await mixFavs(); re(); };
    box.querySelectorAll('[data-cp]').forEach(b => b.onclick = () => hear(L.cands[+b.dataset.cp], 'Mix ' + (+b.dataset.cp + 1)));
    box.querySelectorAll('[data-cf]').forEach(b => b.onclick = () => { const i = +b.dataset.cf; L.favs.has(i) ? L.favs.delete(i) : L.favs.add(i); b.textContent = L.favs.has(i) ? '❤️' : '🤍'; $('labMix').disabled = !L.favs.size; $('labMix').textContent = `🧬 Mix my ❤️ (${L.favs.size})`; });
    box.querySelectorAll('[data-ca]').forEach(b => b.onclick = () => { L.A = {...L.cands[+b.dataset.ca]}; L.edit = 'A'; toast('Put in A'); re(); });
    box.querySelectorAll('[data-cb]').forEach(b => b.onclick = () => { L.B = {...L.cands[+b.dataset.cb]}; L.edit = 'B'; toast('Put in B'); re(); });
    const setP = (k, v, el) => { const p = cur(); p[k] = clampP(L.inst, k, v); const d = P[L.inst][k];
      box.querySelector(`[data-pk="${k}"]`).value = p[k]; box.querySelector(`[data-pn="${k}"]`).value = fmt(d, p[k]); };
    box.querySelectorAll('[data-pk]').forEach(i => { i.oninput = () => setP(i.dataset.pk, i.value); i.onchange = () => hear(cur(), L.edit); });
    box.querySelectorAll('[data-pn]').forEach(i => i.onchange = () => { setP(i.dataset.pn, i.value); hear(cur(), L.edit); });
    box.querySelectorAll('[data-pr]').forEach(b => b.onclick = () => { setP(b.dataset.pr, P[L.inst][b.dataset.pr].v); hear(cur(), L.edit); });
    $('labSave').onclick = () => { const n = ($('labName').value || '').trim() || ('My ' + L.inst + ' ' + (Object.keys(mine).length + 1)); const st = store(); (st.presets[L.inst] = st.presets[L.inst] || {})[n] = diff(L.inst, L.A); keep(st); toast('Saved "' + n + '"'); re(); };
    box.querySelectorAll('[data-pl]').forEach(b => b.onclick = () => { L.A = full(L.inst, store().presets[L.inst][b.dataset.pl]); L.edit = 'A'; toast('Loaded into A'); re(); hear(L.A, 'A'); });
    box.querySelectorAll('[data-pu]').forEach(b => b.onclick = () => { const st = store(), n = b.dataset.pu; if(st.active[L.inst] === n) delete st.active[L.inst]; else st.active[L.inst] = n; keep(st); labApply(); player.G = null; toast(st.active[L.inst] ? 'Your songs now use "' + n + '"' : 'Your songs use the original sound'); re(); });
    box.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => { const o = b.dataset.pm, n = (prompt('New name', o) || '').trim(); if(!n || n === o) return; const st = store(), ps = st.presets[L.inst]; ps[n] = ps[o]; delete ps[o]; if(st.active[L.inst] === o) st.active[L.inst] = n; keep(st); re(); });
    box.querySelectorAll('[data-pd]').forEach(b => b.onclick = () => { const n = b.dataset.pd; if(!confirm('Delete "' + n + '"?')) return; const st = store(); delete st.presets[L.inst][n]; if(st.active[L.inst] === n){ delete st.active[L.inst]; labApply(); player.G = null; } keep(st); re(); });
    $('labReset').onclick = () => { const st = store(); delete st.active[L.inst]; keep(st); labApply(); player.G = null; L.A = defaults(L.inst); toast('Your songs use the original sound'); re(); };
    $('labExp').onclick = async () => { const txt = 'VGLAB ' + JSON.stringify(store());
      try{ await navigator.clipboard.writeText(txt); toast('Copied — paste it anywhere to keep it'); }catch(e){}
      try{ const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], {type:'text/plain'})); a.download = 'videogen-sound-lab.txt'; a.click(); }catch(e){} };
    $('labImp').onclick = () => { const t = prompt('Paste the exported Sound Lab text'); if(!t) return;
      try{ const s2 = JSON.parse(t.replace(/^VGLAB\s*/, '')), st = store(); for(const [inst] of INSTS) Object.assign(st.presets[inst] = st.presets[inst] || {}, (s2.presets || {})[inst] || {}); keep(st); toast('Imported'); re(); }catch(e){ toast('That text is not a Sound Lab export', true); } };
    if(L.last) draw();
  });
}
window.labSheet = labSheet;
window.VG_LAB = {judge, features, refFor, defaults, diff, store, explore, mixFavs, renderTest, pick, get L(){ return L; }};
labApply();
})();
