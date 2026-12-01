/* VideoGen — electronic instruments and drums, made with code (no samples, no AI).
   Modern producer sounds: 808 bass with slides, supersaw, pluck, synth lead, soft pad, lo-fi keys,
   an electronic drum kit (kick, 808 kick, snare, clap, snap, hats, rim, perc, crash) and vinyl crackle.
   window.VG_ELECTRO = {INST, DRUMS, note(id, f, dur, opts) -> Float32Array, stroke(name, opts) -> Float32Array, crackle(seconds) -> Float32Array} */
(() => {
const SR = 44100, TAU = Math.PI * 2;
const rng = seed => { let s = (seed | 0) || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
// band-limited saw and square (polyBLEP), so high notes do not sound harsh
const blep = (t, dt) => { if(t < dt){ t /= dt; return t + t - t * t - 1; } if(t > 1 - dt){ t = (t - 1) / dt; return t * t + t + t + 1; } return 0; };
const saw = (ph, dt) => 2 * ph - 1 - blep(ph, dt);
const square = (ph, dt) => { let v = ph < 0.5 ? 1 : -1; v += blep(ph, dt); v -= blep((ph + 0.5) % 1, dt); return v; };
// a smooth resonant low-pass (state variable filter), cutoff can change every sample
// (zero-delay-feedback design: stays stable at any cutoff)
function svf(){ let c1 = 0, c2 = 0, lf = -1, a1 = 0, a2 = 0, a3 = 0, lq = -1;
  return (x, fc, q = 0.7) => { fc = Math.max(20, Math.min(fc, SR * 0.45));
    if(Math.abs(fc - lf) > 0.5 || q !== lq){ const g = Math.tan(Math.PI * fc / SR), k = 1 / Math.max(0.5, q); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; lf = fc; lq = q; }
    const v3 = x - c2, v1 = a1 * c1 + a2 * v3, v2 = c2 + a2 * c1 + a3 * v3; c1 = 2 * v1 - c1; c2 = 2 * v2 - c2; return v2; }; }
function hpf(fc){ const a = Math.exp(-TAU * fc / SR); let px = 0, py = 0; return x => { const y = a * (py + x - px); px = x; py = y; return y; }; }
const env = (t, a, d, s, len, r) => t < a ? t / a : t < a + d ? 1 - (1 - s) * (t - a) / d : t < len ? s : Math.max(0, s * (1 - (t - len) / r));
function norm(x, peak){ let pk = 0; for(const v of x) pk = Math.max(pk, Math.abs(v)); if(pk > 0) for(let i = 0; i < x.length; i++) x[i] *= peak / pk; return x; }
function fadeEnds(x, ms = 3){ const n = Math.min(x.length >> 1, Math.floor(ms / 1000 * SR)); for(let i = 0; i < n; i++){ x[i] *= i / n; x[x.length - 1 - i] *= i / n; } return x; }

// ---------------------------------------------------------------- instruments
const INST = {
  e808:{label:'808 bass (slides)', range:[28, 55], sustain:true},
  supersaw:{label:'Supersaw (big EDM chords)', range:[45, 84], sustain:true},
  pluck:{label:'Synth pluck', range:[48, 88]},
  lead:{label:'Synth lead', range:[55, 91], sustain:true},
  softpad:{label:'Soft synth pad', range:[40, 84], sustain:true},
  lofikeys:{label:'Lo-fi keys (electric piano)', range:[40, 88]},
};
function note(id, f, dur, o = {}){
  const vel = o.vel ?? 0.8, R = rng(o.seed || 1), from = o.from || 0, slide = o.slide || 0.12;
  if(id === 'e808'){   // deep sine with a punchy start, glides from `from` semitones, a little warm drive
    const len = dur + 0.08, n = Math.floor(len * SR), x = new Float32Array(n); let ph = 0;
    for(let i = 0; i < n; i++){ const t = i / SR, gl = from && t < slide ? from * (1 - t / slide) : 0, punch = 1 + 1.4 * Math.exp(-t * 60);
      ph += TAU * f * Math.pow(2, gl / 12) * punch / SR; const a = Math.min(1, t / 0.002) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.07) : 1) * (0.55 + 0.45 * Math.exp(-t * 0.9));
      x[i] = Math.tanh(1.8 * Math.sin(ph)) * a; }
    return fadeEnds(norm(x, 0.9 * (0.5 + 0.5 * vel)));
  }
  if(id === 'supersaw' || id === 'softpad'){   // 7 (or 4) detuned voices through a soft low-pass
    const pad = id === 'softpad', rel = pad ? 0.6 : 0.3, len = dur + rel, n = Math.floor(len * SR), x = new Float32Array(n);
    const V = pad ? 4 : 7, det = pad ? 0.08 : 0.19, voices = Array.from({length:V}, (_, k) => ({r:Math.pow(2, det * (k / (V - 1) - 0.5) / 6), ph:R()}));
    const filt = svf(), atk = pad ? 0.45 : 0.012, cut = pad ? 1500 + f * 2 : 2600 + f * 6;
    for(let i = 0; i < n; i++){ const t = i / SR; let s = 0;
      for(const v of voices){ const dt = f * v.r / SR; v.ph = (v.ph + dt) % 1; s += pad ? (Math.abs(4 * v.ph - 2) - 1) * 0.8 + saw(v.ph, dt) * 0.25 : saw(v.ph, dt); }
      x[i] = filt(s / V, cut * (pad ? 1 : 0.85 + 0.15 * Math.exp(-t * 3)), 0.8) * env(t, atk, 0.3, 0.85, dur, rel); }
    return fadeEnds(norm(x, 0.8 * (0.55 + 0.45 * vel)));
  }
  if(id === 'pluck'){   // bright attack that closes quickly (filter envelope), short decay
    const len = Math.max(dur, 0.5) + 0.3, n = Math.floor(len * SR), x = new Float32Array(n), filt = svf(); let p1 = 0, p2 = R();
    for(let i = 0; i < n; i++){ const t = i / SR, dt = f / SR; p1 = (p1 + dt) % 1; p2 = (p2 + dt * 1.004) % 1;
      const s = 0.6 * saw(p1, dt) + 0.4 * square(p2, dt * 1.004), fc = 350 + f + 7000 * Math.exp(-t * 14);
      x[i] = filt(s, fc, 1.1) * Math.exp(-t * 4.5) * Math.min(1, t / 0.002); }
    return fadeEnds(norm(x, 0.8 * (0.55 + 0.45 * vel)));
  }
  if(id === 'lead'){   // saw + square, gentle vibrato after a moment, optional glide
    const len = dur + 0.15, n = Math.floor(len * SR), x = new Float32Array(n), filt = svf(); let p1 = 0, p2 = 0.3;
    for(let i = 0; i < n; i++){ const t = i / SR, gl = from && t < slide ? from * (1 - t / slide) : 0, vib = t > 0.25 ? 0.18 * Math.min(1, (t - 0.25) / 0.3) * Math.sin(TAU * 5.5 * t) : 0;
      const ff = f * Math.pow(2, (gl + vib) / 12), dt = ff / SR; p1 = (p1 + dt) % 1; p2 = (p2 + dt * 1.003) % 1;
      x[i] = filt(0.55 * saw(p1, dt) + 0.45 * square(p2, dt), 3200 + f * 2, 0.9) * env(t, 0.008, 0.15, 0.8, dur, 0.12); }
    return fadeEnds(norm(x, 0.8 * (0.55 + 0.45 * vel)));
  }
  if(id === 'lofikeys'){   // electric piano (FM tine), soft and warm, a touch out of tune like an old keyboard
    const len = Math.max(dur, 0.6) + 0.5, n = Math.floor(len * SR), x = new Float32Array(n), filt = svf(), dtn = 1 + (R() - 0.5) * 0.004;
    for(let i = 0; i < n; i++){ const t = i / SR, idx = 1.6 * Math.exp(-t * 3) * (0.6 + 0.4 * vel), m = Math.sin(TAU * f * dtn * t), tine = Math.sin(TAU * f * 14 * t) * 0.08 * Math.exp(-t * 25);
      const a = Math.min(1, t / 0.003) * Math.exp(-t * (0.9 + f / 1200)) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.35) : 1);
      x[i] = filt(Math.sin(TAU * f * dtn * t + idx * m) + tine, 3200, 0.7) * a; }
    return fadeEnds(norm(x, 0.8 * (0.55 + 0.45 * vel)));
  }
  return null;
}

