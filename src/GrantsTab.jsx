import React, { useState, useEffect, useMemo } from 'react';

// ============ CONFIG ============
// Yona Build Standards: settings live in Vercel → Settings → Environment Variables, not in code.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;
if (!SUPABASE_URL || !SUPABASE_ANON) console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in Vercel environment variables.");

let supabaseInstance = null;
const getSupabase = async () => {
  if (supabaseInstance) return supabaseInstance;
  if (typeof window === 'undefined') return null;
  if (!window.supabase) {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    document.head.appendChild(script);
    await new Promise(resolve => script.onload = resolve);
  }
  supabaseInstance = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
  return supabaseInstance;
};

// ============ STYLE TOKENS ============
const NAVY = '#0D1F3C';
const GOLD = '#C9A84C';
const FOREST = '#1B4D3C';
const SAGE = '#EBF6F1';
const TXT_LIGHT = '#7A8BA8';
const BORDER = '#E2EAF2';

const fmtMoney = (n) => n == null || n === '' ? '—' : '$' + (parseFloat(n)||0).toLocaleString('en-US', { maximumFractionDigits:0 });
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' }) : '—';
const DEFAULT_ORG = 'First Fruits Christian Center Church';

const APP_STATUSES = ['draft','submitted','awarded','declined'];
const appStatusStyle = (s) => {
  if (s === 'submitted') return { background:'#E7EEF7', color:'#2A4A78' };
  if (s === 'awarded') return { background: SAGE, color: FOREST };
  if (s === 'declined') return { background:'#FBEAEA', color:'#9A2B2B' };
  return { background:'#F0EDE6', color:'#7A6F58' }; // draft
};

