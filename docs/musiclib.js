/* ==========================================================================
   VideoGen — Music library: tracks made by the music generator (music/susthira,
   rule-based, real instrument recordings, no AI) on GitHub with "Create music".
   They are saved in docs/library and listed here for Studio and the Animator.
   window.VG_MUSICLIB = {FORM, list, cards, bind, blob, midi, fmt}
   ========================================================================== */
(function(){
const BASE = '../library/';
const FORM = 'https://github.com/anudeep422/videogen/actions/workflows/music.yml';
const LABEL = {relaxing:'Relaxing piano', meditation:'Meditation', shiva:'Shiva devotional', village:'Village folk', song:'Song',
  kids:'Kids', adventure:'Adventure', fantasy:'Epic fantasy', fusion:'Indian × Western'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const fmt = sec => { sec = Math.round(sec || 0); const m = Math.floor(sec / 60), s = sec % 60; return `${m}:${String(s).padStart(2, '0')}`; };

async function list(){
  const r = await fetch(BASE + 'index.json', {cache:'no-store'});
  if(!r.ok) throw new Error('The music library could not be loaded (' + r.status + ')');
  return (await r.json()).tracks || [];
}
// one card per track; `acts` = [[key, label], …] buttons shown on every card
function cards(tracks, acts){
  const make = `<a href="${FORM}" target="_blank" rel="noopener" style="display:block;text-align:center;padding:10px;border-radius:8px;background:#2e7d4f;color:#fff;text-decoration:none;font-weight:700;margin-bottom:8px">➕ Make new music (opens GitHub)</a>
    <p class="hint" style="margin:0 0 8px">Choose style, length, raga… and tap Run workflow. New music appears here in about 3 minutes.</p>`;
  if(!tracks.length) return make + '<p class="hint">No music yet. Make your first track above.</p>';
  return make + tracks.map((t, i) => `<div style="display:flex;gap:8px;align-items:center;border:1px solid #333;border-radius:10px;padding:6px;margin:6px 0">
      ${t.cover ? `<img src="${BASE + esc(t.cover)}" style="width:72px;height:40px;object-fit:cover;border-radius:6px" loading="lazy">` : ''}
      <div style="flex:1;min-width:0"><b style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.title)}</b>
        <span class="hint">${esc(LABEL[t.style] || t.style)} · ${fmt(t.seconds)}${t.options && t.options.tuning ? ' · ' + esc(t.options.tuning) + ' Hz' : ''}${t.options && t.options.nature ? ' · ' + esc(t.options.nature) : ''}</span></div>
      <div style="display:flex;flex-direction:column;gap:4px"><button data-ml-play="${i}">▶</button>
        ${acts.filter(([k]) => k !== 'notes' || t.mid).map(([k, label]) => `<button data-ml-${k}="${i}">${label}</button>`).join('')}</div></div>`).join('');
}
// wire the buttons inside `box`; handlers[k](track) for every action key
function bind(box, tracks, handlers){
  let audio = null;
  box.querySelectorAll('[data-ml-play]').forEach(b => b.onclick = () => {
    const t = tracks[+b.dataset.mlPlay];
    if(audio && !audio.paused && audio._id === t.id){ audio.pause(); b.textContent = '▶'; return; }
    if(audio) audio.pause(); box.querySelectorAll('[data-ml-play]').forEach(x => x.textContent = '▶');
    audio = new Audio(BASE + t.mp3); audio._id = t.id; audio.play().catch(() => {}); b.textContent = '⏸';
    audio.onended = () => b.textContent = '▶'; });
  for(const [k, fn] of Object.entries(handlers)) box.querySelectorAll(`[data-ml-${k}]`).forEach(b => b.onclick = async () => {
    if(audio) audio.pause(); b.disabled = true; const old = b.textContent; b.textContent = '…';
    try{ await fn(tracks[+b.dataset['ml' + k[0].toUpperCase() + k.slice(1)]]); } finally { b.disabled = false; b.textContent = old; } });
  return () => audio && audio.pause();
}
async function blob(t){ const r = await fetch(BASE + t.mp3); if(!r.ok) throw new Error('Could not download the music'); return await r.blob(); }
async function midi(t){ const r = await fetch(BASE + t.mid); if(!r.ok) throw new Error('Could not download the notes'); return await r.arrayBuffer(); }

window.VG_MUSICLIB = {FORM, LABEL, list, cards, bind, blob, midi, fmt};
})();