// ---------------------------------------------------------------- drums
const DRUMS = [['el:kick', 'Kick'], ['el:kick808', '808 kick'], ['el:snare', 'Snare'], ['el:clap', 'Clap'], ['el:snap', 'Snap'],
  ['el:hat', 'Hi-hat'], ['el:ohat', 'Open hat'], ['el:rim', 'Rim'], ['el:perc', 'Perc'], ['el:crash', 'Crash']];
function stroke(name, o = {}){
  const vel = o.vel ?? 1, R = rng(o.seed || 7), noise = () => R() * 2 - 1;
  const mk = sec => new Float32Array(Math.floor(sec * SR));
  if(name === 'kick' || name === 'kick808'){   // pitch drops fast; the 808 kick keeps a long low tail
    const long = name === 'kick808', x = mk(long ? 1.3 : 0.5); let ph = 0;
    for(let i = 0; i < x.length; i++){ const t = i / SR, f = (long ? 50 : 48) + (long ? 110 : 150) * Math.exp(-t * (long ? 22 : 30));
      ph += TAU * f / SR; x[i] = Math.tanh(1.5 * Math.sin(ph)) * Math.exp(-t * (long ? 2.2 : 7.5)) + (i < 90 ? noise() * 0.4 * (1 - i / 90) : 0); }
    return fadeEnds(norm(x, 0.95 * vel), 1);
  }
  if(name === 'snare'){   // body tone + bright rattle
    const x = mk(0.3), h = hpf(1200), filt = svf(); let ph = 0;
    for(let i = 0; i < x.length; i++){ const t = i / SR; ph += TAU * (190 + 40 * Math.exp(-t * 40)) / SR;
      x[i] = Math.sin(ph) * 0.6 * Math.exp(-t * 22) + filt(h(noise()), 7000, 0.7) * Math.exp(-t * 14); }
    return fadeEnds(norm(x, 0.9 * vel), 1);
  }
  if(name === 'clap'){   // three quick slaps and a short room
    const x = mk(0.4), h = hpf(800), filt = svf();
    for(let i = 0; i < x.length; i++){ const t = i / SR, b = [0, 0.011, 0.022].reduce((a, s) => a + (t >= s ? Math.exp(-(t - s) * 180) : 0), 0) + 0.35 * Math.exp(-t * 11);
      x[i] = filt(h(noise()), 2400, 1.4) * b; }
    return fadeEnds(norm(x, 0.85 * vel), 1);
  }
  if(name === 'snap'){ const x = mk(0.15), h = hpf(2000); for(let i = 0; i < x.length; i++){ const t = i / SR; x[i] = h(noise()) * Math.exp(-t * 55) + Math.sin(TAU * 1800 * t) * 0.3 * Math.exp(-t * 90); } return fadeEnds(norm(x, 0.75 * vel), 1); }
  if(name === 'hat' || name === 'ohat'){   // metallic: six square waves (like classic drum machines) + noise, high-passed
    const open = name === 'ohat', x = mk(open ? 0.45 : 0.09), h = hpf(7000), h2 = hpf(5000), fr = [205.3, 304.4, 369.6, 522.7, 540, 800].map(v => v * 1.7), ph = fr.map(() => R());
    for(let i = 0; i < x.length; i++){ const t = i / SR; let s = 0; for(let k = 0; k < 6; k++){ ph[k] = (ph[k] + fr[k] / SR) % 1; s += ph[k] < 0.5 ? 1 : -1; }
      x[i] = h2(h(s / 6 * 0.7 + noise() * 0.5)) * Math.exp(-t * (open ? 7 : 55)); }
    return fadeEnds(norm(x, (open ? 0.6 : 0.55) * vel), 1);
  }
  if(name === 'rim'){ const x = mk(0.08); for(let i = 0; i < x.length; i++){ const t = i / SR; x[i] = (Math.sin(TAU * 1700 * t) * 0.6 + Math.sin(TAU * 480 * t) * 0.4) * Math.exp(-t * 70) + (i < 40 ? noise() * 0.5 : 0); } return fadeEnds(norm(x, 0.7 * vel), 1); }
  if(name === 'perc'){ const x = mk(0.3); let ph = 0; for(let i = 0; i < x.length; i++){ const t = i / SR; ph += TAU * (320 + 180 * Math.exp(-t * 35)) / SR; x[i] = Math.sin(ph) * Math.exp(-t * 14); } return fadeEnds(norm(x, 0.75 * vel), 1); }
  if(name === 'crash'){ const x = mk(2.2), h = hpf(4000), filt = svf(); for(let i = 0; i < x.length; i++){ const t = i / SR; x[i] = filt(h(noise()), 11000, 0.6) * Math.exp(-t * 1.9) * Math.min(1, t / 0.002); } return fadeEnds(norm(x, 0.6 * vel), 1); }
  return null;
}

// ---------------------------------------------------------------- vinyl crackle (lo-fi): soft hiss, rumble and random little pops
function crackle(seconds){
  const n = Math.floor(seconds * SR), x = new Float32Array(n), R = rng(11), filt = svf(), h = hpf(300); let rum = 0;
  for(let i = 0; i < n; i++){ const w = R() * 2 - 1; rum += 0.0008 * (w - rum); let v = filt(h(w), 4000, 0.6) * 0.05 + rum * 0.6;
    if(R() < 0.0006){ const len = 20 + (R() * 120 | 0), amp = 0.15 + R() * 0.5, sg = R() < 0.5 ? -1 : 1; for(let k = 0; k < len && i + k < n; k++) x[i + k] += sg * amp * Math.exp(-k / (len / 4)) * (R() * 0.6 + 0.4); }
    x[i] += v; }
  return norm(x, 0.5);
}

window.VG_ELECTRO = {SR, INST, DRUMS, note, stroke, crackle};
})();
