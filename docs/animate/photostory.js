/* ==========================================================================
   VideoGen — Photo story and Thumbnail maker. No AI.
   Photo story: your photos become a video. Each photo slowly zooms and moves
   (Ken Burns) and fades into the next; a title on the first photo; music from
   the Studio for the exact length (added by the page).
   Thumbnail: a 1280×720 YouTube thumbnail from a video frame or a photo, with
   a big title (Telugu or English) in bold outlined letters.
   window.VG_PHOTO = {build, durationFor, drawThumb, THUMB_STYLES}
   ========================================================================== */
(function(){
const SIZE = {'16:9':[1280, 720], '9:16':[1080, 1920], '1:1':[1080, 1080]};
const uid = () => Math.random().toString(36).slice(2, 10);

function durationFor(n, secs){ const per = Math.max(2, +secs || 5), xf = Math.min(1.2, per * 0.3); return Math.max(3, +(n * per - (n - 1) * xf).toFixed(2)); }

// photos: [{src, w, h}] (already loaded and resized). o: {ratio, secs, title, sub, end, seed}
function build(photos, o = {}){
  if(!photos.length) throw new Error('Choose at least one photo');
  const T = window.VG_TPL, ratio = SIZE[o.ratio] ? o.ratio : '16:9';
  const per = Math.max(2, +o.secs || 5), xf = Math.min(1.2, per * 0.3), n = photos.length, dur = durationFor(n, per);
  const b = T.Builder(ratio, dur), W = b.W, H = b.H, p = b.p, tall = H > W;
  let s = (o.seed || 1) * 7919 + 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  photos.forEach((ph, i) => {
    const t0 = i * (per - xf), t1 = Math.min(dur, t0 + per);
    const k = Math.max(W / ph.w, H / ph.h);                         // fill the frame (crop the rest)
    const im = {id:uid(), type:'image', name:'Photo ' + (i + 1), x:W / 2, y:H / 2, rotation:0, scaleX:1, scaleY:1,
                w:ph.w * k, h:ph.h * k, src:ph.src, opacity:1};
    const zin = rnd() < 0.5, z0 = zin ? 1.06 : 1.2, z1 = zin ? 1.2 : 1.06;   // never below 1.06, so edges never show
    const room = 0.06 / 2 * 0.8;                                   // drift stays inside the extra 6%
    const dx = (rnd() * 2 - 1) * W * room, dy = (rnd() * 2 - 1) * H * room;   // a gentle drift
    T.key(im, 'scaleX', t0, z0, 'linear'); T.key(im, 'scaleX', t1, z1);
    T.key(im, 'scaleY', t0, z0, 'linear'); T.key(im, 'scaleY', t1, z1);
    T.key(im, 'x', t0, W / 2 - dx, 'linear'); T.key(im, 'x', t1, W / 2 + dx);
    T.key(im, 'y', t0, H / 2 - dy, 'linear'); T.key(im, 'y', t1, H / 2 + dy);
    if(i > 0){ T.key(im, 'opacity', t0, 0, 'inout'); T.key(im, 'opacity', t0 + xf, 1); }  // fade in over the photo below
    im.show = [i > 0 ? t0 : null, i < n - 1 ? t1 : null];
    p.layers[0].objects.push(im);                                   // later photos on top
  });
  const caption = (txt, sub, t0, t1, big) => {
    const wrap = window.VG_ONETAP ? window.VG_ONETAP.wrap : (x => [x]);
    let size = Math.round((tall ? 74 : 56) * (big ? 1 : 0.8)), lines = wrap(txt, size, W * 0.82);
    while(lines.length > 3 && size > 26){ size -= 4; lines = wrap(txt, size, W * 0.82); }
    const y = tall ? H * 0.74 : H * 0.78, hh = lines.length * size * 1.3 + (sub ? size * 0.9 : 0) + 44;
    const box = b.box(W / 2, y, W * 0.9, hh, '#000000', {op:0.45, r:22, layer:2});
    const tx = b.text(lines.join('\n'), W / 2, y - (sub ? size * 0.35 : 0), size, '#FFFFFF', {anim:'typewriter', at:t0 + 0.4, dur:1.4});
    const parts = [box, tx];
    if(sub){ const st = b.text(sub, W / 2, y + lines.length * size * 0.65 + size * 0.05, Math.round(size * 0.55), '#FFE08A'); T.anim(st, 'fadein', t0 + 1.4, 0.8, W, H); parts.push(st); }
    T.anim(box, 'fadein', t0 + 0.2, 0.6, W, H);
    for(const x of parts){ x.show = [t0, t1]; if(t1 < dur) T.anim(x, 'fadeout', t1 - 0.6, 0.6, W, H); }
  };
  if(o.title) caption(o.title, o.sub, 0, Math.min(dur, per + 0.5), true);
  if(o.end && dur > per) caption(o.end, '', Math.max(0, dur - per), dur, false);
  p.loop = false;
  p.name = (o.title || 'photo_story').replace(/[^\wఀ-౿]+/g, '_').toLowerCase();
  return p;
}

// ---------------------------------------------------------------- thumbnail
const THUMB_STYLES = {
  yellow:{name:'Yellow + black', fill:'#FFE400', line:'#FFFFFF', stroke:'#000000'},
  white: {name:'White + black', fill:'#FFFFFF', line:'#FFE400', stroke:'#000000'},
  red:   {name:'Red banner', fill:'#FFFFFF', line:'#FFFFFF', stroke:'#000000', banner:'#E5232B'},
  saffron:{name:'Saffron (devotional)', fill:'#FFB000', line:'#FFF3D6', stroke:'#4A1500'},
};
// ctx: a 1280×720 canvas context; drawBg(ctx, W, H) paints the background
function drawThumb(ctx, drawBg, o = {}){
  const W = ctx.canvas.width, H = ctx.canvas.height, st = THUMB_STYLES[o.style] || THUMB_STYLES.yellow;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#111'; ctx.fillRect(0, 0, W, H);
  drawBg(ctx, W, H); ctx.restore();
  const left = o.side === 'left', cx = left ? W * 0.05 : W / 2, maxW = W * (left ? 0.62 : 0.9);
  if(o.darken !== false){                                          // shade behind the words so they can be read
    const g = left ? ctx.createLinearGradient(0, 0, W * 0.75, 0) : ctx.createLinearGradient(0, H, 0, H * 0.25);
    g.addColorStop(0, 'rgba(0,0,0,0.72)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  const fontOf = (txt, size) => `900 ${size}px ${/[ఀ-౿]/.test(txt) ? '"Noto Sans Telugu"' : '"Noto Sans"'}, sans-serif`;
  const wrapIt = (txt, size, w) => { ctx.font = fontOf(txt, size); const out = []; let cur = '';
    for(const word of String(txt).split(/\s+/).filter(Boolean)){ const t = cur ? cur + ' ' + word : word; if(cur && ctx.measureText(t).width > w){ out.push(cur); cur = word; } else cur = t; }
    if(cur) out.push(cur); return out; };
  let size = 132, lines = wrapIt(o.title || '', size, maxW);
  while((lines.length > 3 || lines.some(l => ctx.measureText(l).width > maxW)) && size > 40){ size -= 6; lines = wrapIt(o.title || '', size, maxW); }
  const size2 = Math.round(size * 0.42), lh = size * 1.12, total = lines.length * lh + (o.line2 ? size2 * 1.6 : 0);
  let y = left ? (H - total) / 2 + size * 0.85 : H - total - H * 0.07 + size * 0.85;
  ctx.textAlign = left ? 'left' : 'center'; ctx.lineJoin = 'round';
  for(const l of lines){
    ctx.font = fontOf(l, size); ctx.lineWidth = Math.max(8, size * 0.13); ctx.strokeStyle = st.stroke; ctx.strokeText(l, cx, y);
    ctx.fillStyle = st.fill; ctx.fillText(l, cx, y); y += lh;
  }
  if(o.line2){
    ctx.font = fontOf(o.line2, size2); const w = ctx.measureText(o.line2).width, by = y - lh + size2 * 1.45;
    if(st.banner){ const bx = left ? cx - 14 : cx - w / 2 - 18; ctx.fillStyle = st.banner; ctx.fillRect(bx, by - size2 * 0.95, w + 36, size2 * 1.3); }
    ctx.lineWidth = Math.max(5, size2 * 0.14); ctx.strokeStyle = st.stroke; ctx.strokeText(o.line2, cx + (st.banner && left ? 4 : 0), by);
    ctx.fillStyle = st.line; ctx.fillText(o.line2, cx + (st.banner && left ? 4 : 0), by);
  }
  return ctx.canvas;
}

window.VG_PHOTO = {build, durationFor, drawThumb, THUMB_STYLES};
})();
