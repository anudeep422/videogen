// Vercel serverless endpoint. Configure OPENAI_API_KEY and/or ANTHROPIC_API_KEY
// in the project's Environment Variables. Secrets are never sent to the browser.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const body = req.body || {};
  const provider = body.provider;
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const duration = Math.max(5, Math.min(600, Number(body.duration_seconds) || 60));
  if (!prompt || prompt.length > 12000) return res.status(400).json({ error: 'Provide a scene description under 12,000 characters.' });
  const system = `You are the production director for a cinematic 3D animated feature film called The Sacred Pond. Turn the user's scene request into a practical production plan for a browser-based Three.js movie engine. Return ONLY valid JSON, no markdown. Schema: { "format":"VideoGenProductionPlan", "version":1, "project":"The Sacred Pond", "title":string, "duration_seconds":number, "creative_direction":string, "scenes":[ { "id":string, "title":string, "duration_seconds":number, "description":string, "camera":{"shot":string,"movement":string,"lens":string}, "environment":{"elements":[string],"weather":string}, "lighting":{"time":string,"quality":string,"contrast":string}, "animation":[string], "audio":{"ambience":[string],"music":string}, "assets_needed":[string] } ], "director_notes":[string] }. Break the requested duration into 3-6 shots. Make durations add up to approximately the requested total. Give concrete, buildable instructions. Do not claim assets or simulations already exist. Respect continuity between shots. `;
  try {
    let text = '';
    if (provider === 'openai') {
      if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: 'OPENAI_API_KEY is not configured in Vercel project environment variables.' });
      const r = await fetch('https://api.openai.com/v1/responses', { method:'POST', headers:{'Authorization':'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'}, body:JSON.stringify({model:'gpt-4.1-mini',instructions:system,input:JSON.stringify({project:body.project||'The Sacred Pond',duration_seconds:duration,scene_request:prompt}),max_output_tokens:3500}) });
      const d = await r.json();
      if (!r.ok) return res.status(r.status).json({ error: d.error?.message || 'OpenAI request failed.' });
      text = d.output?.flatMap(x=>x.content||[]).find(x=>x.type==='output_text')?.text || '';
    } else if (provider === 'anthropic') {
      if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'ANTHROPIC_API_KEY is not configured in Vercel project environment variables.' });
      const r = await fetch('https://api.anthropic.com/v1/messages', { method:'POST', headers:{'x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01','content-type':'application/json'}, body:JSON.stringify({model:'claude-sonnet-4-20250514',max_tokens:3500,system, messages:[{role:'user',content:JSON.stringify({project:body.project||'The Sacred Pond',duration_seconds:duration,scene_request:prompt})}]}) });
      const d = await r.json();
      if (!r.ok) return res.status(r.status).json({ error: d.error?.message || 'Claude request failed.' });
      text = d.content?.find(x=>x.type==='text')?.text || '';
    } else return res.status(400).json({ error: 'Provider must be openai or anthropic.' });
    const cleaned = text.trim().replace(/^\`\`\`(?:json)?\s*/i,'').replace(/\s*\`\`\`$/,'');
    let plan;
    try { plan = JSON.parse(cleaned); } catch { return res.status(502).json({ error:'The AI provider returned an invalid production plan. Please retry.' }); }
    if (plan.format !== 'VideoGenProductionPlan' || !Array.isArray(plan.scenes)) return res.status(502).json({ error:'The AI response did not match the required production-plan schema.' });
    plan.duration_seconds = duration;
    return res.status(200).json({ plan });
  } catch (e) {
    return res.status(500).json({ error: 'AI director request failed: ' + (e?.message || 'unknown error') });
  }
}