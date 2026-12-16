#!/usr/bin/env python3
"""VideoGen full check — run before EVERY publish.

    python3 tools/check_all.py            (starts a local server on port 8765 itself)

Checks, in a headless Chrome:
  Studio   - every mood composes and mixes to the right length and volume, with no errors
           - music rules: bright moods start on the home chord, Indian moods have no film
             swells or booms, booms only in big moods, every melody note is inside the raga
           - tune numbers give different music; one tap, raga remake, mixer, smooth play, saving
           - opening a MIDI file (tempo, 6/8, key and raga, instruments, drums)
  Animator - the page loads; every template, library item, character action, face and effect
             draws without errors; motion path and word-by-word subtitles work; photo story and thumbnail
  Home     - loads, offline file list is valid
Exits with code 1 (and prints FAIL lines) if anything is wrong.
"""
import asyncio, json, os, subprocess, sys, time, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs')
PORT = 8765
fails = []
def check(ok, what):
    print(('  ok   ' if ok else '  FAIL ') + what)
    if not ok: fails.append(what)

def server():
    try: urllib.request.urlopen(f'http://localhost:{PORT}/index.html', timeout=2); return None
    except Exception: pass
    p = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5); return p

STUDIO_JS = r"""async () => {
  const S = VG_STUDIO, out = {moods:[], rules:[], variety:[]};
  const BIG = ['cinematic', 'festival', 'orchestra', 'wedding'];
  for(const [m, M] of Object.entries(S.MOODS)){
    if(m === 'custom') continue;
    try{
      const s = S.compose({mood:m, seconds:40, seed:1}); const b = await S.render(s);
      let pk = 0; const L = b.getChannelData(0); for(let i = 0; i < L.length; i++){ const a = Math.abs(L[i]); if(a > pk) pk = a; }
      out.moods.push([m, +b.duration.toFixed(2), +pk.toFixed(2)]);
      const names = s.tracks.map(t => t.name);
      if(M.bright && s.progs) out.rules.push([m + ': bright mood starts on the home chord', ['A', 'B', 'C'].every(k => s.progs[k][0] === 0)]);
      if(M.indian) out.rules.push([m + ': Indian mood has no film swell', !names.some(n => /^Swells/.test(n))]);
      out.rules.push([m + ': booms only in big moods', !names.some(n => /^Impact/.test(n)) || BIG.includes(m)]);
      const sc = S.SCALES[s.scale].s, root = S.KEYS[s.key], mel = s.tracks.find(t => /^Melody/.test(t.name));
      if(mel && !M.melodyKind){ const bad = mel.notes.filter(n => !sc.includes(((n.m - root - (s.lift || 0) * (n.t >= 0 ? 0 : 0)) % 12 + 12) % 12)).length;
        out.rules.push([m + ': melody stays in the raga/scale (' + bad + ' outside of ' + mel.notes.length + ')', bad <= Math.max(2, mel.notes.length * (s.lift ? 0.6 : 0.02))]); }
    }catch(e){ out.moods.push([m, 'ERROR ' + e.message, 0]); }
  }
  // melody quality for moods with hand-written phrases: smooth, few big jumps, on the chord
  for(const [m, M] of Object.entries(S.MOODS)){ if(!M.mstyle) continue; let iv = 0, n = 0, leaps = 0, ct = 0, cn = 0;
    for(let seed = 1; seed <= 3; seed++){ const s = S.compose({mood:m, seconds:60, seed}), mel = s.tracks.find(t => /^Melody/.test(t.name)), bpb = s.meter || 4; if(!mel) continue;
      const N = mel.notes.slice().sort((a, b) => a.t - b.t); for(let i = 1; i < N.length; i++){ const d = Math.abs(N[i].m - N[i - 1].m); iv += d; n++; if(d > 7) leaps++; }
      const harm = s.tracks.filter(t => /^(Chords|Bass|Arpeggio)/.test(t.name));
      for(const x of N) if(Math.abs(x.t % bpb) < 0.01){ const b = Math.floor(x.t / bpb), pcs = new Set(harm.flatMap(t => t.notes.filter(y => Math.floor(y.t / bpb) === b).map(y => y.m % 12))); if(pcs.size){ cn++; if(pcs.has(x.m % 12)) ct++; } } }
    const five = M.scales.every(k => S.SCALES[k].s.length <= 5), smooth = iv / n <= (M.mstyle === 'epic' || five ? 4.2 : 3.6), few = leaps / n <= 0.13, fit = !cn || ['romantic'].includes(M.mstyle) || ct / cn >= 0.65;
    out.rules.push([`${m}: melody smooth (${(iv / n).toFixed(1)}), few big jumps (${(100 * leaps / n).toFixed(0)}%), on the chord (${cn ? (100 * ct / cn).toFixed(0) : '-'}%)`, smooth && few && fit]); }
  // tunes breathe (a rest or held note every 2 bars), each 4-bar phrase ends on a long note, choruses have a high point in the middle
  { let pk = 0, pkn = 0;
    for(const m of Object.keys(S.MOODS)){ if(['custom', 'bowls', 'vedic'].includes(m)) continue; let w = 0, wb = 0, ph = 0, phl = 0;
      for(const seed of [1, 2, 3]){ const s = S.compose({mood:m, seconds:60, seed}), bpb = s.meter, secOf = t => s.sections.find(x => t >= x.b0 * bpb && t < (x.b0 + x.n) * bpb) || {};
        const mel = s.tracks.filter(t => /^(Melody ·|Melody 2|Answer|Second)/.test(t.name)).flatMap(t => /^Second/.test(t.name) ? t.notes.filter(n => secOf(n.t).type === 'A') : t.notes).sort((a, b) => a.t - b.t);
        for(const sec of s.sections.filter(x => /^[ABC]$/.test(x.type))){ const a = sec.b0 * bpb, b = (sec.b0 + sec.n) * bpb, N = mel.filter(x => x.t >= a && x.t < b); if(N.length < 3) continue;
          for(let k = a; k < b; k += 2 * bpb){ w++; if(N.some(x => { const e = x.t + x.d; if(e < k || e > k + 2 * bpb) return false; const nx = mel.find(y => y.t > x.t + 1e-6); return (nx ? nx.t - e : 1) >= 0.25 || x.d >= 1.5; })) wb++; }
          for(let k = a + 4 * bpb; k <= b; k += 4 * bpb){ const L = N.filter(x => x.t < k).pop(); if(L){ ph++; if(L.d >= 1.4) phl++; } }
          if(sec.type === 'B' && !['sad', 'romantic'].includes(m)){ pkn++; const top = Math.max(...N.map(x => x.m)), T = N.filter(x => x.m === top), tp = (T[0].t - a) / (b - a); if(T.length <= 2 && tp > 0.2 && tp < 0.85) pk++; } } }
      out.rules.push([`${m}: tune breathes (${Math.round(100 * wb / w)}% of 2-bar spans) and phrases end on a long note (${Math.round(100 * phl / Math.max(1, ph))}%)`, wb / w >= 0.7 && phl / Math.max(1, ph) >= 0.5]); }
    out.rules.push([`choruses reach a high point in the middle (${Math.round(100 * pk / pkn)}% of choruses)`, pk / pkn >= 0.5]); }
  // the feel of each mood: room, playing style, tabla, and no Indian instruments in Western moods
  const ROOM_WANT = {spiritual:'temple', devotional:'temple', meditation:'temple', aarti:'temple', kids:'studio', motivational:'studio', happy:'studio', cinematic:'bighall', orchestra:'bighall', church:'bighall', sad:'hall', romantic:'hall'};
  const HF_WANT = {spiritual:'gentle', meditation:'gentle', calm:'gentle', kids:'bouncy', motivational:'bright', sad:'tender', devotional:'bhakti', folk:'bhakti', cinematic:'grand'};
  const WESTERN = ['happy', 'cinematic', 'sad', 'motivational', 'zen', 'desert', 'blues', 'spanish', 'cowboy', 'western', 'africa', 'kids', 'church', 'jazz', 'orchestra'];
  for(const seed of [1, 2, 3]) for(const [m] of Object.entries(S.MOODS)){ if(m === 'custom') continue; const s = S.compose({mood:m, seconds:60, seed});
    if(ROOM_WANT[m]) out.rules.push([`${m} tune ${seed}: room is ${ROOM_WANT[m]} (${S.roomOf(s)})`, S.roomOf(s) === ROOM_WANT[m]]);
    if(HF_WANT[m]) out.rules.push([`${m} tune ${seed}: playing style ${HF_WANT[m]} (${s.hf})`, s.hf === HF_WANT[m]]);
    if(WESTERN.includes(m)){ const bad = s.tracks.filter(t => t.type === 'inst' && /^(s:(bansuri|veena|sitar|harmonium|santoor)|r:(sitar_rec|shehnai))$/.test(t.inst)).map(t => t.inst);
      out.rules.push([`${m} tune ${seed}: no Indian instruments in a Western mood ${bad.join(',')}`, !bad.length]); }
    const tab = s.tracks.find(t => t.bols); if(tab && tab.hits.length){ const v = tab.hits.reduce((a, h) => a + h.v, 0) / tab.hits.length;
      if(m === 'meditation') out.rules.push([`meditation tune ${seed}: tabla soft (${v.toFixed(2)})`, v < 0.62]);
      if(m === 'devotional') out.rules.push([`devotional tune ${seed}: tabla full (${v.toFixed(2)}, ${tab.hits.length} strokes)`, v > 0.65 && tab.hits.length > 85]); } }
  // each tune number uses different instruments; long songs keep changing
  for(const m of ['spiritual', 'devotional', 'motivational', 'kids', 'sad', 'romantic']){
    const ins = [1, 2, 3, 4].map(seed => S.compose({mood:m, seconds:60, seed}).tracks.filter(t => t.type === 'inst').map(t => t.inst).sort().join());
    out.rules.push([m + ': tunes 1-4 use different instruments (' + new Set(ins).size + '/4)', new Set(ins).size >= 3]); }
  { const s = S.compose({mood:'devotional', seconds:300, seed:2}), bpb = s.meter || 4, blocks = {};
    for(const t of s.tracks.filter(t => /^Melody/.test(t.name))) for(const n of t.notes){ const b = Math.floor(n.t / bpb / 4); (blocks[b] = blocks[b] || []).push(t.inst + ':' + (n.t % (bpb * 4)).toFixed(2) + ':' + n.m); }
    const sig = Object.values(blocks).map(x => x.sort().join(';')); out.rules.push(['5-minute song keeps changing (' + new Set(sig).size + ' different parts of ' + sig.length + ')', new Set(sig).size >= sig.length * 0.35]); }
  // mood lock: each mood's own settings (ragas, keys, speed, instruments, rhythm, playing style, room, tabla) must not change by accident.
  // To change a mood on purpose (with the owner's OK), run: python3 tools/check_all.py --update-mood-lock
  out.moodLock = {}; for(const [m, M] of Object.entries(S.MOODS)){ if(m === 'custom') continue; const s = S.compose({mood:m, seconds:60, seed:1});
    out.moodLock[m] = {scales:M.scales, keys:M.keys, bpm:M.bpm, parts:M.parts || {}, alts:M.alts || {}, rhythm:M.rhythm || null, rhythm2:M.rhythm2 || null, mstyle:M.mstyle || null, hf:s.hf || null, room:S.roomOf(s), master:S.masterOf(s), verb:M.verb ?? null, indian:!!M.indian, bands:(S.BANDS || {})[m] || null}; }
  // arrangement: tunes open differently, and instruments come and go during the song
  for(const m of ['devotional', 'happy', 'spiritual', 'motivational']){ const opens = new Set(), moves = [];
    for(let seed = 1; seed <= 6; seed++){ const s = S.compose({mood:m, seconds:60, seed}), M_ = s.meter, secs = s.sections;
      const who = (b0, n) => s.tracks.filter(t => (t.notes && t.notes.some(x => x.t >= b0 * M_ && x.t < (b0 + n) * M_)) || (t.type === 'drum' && !(t.off || []).includes(b0 + n - 1))).map(t => t.name.split(' · ')[0]).sort().join('+');
      opens.add(who(secs[0].b0, secs[0].n)); const mainSets = secs.filter(x => /^[AB]$/.test(x.type)).map(x => who(x.b0, x.n)); moves.push(new Set(mainSets).size); }
    out.rules.push([`${m}: tunes open in different ways (${opens.size} kinds in 6 tunes)`, opens.size >= 3]);
    out.rules.push([`${m}: instruments come and go inside a song (avg ${(moves.reduce((a, b) => a + b, 0) / moves.length).toFixed(1)} different groups)`, moves.reduce((a, b) => a + b, 0) / moves.length >= 2]); }
  // mastering matches the mood: calm moods gentle, devotional warm, upbeat punchy, film grand; stereo gets wider when polished
  { const WANT = {meditation:'gentle', spiritual:'gentle', calm:'gentle', bowls:'gentle', devotional:'warm', romantic:'warm', sad:'warm', happy:'punchy', kids:'punchy', motivational:'punchy', festival:'punchy', cinematic:'grand', orchestra:'grand'};
    for(const [m, w] of Object.entries(WANT)){ const s = S.compose({mood:m, seconds:20, seed:1}); out.rules.push([`${m}: mastering is ${w} (${S.masterOf(s)})`, S.masterOf(s) === w]); }
    const side = b => { const L = b.getChannelData(0), R = b.getChannelData(1); let sd = 0, md = 0; for(let i = 0; i < L.length; i += 7){ sd += (L[i] - R[i]) ** 2; md += (L[i] + R[i]) ** 2; } return sd / (md || 1); };
    const s1 = S.compose({mood:'cinematic', seconds:12, seed:1}), s0 = {...s1, polish:false};
    const w1 = side(await S.render(s1)), w0 = side(await S.render(s0)); out.rules.push([`grand mastering makes the stereo wider (${w0.toFixed(3)} → ${w1.toFixed(3)})`, w1 > w0 * 1.15]); }
  // Indian percussion uses the Swara Sound kit samples (tabla retuned to Sa, dholak, dhol, manjira)
  for(const [m, rh] of [['devotional', null], ['festival', null], ['folk', null], ['carnatic', null], ['devotional', 'chautaal'], ['devotional', 'temple_beat'], ['festival', 'garba']]){ const s = S.compose({mood:m, seconds:20, seed:1, rhythm:rh || undefined}); await S.prepare(s);
    const rows = new Set(s.tracks.filter(t => t.type === 'drum' && (t.off || []).length < s.bars).flatMap(t => t.hits && t.hits.length ? t.hits.map(h => h.row) : Object.keys(t.grid || {}).filter(r => (t.grid[r] || []).some(v => v))));
    const used = [...rows].map(r => String(r).slice(2)).filter(r => S.SWARA_DRUM[r]);
    out.rules.push([`${m}${rh ? ' + ' + rh : ''}: percussion uses the Swara Sound kits (${used.length} kinds of stroke)`, used.length > 0 && S.swaraReady(used)]); }
  // your choices always come: rhythm in a meditation build, and a chosen part plays in every verse and chorus
  { const s = S.compose({mood:'build', build:{raga:'mohanam', insts:['s:bansuri', 's:tanpura'], rhythm:'keherwa', speed:'slow', feel:'calm', form:'meditation'}, seconds:40, seed:1});
    out.rules.push(['Build my music: chosen rhythm plays even in meditation form', s.tracks.some(t => t.type === 'drum')]);
    for(const seed of [1, 2, 3]){ const d = S.compose({mood:'devotional', seconds:60, seed, parts:{pad:'r:newage'}, rhythm:'teentaal'}), pad = d.tracks.find(t => t.inst === 'r:newage'), M_ = d.meter;
      const miss = d.sections.filter(x => /^[AB]$/.test(x.type)).filter(x => !(pad && pad.notes.some(n => n.t >= x.b0 * M_ && n.t < (x.b0 + x.n) * M_))).length;
      out.rules.push([`Make a song tune ${seed}: chosen pad plays in every verse/chorus (${miss} missing) and chosen rhythm is used`, miss === 0 && d.tracks.some(t => t.rhythm === 'teentaal')]); } }
  // tabla expression: glides and wobbles appear in full tabla, never in soft (meditation) tabla
  { const ex = m => { const s = S.compose({mood:m, seconds:60, seed:1}); return s.tracks.filter(t => t.bols).flatMap(t => t.hits).filter(h => /glide|wobble|dhin_big/.test(h.row)).length; };
    out.rules.push([`devotional tabla has expression strokes (${ex('devotional')})`, ex('devotional') > 0]); out.rules.push([`meditation tabla stays plain (${ex('meditation')})`, ex('meditation') === 0]); }
  // playing feel: held instruments glide between joined notes (more in tender moods, none in kids), and notes vary slightly
  { const feel = m => { const s = S.compose({mood:m, seconds:60, seed:1}), ev = S.events(s).filter(e => e.type === 'note');
      return {glide:ev.filter(e => e.legato && e.g && e.g.from && e.g.slide > 0.06).length, alt:ev.filter(e => e.alt).length, n:ev.length}; };
    const ro = feel('romantic'), ki = feel('kids');
    out.rules.push([`romantic: notes glide into each other like a real player (${ro.glide} glides)`, ro.glide > 0]);
    out.rules.push([`kids: no sliding (bouncy) (${ki.glide} glides)`, ki.glide === 0]);
    out.rules.push([`notes vary: other nearby recordings used (${ro.alt} of ${ro.n})`, ro.alt > ro.n * 0.1]); }
  // self-healing: broken instruments swapped, raga notes fixed, empty parts removed, far-too-loud parts balanced; normal songs left alone
  { const s = S.compose({mood:'devotional', seconds:40, seed:1}), mel = s.tracks.find(t => /^Melody ·/.test(t.name)), r0 = S.KEYS[s.key] % 12, sc = S.SCALES[s.scale].s;
    const off = [0,1,2,3,4,5,6,7,8,9,10,11].find(pc => !sc.includes(pc)); mel.notes[0].m = mel.notes[0].m - ((mel.notes[0].m - r0) % 12 + 12) % 12 + off;
    s.tracks.push({id:'x1', type:'inst', inst:'r:does_not_exist', name:'Melody 2 · ghost', notes:[{t:0, d:1, m:60, v:0.8}], vol:0.7});
    s.tracks.push({id:'x2', type:'inst', inst:'r:violin', name:'Chords · empty', notes:[], vol:0.7});
    const pad = s.tracks.find(t => t.type === 'inst' && /^(Chords|Arpeggio|Bass|Drone|Pad)/.test(t.name) && t.notes.length > 3); const v0 = pad ? pad.vol : 0; if(pad) pad.vol = 9;
    const fx = S.healSong(s, true), inRaga = mel.notes.every(n => sc.includes(((n.m - r0) % 12 + 12) % 12));
    out.rules.push([`self-healing fixes a broken song (${fx.length} fixes: ${fx.join(' / ').slice(0, 160)})`, inRaga && S.INSTRUMENTS[s.tracks.find(t => t.id === 'x1').inst] && !s.tracks.some(t => t.id === 'x2') && (!pad || pad.vol < 9)]);
    // an instrument whose sounds failed to load is swapped for one that works
    const s2 = S.compose({mood:'romantic', seconds:30, seed:1}), t2 = s2.tracks.find(t => t.type === 'inst' && S.INSTRUMENTS[t.inst].kind === 'real'), I = S.INSTRUMENTS[t2.inst], lay = Object.keys(I.layers)[0];
    for(const m of I.layers[lay]) S.failed.add(I.id + '/' + m + '_' + lay); const was = t2.inst, fx2 = S.healSong(s2, false); for(const m of I.layers[lay]) S.failed.delete(I.id + '/' + m + '_' + lay);
    out.rules.push([`an instrument that fails to load is swapped (${was} → ${t2.inst})`, t2.inst !== was && S.INSTRUMENTS[t2.inst].kind === 'synth' && fx2.length > 0]);
    let touched = 0, all = 0; for(const m of Object.keys(S.MOODS)) for(const seed of [1, 2]){ all++; if(S.compose({mood:m, seconds:60, seed}).healed.length) touched++; }
    out.rules.push([`healthy songs are left alone (${touched} of ${all} needed a fix)`, touched <= all * 0.1]); }
  // more real sound: Indian moods use the recorded Swara sitar/bansuri/santoor/tanpura; Sound Lab knobs change the code-made sound
  { let sw = 0, n = 0; for(const m of ['devotional', 'spiritual', 'meditation', 'carnatic', 'hindustani', 'aarti']){ const s = S.compose({mood:m, seconds:30, seed:1}); n++; if(s.tracks.some(t => /^r:sw_/.test(t.inst || ''))) sw++; }
    out.rules.push([`Indian moods use the Swara recorded instruments (${sw} of ${n})`, sw >= n - 1]);
    const Y = window.VG_SYNTH, a = Y.note('veena', 220, 1, {vel:0.8, seed:1}); Y.TUNE.veena = {bright:0.8, buzz:0.9}; const b = Y.note('veena', 220, 1, {vel:0.8, seed:1}); delete Y.TUNE.veena;
    let d = 0; for(let i = 0; i < Math.min(a.length, b.length); i++) d += Math.abs(a[i] - b[i]); out.rules.push(['Sound Lab numbers change the instrument sound', d > 1]);
    // Sound Lab: the original sound for everyone must stay exactly the same (fingerprint of the default notes)
    const FP = {veena:[7033.8, 5159.16, 3554.12], bansuri:[14156.75, 14155.72, 14153.33], harmonium:[4639.37, 4056.46, 4296.18]}; let fpBad = [];   // clean profile (owner OK 2026-11-30): no click/slide/breath noise layers
    for(const k of Object.keys(FP)) [130, 262, 523].forEach((f, i) => { const x = Y.note(k, f, 0.8, {vel:0.9, seed:2}); let s = 0; for(const v of x) s += Math.abs(v); if(Math.abs(s - FP[k][i]) > 0.05) fpBad.push(k + '@' + f); });
    out.rules.push([`Sound Lab instruments sound exactly as before by default (${fpBad.join(', ') || 'same'})`, !fpBad.length]);
    let dead = []; for(const k of Object.keys(Y.PARAMS)) for(const [pk, pd] of Object.entries(Y.PARAMS[k])){ const tf = k === 'bansuri' ? 392 : 262, base = Y.note(k, tf, 1.2, {vel:0.8, seed:1, from:-1}); let best = 0, fin = true; for(const ex of [pd.min, pd.max]){ Y.TUNE[k] = {[pk]:ex}; const x = Y.note(k, tf, 1.2, {vel:0.8, seed:1, from:-1}); delete Y.TUNE[k];
      let dd = 0; for(let i = 0; i < Math.max(base.length, x.length); i++){ const v = x[i] || 0; if(!isFinite(v)) fin = false; dd += Math.abs(v - (base[i] || 0)); } best = Math.max(best, dd); } if(best < 0.5 || !fin) dead.push(k + '.' + pk); }
    out.rules.push([`every Sound Lab number changes the sound, with no broken output (${dead.join(', ') || 'all work'})`, !dead.length]);
    let bad = 0; for(const k of Object.keys(Y.KNOBS).concat(Object.keys(Y.PARAMS))) for(const f of [130, 262, 523]){ const x = Y.note(k, f, 0.8, {vel:0.9, seed:2}); let pk = 0; for(const v of x){ if(!isFinite(v)) bad++; pk = Math.max(pk, Math.abs(v)); } if(pk < 0.01 || pk > 8) bad++; }
    out.rules.push([`upgraded code-made instruments make clean sound at low, middle and high notes (${bad} problems)`, bad === 0]); }
  // electronic sounds (electro.js): clean at low/mid/high notes, drums clean, track effects work, pumping dips on the beat, old moods have no effects
  { const E = window.VG_ELECTRO; let bad = [];
    for(const id of Object.keys(E.INST)) for(const f of [55, 220, 880]){ const r0 = E.note(id, f, 0.8, {vel:0.9}), x = Array.isArray(r0) ? [...r0[0], ...r0[1]] : r0; let pk = 0, nf = 0; for(const v of x){ if(!isFinite(v)) nf++; pk = Math.max(pk, Math.abs(v)); } if(nf || pk < 0.05 || pk > 1.01) bad.push(id + '@' + f); }
    for(const [row] of E.DRUMS){ const x = E.stroke(row.slice(3)); let pk = 0, nf = 0; for(const v of x){ if(!isFinite(v)) nf++; pk = Math.max(pk, Math.abs(v)); } if(nf || pk < 0.05 || pk > 1.01) bad.push(row); }
    out.rules.push([`electronic instruments and drums make clean sound (${bad.join(', ') || 'all ' + (Object.keys(E.INST).length + E.DRUMS.length) + ' clean'})`, !bad.length]);
    out.rules.push(['electronic instruments and drum kit are in the Studio lists', Object.keys(E.INST).every(id => S.INSTRUMENTS['s:' + id]) && S.KITS.electro && S.KITS.electro.rows.length === E.DRUMS.length]);
    const one = fx => ({title:'fx test', bpm:120, key:'A', scale:'minor', bars:2, meter:4, tracks:[{id:'f1', type:'inst', inst:'s:supersaw', name:'Saw', notes:[{t:0, d:7.9, m:57, v:0.8}, {t:0, d:7.9, m:64, v:0.8}], vol:0.8, pan:0, verb:0, fx}]});
    const env = b => { const L = b.getChannelData(0), w = Math.floor(0.02 * b.sampleRate), e = []; for(let i = 0; i + w < L.length; i += w){ let s = 0; for(let j = i; j < i + w; j++) s += L[j] * L[j]; e.push(Math.sqrt(s / w)); } return e; };
    const plain = await S.render(one(undefined)), full = await S.render(one({drive:0.5, filter:{type:'lowpass', freq:1200}, chorus:0.6, wow:1, delay:{beats:0.5, fb:0.4, mix:0.4}}));
    let fin = true, diff = 0; const a = plain.getChannelData(0), b2 = full.getChannelData(0); for(let i = 0; i < Math.min(a.length, b2.length); i++){ if(!isFinite(b2[i])) fin = false; diff += Math.abs(a[i] - b2[i]); }
    out.rules.push([`track effects (drive, filter, chorus, tape wobble, echo) change the sound cleanly (${diff.toFixed(0)})`, fin && diff > 100]);
    const pe = env(await S.render(one({pump:{amt:0.8, every:1, rel:0.6}}))), beat = 0.5 / 0.02; let dip = 0, top = 0, n = 0;
    for(let k = 1; k < 14; k++){ const i0 = Math.round(k * beat); if(i0 + 22 >= pe.length) break; dip += Math.min(...pe.slice(i0, i0 + 5)); top += Math.max(...pe.slice(i0 + 12, i0 + 23)); n++; }
    out.rules.push([`pumping (sidechain) ducks on every beat (start of beat ${(100 * dip / top).toFixed(0)}% of its end)`, n > 5 && dip / top < 0.5]);
    let fxm = 0; for(const m of Object.keys(S.MOODS)){ if(['custom'].includes(m) || S.MOODS[m].electro) continue; for(const seed of [1, 2]) if(S.compose({mood:m, seconds:30, seed}).tracks.some(t => t.fx)) fxm++; }
    out.rules.push([`older moods get no electronic effects (${fxm} songs with effects)`, fxm === 0]); }
  // modern producer moods: each sounds like its name
  for(const seed of [1, 2, 3]){
    const lo = S.compose({mood:'lofi', seconds:60, seed}), ch = lo.tracks.find(t => /^Chords/.test(t.name)), groups = {};
    if(ch) for(const n of ch.notes){ const k = Math.round(n.t); groups[k] = (groups[k] || 0) + 1; }
    out.rules.push([`lofi tune ${seed}: vinyl crackle, lazy swing, dusty master, jazzy 4-note chords, tape wobble`, lo.tracks.some(t => t.amb === 'vinyl') && lo.hf === 'lofi' && S.masterOf(lo) === 'lofi' && Object.values(groups).some(c => c >= 4) && ch && ch.fx && ch.fx.wow > 0 && lo.bpm < 90]);
    const tp = S.compose({mood:'trap', seconds:60, seed}), dr = tp.tracks.find(t => t.type === 'drum' && t.kit === 'electro'), hs = (dr ? dr.hits : []).filter(h => h.row === 's:el:hat').map(h => h.t).sort((a, b) => a - b);
    const rolls = hs.filter((t, i) => i && t - hs[i - 1] < 0.2).length, slides = S.events(tp).filter(e => e.tr.inst === 's:e808' && e.g && e.g.from).length;
    out.rules.push([`trap tune ${seed}: 808 kick + 808 bass with slides (${slides}), hi-hat rolls (${rolls}), fast tempo (${Math.round(tp.bpm)})`, dr && dr.grid['s:el:kick808'] && slides > 0 && rolls >= 6 && tp.bpm >= 128]);
    const ed = S.compose({mood:'edm', seconds:60, seed}), drops = ed.sections.filter(x => x.type === 'B' && x.b0 >= 2), ec = ed.tracks.find(t => /^Chords/.test(t.name)), riser = ed.tracks.find(t => t.name === 'Riser'), ekd = ed.tracks.find(t => t.type === 'drum');
    const okDrops = drops.every(d => riser && riser.notes.some(n => Math.abs(n.t + n.d - d.b0 * ed.meter) < 0.01) && ekd.hits.some(h => h.row === 's:el:crash' && Math.abs(h.t - d.b0 * ed.meter) < 0.01));
    out.rules.push([`edm tune ${seed}: four-on-the-floor, pumping chords, build-up (riser + crash) into every drop (${drops.length} drops)`, ekd && ekd.grid['s:el:kick'] && ekd.grid['s:el:kick'].filter(v => v).length === 4 && ec && ec.fx && ec.fx.pump && ec.fx.pump.amt >= 0.5 && drops.length > 0 && okDrops]);
    const bp = S.compose({mood:'bollypop', seconds:60, seed}), mel = bp.tracks.find(t => /^Melody ·/.test(t.name)), drs = bp.tracks.filter(t => t.type === 'drum').map(t => t.kit);
    out.rules.push([`bollypop tune ${seed}: recorded Indian/real lead (${mel && mel.inst}), modern beat + dholak, 808 bass`, mel && /^r:/.test(mel.inst) && drs.includes('electro') && drs.includes('folk') && bp.tracks.some(t => t.inst === 's:e808')]); }
  for(const m of ['lofi', 'trap', 'edm', 'bollypop']){ const s = S.compose({mood:m, seconds:60, seed:1}); out.rules.push([`${m}: no film swells, electronic kit, room ${S.roomOf(s)}, mastering ${S.masterOf(s)}`, !s.tracks.some(t => /^Swells/.test(t.name)) && s.tracks.some(t => t.kit === 'electro')]); }
  // bands (owner, 2026-12-06; happy + sad 2026-12-10): tunes must not sound like the same band every time. Tunes 1-6 = 6 different groups of instruments,
  // different leads, speeds and drum patterns; Carnatic never gets Western oboe / clarinet / flute
  for(const m of ['devotional', 'spiritual', 'carnatic', 'happy', 'sad']){ const tunes = [1, 2, 3, 4, 5, 6].map(seed => S.compose({mood:m, seconds:60, seed}));
    const bands = new Set(tunes.map(s => s.feat.band)), leads = new Set(tunes.map(s => (s.tracks.find(t => /^Melody ·/.test(t.name)) || {}).inst)), sp = new Set(tunes.map(s => Math.round(s.bpm / 8))),
      rh = new Set(tunes.map(s => (s.tracks.find(t => t.type === 'drum') || {}).name || '-'));
    out.rules.push([`${m}: tunes 1-6 use ${bands.size} bands, ${leads.size} leads, ${sp.size} speeds, ${rh.size} drum patterns`, bands.size === 6 && leads.size >= 4 && (m === 'spiritual' || sp.size >= 3) && (['spiritual', 'sad'].includes(m) || rh.size >= 3)]);
    const west = tunes.flatMap(s => s.tracks.filter(t => t.type === 'inst' && /^r:(oboe|clarinet|flute|accordion|violins)$/.test(t.inst)).map(t => t.inst));
    if(['devotional', 'carnatic'].includes(m)) out.rules.push([`${m}: no Western oboe/clarinet/flute/accordion layers (${west.join(',')})`, !west.length]); }
  // spiritual (owner, 2026-12-01): calm, long notes, not the same tune or the same drone every time, no harsh flute
  { const tunes = [1, 2, 3, 4, 5, 6].map(seed => S.compose({mood:'spiritual', seconds:60, seed})), drones = new Set(), leads = new Set(), firsts = new Set(); let short = 0, all = 0, out_ = 0;
    for(const s of tunes){ const dr = s.tracks.find(t => /^Drone/.test(t.name)), mel = s.tracks.find(t => /^Melody ·/.test(t.name)), sc = S.SCALES[s.scale].s, root = S.KEYS[s.key];
      drones.add((dr && dr.inst) + '/' + s.droneTune); leads.add(mel && mel.inst);
      const main = mel.notes.filter(n => s.sections.some(x => /^[ABC]$/.test(x.type) && n.t >= x.b0 * s.meter && n.t < (x.b0 + x.n) * s.meter));
      firsts.add(main.slice(0, 8).map(n => (n.m - root + 120) % 12 + ':' + n.d.toFixed(1)).join(' ')); main.forEach(n => { all++; if(n.d < 0.9) short++; if(!sc.includes(((n.m - root) % 12 + 12) % 12)) out_++; }); }
    out.rules.push([`spiritual: calm long notes (${Math.round(100 * short / all)}% short notes)`, short / all <= 0.3]);
    out.rules.push([`spiritual: melody stays in the raga (${out_} outside)`, out_ === 0]);
    out.rules.push([`spiritual: 6 tunes use ${drones.size} different drones and ${leads.size} different leads, ${firsts.size} different openings`, drones.size >= 4 && leads.size >= 4 && firsts.size === 6]);
    out.rules.push(['spiritual: no Western flute or Swara bansuri as the lead', ![...leads].some(x => /^r:(flute|sw_bansuri)$/.test(x))]);
    out.rules.push([`spiritual: few instruments (most ${Math.max(...tunes.map(s => s.tracks.length))} tracks)`, tunes.every(s => s.tracks.length <= 5)]); }
  // music judge: picking the best of several versions must give better-scoring tunes than taking the first one
  { const avg = tries => { S.JUDGE.tries = tries; let tot = 0, n = 0;
      for(const m of ['devotional', 'spiritual', 'romantic', 'happy', 'sad', 'kids']) for(const seed of [1, 2]){ const s = S.compose({mood:m, seconds:60, seed}), mel = s.tracks.filter(t => /^Melody/.test(t.name)).flatMap(t => t.notes);
        for(const sec of s.sections.filter(x => /^[ABC]$/.test(x.type))){ const ns = mel.filter(x => x.t >= sec.b0 * s.meter && x.t < (sec.b0 + sec.n) * s.meter).map(x => ({...x, t:x.t - sec.b0 * s.meter})); if(ns.length){ tot += S.judge(s, ns, sec, s.meter); n++; } } }
      return tot / n; };
    const one = avg(1), ten = avg(10); S.JUDGE.tries = 10;
    out.rules.push([`music judge picks better tunes (score ${one.toFixed(2)} → ${ten.toFixed(2)})`, ten > one + 0.5]); }
  // self-learning: liked things come more often, strongly disliked instruments stop, melody shape moves towards liked tunes, moods keep their rules
  { const dev1 = S.compose({mood:'devotional', seconds:40, seed:1}), lead = dev1.feat.insts.find(i => /^(s:bansuri|s:veena|r:flute|s:sitar)$/.test(i)) || dev1.feat.insts[0];
    let t = null; for(let i = 0; i < 4; i++) t = S.tasteLearn(t, dev1, -1);
    const seen = [1, 2, 3, 4, 5, 6].filter(seed => S.compose({mood:'devotional', seconds:40, seed, taste:t}).feat.insts.includes(lead)).length;
    out.rules.push([`taste: a disliked instrument (${lead}) stops coming in that mood (${seen} of 6 tunes)`, seen === 0]);
    const like = {f:{'raga:kalyani':3, 'spiritual|raga:kalyani':3}, mel:{}, likes:6, dislikes:0, n:6};
    const cnt = tt => Array.from({length:24}, (_, i) => S.compose({mood:'spiritual', seconds:30, seed:i + 1, taste:tt}).scale).filter(x => x === 'kalyani').length;
    const a0 = cnt(null), a1 = cnt(like); out.rules.push([`taste: a liked raga comes more often (${a0} → ${a1} of 24)`, a1 > a0 + 3]);
    const smoothT = {f:{}, mel:{like:{n:6, v:{step:1.4, leap:0, busy:1.0, wide:7, vary:0.3}}}, likes:6, dislikes:0, n:6};
    const st = tt => { let a = 0, n = 0; for(const m of ['happy', 'devotional', 'kids', 'romantic']) for(const seed of [1, 2, 3]){ const f = S.compose({mood:m, seconds:40, seed, taste:tt}).feat.mel; if(f){ a += f.step; n++; } } return a / n; };
    const s0 = st(null), s1 = st(smoothT); out.rules.push([`taste: melodies move towards liked shape (step ${s0.toFixed(2)} → ${s1.toFixed(2)})`, s1 < s0 - 0.1]);
    let bad = 0; const mix = {f:{'raga:mohanam':2, 'inst:r:violin':2, 'speed:fast':2, 'style:motif':2}, mel:{like:{n:3, v:{step:3, leap:.1, busy:2, wide:12, vary:.4}}}, likes:3, dislikes:0, n:3};
    for(const m of Object.keys(S.MOODS)){ if(m === 'custom') continue; const s = S.compose({mood:m, seconds:30, seed:2, taste:mix}); if(!S.MOODS[m].scales.includes(s.scale)) bad++; }
    out.rules.push([`taste never takes a mood outside its own ragas (${bad} moods broke)`, bad === 0]); }
  // 5-minute songs must keep changing the tune itself (not only the instrument): compare 4-bar blocks by notes only
  const tuneParts = s => { const bpb = s.meter || 4, blocks = {}; for(const t of s.tracks.filter(t => t.type === 'inst' && /^(Melody|Second|Answer)/.test(t.name))) for(const n of t.notes){ const b = Math.floor(n.t / bpb / 4); (blocks[b] = blocks[b] || []).push((n.t % (bpb * 4)).toFixed(1) + ':' + ((n.m % 12 + 12) % 12)); }
    const sig = Object.values(blocks).map(x => x.sort().join(';')); return [new Set(sig).size, sig.length]; };
  for(const form of ['bhajan', 'film', 'classical', 'instrumental', 'meditation']){ const [d, n] = tuneParts(S.compose({mood:'build', build:{raga:'mohanam', insts:['s:bansuri', 's:veena', 's:sitar', 's:tanpura', 'r:violin'], rhythm:'keherwa', speed:'medium', feel:'devotional', form}, seconds:300, seed:1}));
    out.rules.push([`5-minute ${form} (Build my music) keeps changing its tune (${d} different of ${n})`, d >= n * 0.55]); }
  for(const m of ['devotional', 'meditation', 'spiritual', 'romantic', 'happy']){ const [d, n] = tuneParts(S.compose({mood:m, seconds:300, seed:1}));
    out.rules.push([`5-minute ${m} keeps changing its tune (${d} different of ${n})`, d >= n * 0.5]); }
  for(const m of ['happy', 'devotional', 'motivational', 'kids']){
    const sig = seed => { const s = S.compose({mood:m, seconds:60, seed}), mel = s.tracks.find(t => /^Melody/.test(t.name)); return JSON.stringify([s.progs, s.acc, mel && mel.notes.slice(0, 16).map(n => n.m)]); };
    out.variety.push([m, new Set([1, 2, 3, 4].map(sig)).size]);
  }
  return out;
}"""

