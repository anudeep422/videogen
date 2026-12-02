#!/usr/bin/env python3
"""Make app instruments from CC0 recordings on Freesound (freesound.org).

Each recipe names one Freesound sound (a scale played note by note), checked by hand:
the uploader must say they played it themselves and it must be CC0 (no copyright).
The recording is cut into single notes, each note's pitch is measured and tuned
exactly to the nearest semitone, loudness is evened out, and the notes are saved
like the other instruments (samples/<name>/<midi>_1.mp3) and added to manifest.json.

Usage (needs a Freesound API key only to download; the sound file can also be saved by hand):
  python3 music/extract_freesound.py quena /path/to/569392.ogg docs/studio/samples
"""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extract_vsco import load, save_mp3

SR = 44100
# name: label, group, Freesound id, uploader, note about the source, lowest note to allow (pitch-shifted down), max wobble (cents)
RECIPES = {
    'quena': dict(label='Quena (real bamboo flute)', group='Indian & world (recorded)', fs_id=569392, user='MarleneAyni',
                  about='"Scale of G played slowly, 2 octaves, each note detached, on a reed quena... Might be useful to sample notes. Recorded with zoom H4N, unprocessed" (CC0)',
                  low=64, max_wobble=40),
}


def yin(fr, lo=120, hi=2500):
    W = len(fr) // 2
    d = np.array([np.sum((fr[:W] - fr[t:t + W]) ** 2) for t in range(1, int(SR / lo))])
    c = d / (np.cumsum(d) / np.arange(1, len(d) + 1) + 1e-12)
    tmin = int(SR / hi); i = tmin + int(np.argmin(c[tmin:]))
    for k in range(tmin, len(c)):
        if c[k] < 0.15:
            i = k
            while i + 1 < len(c) and c[i + 1] < c[i]: i += 1   # walk down to the bottom of the dip
            break
    lag = i + 1.0
    if 0 < i < len(c) - 1:   # parabola through the dip: pitch to a fraction of a sample (a few cents)
        y0, y1, y2 = c[i - 1], c[i], c[i + 1]; den = y0 - 2 * y1 + y2
        if den > 0: lag += 0.5 * (y0 - y2) / den
    return SR / lag, c[i]


def notes_in(x):
    """Cut a recording of separate notes into (start, end) samples, using loudness."""
    H = 512
    e = np.array([np.sqrt(np.mean(x[i:i + 2 * H] ** 2)) for i in range(0, len(x) - 2 * H, H)])
    on = e > e.max() * 0.08; out = []; i = 0
    while i < len(on):
        if on[i]:
            j = i
            while j < len(on) and (on[j] or on[j:j + 6].any()): j += 1
            if (j - i) * H / SR > 0.5: out.append((i * H, j * H))   # long notes only (short blips are mistakes or breaths)
            i = j
        else: i += 1
    return out


def pitch_of(x):
    fs = [f for f, c in (yin(x[k:k + 4096]) for k in range(int(0.15 * SR), len(x) - 4096 - int(0.1 * SR), 2048)) if c < 0.3]
    if len(fs) < 3: return None, 9999
    f = float(np.median(fs)); wob = 1200 * float(np.std(np.log2(np.array(fs) / f)))
    return 69 + 12 * np.log2(f / 440), wob


def tune(x, cents):
    """Play the note `cents` higher (resample)."""
    r = 2 ** (cents / 1200); n = int(len(x) / r)
    return np.interp(np.arange(n) * r, np.arange(len(x)), x).astype(np.float32)


def make(name, path, out_dir):
    R = RECIPES[name]; x = load(path); got = {}
    for a, b in notes_in(x):
        seg = x[max(0, a - int(0.004 * SR)): min(len(x), b + int(0.15 * SR))]
        m, wob = pitch_of(seg)
        if m is None or wob > R['max_wobble']:
            print(f'  skip {a / SR:6.2f}s: pitch not steady ({wob:.0f} cents)'); continue
        tgt = int(round(m)); y = tune(seg, (tgt - m) * 100)
        fo = min(len(y) // 3, int(0.3 * SR)); y[-fo:] *= np.linspace(1, 0, fo); fi = int(0.003 * SR); y[:fi] *= np.linspace(0, 1, fi)
        y = y / (np.max(np.abs(y)) or 1) * 0.9
        m2, _ = pitch_of(y)
        if len(y) < 1.2 * SR: print(f'  skip {a / SR:6.2f}s: too short for held notes ({len(y) / SR:.1f}s)'); continue
        if tgt in got: print(f'  skip {a / SR:6.2f}s: note {tgt} already taken'); continue
        got[tgt] = y; print(f'  note {tgt} (was {m:.2f}, now {m2:.2f}), {len(y) / SR:.1f}s, wobble {wob:.0f} cents')
    for m, y in got.items(): save_mp3(y, SR, os.path.join(out_dir, name, f'{m}_1.mp3'))
    mf = os.path.join(out_dir, 'manifest.json'); man = json.load(open(mf))
    notes = sorted(got)
    man['instruments'][name] = {'label': R['label'], 'group': R['group'], 'sustain': True, 'layers': {'1': notes},
                                'range': [R['low'], notes[-1] + 2], 'src': f"Freesound #{R['fs_id']} by {R['user']} (CC0)"}
    json.dump(man, open(mf, 'w'), indent=1)
    print(f'{name}: {len(notes)} notes {notes[0]}-{notes[-1]}')


if __name__ == '__main__':
    make(sys.argv[1], sys.argv[2], sys.argv[3])
