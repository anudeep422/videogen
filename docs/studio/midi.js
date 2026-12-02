/* VideoGen Studio: open MIDI files (.mid) as a Studio song. No libraries, works offline.

   VG_MIDI.parse(arrayBuffer)            -> {format, ppq, tempos, timeSig, keySig, texts, parts}
   VG_MIDI.toSong(parsed, S, {name})     -> {song, info}

   Each MIDI track + channel + instrument becomes one Studio track. The General MIDI
   instrument number picks the closest Studio instrument (real recordings first);
   channel 10 drums become drum hits on the real drum kit. Timing follows the
   file's tempo changes exactly. A text event "susthira:key=D;scale=kalyani"
   (written by the Susthira music generator) sets the key and raga. */
(function(){
'use strict';

// ---------------------------------------------------------------- reading the file
function parse(buf){
  const d = new DataView(buf), u8 = new Uint8Array(buf);
  let p = 0;
  const str = n => { let s = ''; for(let i = 0; i < n; i++) s += String.fromCharCode(u8[p + i]); p += n; return s; };
  const u32 = () => { const v = d.getUint32(p); p += 4; return v; };
  const u16 = () => { const v = d.getUint16(p); p += 2; return v; };
  const vlq = () => { let v = 0, b; do { b = u8[p++]; v = (v << 7) | (b & 0x7f); } while(b & 0x80 && p < u8.length); return v; };

  if(u8.length < 14 || str(4) !== 'MThd') throw new Error('This is not a MIDI file');
  const hlen = u32(), format = u16(), ntrks = u16(), div = u16();
  p = 8 + hlen;
  if(div & 0x8000) throw new Error('This MIDI file uses SMPTE timing, which is not supported');
  const ppq = div || 480;
  const tempos = [], texts = [], parts = new Map();
  let timeSig = null, keySig = null;

  for(let ti = 0; ti < ntrks && p + 8 <= u8.length; ti++){
    const id = str(4), len = u32(), end = Math.min(u8.length, p + len);
    if(id !== 'MTrk'){ p = end; continue; }
    let tick = 0, status = 0, trackName = '';
    const program = new Array(16).fill(0), open = new Map();
    const part = (ch, prog) => { const k = ti + ':' + ch + ':' + (ch === 9 ? 'drums' : prog);
      if(!parts.has(k)) parts.set(k, {track:ti, channel:ch, program:prog, drums:ch === 9, name:'', notes:[]}); return parts.get(k); };
    while(p < end){
      tick += vlq();
      let b = u8[p];
      if(b & 0x80){ status = b; p++; } else if(!status){ p++; continue; }   // running status
      const type = status & 0xf0, ch = status & 0x0f;
      if(status === 0xff){
        const mt = u8[p++], ml = vlq(), start = p;
        if(mt === 0x03 && !trackName) trackName = new TextDecoder().decode(u8.slice(p, p + ml));
        else if(mt === 0x01 || mt === 0x06) texts.push(new TextDecoder().decode(u8.slice(p, p + ml)));
        else if(mt === 0x51 && ml >= 3) tempos.push({tick, us:(u8[p] << 16) | (u8[p + 1] << 8) | u8[p + 2]});
        else if(mt === 0x58 && ml >= 2 && !timeSig) timeSig = {num:u8[p], den:Math.pow(2, u8[p + 1])};
        else if(mt === 0x59 && ml >= 2 && !keySig) keySig = {sf:(u8[p] << 24) >> 24, minor:u8[p + 1] === 1};
        p = start + ml; status = 0;
      } else if(status === 0xf0 || status === 0xf7){ p += vlq(); status = 0; }
      else if(type === 0x90 || type === 0x80){
        const key = u8[p++], vel = u8[p++], k = ch * 128 + key;
        if(type === 0x90 && vel > 0){ (open.get(k) || open.set(k, []).get(k)).push({tick, vel, prog:program[ch]}); }
        else { const st = open.get(k); const on = st && st.shift();
          if(on) part(ch, on.prog).notes.push({tick:on.tick, dur:Math.max(1, tick - on.tick), key, vel:on.vel}); }
      }
      else if(type === 0xc0){ program[ch] = u8[p++]; }
      else if(type === 0xd0){ p += 1; }
      else { p += 2; }   // 0xA0 aftertouch, 0xB0 control, 0xE0 pitch bend
    }
    for(const [k, st] of open) for(const on of st)   // notes never switched off: end them after one beat
      part(Math.floor(k / 128), on.prog).notes.push({tick:on.tick, dur:ppq, key:k % 128, vel:on.vel});
    for(const pt of parts.values()) if(pt.track === ti && !pt.name) pt.name = trackName;
    p = end;
  }
  tempos.sort((a, b) => a.tick - b.tick);
  return {format, ppq, tempos, timeSig, keySig, texts, parts:[...parts.values()].filter(x => x.notes.length)};
}

// ---------------------------------------------------------------- choosing Studio instruments
// General MIDI program -> Studio instruments to try, best first ('*strings' = pick a section by pitch)
const GM = [
  [[0, 3], ['r:grand', 'r:piano']], [[4, 5], ['r:epiano', 'r:grand']], [[6, 6], ['r:harpsi']], [[7, 7], ['r:harpsi', 'r:grand']],
  [[8, 8], ['r:celesta']], [[9, 9], ['r:glock']], [[10, 10], ['r:musicbox']], [[11, 11], ['r:vibes']], [[12, 12], ['r:marimba']],
  [[13, 13], ['r:xylophone']], [[14, 14], ['r:tubular', 'r:tubebells']], [[15, 15], ['r:dulcimer']],
  [[16, 18], ['r:organ']], [[19, 19], ['r:pipeorgan', 'r:organ']], [[20, 20], ['r:reedorgan']], [[21, 21], ['r:accordion']],
  [[22, 22], ['r:harmonica']], [[23, 23], ['r:accordion']], [[24, 24], ['r:nylon']], [[25, 25], ['r:steel']], [[26, 26], ['r:jazzgtr']],
  [[27, 31], ['r:elecgtr', 'r:rockgtr']], [[32, 32], ['r:acbass', 'r:basses']], [[33, 34], ['r:bassgtr']], [[35, 35], ['r:fretless']],
  [[36, 39], ['r:synbass']], [[40, 40], ['r:violin']], [[41, 41], ['r:violas', 'r:viola1']], [[42, 42], ['r:cellos', 'r:cello1']],
  [[43, 43], ['r:basses']], [[44, 44], ['r:tremolo']], [[45, 45], ['r:pizz']], [[46, 46], ['r:harp', 'r:folkharp']],
  [[48, 48], ['*strings']], [[49, 51], ['r:slowstr', '*strings']], [[52, 52], ['r:choir']], [[53, 53], ['r:voice', 'r:choir']],
  [[54, 54], ['r:choirpad', 'r:choir']], [[55, 55], ['r:brass']], [[56, 56], ['r:trumpet']], [[57, 57], ['r:trombone']],
  [[58, 58], ['r:tuba']], [[59, 59], ['r:mutetpt', 'r:trumpet']], [[60, 60], ['r:horn']], [[61, 63], ['r:brass']],
  [[64, 64], ['r:sopsax']], [[65, 65], ['r:altosax']], [[66, 67], ['r:tsax']], [[68, 68], ['r:oboe']], [[69, 69], ['r:ehorn', 'r:oboe']],
  [[70, 70], ['r:bassoon']], [[71, 71], ['r:clarinet']], [[72, 72], ['r:piccolo', 'r:flute']], [[73, 73], ['r:flute']],
  [[74, 74], ['r:recorder', 'r:flute']], [[75, 75], ['r:panflute']], [[76, 76], ['r:flute']], [[77, 77], ['r:shakuhachi']],
  [[78, 78], ['r:whistle']], [[79, 79], ['r:ocarina']], [[80, 80], ['r:leadsq']], [[81, 87], ['r:leadsaw']],
  [[88, 88], ['r:newage', 'r:warmpad']], [[89, 90], ['r:warmpad']], [[91, 91], ['r:choirpad']], [[92, 93], ['r:bowedpad', 'r:warmpad']],
  [[94, 94], ['r:halopad', 'r:warmpad']], [[95, 103], ['r:warmpad']], [[104, 104], ['r:sitar_rec', 's:sitar']], [[105, 105], ['r:banjo']],
  [[106, 106], ['r:shamisen']], [[107, 107], ['r:koto']], [[108, 108], ['r:kalimba_rec', 'r:kalimba_ke']], [[109, 109], ['r:bagpipe']],
  [[110, 110], ['r:fiddle', 'r:violin']], [[111, 111], ['r:shehnai']], [[112, 112], ['r:tinkle', 'r:glock']], [[113, 113], ['r:cowbell']],
  [[114, 114], ['r:steeldrum']], [[115, 119], ['r:taiko']], [[120, 127], ['r:warmpad']],
];
// General MIDI drum notes -> rows of the real drum kit
const DRUM_ROW = {35:'r:kick', 36:'r:kick', 37:'r:rim', 38:'r:snare', 39:'r:snare_soft', 40:'r:snare', 41:'r:tom_hi', 43:'r:tom_hi',
  45:'r:tom_hi', 47:'r:tom_hi', 48:'r:tom_hi', 50:'r:tom_hi', 42:'s:shaker', 44:'s:shaker', 46:'s:shaker', 54:'s:shaker', 69:'s:shaker',
  70:'s:shaker', 56:'r:cowbell', 75:'r:claves', 76:'r:claves', 77:'r:claves', 60:'r:bongo', 61:'r:bongo', 62:'r:conga_open', 63:'r:conga_open',
  64:'r:conga_open', 80:'s:bell:small', 81:'s:bell:small'};
const ORCH_ROW = {...DRUM_ROW, 35:'r:bdrum_concert', 36:'r:bdrum_concert', 42:null, 44:null, 46:null, 54:null, 69:null, 70:null};

// track names that ask for a particular Indian instrument (General MIDI has no tanpura, veena…)
const NAME_HINT = [[/tanpura|tambura/i, ['r:sw_tanpura', 's:tanpura']], [/bansuri/i, ['r:sw_bansuri', 's:bansuri']],
  [/veena|vina/i, ['s:veena']], [/santoor|santur/i, ['r:sw_santoor', 's:santoor']], [/harmonium/i, ['s:harmonium']],
  [/sitar/i, ['r:sw_sitar', 'r:sitar_rec', 's:sitar']], [/shehnai/i, ['r:shehnai']]];

function pickInstrument(S, prog, keys, name = ''){
  const hint = NAME_HINT.find(([re]) => re.test(name));
  if(hint) for(const id of hint[1]) if(S.INSTRUMENTS[id]) return id;
  const row = GM.find(([[a, b]]) => prog >= a && prog <= b), list = row ? row[1] : ['r:grand'];
  for(let id of list){
    if(id === '*strings'){ const s = [...keys].sort((a, b) => a - b), mid = s[Math.floor(s.length / 2)];
      id = mid >= 67 ? 'r:violins' : mid >= 55 ? 'r:violas' : 'r:cellos'; }
    if(S.INSTRUMENTS[id]) return id;
  }
  return S.INSTRUMENTS['r:grand'] ? 'r:grand' : 'r:piano';
}

// ---------------------------------------------------------------- key / raga
const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function guessKey(parts){
  const h = new Array(12).fill(0);
  for(const pt of parts) if(!pt.drums) for(const n of pt.notes) h[n.key % 12] += n.dur;
  let best = [-2, 0, false];
  for(let k = 0; k < 12; k++) for(const [prof, minor] of [[MAJ, false], [MIN, true]]){
    const x = h, y = prof.map((_, i) => prof[(i - k + 12) % 12]);
    const mx = x.reduce((a, b) => a + b) / 12, my = y.reduce((a, b) => a + b) / 12;
    let num = 0, dx = 0, dy = 0; for(let i = 0; i < 12; i++){ num += (x[i] - mx) * (y[i] - my); dx += (x[i] - mx) ** 2; dy += (y[i] - my) ** 2; }
    const r = num / Math.sqrt(dx * dy || 1); if(r > best[0]) best = [r, k, minor];
  }
  return {pc:best[1], minor:best[2]};
}

// ---------------------------------------------------------------- MIDI -> Studio song
function toSong(m, S, opts = {}){
  // tempo map: ticks -> seconds
  const tempos = m.tempos.length ? m.tempos : [{tick:0, us:500000}];
  if(tempos[0].tick > 0) tempos.unshift({tick:0, us:500000});
  const secAt = tick => { let s = 0, prev = tempos[0]; for(const t of tempos){ if(t.tick > tick) break; s += (t.tick - prev.tick) / m.ppq * prev.us / 1e6; prev = t; }
    return s + (tick - prev.tick) / m.ppq * prev.us / 1e6; };

  // song beat: quarter note, or eighth note for x/8 time (6/8 -> meter 6)
  const ts = m.timeSig || {num:4, den:4};
  let bpm = 60e6 / (m.tempos[0] ? m.tempos[0].us : 500000), meter = 4;
  if(ts.den === 8){ bpm *= 2; meter = [3, 6, 7].includes(ts.num) ? ts.num : 6; }
  else meter = [2, 3, 4, 7].includes(ts.num) ? ts.num : 4;
  while(bpm > 240) bpm /= 2; while(bpm < 30) bpm *= 2;
  bpm = Math.round(bpm * 100) / 100;
  const beatOf = sec => sec * bpm / 60;

  // key and raga: Susthira tag, else key signature, else guessed from the notes
  let key = null, scale = null;
  for(const t of m.texts){ const mm = /susthira:([^\n]*)/.exec(t); if(!mm) continue;
    for(const kv of mm[1].split(';')){ const [k, v] = kv.split('=').map(x => (x || '').trim()); if(k === 'key' && S.KEYS[v] != null) key = v; if(k === 'scale' && S.SCALES[v]) scale = v; } }
  const nameOfPc = pc => Object.keys(S.KEYS).find(k => S.KEYS[k] % 12 === pc) || 'C';
  if(!key){
    const g = m.keySig ? {pc:((m.keySig.sf * 7) % 12 + 12 + (m.keySig.minor ? 9 : 0)) % 12, minor:m.keySig.minor} : guessKey(m.parts);
    key = nameOfPc(g.pc); scale = scale || (g.minor ? 'minor' : 'major');
  }
  if(!S.SCALES[scale]) scale = 'major';

  const maxBars = 200, maxBeats = maxBars * meter;
  let cut = false, total = 0, notesN = 0;
  const tracks = [], named = {};
  const uniqueName = n => { named[n] = (named[n] || 0) + 1; return named[n] > 1 ? `${n} ${named[n]}` : n; };
  const mk = (pt, fn) => pt.notes.map(n => { const t = beatOf(secAt(n.tick)), e = beatOf(secAt(n.tick + n.dur));
      if(t >= maxBeats){ cut = true; return null; } total = Math.max(total, Math.min(e, maxBeats)); return fn(n, t, Math.min(e, maxBeats) - t); }).filter(Boolean);
  const anyDrumRhythm = kit => Object.keys(S.RHYTHMS).find(r => S.RHYTHMS[r].kit === kit) || Object.keys(S.RHYTHMS)[0];
  const drumTrack = (kit, name, hits) => { const R = S.RHYTHMS[anyDrumRhythm(kit)];
    return {id:'t' + Math.random().toString(36).slice(2, 8), type:'drum', kit:R.kit, rhythm:anyDrumRhythm(kit), name, steps:R.steps, stepBeats:R.stepBeats,
            grid:{}, hits, vol:0.75, pan:0, verb:0.15, from:1, to:0}; };

  const perTrack = {}; for(const pt of m.parts) perTrack[pt.track] = (perTrack[pt.track] || 0) + 1;
  for(const pt of m.parts){
    // a track name describes the instrument only when the track holds one instrument
    const shared = perTrack[pt.track] > 1, label = shared ? '' : (pt.name || '').trim();
    if(pt.drums || pt.program === 47){                       // drum kit, or timpani -> orchestra percussion
      const orch = pt.program === 47 || /timp|orch/i.test(label), table = orch ? ORCH_ROW : DRUM_ROW;
      const hits = mk(pt, (n, t) => { const row = pt.program === 47 ? 'r:timpani' : table[n.key]; return row ? {t:Math.round(t * 1000) / 1000, row, v:+(n.vel / 127).toFixed(2)} : null; });
      if(hits.length){ hits.sort((a, b) => a.t - b.t); tracks.push(drumTrack(orch ? 'orch' : 'kit', uniqueName(label || (orch ? 'Timpani' : 'Drums')), hits)); notesN += hits.length; }
      continue;
    }
    const inst = pickInstrument(S, pt.program, pt.notes.map(n => n.key), label);
    const notes = mk(pt, (n, t, d) => ({t:Math.round(t * 1000) / 1000, d:Math.max(0.05, Math.round(d * 1000) / 1000), m:n.key, v:+(n.vel / 127).toFixed(2)}));
    if(!notes.length) continue;
    notes.sort((a, b) => a.t - b.t);
    const I = S.INSTRUMENTS[inst];
    tracks.push({id:'t' + Math.random().toString(36).slice(2, 8), type:'inst', inst, name:uniqueName(label || (I ? I.label : inst)), notes, vol:0.8, pan:0, verb:0.25});
    notesN += notes.length;
  }
  const bars = Math.max(1, Math.min(maxBars, Math.ceil((total + 0.01) / meter)));
  const song = {v:1, name:opts.name || 'MIDI song', bpm, key, scale, bars, meter, feel:0, gamaka:0, tracks, fromMidi:true};
  return {song, info:{tracks:tracks.length, notes:notesN, cut, seconds:bars * meter * 60 / bpm}};
}

window.VG_MIDI = {parse, toSong};
})();