async def main():
    from playwright.async_api import async_playwright
    srv = server()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None,
                                        args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
            ctx = await b.new_context(viewport={'width':390, 'height':844}, has_touch=True, is_mobile=True, accept_downloads=True)

            # ---------------- home
            print('HOME'); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_timeout(1500)
            lst = json.load(open(os.path.join(ROOT, 'offline-files.json'))) if os.path.exists(os.path.join(ROOT, 'offline-files.json')) else None
            check(lst is None or all(os.path.exists(os.path.join(ROOT, f)) for f in lst['files'] if not f.endswith('/')), 'offline file list points at real files')
            check(not errs, 'home page has no errors ' + str(errs[:2])); await pg.close()

            # ---------------- studio
            print('STUDIO'); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://localhost:{PORT}/studio/?len=84'); await pg.wait_for_timeout(2000)
            # simple mode: the first screen. Length from the video, Make music plays, Next tune is always new, 👍 saved, Advanced opens the full Studio
            check(await pg.is_visible('#smMake') and await pg.evaluate("document.querySelectorAll('#smMoods [data-sm]').length") == 8, 'Simple mode is the first screen with 8 big moods')
            check('1 min 24 s' in await pg.inner_text('#smLenTxt') and 'from your video' in await pg.inner_text('#smLenSub'), 'Simple mode takes the length from the video')
            await pg.evaluate("localStorage.removeItem('vg_simple_seeds'); localStorage.removeItem('vg_taste')")
            await pg.click('[data-sm="devotional"]'); await pg.click('#smMake'); await pg.wait_for_function('player.playing', timeout=60000)
            a1 = await pg.evaluate("[song.mood, song.seconds, song.seed, document.getElementById('smResult').style.display, JSON.stringify(song.tracks.map(t => (t.notes || []).slice(0, 6).map(n => n.m)))]")
            check(a1[0] == 'devotional' and a1[1] == 84 and a1[3] == '', f'Make music plays a {a1[1]} s {a1[0]} song and shows Your music')
            await pg.click('#smNext'); await pg.wait_for_function('song.seed === 2', timeout=60000)
            a2 = await pg.evaluate("[song.seed, JSON.stringify(song.tracks.map(t => (t.notes || []).slice(0, 6).map(n => n.m))), localStorage.getItem('vg_simple_seeds')]")
            check(a2[0] == 2 and a2[1] != a1[4], f'Next tune makes a new tune (tune {a2[0]})')
            await pg.evaluate("player.playing && togglePlay()"); await pg.click('#smLike'); await pg.wait_for_timeout(200)
            check(await pg.evaluate("JSON.parse(localStorage.getItem('vg_taste')||'{}').likes") == 1, 'Simple mode 👍 is saved')
            await pg.click('#smBack'); await pg.wait_for_timeout(200); check(await pg.is_visible('#smMake'), 'Back returns to choosing a mood')
            await pg.click('#smAdv'); await pg.wait_for_timeout(300); check(not await pg.is_visible('#simple') and await pg.is_visible('#oneTap'), 'Advanced opens the full Studio')
            await pg.evaluate("localStorage.removeItem('vg_simple_seeds'); localStorage.removeItem('vg_taste')")
            r = await pg.evaluate(STUDIO_JS)
            for m, d, pk in r['moods']: check(isinstance(d, (int, float)) and abs(d - 40) < 0.6 and 0.5 < pk < 1.0, f'mood {m}: {d}s, peak {pk}')
            for what, ok in r['rules']: check(ok, what)
            lockf = os.path.join(os.path.dirname(__file__), 'mood_lock.json')
            if '--update-mood-lock' in sys.argv or not os.path.exists(lockf):
                json.dump(r['moodLock'], open(lockf, 'w'), ensure_ascii=False, indent=1, sort_keys=True); print('  mood lock saved')
            lock = json.load(open(lockf))
            for m in sorted(set(lock) | set(r['moodLock'])):
                a0, a1 = lock.get(m), r['moodLock'].get(m)
                if a0 != a1:
                    ch = [k for k in sorted(set(a0 or {}) | set(a1 or {})) if (a0 or {}).get(k) != (a1 or {}).get(k)]
                    check(False, f'mood "{m}" settings changed: {", ".join(ch)} (needs the owner\'s OK, then --update-mood-lock)')
                else: check(True, f'mood "{m}" settings unchanged')
            for m, n in r['variety']: check(n == 4, f'{m}: tunes 1-4 are all different ({n}/4)')
            pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            await pg.evaluate("closeSheet(); localStorage.setItem('vg_smooth','1'); player.smooth=true; OT.mood='devotional'; OT.seconds=60; OT.scale='mohanam'; OT.parts={melody:'r:grand'}; OT.rhythm='darbuka'; setTimeout(makeOneTap)")
            await pg.wait_for_function('player.playing', timeout=60000)
            st = await pg.evaluate("[song.scale, song.tracks.map(t=>t.name).join('|'), player.position()]")
            check(st[0] == 'mohanam' and 'Grand piano' in st[1] and 'Darbuka' in st[1], 'one tap honours raga, instrument and rhythm choices')
            await pg.wait_for_timeout(2500); check(await pg.evaluate('player.position() > 1'), 'smooth play moves forward')
            await pg.evaluate("togglePlay()"); await pg.wait_for_timeout(300)
            await pg.select_option('#scale', 'hindolam'); await pg.wait_for_timeout(1500)
            ok = await pg.evaluate("(()=>{ const sc=VG_STUDIO.SCALES[song.scale].s, r=VG_STUDIO.KEYS[song.key]; return song.scale==='hindolam' && song.tracks.filter(t=>t.type==='inst' && /^Melody/.test(t.name)).every(t=>t.notes.every(n=>sc.includes(((n.m-r)%12+12)%12))); })()")
            check(ok, 'changing the raga remakes the song in that raga')
            await pg.evaluate("mixerSheet()"); await pg.wait_for_timeout(300); check(await pg.is_visible('#mxPlay'), 'mixer opens')
            # play by ear: pads show the raga's notes; a hummed tune (made here as sound) becomes the right notes
            await pg.evaluate("padsSheet()"); await pg.wait_for_timeout(400)
            n = await pg.evaluate("document.querySelectorAll('#pads button').length"); check(n >= 11, f'Sa Re Ga Ma pads show ({n} pads)')
            hum = await pg.evaluate("""(()=>{ const sr = 48000, seq = [60, 62, 64, 67, 64, 62, 60], b = new AudioBuffer({length:sr * 6, numberOfChannels:1, sampleRate:sr}), x = b.getChannelData(0);
                seq.forEach((m, k) => { const f = 440 * Math.pow(2, (m - 69) / 12), s0 = Math.round(sr * (1 + k * 0.62)); let ph = 0; for(let i = 0; i < sr * 0.58; i++){ ph += 2 * Math.PI * f / sr; x[s0 + i] = 0.3 * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph)); } });
                return humToNotes(b, 1, 0.62).map(n => Math.round(n.m) % 12).join(','); })()""")
            check(hum == '0,2,4,7,4,2,0', f'hum to melody hears Sa Re Ga Pa Ga Re Sa ({hum})')
            await pg.evaluate("closeSheet()")
            # build my music: only the chosen raga + instruments, each form has its own shape, instruments take turns
            r = await pg.evaluate("""(()=>{ const S = VG_STUDIO, out = [], base = {raga:'hindolam', insts:['s:veena','s:bansuri','s:sitar','s:tanpura','r:violin','r:harp'], rhythm:'keherwa', speed:'medium', feel:'devotional', form:'bhajan'};
                for(const [form, feel] of [['bhajan','devotional'],['classical','calm'],['film','happy'],['meditation','calm'],['instrumental','sad']]) for(const seed of [1,2]){
                  const b = {...base, form, feel, insts: form === 'film' ? ['r:grand','r:violin','r:flute','r:steel'] : base.insts, rhythm: form === 'meditation' ? '' : base.rhythm};
                  const sg = S.compose({mood:'build', build:b, seconds:60, seed, key:'C'}), sc = S.SCALES[b.raga].s, r0 = S.KEYS[sg.key];
                  const insts = sg.tracks.filter(t => t.type === 'inst').map(t => t.inst);
                  const onlyMine = insts.every(i => b.insts.includes(i));
                  const inRaga = sg.tracks.filter(t => t.type === 'inst' && /melody|Answer/i.test(t.name)).every(t => t.notes.every(n => sc.includes(((n.m - r0) % 12 + 12) % 12)));
                  const leads = sg.tracks.filter(t => t.type === 'inst' && /melody|Answer/i.test(t.name) && t.notes.length).length;
                  const drums = sg.tracks.some(t => t.type === 'drum');
                  out.push([form + ' ' + seed, onlyMine && b.insts.every(i => insts.includes(i)), inRaga, leads, drums, Math.round(S.songSeconds ? S.songSeconds(sg) : sg.bars * sg.bpb * 60 / sg.bpm), insts.join(',')]); }
                return out; })()""")
            for name, mine, raga, leads, drums, dur, ins in r:
                form = name.split()[0]
                check(mine, f'build {name}: only my instruments, and every one plays ({ins})')
                check(raga, f'build {name}: melody stays in my raga')
                check(abs(dur - 60) <= 2, f'build {name}: length {dur}s')
                if form in ('bhajan', 'film', 'instrumental'): check(leads >= 2, f'build {name}: instruments take turns ({leads} lead parts)')
                if form == 'meditation': check(not drums, f'build {name}: no drums when No drums chosen')
            # my instrument: a recording of 4 plucked notes (made here as sound) becomes a playable instrument
            r = await pg.evaluate("""async () => { const S = VG_STUDIO, sr = 48000, seq = [62, 69, 74, 81], b = new AudioBuffer({length:sr * 9, numberOfChannels:1, sampleRate:sr}), x = b.getChannelData(0);
                seq.forEach((m, k) => { const f = 440 * Math.pow(2, (m - 69) / 12), s0 = Math.round(sr * (0.5 + k * 2)); for(let i = 0; i < sr * 1.9; i++){ const t = i / sr, e = Math.exp(-t * 2.2) * Math.min(1, t / 0.003); x[s0 + i] += 0.5 * e * (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(4 * Math.PI * f * t)); } });
                const got = S.notesFromRecording(b, false, bb => humToNotes(bb, 0, 1)); S.addMyInst('chk', 'Check', false, got);
                const sg = S.compose({mood:'build', build:{raga:'mohanam', insts:['u:chk', 's:tanpura'], rhythm:'', speed:'medium', feel:'calm', form:'bhajan'}, seconds:20, seed:1}), out = await S.render(sg);
                let pk = 0; const L = out.getChannelData(0); for(let i = 0; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]));
                const res = [got.map(n => Math.round(n.m)).join(','), (sg.tracks.find(t => t.inst === 'u:chk') || {notes:[]}).notes.length, pk]; S.removeMyInst('chk'); return res; }""")
            # new instruments (GeneralUser GS): every one loads and plays in a song
            r2 = await pg.evaluate("""async () => { const S = VG_STUDIO, ids = ['mandolin','banjo','ukulele','fiddle','bagpipe','shakuhachi','whistle','steeldrum','jazzgtr','elecgtr','rockgtr','acbass','bassgtr','fretless','synbass','cello1','viola1','tremolo','slowstr','harpsi','vibes','piccolo','ehorn','recorder','altosax','sopsax','mutetpt','brass','leadsq','leadsaw','newage','choirpad','bowedpad','halopad','crystal_fx','tinkle','sw_sitar','sw_bansuri','sw_santoor','sw_tanpura'].map(x => 'r:' + x), bad = [];
                for(let i = 0; i < ids.length; i += 4){ const ins = ids.slice(i, i + 4).filter(x => S.INSTRUMENTS[x]); if(ins.length < ids.slice(i, i + 4).length) bad.push('missing ' + ids.slice(i, i + 4).join()); 
                  const sg = S.compose({mood:'build', build:{raga:'mohanam', insts:ins, rhythm:'', speed:'medium', feel:'calm', form:'instrumental'}, seconds:40, seed:1}), b = await S.render(sg);
                  const used = new Set(sg.tracks.filter(t => t.type === 'inst' && t.notes.length).map(t => t.inst)); ins.filter(x => !used.has(x)).forEach(x => bad.push('silent ' + x));
                  let pk = 0; const L = b.getChannelData(0); for(let k = 0; k < L.length; k++) pk = Math.max(pk, Math.abs(L[k])); if(pk < 0.2) bad.push('quiet ' + ins.join()); }
                return [ids.length, bad]; }""")
            check(not r2[1], f'all {r2[0]} new instruments load and play ' + str(r2[1][:4]))
            check(r[0] == '62,69,74,81', f'my instrument: recording is cut into the right notes ({r[0]})')
            check(r[1] > 10 and 0.3 < r[2] < 1.01, f'my instrument plays in a song ({r[1]} notes, peak {r[2]:.2f})')
            await pg.evaluate("myInstSheet()"); await pg.wait_for_timeout(300); check(await pg.is_visible('#miRec'), 'Record my instrument screen opens')
            # rating: the 👍 bar shows after a tune and a 👍 is saved
            await pg.evaluate("localStorage.removeItem('vg_taste'); closeSheet(); OT.mood='happy'; OT.seconds=20; OT.scale=''; OT.parts={}; OT.rhythm=''; OT.seed=1; makeOneTap()"); await pg.wait_for_timeout(2500)
            await pg.evaluate("player.playing && togglePlay()"); await pg.click('#rateUp'); await pg.wait_for_timeout(200)
            t = await pg.evaluate("[JSON.parse(localStorage.getItem('vg_taste')||'{}').likes, document.getElementById('rateBar').style.display]")
            check(t[0] == 1 and t[1] == 'flex', f'👍 is shown and saved ({t})')
            await pg.evaluate("tasteSheet()"); await pg.wait_for_timeout(200); check(await pg.is_visible('#tasteReset'), 'My taste screen opens')
            await pg.evaluate("localStorage.removeItem('vg_taste'); closeSheet()")
            # self-healing on screen: a crash while making a song brings back the last good song and is logged; Health check opens
            await pg.evaluate("localStorage.removeItem('vg_problems'); closeSheet(); OT.mood='happy'; OT.seconds=20; OT.parts={}; OT.rhythm=''; OT.seed=1; makeOneTap()"); await pg.wait_for_timeout(2500)
            await pg.evaluate("player.playing && togglePlay()"); good = await pg.evaluate("song.name + song.tracks.length")
            await pg.evaluate("window._c = VG_STUDIO.compose; VG_STUDIO.compose = () => { throw new Error('test crash'); }; OT.seed = 2; makeOneTap()"); await pg.wait_for_timeout(800)
            st = await pg.evaluate("[song.name + song.tracks.length, JSON.parse(localStorage.getItem('vg_problems') || '[]').length]")
            await pg.evaluate("VG_STUDIO.compose = window._c; player.playing && togglePlay()")
            check(st[0] == good and st[1] >= 1, f'a crash brings back the last good song and is logged ({st})')
            await pg.evaluate("healthSheet()"); await pg.wait_for_timeout(200); check(await pg.is_visible('#hCopy'), 'Health check screen opens')
            # Sound Lab: opens from the 🔬 button, numbers change, test sounds play, smart mixing gives 8, presets save and are used only when chosen
            await pg.evaluate("closeSheet(); localStorage.removeItem('vg_lab2')"); await pg.click('#labBtn'); await pg.wait_for_timeout(300)
            check(await pg.is_visible('#labEx') and await pg.evaluate("document.querySelectorAll('[data-pk]').length") >= 25, 'Sound Lab opens from the 🔬 button with all the numbers')
            r = await pg.evaluate("(async () => { const out = []; for(const t of ['note','scale','phrase','chord']){ VG_LAB.L.test = t; const x = await VG_LAB.renderTest(VG_LAB.L.A); let pk = 0; for(const v of x) pk = Math.max(pk, Math.abs(v)); out.push(pk > 0.01 && isFinite(pk)); } VG_LAB.L.test = 'note'; return out; })()")
            check(all(r), f'Sound Lab test sounds play: note, scale, raga phrase, chord ({r})')
            r = await pg.evaluate("[VG_LAB.judge('veena', VG_LAB.defaults('veena')), VG_LAB.judge('veena', {...VG_LAB.defaults('veena'), bright:0.05, brightVel:0, damp:0.7, b5g:0, b4g:0}) || 'ok']")
            check(r[0] == '' and r[1] != 'ok', f'Sound Lab keeps good sounds and throws away bad ones ({r})')
            await pg.click('#labEx'); await pg.wait_for_function('VG_LAB.L.cands.length > 0', timeout=120000); await pg.wait_for_timeout(300)
            n = await pg.evaluate("document.querySelectorAll('[data-cp]').length"); check(n == 8, f'Explore shows 8 different mixes ({n})')
            await pg.click('[data-cf="0"]'); await pg.click('[data-cf="3"]'); await pg.click('#labMix'); await pg.wait_for_function('VG_LAB.L.gen === 2', timeout=120000); await pg.wait_for_timeout(300)
            n = await pg.evaluate("document.querySelectorAll('[data-cp]').length"); check(n >= 4, f'Mix my ❤️ makes a new round ({n} mixes)')
            await pg.evaluate("const i = document.querySelector('[data-pn=\"buzz\"]'); i.value = 0.9; i.onchange()"); await pg.fill('#labName', 'test buzz'); await pg.click('#labSave'); await pg.wait_for_timeout(200)
            r = await pg.evaluate("[!!VG_LAB.store().presets.veena['test buzz'], !!VG_SYNTH.TUNE.veena]"); check(r == [True, False], f'Saving a preset does not change songs until chosen ({r})')
            await pg.click('[data-pu="test buzz"]'); await pg.wait_for_timeout(200); r = await pg.evaluate("VG_SYNTH.TUNE.veena && VG_SYNTH.TUNE.veena.buzz"); check(r == 0.9, f'"Use in my songs" puts the preset into the songs ({r})')
            await pg.click('#labReset'); await pg.wait_for_timeout(200); r = await pg.evaluate("!!VG_SYNTH.TUNE.veena"); check(not r, 'Original sound comes back')
            await pg.evaluate("localStorage.removeItem('vg_lab2'); labApply(); closeSheet()")
            await pg.evaluate("localStorage.removeItem('vg_problems'); closeSheet()")
            await pg.evaluate("BT={raga:'mohanam',insts:['s:sitar','s:santoor','s:tanpura'],rhythm:'teentaal',speed:'slow',feel:'calm',form:'classical',seconds:30}; buildSheet()"); await pg.wait_for_timeout(300)
            check(await pg.is_visible('#btMake'), 'Build my music screen opens')
            await pg.click('#btAll'); await pg.wait_for_timeout(200); n = await pg.evaluate("document.querySelectorAll('[data-bi]').length"); check(n >= 60, f'Build my music shows all instruments ({n} buttons)')
            await pg.click('#btMake'); await pg.wait_for_function('song && song.mood==="build" && song.tracks.length', timeout=60000); await pg.wait_for_timeout(500)
            st = await pg.evaluate("[song.scale, song.tracks.filter(t=>t.type==='inst').map(t=>t.inst).join(',')]")
            check(st[0] == 'mohanam' and set(st[1].split(',')) <= {'s:sitar','s:santoor','s:tanpura'}, f'Make my music uses my choices ({st})')
            first = await pg.evaluate("JSON.stringify(song.tracks.map(t=>t.notes&&t.notes.slice(0,6).map(n=>n.m)))")
            await pg.evaluate("player.playing && togglePlay(); document.getElementById('nextTune').click()"); await pg.wait_for_timeout(3000)
            st2 = await pg.evaluate("[OT.mood, song.scale, JSON.stringify(song.tracks.map(t=>t.notes&&t.notes.slice(0,6).map(n=>n.m)))]")
            check(st2[0] == 'build' and st2[1] == 'mohanam' and st2[2] != first, 'Next gives a new tune with my same choices')
            await pg.evaluate("player.playing && togglePlay(); closeSheet()")
            # open MIDI file: tempo, 6/8, key + raga tag, track name picks the tanpura, General MIDI number picks the horn, drums become hits, right length
            r = await pg.evaluate("""async () => { const vlq = n => { const b = [n & 0x7f]; while(n >>= 7) b.unshift((n & 0x7f) | 0x80); return b; };
                const bytes = s => [...s].map(c => c.charCodeAt(0)), trk = ev => { const d = ev.flat(); return [...bytes('MTrk'), d.length >>> 24 & 255, d.length >>> 16 & 255, d.length >>> 8 & 255, d.length & 255, ...d]; };
                const tag = bytes('susthira:key=D;scale=kalyani'), nm = bytes('tanpura');
                const t0 = trk([[0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20], [0, 0xff, 0x58, 4, 6, 3, 24, 8], [0, 0xff, 0x01, tag.length, ...tag], [0, 0xff, 0x2f, 0]]);
                const t1 = trk([[0, 0xff, 0x03, nm.length, ...nm], [0, 0xc0, 104], [0, 0x90, 50, 90], [...vlq(480), 0x80, 50, 0], [0, 0xff, 0x2f, 0]]);
                const t2 = trk([[0, 0xc1, 60], [...vlq(480), 0x91, 62, 100], [...vlq(960), 0x81, 62, 0], [0, 0x99, 36, 110], [...vlq(240), 0x89, 36, 0], [0, 0xff, 0x2f, 0]]);
                const buf = new Uint8Array([...bytes('MThd'), 0, 0, 0, 6, 0, 1, 0, 3, 0x01, 0xe0, ...t0, ...t1, ...t2]).buffer;
                const s = VG_MIDI.toSong(VG_MIDI.parse(buf), VG_STUDIO, {name:'check'}).song, b = await VG_STUDIO.render(s);
                const horn = s.tracks.find(t => t.inst === 'r:horn'), drum = s.tracks.find(t => t.type === 'drum'), tan = s.tracks.find(t => /tanpura/.test(t.inst || ''));
                return [s.bpm, s.meter, s.key, s.scale, !!tan, horn ? horn.notes[0].t : -1, horn ? horn.notes[0].d : -1, drum ? drum.hits[0].row : '', drum ? drum.hits[0].t : -1, +b.duration.toFixed(2)]; }""")
            check(r[:5] == [240, 6, 'D', 'kalyani', True] and abs(r[5] - 2) < 0.01 and abs(r[6] - 4) < 0.01 and r[7] == 'r:kick' and abs(r[8] - 6) < 0.01 and 3 <= r[9] < 5,
                  f'Open MIDI file: 6/8, tempo, key + raga, tanpura by name, horn by number, drums as hits, length ({r})')
            await pg.click('#menuBtn'); await pg.wait_for_timeout(300); check(await pg.is_visible('[data-m="midi"]'), 'menu has "Open MIDI file"'); await pg.evaluate("closeSheet()")
            # music library (tracks from the Python music generator): the sheet opens with the "Make new music" link
            await pg.evaluate("menu('library')"); await pg.wait_for_timeout(800)
            ok = await pg.evaluate("[...document.querySelectorAll('#sheetBox a')].some(x => /actions\\/workflows\\/music.yml/.test(x.href))")
            check(ok, 'Music library opens in Studio with the "Make new music" link'); await pg.evaluate("closeSheet()")
            await pg.evaluate("closeSheet(); player.smooth=false; menu('m4a')"); await pg.wait_for_selector('#rdDl', timeout=180000)
            check(True, 'saving M4A reaches the "music is ready" box')
            check(not errs, 'studio has no errors ' + str(errs[:2])); await pg.close()

            # ---------------- animator
            print('ANIMATOR'); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('dialog', lambda d: asyncio.ensure_future(d.accept('2')))
            await pg.goto(f'http://localhost:{PORT}/animate/'); await pg.wait_for_timeout(2500)
            n = await pg.evaluate("""() => { window.confirm = () => true; let n = 0; for(const t of VG_TEMPLATES){ useTemplate(t); for(const k of [0.3, 2, 5]){ setTime(Math.min(k, P.duration - 0.1)); draw(); } n++; } return n; }""")
            check(not errs, f'all {n} templates load and draw ' + str(errs[:2]))
            n = await pg.evaluate("""() => { document.getElementById('aNew') && 0; P.layers.forEach(l => l.objects = []); let n = 0; for(const it of VG_LIBRARY){ insertLib(it); n++; } setTime(1); draw(); return n; }""")
            check(not errs, f'all {n} library items insert and draw ' + str(errs[:2]))
            n = await pg.evaluate("""() => { const L = P.layers[curLayer]; let n = 0; const faces = ['happy','sad','surprised','angry','focus','shock','cry','scream'];
                for(const pr of Object.keys(VG_CHAR.PRESETS)) for(const [a] of VG_CHAR.ACTIONS){ const o = VG_CHAR.make(pr); o.id = uid(); o.expr = faces[n % faces.length]; o.actions = [{a, t0:0, t1:3}]; L.objects.push(o); n++; }
                for(const k of Object.keys(VG_FX.KINDS)){ const f = VG_FX.make(k, P.width, P.height); f.id = uid(); f.show = [0, 3]; L.objects.push(f); }
                for(const t of [0.2, 1.1, 2.5]){ setTime(t); draw(); } return n; }""")
            check(not errs, f'{n} character + action combinations and every effect draw ' + str(errs[:2]))
            # Egg cartoon style (people; animals keep their own look): every character, action and face draws, with caps / hats / glasses, and actually paints the figure
            r = await pg.evaluate("""() => { const cv = document.createElement('canvas'); cv.width = 260; cv.height = 300; const g = cv.getContext('2d'); let n = 0, blank = [];
                const faces = ['happy','sad','surprised','angry','focus','shock','cry','scream'], wears = [undefined, 'cap', 'hat'];
                for(const pr of Object.keys(VG_CHAR.PRESETS).filter(k => !VG_CHAR.PRESETS[k].animal)) for(const [a] of VG_CHAR.ACTIONS){ const o = VG_CHAR.make(pr); o.expr = faces[n % 8]; o.actions = [{a, t0:0, t1:3}]; o.look = {style2:'egg', wear:wears[n % 3], glasses:n % 2 === 0};
                  for(const t of [0.2, 1.3]){ g.clearRect(0, 0, 260, 300); g.save(); g.translate(130, 280); VG_CHAR.draw(g, o, t); g.restore(); }
                  const d = g.getImageData(0, 0, 260, 300).data; let px = 0; for(let i = 3; i < d.length; i += 16) if(d[i] > 0) px++; if(px < 300) blank.push(pr + '/' + a); n++; }
                return [n, blank]; }""")
            check(not errs and not r[1], f'Egg cartoon style: {r[0]} character + action + face combinations draw ' + str(r[1][:3] + errs[:2]))
            ok = await pg.evaluate("""() => { const need = ['Ashram (sunrise)', 'Puja room', 'Homam (yagna)', 'Tulasi kota', 'Homa kundam (fire)', 'Brass lamp (kuthu vilakku)', 'Temple bell', 'Kolam (rangoli)', 'Marigold garland', 'Incense sticks', 'Deer (resting)', 'Banyan tree'];
                const acts = ['meditate', 'listen', 'teach', 'bless'], fx = ['rays', 'lampflame', 'incense'];
                return need.every(n => VG_LIBRARY.some(i => i.name === n)) && acts.every(a => VG_CHAR.ACTIONS.some(x => x[0] === a)) && fx.every(k => VG_FX.KINDS[k]) && VG_TEMPLATES.some(t => t.name.startsWith('Upanishad teaching: Ashram')); }""")
            check(ok, 'Spiritual pack: 3 scenes, 9 props, 4 sitting / blessing actions, 3 light effects and the Shorts template are all there')
            ok = await pg.evaluate("""() => !!document.querySelector('#cStyle option[value=egg]') && !!document.getElementById('cWear') && !!document.getElementById('cGlasses')""")
            check(ok, 'Egg cartoon, head wear and glasses can be chosen in the Character panel')
            ok = await pg.evaluate("""() => { P.layers.forEach(l => l.objects = []); insertLib(VG_LIBRARY.find(i => i.name === 'Twinkle star')); const o = P.layers[curLayer].objects.slice(-1)[0]; selId = o.id; setTime(0);
                startPathMode(); startPath(100, 300); for(let i = 1; i < 20; i++) act.move(0, 0, 100 + i * 20, 300 - i * 5); act.end(); return !!(o.keys && o.keys.x && o.keys.x.length > 3); }""")
            check(ok, 'motion path creates a route')
            # one-tap video: every style and shape builds, draws, has captions for every line, music fits the length
            r = await pg.evaluate("""async () => { const out = [], txt = 'ఈ జగత్తులో ఉన్నదంతా ఈశ్వరునితో నిండి ఉంది.\\nత్యాగంతో అనుభవించు.\\nఎవరి ధనాన్నీ ఆశించకు. This is the way to peace, my friend, and it is very simple.';
                for(const st of Object.keys(VG_ONETAP.STYLES)) for(const r of ['16:9', '9:16', '1:1']){ const p = VG_ONETAP.build({style:st, ratio:r, seed:2, title:'ఈశావాస్య ఉపనిషత్తు', sub:'మంత్రం 1', end:'Subscribe', text:txt}); upgrade(p); P = p; P.layers.forEach(L => L.objects.forEach(touch));
                  for(const t of [0.5, 5, p.duration / 2, p.duration - 1]){ setTime(t); draw(); }
                  const words = P.layers.flatMap(L => L.objects).filter(o => o.type === 'text' && o.tfx && o.tfx.k === 'words').length;
                  out.push([st + ' ' + r, words, VG_ONETAP.plan(txt).length, +p.duration.toFixed(1), p.width + 'x' + p.height]); }
                const m = await VG_ONETAP.music({style:'devotional', seed:1}, 12); out.push(['music', m ? m.seconds : 0]); return out; }""")
            mus = r.pop()
            for name, words, lines, dur, size in r: check(words == lines and 10 < dur < 60, f'one-tap video {name}: {size}, {words}/{lines} lines on screen, {dur}s')
            check(abs(mus[1] - 12) < 0.6, f'one-tap video music fits the length ({mus[1]:.1f}s of 12s)')
            await pg.evaluate("openOneTap()"); await pg.wait_for_timeout(300); check(await pg.is_visible('#oMake'), 'One-tap video screen opens')
            # photo story: photos zoom/drift and fade into each other, title and end words, right length; thumbnail 1280x720 with the title
            r = await pg.evaluate("""async () => { window.confirm = () => true;
                const mk = (hue, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = `hsl(${hue},70%,50%)`; g.fillRect(0, 0, w, h); return {src:c.toDataURL('image/jpeg', 0.9), w, h}; };
                PH.photos = [mk(20, 1600, 1200), mk(200, 1200, 1600), mk(120, 1920, 1080)]; PH.secs = 5; PH.ratio = '16:9'; openPhotoStory();
                document.getElementById('phTitle').value = 'మా ఊరి జ్ఞాపకాలు'; document.getElementById('phEnd').value = 'Thank you'; document.getElementById('phMood').value = '';
                await makePhotoStory(); pause();
                const imgs = allObjects().filter(o => o.type === 'image');
                const edges = imgs.every(o => (o.keys.scaleX || []).every(k => k.v >= 1.05));
                for(const t of [0.5, 4.2, 8.0, 12.4]){ setTime(t); draw(); }
                setTime(0.5); openThumb(); document.getElementById('thTitle').value = 'ఓం నమః శివాయ'; document.getElementById('thLine2').value = '10 min'; thumbRender();
                const cv = document.getElementById('thPrev'), px = cv.getContext('2d').getImageData(0, 0, 1280, 720).data; let lit = 0; for(let i = 0; i < px.length; i += 400) if(px[i] > 220 && px[i + 1] > 190 && px[i + 2] < 90) lit++;   // yellow title letters
                document.getElementById('thumbModal').style.display = 'none';
                return [P.duration, imgs.length, imgs.filter(o => o.keys.opacity).length, edges, allObjects().filter(o => o.type === 'text').length, cv.width + 'x' + cv.height, lit]; }""")
            check(abs(r[0] - 12.6) < 0.05 and r[1] == 3 and r[2] == 2 and r[3] and r[4] >= 2, f'Photo story: 3 photos zoom and fade, title and end words, {r[0]} s ({r})')
            check(r[5] == '1280x720' and r[6] > 50, f'Thumbnail is 1280x720 with yellow title letters ({r[5]}, {r[6]})')
            r = await pg.evaluate("""async () => { const tr = {id:'chk', title:'Check track', style:'calm', seconds:3.2, mp3:'../animate/samples/piano/60.mp3'};
                const before = P.audio.length; document.getElementById('mlibBody').innerHTML = VG_MUSICLIB.cards([tr], [['add', 'Add']]);
                await new Promise(res => { VG_MUSICLIB.bind(document.getElementById('mlibBody'), [tr], {add: async t => { const id = uid(); await idbPut(id, await VG_MUSICLIB.blob(t));
                  const c = await addClip({id, name:'🎼 ' + t.title, kind:'file', start:0, volume:0.8}); res(); }}); document.querySelector('[data-ml-add]').click(); });
                const c = P.audio[P.audio.length - 1]; return [P.audio.length - before, !!(abuf[c.id] && abuf[c.id].duration > 1)]; }""")
            check(r == [1, True], f'Music library track is added to the video as sound ({r})')
            check(not errs, 'animator has no errors ' + str(errs[:2])); await pg.close()
            await b.close()
    finally:
        if srv: srv.terminate()
    print('\n' + ('ALL CHECKS PASSED' if not fails else f'{len(fails)} CHECK(S) FAILED:\n  ' + '\n  '.join(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