// ============ GRANTS TAB ============
export default function GrantsTab({ user, orgName }) {
  const [view, setView] = useState('grants'); // 'grants' | 'apps'

  const [grants, setGrants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [apps, setApps] = useState([]);
  const [appsLoading, setAppsLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [focus, setFocus] = useState('all');
  const [status, setStatus] = useState('all');
  const [sortBy, setSortBy] = useState('deadline');

  const [showAdd, setShowAdd] = useState(false);
  const [f, setF] = useState({ name:'', funder:'', amount:'', deadline:'', focus_area:'', eligibility:'', link:'', status:'open' });

  const [showFind, setShowFind] = useState(false);
  const [finding, setFinding] = useState(false);
  const [findError, setFindError] = useState(null);
  const [found, setFound] = useState(null);
  const [profile, setProfile] = useState({
    orgName: orgName || 'First Fruits Christian Center', location:'Houston, TX',
    orgType:'501(c)(3) church / faith-based nonprofit', focusAreas:'', need:'',
  });

  const [draftGrant, setDraftGrant] = useState(null);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftError, setDraftError] = useState(null);
  const [draftText, setDraftText] = useState('');
  const [existingAppId, setExistingAppId] = useState(null);
  const [saveMsg, setSaveMsg] = useState('');
  const [dp, setDp] = useState({ orgName: orgName || DEFAULT_ORG, mission:'', programs:'', community:'', project:'', amount:'' });

  const loadGrants = async () => {
    setLoading(true);
    try {
      const sb = await getSupabase();
      const { data, error } = await sb.from('grants').select('*');
      if (error) setError(error.message); else { setGrants(data || []); setError(null); }
    } catch(e) { setError(e.message || 'Connection error'); }
    setLoading(false);
  };

  const loadApps = async () => {
    setAppsLoading(true);
    try {
      const sb = await getSupabase();
      const { data } = await sb.from('applications').select('*').order('created_at', { ascending:false });
      setApps(data || []);
    } catch(e) {}
    setAppsLoading(false);
  };

  useEffect(() => { loadGrants(); loadApps(); }, []);

  const grantById = useMemo(() => {
    const m = {}; grants.forEach(g => { m[g.id] = g; }); return m;
  }, [grants]);

  const focusAreas = useMemo(() => {
    const set = new Set(grants.map(g => g.focus_area).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [grants]);

  const visible = useMemo(() => {
    let rows = grants.filter(g => {
      const q = search.trim().toLowerCase();
      const ms = !q || [g.name, g.funder, g.focus_area, g.eligibility].filter(Boolean).some(v => v.toLowerCase().includes(q));
      const mf = focus === 'all' || g.focus_area === focus;
      const mst = status === 'all' || g.status === status;
      return ms && mf && mst;
    });
    rows = [...rows].sort((a,b) => {
      if (sortBy === 'deadline') { if (!a.deadline) return 1; if (!b.deadline) return -1; return new Date(a.deadline) - new Date(b.deadline); }
      if (sortBy === 'amount') return (b.amount||0) - (a.amount||0);
      return (a.name||'').localeCompare(b.name||'');
    });
    return rows;
  }, [grants, search, focus, status, sortBy]);

  const insertGrant = async (row) => {
    const payload = { status:'open', ...row };
    try {
      const sb = await getSupabase();
      const { data, error } = await sb.from('grants').insert(payload).select().single();
      if (error) { alert('Save error: ' + error.message); return null; }
      setGrants(p => [...p, data]); return data;
    } catch(e) { alert('Save failed: ' + (e.message || 'unknown')); return null; }
  };

  const handleAdd = async () => {
    if (!f.name.trim()) { alert('Grant name is required.'); return; }
    await insertGrant({ name: f.name.trim(), funder: f.funder.trim() || null, amount: f.amount ? parseFloat(f.amount) : null, deadline: f.deadline || null, focus_area: f.focus_area.trim() || null, eligibility: f.eligibility.trim() || null, link: f.link.trim() || null, status: f.status });
    setShowAdd(false);
    setF({ name:'', funder:'', amount:'', deadline:'', focus_area:'', eligibility:'', link:'', status:'open' });
  };

  const handleDelete = async (id) => {
    if (!confirm('Remove this grant from the directory?')) return;
    setGrants(p => p.filter(g => g.id !== id));
    try { const sb = await getSupabase(); await sb.from('grants').delete().eq('id', id); } catch(e) {}
  };

  const runFind = async () => {
    setFinding(true); setFindError(null); setFound(null);
    try {
      const resp = await fetch('/api/find-grants', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(profile) });
      const data = await resp.json();
      if (!resp.ok) setFindError(data.error || 'Search failed.');
      else if (!data.grants || data.grants.length === 0) setFindError('No grants came back this time. Try adding a focus area or a specific need, then search again.');
      else setFound(data.grants);
    } catch(e) { setFindError('Could not reach the grant finder. If this just deployed, give it a minute and retry.'); }
    setFinding(false);
  };

  const acceptSuggestion = async (g, idx) => {
    await insertGrant({ name: g.name, funder: g.funder || null, amount: g.amount ?? null, deadline: g.deadline || null, focus_area: g.focus_area || null, eligibility: g.eligibility || null, link: g.link || null, status:'open' });
    setFound(prev => prev.filter((_, i) => i !== idx));
  };

  // ---- Draft application ----
  const openDraft = async (g) => {
    setDraftGrant(g); setDraftText(''); setDraftError(null); setSaveMsg(''); setExistingAppId(null);
    setDp(d => ({ ...d, orgName: orgName || DEFAULT_ORG, amount: g.amount ? String(g.amount) : d.amount }));
    try {
      const sb = await getSupabase();
      const { data } = await sb.from('applications').select('*').eq('grant_id', g.id).order('created_at', { ascending:false }).limit(1);
      if (data && data[0]) { setExistingAppId(data[0].id); if (data[0].draft_text) setDraftText(data[0].draft_text); }
    } catch(e) {}
  };

  const generateDraft = async () => {
    setDraftBusy(true); setDraftError(null); setSaveMsg('');
    try {
      const resp = await fetch('/api/draft-application', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ grant: draftGrant, ...dp }) });
      const data = await resp.json();
      if (!resp.ok) setDraftError(data.error || 'Draft failed.');
      else if (!data.draft) setDraftError('The draft came back empty. Add a bit more detail and try again.');
      else setDraftText(data.draft);
    } catch(e) { setDraftError('Could not reach the writer. If this just deployed, give it a minute and retry.'); }
    setDraftBusy(false);
  };

  const saveApplication = async () => {
    if (!draftText.trim()) { alert('Nothing to save yet — generate or write a draft first.'); return; }
    setSaveMsg('Saving...');
    try {
      const sb = await getSupabase();
      if (existingAppId) {
        const { error } = await sb.from('applications').update({ draft_text: draftText, org_name: dp.orgName }).eq('id', existingAppId);
        if (error) { setSaveMsg('Save error: ' + error.message); return; }
      } else {
        const { data, error } = await sb.from('applications').insert({ grant_id: draftGrant.id, org_name: dp.orgName, draft_text: draftText, submission_status:'draft' }).select().single();
        if (error) { setSaveMsg('Save error: ' + error.message); return; }
        if (data) setExistingAppId(data.id);
      }
      setSaveMsg('Saved ✓'); loadApps();
    } catch(e) { setSaveMsg('Save failed: ' + (e.message || 'unknown')); }
  };

  const copyDraft = () => { navigator.clipboard?.writeText(draftText); setSaveMsg('Copied to clipboard ✓'); };

  // ---- Tracking ----
  const updateApp = async (id, patch) => {
    setApps(prev => prev.map(a => a.id === id ? { ...a, ...patch } : a));
    try { const sb = await getSupabase(); await sb.from('applications').update(patch).eq('id', id); } catch(e) {}
  };

  const deleteApp = async (id) => {
    if (!confirm('Delete this application? The grant stays in your directory.')) return;
    setApps(prev => prev.filter(a => a.id !== id));
    try { const sb = await getSupabase(); await sb.from('applications').delete().eq('id', id); } catch(e) {}
  };

  const setAppStatus = (a, newStatus) => {
    const patch = { submission_status: newStatus };
    if (newStatus === 'submitted' && !a.submitted_date) patch.submitted_date = new Date().toISOString().slice(0,10);
    updateApp(a.id, patch);
  };

  const openDraftFromApp = (a) => {
    const g = grantById[a.grant_id];
    if (g) openDraft(g);
    else alert('The grant for this application was removed from the directory.');
  };

  const stats = useMemo(() => {
    const s = { draft:0, submitted:0, awarded:0, declined:0, awardedTotal:0 };
    apps.forEach(a => {
      const st = a.submission_status || 'draft';
      if (s[st] != null) s[st]++;
      if (st === 'awarded') { const g = grantById[a.grant_id]; s.awardedTotal += (g && g.amount ? Number(g.amount) : 0); }
    });
    return s;
  }, [apps, grantById]);

  const reminders = useMemo(() => {
    const today = new Date(); today.setHours(0,0,0,0);
    const DAY = 86400000;
    const items = [];
    apps.forEach(a => {
      const g = grantById[a.grant_id];
      const st = a.submission_status || 'draft';
      if (g && g.deadline && st === 'draft') {
        const d = new Date(g.deadline); d.setHours(0,0,0,0);
        const days = Math.round((d - today)/DAY);
        if (days >= 0 && days <= 30) items.push({ kind:'deadline', text:`"${g.name}" is due ${fmtDate(g.deadline)} — ${days===0?'today':days+' day'+(days===1?'':'s')+' left'}, still in draft.` });
        else if (days < 0) items.push({ kind:'overdue', text:`"${g.name}" deadline passed (${fmtDate(g.deadline)}) and it's still in draft.` });
      }
      if (st === 'submitted' && a.submitted_date && !(a.decision && a.decision.trim())) {
        const d = new Date(a.submitted_date); d.setHours(0,0,0,0);
        const days = Math.round((today - d)/DAY);
        if (days >= 45) items.push({ kind:'stale', text:`"${g ? g.name : 'Application'}" submitted ${days} days ago with no decision logged — time to follow up.` });
      }
    });
    return items;
  }, [apps, grantById]);

  const statusStyle = (s) => {
    if (s === 'rolling') return { background:'#FBF0D9', color:'#8A5F13' };
    if (s === 'closed') return { background:'#EFEAE6', color:'#7A6F68' };
    return { background: SAGE, color: FOREST };
  };
  const labelStyle = { fontSize:'0.78rem', fontWeight:700, display:'block', marginBottom:4 };
  const tabBtn = (active) => ({ padding:'8px 18px', border:`1px solid ${active ? NAVY : BORDER}`, background: active ? NAVY : '#fff', color: active ? '#fff' : NAVY, borderRadius:8, cursor:'pointer', fontWeight:700, fontSize:'0.9rem' });

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1rem', flexWrap:'wrap', gap:8 }}>
        <div>
          <h2 style={{ fontSize:'1.6rem' }}>📋 Funding &amp; Grants</h2>
          <p style={{ color: TXT_LIGHT, fontSize:'0.9rem', marginTop:4 }}>Find grants, draft applications, and track every one.</p>
        </div>
        {view === 'grants' && (
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            <button className="btn btn-gold" onClick={()=>{ setShowFind(true); setFound(null); setFindError(null); }}>🔎 Find Grants</button>
            <button className="btn btn-navy" onClick={()=>setShowAdd(true)}>+ Add Grant</button>
          </div>
        )}
      </div>

      {/* VIEW TOGGLE */}
      <div style={{ display:'flex', gap:8, marginBottom:'1.5rem' }}>
        <button style={tabBtn(view==='grants')} onClick={()=>setView('grants')}>Grants{grants.length ? ` (${grants.length})` : ''}</button>
        <button style={tabBtn(view==='apps')} onClick={()=>setView('apps')}>Applications{apps.length ? ` (${apps.length})` : ''}</button>
      </div>

      {view === 'grants' && (
      <div>
        {showFind && (
          <div className="card card-p" style={{ marginBottom:'1.5rem', borderLeft:`4px solid ${GOLD}` }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1rem' }}>
              <h3>🔎 Find Grants</h3>
              <button onClick={()=>setShowFind(false)} style={{ background:'none', border:'none', fontSize:20, cursor:'pointer', color: TXT_LIGHT }}>×</button>
            </div>
            <p style={{ fontSize:'0.85rem', color: TXT_LIGHT, marginBottom:'1rem' }}>Claude searches the web for real, current grants that fit your ministry. The more specific your focus area and need, the better the matches.</p>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.75rem', marginBottom:'0.75rem' }}>
              <div><label style={labelStyle}>Organization</label><input style={{ width:'100%' }} value={profile.orgName} onChange={e=>setProfile({...profile, orgName:e.target.value})} /></div>
              <div><label style={labelStyle}>Location</label><input style={{ width:'100%' }} value={profile.location} onChange={e=>setProfile({...profile, location:e.target.value})} /></div>
              <div><label style={labelStyle}>Organization type</label><input style={{ width:'100%' }} value={profile.orgType} onChange={e=>setProfile({...profile, orgType:e.target.value})} /></div>
              <div><label style={labelStyle}>Focus area</label><input style={{ width:'100%' }} value={profile.focusAreas} onChange={e=>setProfile({...profile, focusAreas:e.target.value})} placeholder="e.g., youth mentoring, food pantry" /></div>
            </div>
            <div style={{ marginBottom:'1rem' }}><label style={labelStyle}>What you need funding for</label><input style={{ width:'100%' }} value={profile.need} onChange={e=>setProfile({...profile, need:e.target.value})} placeholder="e.g., renovate the fellowship hall" /></div>
            <button className="btn btn-navy" onClick={runFind} disabled={finding}>{finding ? 'Searching the web...' : '🔎 Search for grants'}</button>
            {finding && <p style={{ fontSize:'0.82rem', color: TXT_LIGHT, marginTop:12 }}>This can take 20-40 seconds while Claude searches. Hang tight.</p>}
            {findError && <div style={{ marginTop:12, padding:'12px 14px', background:'#FDEDED', borderRadius:8, color:'#B53232', fontSize:'0.88rem' }}>{findError}</div>}
            {found && found.length > 0 && (
              <div style={{ marginTop:'1.25rem' }}>
                <div style={{ padding:'10px 14px', background:'#FBF0D9', borderRadius:8, color:'#8A5F13', fontSize:'0.82rem', marginBottom:'1rem' }}>⚠️ AI-suggested — confirm each grant on the funder's site before applying. Details can change.</div>
                <div style={{ display:'grid', gap:'0.75rem' }}>
                  {found.map((g, idx) => (
                    <div key={idx} style={{ border:`1px solid ${BORDER}`, borderRadius:10, padding:'14px 16px' }}>
                      <div style={{ display:'flex', justifyContent:'space-between', gap:12, alignItems:'flex-start' }}>
                        <div style={{ flex:1 }}>
                          <div style={{ fontWeight:700, color: NAVY }}>{g.name}</div>
                          {g.funder && <div style={{ fontSize:'0.85rem', color: TXT_LIGHT }}>{g.funder}</div>}
                          <div style={{ display:'flex', gap:16, fontSize:'0.82rem', marginTop:6, flexWrap:'wrap' }}>
                            <span><strong>Award:</strong> {fmtMoney(g.amount)}</span>
                            <span><strong>Deadline:</strong> {fmtDate(g.deadline)}</span>
                            {g.focus_area && <span><strong>Focus:</strong> {g.focus_area}</span>}
                          </div>
                          {g.eligibility && <div style={{ fontSize:'0.8rem', color: TXT_LIGHT, marginTop:6 }}>{g.eligibility}</div>}
                          {g.link && <a href={g.link} target="_blank" rel="noreferrer" style={{ fontSize:'0.8rem', color: FOREST, display:'inline-block', marginTop:6 }}>Open funder page ↗</a>}
                        </div>
                        <button className="btn btn-gold" style={{ whiteSpace:'nowrap', fontSize:'0.82rem', padding:'8px 12px' }} onClick={()=>acceptSuggestion(g, idx)}>+ Add</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {showAdd && (
          <div className="card card-p" style={{ marginBottom:'1.5rem', borderLeft:`4px solid ${NAVY}` }}>
            <h3 style={{ marginBottom:'1rem' }}>New Grant</h3>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.75rem', marginBottom:'0.75rem' }}>
              <div><label style={labelStyle}>Grant name *</label><input style={{ width:'100%' }} value={f.name} onChange={e=>setF({...f, name:e.target.value})} placeholder="e.g., Community Building Grant" /></div>
              <div><label style={labelStyle}>Funder</label><input style={{ width:'100%' }} value={f.funder} onChange={e=>setF({...f, funder:e.target.value})} placeholder="e.g., Houston Endowment" /></div>
              <div><label style={labelStyle}>Award amount</label><input type="number" style={{ width:'100%' }} value={f.amount} onChange={e=>setF({...f, amount:e.target.value})} placeholder="25000" /></div>
              <div><label style={labelStyle}>Deadline</label><input type="date" style={{ width:'100%' }} value={f.deadline} onChange={e=>setF({...f, deadline:e.target.value})} /></div>
              <div><label style={labelStyle}>Focus area</label><input style={{ width:'100%' }} value={f.focus_area} onChange={e=>setF({...f, focus_area:e.target.value})} placeholder="e.g., Youth, Building" /></div>
              <div><label style={labelStyle}>Status</label><select style={{ width:'100%' }} value={f.status} onChange={e=>setF({...f, status:e.target.value})}><option value="open">Open</option><option value="rolling">Rolling</option><option value="closed">Closed</option></select></div>
            </div>
            <div style={{ marginBottom:'0.75rem' }}><label style={labelStyle}>Who qualifies</label><input style={{ width:'100%' }} value={f.eligibility} onChange={e=>setF({...f, eligibility:e.target.value})} placeholder="e.g., 501(c)(3) churches in Harris County" /></div>
            <div style={{ marginBottom:'1rem' }}><label style={labelStyle}>Application link</label><input style={{ width:'100%' }} value={f.link} onChange={e=>setF({...f, link:e.target.value})} placeholder="https://..." /></div>
            <div style={{ display:'flex', gap:8 }}><button className="btn btn-navy" onClick={handleAdd}>✓ Save Grant</button><button className="btn btn-outline" onClick={()=>setShowAdd(false)}>Cancel</button></div>
          </div>
        )}

        <div className="card card-p" style={{ marginBottom:'1.5rem' }}>
          <input type="text" placeholder="Search by name, funder, focus, or who qualifies..." value={search} onChange={e=>setSearch(e.target.value)} style={{ width:'100%', marginBottom:12 }} />
          <div style={{ display:'flex', gap:12, flexWrap:'wrap' }}>
            <div><label style={{ fontSize:'0.72rem', fontWeight:700, color: TXT_LIGHT, textTransform:'uppercase', display:'block', marginBottom:4 }}>Focus</label><select value={focus} onChange={e=>setFocus(e.target.value)}>{focusAreas.map(a => <option key={a} value={a}>{a === 'all' ? 'All focus areas' : a}</option>)}</select></div>
            <div><label style={{ fontSize:'0.72rem', fontWeight:700, color: TXT_LIGHT, textTransform:'uppercase', display:'block', marginBottom:4 }}>Status</label><select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All</option><option value="open">Open</option><option value="rolling">Rolling</option><option value="closed">Closed</option></select></div>
            <div><label style={{ fontSize:'0.72rem', fontWeight:700, color: TXT_LIGHT, textTransform:'uppercase', display:'block', marginBottom:4 }}>Sort</label><select value={sortBy} onChange={e=>setSortBy(e.target.value)}><option value="deadline">Deadline</option><option value="amount">Award size</option><option value="name">Name</option></select></div>
          </div>
        </div>

        {loading && <div className="card card-p" style={{ textAlign:'center', color: TXT_LIGHT }}>Loading grants...</div>}
        {error && <div className="card card-p" style={{ color:'#B53232', borderLeft:'4px solid #B53232' }}>Could not load grants: {error}.</div>}
        {!loading && !error && grants.length === 0 && (
          <div className="card card-p" style={{ textAlign:'center', padding:'3rem' }}>
            <div style={{ fontSize:'2.5rem', marginBottom:8 }}>📋</div>
            <h3 style={{ marginBottom:6 }}>No grants yet</h3>
            <p style={{ color: TXT_LIGHT, marginBottom:'1.5rem' }}>Use Find Grants to search the web, or add one by hand.</p>
            <button className="btn btn-gold" onClick={()=>setShowFind(true)}>🔎 Find Grants</button>
          </div>
        )}
        {!loading && !error && grants.length > 0 && visible.length === 0 && (
          <div className="card card-p" style={{ textAlign:'center', color: TXT_LIGHT }}>No grants match those filters.</div>
        )}

        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(280px, 1fr))', gap:'1rem' }}>
          {visible.map(g => (
            <div key={g.id} className="card card-p" style={{ borderTop:`3px solid ${GOLD}`, display:'flex', flexDirection:'column' }}>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:10, flexWrap:'wrap' }}>
                <span style={{ ...statusStyle(g.status), fontSize:'0.7rem', fontWeight:700, textTransform:'uppercase', padding:'3px 9px', borderRadius:999 }}>{g.status || 'open'}</span>
                {g.focus_area && <span style={{ fontSize:'0.72rem', color: TXT_LIGHT, border:`1px solid ${BORDER}`, padding:'3px 9px', borderRadius:999, marginLeft:'auto' }}>{g.focus_area}</span>}
              </div>
              <h3 style={{ fontSize:'1.1rem', marginBottom:4 }}>{g.name}</h3>
              {g.funder && <p style={{ color: TXT_LIGHT, fontSize:'0.85rem', marginBottom:14 }}>{g.funder}</p>}
              <div style={{ display:'flex', gap:24, padding:'12px 0', borderTop:`1px solid ${BORDER}`, borderBottom:`1px solid ${BORDER}`, marginBottom:14 }}>
                <div><div style={{ fontSize:'0.68rem', fontWeight:700, color: TXT_LIGHT, textTransform:'uppercase', marginBottom:3 }}>Award</div><div style={{ fontWeight:700, color: NAVY }}>{fmtMoney(g.amount)}</div></div>
                <div><div style={{ fontSize:'0.68rem', fontWeight:700, color: TXT_LIGHT, textTransform:'uppercase', marginBottom:3 }}>Deadline</div><div style={{ fontWeight:700, color: NAVY }}>{fmtDate(g.deadline)}</div></div>
              </div>
              {g.eligibility && (
                <p style={{ fontSize:'0.82rem', color: TXT_LIGHT, lineHeight:1.5, marginBottom:14 }}>
                  <span style={{ display:'block', fontSize:'0.68rem', fontWeight:700, color: NAVY, textTransform:'uppercase', marginBottom:3 }}>Who qualifies</span>
                  {g.eligibility}
                </p>
              )}
              <div style={{ marginTop:'auto', display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
                <button className="btn btn-navy" style={{ fontSize:'0.82rem', padding:'8px 12px' }} onClick={()=>openDraft(g)}>✍️ Draft Application</button>
                {g.link && <a href={g.link} target="_blank" rel="noreferrer" className="btn btn-outline" style={{ fontSize:'0.82rem', padding:'8px 12px', textDecoration:'none' }}>View grant</a>}
                <button onClick={()=>handleDelete(g.id)} style={{ background:'none', border:'none', cursor:'pointer', fontSize:15, color: TXT_LIGHT, marginLeft:'auto' }}>🗑</button>
              </div>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* ===== APPLICATIONS / TRACKING ===== */}
      {view === 'apps' && (
      <div>
        {reminders.length > 0 && (
          <div className="card card-p" style={{ marginBottom:'1.5rem', borderLeft:`4px solid ${GOLD}`, background:'#FFFBF0' }}>
            <div style={{ fontWeight:700, color: NAVY, marginBottom:8 }}>🔔 Needs your attention</div>
            <div style={{ display:'grid', gap:6 }}>
              {reminders.map((r, i) => (
                <div key={i} style={{ fontSize:'0.88rem', color: r.kind === 'overdue' ? '#9A2B2B' : '#7A5A13' }}>• {r.text}</div>
              ))}
            </div>
          </div>
        )}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(120px, 1fr))', gap:'0.75rem', marginBottom:'1.5rem' }}>
          {[['Draft', stats.draft, '#7A6F58'], ['Submitted', stats.submitted, '#2A4A78'], ['Awarded', stats.awarded, FOREST], ['Declined', stats.declined, '#9A2B2B']].map(([lab, n, col]) => (
            <div key={lab} className="card card-p" style={{ textAlign:'center' }}>
              <div style={{ fontSize:'1.8rem', fontWeight:800, color: col }}>{n}</div>
              <div style={{ fontSize:'0.78rem', color: TXT_LIGHT, textTransform:'uppercase', fontWeight:700, letterSpacing:'0.04em' }}>{lab}</div>
            </div>
          ))}
          <div className="card card-p" style={{ textAlign:'center', borderTop:`3px solid ${GOLD}` }}>
            <div style={{ fontSize:'1.8rem', fontWeight:800, color: NAVY }}>{fmtMoney(stats.awardedTotal)}</div>
            <div style={{ fontSize:'0.78rem', color: TXT_LIGHT, textTransform:'uppercase', fontWeight:700, letterSpacing:'0.04em' }}>Awarded $</div>
          </div>
        </div>

        {appsLoading && <div className="card card-p" style={{ textAlign:'center', color: TXT_LIGHT }}>Loading applications...</div>}

        {!appsLoading && apps.length === 0 && (
          <div className="card card-p" style={{ textAlign:'center', padding:'3rem' }}>
            <div style={{ fontSize:'2.5rem', marginBottom:8 }}>✍️</div>
            <h3 style={{ marginBottom:6 }}>No applications yet</h3>
            <p style={{ color: TXT_LIGHT, marginBottom:'1.5rem' }}>Draft an application from a grant, save it, and it shows up here to track.</p>
            <button className="btn btn-navy" onClick={()=>setView('grants')}>Go to grants</button>
          </div>
        )}

        <div style={{ display:'grid', gap:'0.85rem' }}>
          {apps.map(a => {
            const g = grantById[a.grant_id];
            return (
              <div key={a.id} className="card card-p" style={{ borderLeft:`4px solid ${appStatusStyle(a.submission_status).color}` }}>
                <div style={{ display:'flex', justifyContent:'space-between', gap:12, alignItems:'flex-start', flexWrap:'wrap' }}>
                  <div style={{ flex:'1 1 240px' }}>
                    <div style={{ fontWeight:700, color: NAVY, fontSize:'1.05rem' }}>{g ? g.name : '(grant removed)'}</div>
                    <div style={{ fontSize:'0.85rem', color: TXT_LIGHT }}>{a.org_name || DEFAULT_ORG}{g && g.funder ? ' · ' + g.funder : ''}</div>
                    <div style={{ fontSize:'0.82rem', color: TXT_LIGHT, marginTop:4 }}>Award: {fmtMoney(g && g.amount)}{g && g.deadline ? ' · Deadline ' + fmtDate(g.deadline) : ''}</div>
                  </div>
                  <span style={{ ...appStatusStyle(a.submission_status), fontSize:'0.72rem', fontWeight:700, textTransform:'uppercase', padding:'4px 11px', borderRadius:999, height:'fit-content' }}>{a.submission_status || 'draft'}</span>
                </div>

                <div style={{ display:'flex', gap:14, flexWrap:'wrap', marginTop:14, alignItems:'flex-end' }}>
                  <div>
                    <label style={{ fontSize:'0.7rem', fontWeight:700, color: TXT_LIGHT, textTransform:'uppercase', display:'block', marginBottom:4 }}>Status</label>
                    <select value={a.submission_status || 'draft'} onChange={e=>setAppStatus(a, e.target.value)}>
                      {APP_STATUSES.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase()+s.slice(1)}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize:'0.7rem', fontWeight:700, color: TXT_LIGHT, textTransform:'uppercase', display:'block', marginBottom:4 }}>Submitted</label>
                    <input type="date" value={a.submitted_date || ''} onChange={e=>updateApp(a.id, { submitted_date: e.target.value || null })} />
                  </div>
                  <div style={{ flex:'1 1 200px' }}>
                    <label style={{ fontSize:'0.7rem', fontWeight:700, color: TXT_LIGHT, textTransform:'uppercase', display:'block', marginBottom:4 }}>Decision / notes</label>
                    <input style={{ width:'100%' }} defaultValue={a.decision || ''} placeholder="e.g., awarded $10k; reapply next cycle" onBlur={e=>{ if ((e.target.value||'') !== (a.decision||'')) updateApp(a.id, { decision: e.target.value || null }); }} />
                  </div>
                </div>

                <div style={{ display:'flex', gap:8, marginTop:14, alignItems:'center', flexWrap:'wrap' }}>
                  <button className="btn btn-outline" style={{ fontSize:'0.82rem', padding:'7px 12px' }} onClick={()=>openDraftFromApp(a)} disabled={!g}>View / edit draft</button>
                  <button onClick={()=>deleteApp(a.id)} style={{ background:'none', border:'none', cursor:'pointer', fontSize:15, color: TXT_LIGHT, marginLeft:'auto' }}>🗑</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* DRAFT APPLICATION MODAL */}
      {draftGrant && (
        <div onClick={()=>setDraftGrant(null)} style={{ position:'fixed', inset:0, background:'rgba(13,31,60,0.45)', display:'flex', justifyContent:'center', alignItems:'flex-start', padding:'2rem 1rem', overflowY:'auto', zIndex:1000 }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:'#fff', borderRadius:14, maxWidth:820, width:'100%', padding:'1.75rem', boxShadow:'0 20px 60px rgba(0,0,0,0.25)' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'1rem' }}>
              <div>
                <h3 style={{ fontSize:'1.3rem', color: NAVY }}>✍️ Draft Application</h3>
                <p style={{ color: TXT_LIGHT, fontSize:'0.88rem', marginTop:2 }}>{draftGrant.name}{draftGrant.funder ? ' — ' + draftGrant.funder : ''}</p>
              </div>
              <button onClick={()=>setDraftGrant(null)} style={{ background:'none', border:'none', fontSize:24, cursor:'pointer', color: TXT_LIGHT }}>×</button>
            </div>
            <p style={{ fontSize:'0.85rem', color: TXT_LIGHT, marginBottom:'1rem' }}>Fill in what you can about your church and this project, then let Claude draft the application. Edit anything, and save it to track the application.</p>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.75rem', marginBottom:'0.75rem' }}>
              <div><label style={labelStyle}>Organization</label><input style={{ width:'100%' }} value={dp.orgName} onChange={e=>setDp({...dp, orgName:e.target.value})} /></div>
              <div><label style={labelStyle}>Amount requesting</label><input type="number" style={{ width:'100%' }} value={dp.amount} onChange={e=>setDp({...dp, amount:e.target.value})} placeholder="25000" /></div>
            </div>
            <div style={{ marginBottom:'0.75rem' }}><label style={labelStyle}>Mission</label><input style={{ width:'100%' }} value={dp.mission} onChange={e=>setDp({...dp, mission:e.target.value})} placeholder="One or two sentences on your church's mission" /></div>
            <div style={{ marginBottom:'0.75rem' }}><label style={labelStyle}>Programs / ministries</label><input style={{ width:'100%' }} value={dp.programs} onChange={e=>setDp({...dp, programs:e.target.value})} placeholder="e.g., food pantry, youth group, counseling" /></div>
            <div style={{ marginBottom:'0.75rem' }}><label style={labelStyle}>Community served</label><input style={{ width:'100%' }} value={dp.community} onChange={e=>setDp({...dp, community:e.target.value})} placeholder="Who you serve and where" /></div>
            <div style={{ marginBottom:'1rem' }}><label style={labelStyle}>This project</label><input style={{ width:'100%' }} value={dp.project} onChange={e=>setDp({...dp, project:e.target.value})} placeholder="What this grant would pay for" /></div>
            <button className="btn btn-navy" onClick={generateDraft} disabled={draftBusy}>{draftBusy ? 'Drafting...' : (draftText ? '↻ Re-draft' : '✨ Generate draft')}</button>
            {draftBusy && <p style={{ fontSize:'0.82rem', color: TXT_LIGHT, marginTop:10 }}>Claude is writing the application. This takes 20-40 seconds.</p>}
            {draftError && <div style={{ marginTop:10, padding:'12px 14px', background:'#FDEDED', borderRadius:8, color:'#B53232', fontSize:'0.88rem' }}>{draftError}</div>}
            {draftText && (
              <div style={{ marginTop:'1.25rem' }}>
                <label style={labelStyle}>Draft (edit freely)</label>
                <textarea value={draftText} onChange={e=>setDraftText(e.target.value)} style={{ width:'100%', minHeight:340, fontFamily:'inherit', fontSize:'0.9rem', lineHeight:1.55, padding:'14px', border:`1px solid ${BORDER}`, borderRadius:10, resize:'vertical' }} />
                <div style={{ display:'flex', gap:8, marginTop:12, alignItems:'center', flexWrap:'wrap' }}>
                  <button className="btn btn-gold" onClick={saveApplication}>💾 Save to applications</button>
                  <button className="btn btn-outline" onClick={copyDraft}>Copy text</button>
                  {saveMsg && <span style={{ fontSize:'0.85rem', color: FOREST, fontWeight:600 }}>{saveMsg}</span>}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
