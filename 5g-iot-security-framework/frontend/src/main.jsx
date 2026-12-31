import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ShieldCheck, LayoutDashboard, RadioTower, Smartphone, KeyRound, Activity,
  Flame, ChartNoAxesCombined, ScrollText, Settings, Plus, RefreshCw, Play,
  Lock, Unlock, Trash2, Send, Wifi, AlertTriangle, CheckCircle2, Search,
  ChevronRight, Terminal, Database, Zap, Menu, X, Eye
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import './index.css';

const API = 'http://127.0.0.1:8000/api';
const nav = [
  ['Dashboard', LayoutDashboard],
  ['Virtual Devices', Smartphone],
  ['Authentication', KeyRound],
  ['Network Monitor', RadioTower],
  ['Attack Simulator', Flame],
  ['Risk Analysis', ChartNoAxesCombined],
  ['Security Logs', ScrollText],
  ['Settings', Settings]
];
const colors = ['#31d6a2', '#f5b942', '#ff8a4c', '#ff526b'];

async function req(path, opts = {}) {
  const r = await fetch(API + path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await r.json().catch(() => ({ detail: 'Invalid server response' }));
  if (!r.ok) {
    let msg = 'Request failed';
    if (typeof data.detail === 'string') msg = data.detail;
    else if (Array.isArray(data.detail)) msg = data.detail.map(e => (e.loc ? e.loc[e.loc.length - 1] + ': ' : '') + e.msg).join('; ');
    else if (data.detail && typeof data.detail === 'object') msg = JSON.stringify(data.detail);
    throw Error(msg);
  }
  return data;
}

function App() {
  const [page, setPage] = useState('Dashboard');
  const [stats, setStats] = useState(null);
  const [devices, setDevices] = useState([]);
  const [logs, setLogs] = useState([]);
  const [risk, setRisk] = useState(null);
  const [packets, setPackets] = useState([]);
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ name: '', type: 'Smart Meter', ip: '10.5.0.20', secret: '' });
  const [auth, setAuth] = useState({ id: '', secret: '' });
  const [sensor, setSensor] = useState({ id: '', type: 'Power consumption', value: 42.5 });
  const [comm, setComm] = useState(null);
  const [selectedPacket, setSelectedPacket] = useState(null);
  const [attack, setAttack] = useState({ type: 'replay', id: '', threshold: 5 });
  const [authResult, setAuthResult] = useState(null);
  const [attackResult, setAttackResult] = useState(null);
  const [severity, setSeverity] = useState('');
  const [logFilter, setLogFilter] = useState('');

  const notify = m => {
    setToast(m);
    setTimeout(() => setToast(''), 3500);
  };

  async function refresh() {
    try {
      const [s, d, l, r, p] = await Promise.all([
        req('/dashboard'),
        req('/devices'),
        req('/logs'),
        req('/risk'),
        req('/packets').catch(() => [])
      ]);
      setStats(s);
      setDevices(d);
      setLogs(l);
      setRisk(r);
      setPackets(p);
    } catch (e) {
      notify('Backend unavailable. Start the FastAPI server.');
    }
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 6000);
    return () => clearInterval(t);
  }, []);

  // Sync default selection across dropdowns when devices load
  useEffect(() => {
    if (devices.length > 0) {
      if (!sensor.id || !devices.some(d => d.id === sensor.id)) {
        const authDev = devices.find(d => d.status === 'authenticated') || devices[0];
        setSensor(prev => ({ ...prev, id: authDev.id }));
      }
      if (!auth.id || !devices.some(d => d.id === auth.id)) {
        setAuth(prev => ({ ...prev, id: devices[0].id }));
      }
      if (!attack.id || !devices.some(d => d.id === attack.id)) {
        setAttack(prev => ({ ...prev, id: devices[0].id }));
      }
    }
  }, [devices]);

  async function action(fn, msg) {
    setBusy(true);
    try {
      await fn();
      await refresh();
      if (msg) notify(msg);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }

  const field = (label, value, onChange, placeholder, type = 'text') => (
    <label className="block text-xs text-slate-400 mb-3">
      {label}
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-2 w-full rounded-xl border border-slate-700 bg-[#0a1220] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
      />
    </label>
  );

  const select = (label, value, onChange, options) => (
    <label className="block text-xs text-slate-400 mb-3">
      {label}
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="mt-2 w-full rounded-xl border border-slate-700 bg-[#0a1220] px-3 py-2.5 text-sm text-white"
      >
        {options.map(x => <option key={x} value={x}>{x}</option>)}
      </select>
    </label>
  );

  const btn = (text, fn, icon = null, kind = 'primary') => (
    <button
      disabled={busy}
      onClick={fn}
      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
        kind === 'primary'
          ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
          : kind === 'danger'
          ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25'
          : 'border border-slate-700 bg-slate-800/60 text-slate-200 hover:bg-slate-700'
      }`}
    >
      {icon && React.createElement(icon, { size: 16 })}
      {text}
    </button>
  );

  const badge = s => (
    <span
      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
        s === 'authenticated' || s === 'LOW' || s === 'INFO' || s === 'Allow'
          ? 'bg-emerald-400/10 text-emerald-300'
          : s === 'blocked' || s === 'CRITICAL' || s === 'HIGH' || s === 'Block'
          ? 'bg-rose-400/10 text-rose-300'
          : s === 'MEDIUM' || s === 'Monitor' || s === 'Restrict'
          ? 'bg-amber-400/10 text-amber-300'
          : 'bg-slate-700/70 text-slate-300'
      }`}
    >
      {s || 'registered'}
    </span>
  );

  const panel = (title, sub, children, extra = null) => (
    <section className="rounded-2xl border border-slate-800 bg-[#0d1524] p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-white">{title}</h3>
          {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
        </div>
        {extra}
      </div>
      {children}
    </section>
  );

  const stat = (label, val, sub, Icon, color) => (
    <div className="rounded-2xl border border-slate-800 bg-[#0d1524] p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400">{label}</span>
        <span className={`rounded-xl p-2 ${color}`}><Icon size={17} /></span>
      </div>
      <div className="mt-3 text-2xl font-bold text-white">{val ?? '—'}</div>
      <div className="mt-1 text-[11px] text-slate-500">{sub}</div>
    </div>
  );

  const table = (heads, rows) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wide text-slate-500">
            {heads.map(h => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );

  const rowClass = 'border-b border-slate-800/70 last:border-0 hover:bg-slate-800/20';
  const noData = <div className="py-10 text-center text-sm text-slate-500">No data yet. Use Demo Mode or add a virtual device.</div>;
  const filtered = devices.filter(d => (d.name + d.id + d.type).toLowerCase().includes(search.toLowerCase()));
  const shownLogs = logs.filter(l => (!severity || l.severity === severity) && (!logFilter || (l.event_type || '').toLowerCase().includes(logFilter.toLowerCase())));

  return (
    <div className="min-h-screen bg-[#080d18]">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-slate-800 bg-[#0a111e] p-4 transition-transform lg:translate-x-0 ${mobile ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 px-2 py-3">
          <div className="rounded-xl bg-cyan-400/15 p-2.5 text-cyan-300"><ShieldCheck size={24} /></div>
          <div>
            <div className="font-bold tracking-tight text-white">SENTINEL<span className="text-cyan-300">.5G</span></div>
            <div className="text-[10px] uppercase tracking-[.2em] text-slate-500">IoT security suite</div>
          </div>
          <button className="ml-auto text-slate-500 lg:hidden" onClick={() => setMobile(false)}><X /></button>
        </div>
        <div className="mt-7 px-3 text-[10px] font-bold uppercase tracking-[.2em] text-slate-600">Workspace</div>
        <nav className="mt-3 space-y-1">
          {nav.map(([name, Icon]) => (
            <button
              key={name}
              onClick={() => { setPage(name); setMobile(false); }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                page === name
                  ? 'border border-cyan-400/20 bg-cyan-400/10 font-semibold text-cyan-200'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon size={17} />
              {name}
              {name === 'Attack Simulator' && <span className="ml-auto h-2 w-2 rounded-full bg-rose-400" />}
            </button>
          ))}
        </nav>
        <div className="mt-auto rounded-2xl border border-cyan-400/15 bg-cyan-400/5 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> SIMULATION ONLINE
          </div>
          <p className="mt-2 text-[11px] leading-5 text-slate-500">No physical devices or real 5G network required.</p>
          <div className="mt-3 flex items-center gap-2 text-[10px] text-slate-500"><Database size={13} /> SQLite local storage</div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-h-screen lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-800/80 bg-[#080d18]/90 px-5 py-4 backdrop-blur-xl md:px-8">
          <div className="flex items-center gap-3">
            <button className="text-slate-300 lg:hidden" onClick={() => setMobile(true)}><Menu /></button>
            <div>
              <div className="text-xs text-slate-500">Security Operations Center / <span className="text-cyan-300">{page}</span></div>
              <h1 className="mt-1 text-lg font-bold text-white md:text-xl">{page}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {btn('Demo Mode', () => action(() => req('/demo', { method: 'POST' }), 'Demo simulation populated with packets & events'), Play, 'secondary')}
            {btn('Reset', () => {
              if (confirm('Reset all simulation data?')) action(() => req('/reset', { method: 'POST' }), 'Simulation reset');
            }, RefreshCw, 'danger')}
          </div>
        </header>

        <div className="mx-auto max-w-[1500px] space-y-5 p-5 md:p-8">
          {/* Status banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-400/15 bg-gradient-to-r from-cyan-400/[.08] to-transparent px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-cyan-300/10 p-2 text-cyan-300"><RadioTower size={18} /></div>
              <div>
                <div className="text-sm font-semibold text-slate-100">Simulated 5G Network</div>
                <div className="text-xs text-slate-500">Virtual devices · AES-256-GCM Encrypted packets · Safe attack simulation</div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {stats ? 'API connected' : 'Connecting to API...'}
            </div>
          </div>

          {/* DASHBOARD */}
          {page === 'Dashboard' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {stat('Virtual devices', stats?.total_devices, 'Registered endpoints', Smartphone, 'text-cyan-300 bg-cyan-300/10')}
                {stat('Authenticated', stats?.authenticated_devices, 'Trusted devices', ShieldCheck, 'text-emerald-300 bg-emerald-300/10')}
                {stat('Active sessions', stats?.active_sessions, 'Token sessions', KeyRound, 'text-violet-300 bg-violet-300/10')}
                {stat('Suspicious devices', stats?.suspicious_devices, 'Risk score ≥ 31', AlertTriangle, 'text-amber-300 bg-amber-300/10')}
                {stat('Blocked devices', stats?.blocked_devices, 'Access denied', Lock, 'text-rose-300 bg-rose-300/10')}
                {stat('Security events', stats?.total_events, 'Recorded in SQLite', ScrollText, 'text-blue-300 bg-blue-300/10')}
              </div>
              <div className="grid gap-5 xl:grid-cols-5">
                <div className="xl:col-span-3 space-y-5">
                  {panel('Network activity', 'Live simulated traffic and encrypted packet telemetry',
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="rounded-xl bg-[#080f1c] p-4">
                        <Wifi className="text-cyan-300" size={18} />
                        <div className="mt-3 text-xl font-bold">{stats?.request_rate ?? '—'} <small className="text-xs font-normal text-slate-500">req/s</small></div>
                        <div className="text-xs text-slate-500">Request rate (simulated)</div>
                      </div>
                      <div className="rounded-xl bg-[#080f1c] p-4">
                        <Zap className="text-amber-300" size={18} />
                        <div className="mt-3 text-xl font-bold">{stats?.avg_latency_ms ?? '—'} <small className="text-xs font-normal text-slate-500">ms</small></div>
                        <div className="text-xs text-slate-500">Estimated latency</div>
                      </div>
                      <div className="rounded-xl bg-[#080f1c] p-4">
                        <Activity className="text-emerald-300" size={18} />
                        <div className="mt-3 text-xl font-bold">{stats?.packet_count ?? 0}</div>
                        <div className="text-xs text-slate-500">Encrypted packets</div>
                      </div>
                    </div>
                  )}
                  {panel('Virtual device inventory', 'Recent endpoints and current trust status',
                    table(['Device', 'Type', 'Risk', 'Status'], devices.slice(0, 5).map(d => (
                      <tr className={rowClass} key={d.id}>
                        <td className="px-3 py-3">
                          <div className="font-medium">{d.name}</div>
                          <div className="text-xs text-slate-500">{d.id}</div>
                        </td>
                        <td className="px-3 py-3 text-slate-400">{d.type}</td>
                        <td className="px-3 py-3">{badge(String(d.risk))}</td>
                        <td className="px-3 py-3">{badge(d.status)}</td>
                      </tr>
                    ))),
                    <button onClick={() => setPage('Virtual Devices')} className="text-xs text-cyan-300">View all →</button>
                  )}
                </div>
                <div className="xl:col-span-2 space-y-5">
                  {panel('Risk distribution', 'Devices grouped by calculated risk level',
                    <div className="h-56">
                      {(stats?.risk_distribution || []).some(x => x.value > 0) ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={stats.risk_distribution} dataKey="value" nameKey="name" innerRadius={57} outerRadius={82} paddingAngle={4}>
                              {stats.risk_distribution.map((x, i) => <Cell key={x.name} fill={colors[i]} />)}
                            </Pie>
                            <Tooltip contentStyle={{ background: '#0b1320', border: '1px solid #263348', borderRadius: 12 }} />
                          </PieChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="flex h-full items-center justify-center text-sm text-slate-600">No risk data yet</div>
                      )}
                    </div>,
                    <span className="text-xs text-slate-500">0–100</span>
                  )}
                  {panel('Recent security alerts', 'Latest security events',
                    logs.slice(0, 5).length ? logs.slice(0, 5).map(l => (
                      <div key={l.id} className="flex gap-3 border-b border-slate-800/70 py-3 last:border-0">
                        <div className="mt-0.5 rounded-lg bg-rose-400/10 p-2 text-rose-300"><AlertTriangle size={15} /></div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium">{l.event_type}</div>
                          <div className="mt-1 truncate text-xs text-slate-500">{l.description}</div>
                          <div className="mt-2 flex items-center justify-between">
                            {badge(l.severity)}
                            <span className="text-[10px] text-slate-600">{new Date(l.timestamp).toLocaleTimeString()}</span>
                          </div>
                        </div>
                      </div>
                    )) : noData
                  )}
                </div>
              </div>
            </>
          )}

          {/* VIRTUAL DEVICES */}
          {page === 'Virtual Devices' && (
            <>
              {panel('Virtual IoT devices', 'Register, inspect, authenticate and control simulated endpoints',
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative min-w-[220px] flex-1">
                    <Search size={15} className="absolute left-3 top-3 text-slate-500" />
                    <input
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder="Search devices..."
                      className="w-full rounded-xl border border-slate-700 bg-[#080f1c] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="flex gap-2">
                    {btn('Generate Demo Devices', () => action(() => req('/demo', { method: 'POST' }), 'Demo devices ready'), Play, 'secondary')}
                    {btn('Add Device', () => setModal(true), Plus)}
                  </div>
                </div>
              )}
              {panel('Device registry', `${filtered.length} endpoints`,
                filtered.length ? table(
                  ['Device', 'Type / IP', 'Risk score', 'Status', 'Last activity', 'Actions'],
                  filtered.map(d => (
                    <tr className={rowClass} key={d.id}>
                      <td className="px-3 py-3">
                        <div className="font-semibold">{d.name}</div>
                        <div className="text-xs text-slate-500">{d.id}</div>
                      </td>
                      <td className="px-3 py-3">
                        {d.type}
                        <div className="text-xs text-slate-500">{d.ip}</div>
                      </td>
                      <td className="px-3 py-3">{badge(`${d.risk}/100`)}</td>
                      <td className="px-3 py-3">{badge(d.status)}</td>
                      <td className="px-3 py-3 text-xs text-slate-400">{d.last_activity ? new Date(d.last_activity).toLocaleString() : '—'}</td>
                      <td className="px-3 py-3">
                        <div className="flex gap-1">
                          {btn('Auth', () => { setAuth({ id: d.id, secret: '' }); setPage('Authentication'); }, KeyRound, 'secondary')}
                          {d.status === 'blocked'
                            ? btn('Unblock', () => action(() => req(`/devices/${d.id}/unblock`, { method: 'POST' }), 'Device unblocked'), Unlock, 'secondary')
                            : btn('Block', () => action(() => req(`/devices/${d.id}/block`, { method: 'POST' }), 'Device blocked'), Lock, 'danger')}
                          {btn('', () => {
                            if (confirm('Remove device?')) action(() => req(`/devices/${d.id}`, { method: 'DELETE' }), 'Device removed');
                          }, Trash2, 'danger')}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : noData
              )}
            </>
          )}

          {/* AUTHENTICATION */}
          {page === 'Authentication' && (
            <div className="grid gap-5 lg:grid-cols-2">
              {panel('Authenticate virtual device', 'Verify device ID and secret; receive a short-lived token',
                <form onSubmit={e => {
                  e.preventDefault();
                  action(async () => {
                    const result = await req(`/devices/${auth.id}/authenticate`, {
                      method: 'POST',
                      body: JSON.stringify({ device_id: auth.id, secret: auth.secret })
                    });
                    setAuthResult(result);
                    setAuth({ ...auth, secret: '' });
                  }, 'Authentication completed');
                }}>
                  <label className="mb-3 block text-xs text-slate-400">
                    Device
                    <select
                      required
                      value={auth.id}
                      onChange={e => setAuth({ ...auth, id: e.target.value })}
                      className="mt-2 w-full rounded-xl border border-slate-700 bg-[#080f1c] p-3 text-sm text-white"
                    >
                      {devices.length === 0 && <option value="">No devices registered</option>}
                      {devices.map(d => (
                        <option key={d.id} value={d.id}>
                          {d.name} [{d.status}] · {d.id}
                        </option>
                      ))}
                    </select>
                  </label>
                  {field('Device secret', auth.secret, v => setAuth({ ...auth, secret: v }), 'Enter registration secret (demo: DemoSecret!2026)', 'password')}
                  <div className="mb-4 rounded-xl border border-slate-800 bg-[#080f1c] p-3 text-xs leading-5 text-slate-400">
                    Challenge-response flow uses SHA-256 credential verification, a secure random nonce, timestamp freshness checks, and a token whose hash is stored in SQLite.
                  </div>
                  <button
                    disabled={busy || !auth.id || !auth.secret}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 text-sm font-bold text-slate-950 disabled:opacity-40"
                  >
                    <KeyRound size={16} /> Authenticate device
                  </button>
                </form>
              )}
              {panel('Authentication result', 'Token is displayed only once',
                authResult?.session_token ? (
                  <>
                    <div className="mb-3 flex items-center gap-2 text-emerald-300"><CheckCircle2 /> Authentication successful</div>
                    <div className="rounded-xl bg-[#080f1c] p-3">
                      <div className="text-xs text-slate-500">Session token</div>
                      <code className="mt-2 block break-all text-xs text-cyan-200">{authResult.session_token}</code>
                    </div>
                    <div className="mt-3 text-xs text-slate-400">
                      Device ID: {authResult.device_id}<br />
                      Nonce: {authResult.nonce}<br />
                      Risk score: {authResult.risk_score}/100<br />
                      Expires: 1 hour
                    </div>
                  </>
                ) : (
                  <div className="py-12 text-center text-sm text-slate-500">Authenticate a device to view the result.</div>
                )
              )}
            </div>
          )}

          {/* NETWORK MONITOR */}
          {page === 'Network Monitor' && (() => {
            const selectedDev = devices.find(d => d.id === sensor.id);
            const isAuth = selectedDev?.status === 'authenticated';
            const inspected = comm || selectedPacket || (packets.length > 0 ? packets[0] : null);

            return (
              <div className="space-y-5">
                {/* 5G Network Architecture Topology */}
                {panel(
                  'Simulated 5G Network Architecture & Encryption Flow',
                  'Virtual IoT Endpoints → 5G gNodeB / UPF Transport Slice → 5G Core Security Server (AES-256-GCM)',
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="relative rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-4">
                      <div className="flex items-center justify-between">
                        <span className="rounded-xl bg-cyan-400/10 p-2 text-cyan-300"><Smartphone size={20} /></span>
                        <span className="rounded-full bg-cyan-400/10 px-2 py-0.5 text-[11px] font-bold text-cyan-300">IoT Radio Slice</span>
                      </div>
                      <div className="mt-3 font-semibold text-white">Virtual IoT Devices</div>
                      <div className="mt-1 text-xs text-slate-400">
                        {devices.length} registered endpoints ({devices.filter(d => d.status === 'authenticated').length} authenticated)
                      </div>
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className={`h-2 w-2 rounded-full ${devices.some(d => d.status === 'authenticated') ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                        {devices.some(d => d.status === 'authenticated') ? 'Active transmission slice ready' : 'No active sessions'}
                      </div>
                    </div>

                    <div className="relative rounded-2xl border border-violet-400/20 bg-violet-400/5 p-4">
                      <div className="flex items-center justify-between">
                        <span className="rounded-xl bg-violet-400/10 p-2 text-violet-300"><RadioTower size={20} /></span>
                        <span className="rounded-full bg-violet-400/10 px-2 py-0.5 text-[11px] font-bold text-violet-300">gNodeB & UPF</span>
                      </div>
                      <div className="mt-3 font-semibold text-white">5G Transport Gateway</div>
                      <div className="mt-1 text-xs text-slate-400">Simulated 5G NSA/SA radio & user-plane routing</div>
                      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                        <span>Rate: <b className="text-violet-200">{stats?.request_rate ?? '—'} req/s</b></span>
                        <span>Latency: <b className="text-violet-200">{stats?.avg_latency_ms ?? '—'} ms</b></span>
                      </div>
                    </div>

                    <div className="relative rounded-2xl border border-emerald-400/20 bg-emerald-400/5 p-4">
                      <div className="flex items-center justify-between">
                        <span className="rounded-xl bg-emerald-400/10 p-2 text-emerald-300"><Database size={20} /></span>
                        <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[11px] font-bold text-emerald-300">5G Core / AAA</span>
                      </div>
                      <div className="mt-3 font-semibold text-white">Security Server Core</div>
                      <div className="mt-1 text-xs text-slate-400">AES-256-GCM AEAD decryption & risk telemetry</div>
                      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                        <span>Sessions: <b className="text-emerald-200">{stats?.active_sessions ?? 0}</b></span>
                        <span>Packets: <b className="text-emerald-200">{stats?.packet_count ?? 0}</b></span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid gap-5 xl:grid-cols-3">
                  {/* Left 2 Cols: Inspector & History */}
                  <div className="space-y-5 xl:col-span-2">
                    {/* Packet Inspector */}
                    {panel('AES-256-GCM Packet Inspector', 'Payloads are encrypted at virtual endpoints and decrypted at the security core',
                      inspected ? (
                        <div className="space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                              <CheckCircle2 size={17} />
                              AES-256-GCM Payload Round-Trip Verified
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-400">
                              <span>Device: <b className="text-cyan-300">{inspected.device_name || inspected.device_id}</b></span>
                              {inspected.latency_ms && <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono">{inspected.latency_ms} ms</span>}
                            </div>
                          </div>

                          <div>
                            <div className="mb-1.5 flex items-center justify-between text-xs text-slate-400">
                              <span className="font-semibold text-slate-300">Encrypted 5G Packet (Ciphertext + 12-byte Nonce + GCM Tag)</span>
                              <span className="font-mono text-[11px] text-cyan-400">{inspected.bytes_transferred || inspected.bytes || 0} bytes</span>
                            </div>
                            <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-cyan-400/20 bg-[#080f1c] p-3 font-mono text-xs text-cyan-200">
                              {inspected.encrypted_packet || inspected.ciphertext}
                            </pre>
                          </div>

                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="rounded-xl border border-slate-800 bg-[#080f1c] p-3.5">
                              <div className="text-xs font-semibold text-slate-400">Original Telemetry Payload</div>
                              <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap font-mono text-xs text-slate-300">
                                {JSON.stringify(inspected.original_data || inspected.parsed_payload || {}, null, 2)}
                              </pre>
                            </div>
                            <div className="rounded-xl border border-slate-800 bg-[#080f1c] p-3.5">
                              <div className="text-xs font-semibold text-slate-400">Decrypted at Security Core</div>
                              <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap font-mono text-xs text-emerald-300">
                                {JSON.stringify(inspected.decrypted_data || inspected.parsed_payload || {}, null, 2)}
                              </pre>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="py-10 text-center text-sm text-slate-500">
                          No packet transmitted yet in this session. Select an authenticated device to transmit sample sensor data.
                        </div>
                      )
                    )}

                    {/* Packet Stream History */}
                    {panel('Packet Transmission History', `${packets.length} encrypted packets recorded in SQLite database`,
                      packets.length ? table(
                        ['Time', 'Device', 'Type', 'Size', 'Nonce', 'Action'],
                        packets.map(p => (
                          <tr className={rowClass} key={p.id}>
                            <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-400">
                              {new Date(p.timestamp).toLocaleTimeString()}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-medium text-white">{p.device_name || p.device_id}</div>
                              <div className="text-[11px] text-slate-500">{p.device_id}</div>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-300">{p.data_type || p.parsed_payload?.type || 'Telemetry'}</td>
                            <td className="px-3 py-2.5 font-mono text-xs text-cyan-300">{p.bytes} B</td>
                            <td className="px-3 py-2.5 font-mono text-xs text-slate-500">{p.nonce ? p.nonce.slice(0, 8) + '…' : '—'}</td>
                            <td className="px-3 py-2.5">
                              <button
                                onClick={() => { setSelectedPacket(p); setComm(null); }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs text-cyan-300 hover:bg-slate-700"
                              >
                                <Eye size={12} /> Inspect
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <div className="py-8 text-center text-sm text-slate-500">
                          No packets in history. Use the form to encrypt and send data, or click Demo Mode.
                        </div>
                      )
                    )}
                  </div>

                  {/* Right Col: Send Form & Metrics */}
                  <div className="space-y-5">
                    {panel('Send Sensor Packet', 'Transmit encrypted telemetry over simulated 5G',
                      <form onSubmit={e => {
                        e.preventDefault();
                        action(async () => {
                          const res = await req('/communication/send', {
                            method: 'POST',
                            body: JSON.stringify({
                              device_id: sensor.id,
                              data_type: sensor.type,
                              value: Number(sensor.value)
                            })
                          });
                          setComm(res);
                          setSelectedPacket(null);
                        }, 'Encrypted packet transmitted & verified');
                      }}>
                        <label className="mb-3 block text-xs text-slate-400">
                          Target Device
                          <select
                            value={sensor.id}
                            required
                            onChange={e => setSensor({ ...sensor, id: e.target.value })}
                            className="mt-2 w-full rounded-xl border border-slate-700 bg-[#080f1c] p-3 text-sm text-white outline-none focus:border-cyan-400"
                          >
                            {devices.length === 0 && <option value="">No devices registered</option>}
                            {devices.map(d => (
                              <option key={d.id} value={d.id}>
                                {d.name} [{d.status.toUpperCase()}] ({d.id})
                              </option>
                            ))}
                          </select>
                        </label>

                        {/* Status warning if device is not authenticated */}
                        {selectedDev && !isAuth && (
                          <div className="mb-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-300">
                            <div className="flex items-center gap-1.5 font-semibold">
                              <AlertTriangle size={14} /> Device is {selectedDev.status}
                            </div>
                            <p className="mt-1 text-[11px] text-amber-200/80">
                              5G communications require an active authenticated session.
                            </p>
                            <button
                              type="button"
                              onClick={() => { setAuth({ id: selectedDev.id, secret: '' }); setPage('Authentication'); }}
                              className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300 hover:underline"
                            >
                              Authenticate device now →
                            </button>
                          </div>
                        )}

                        {selectedDev && isAuth && (
                          <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                            <CheckCircle2 size={14} /> Device authenticated & ready for AES-256-GCM
                          </div>
                        )}

                        {select('Data type', sensor.type, v => setSensor({ ...sensor, type: v }), [
                          'Power consumption', 'Temperature', 'Heart rate', 'Traffic level', 'Pressure level', 'Battery status'
                        ])}

                        {field('Sample value', sensor.value, v => setSensor({ ...sensor, value: Number(v) }), '42.5', 'number')}

                        <button
                          disabled={busy || !sensor.id || !isAuth}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-40"
                        >
                          <Send size={15} /> Encrypt & Transmit
                        </button>
                      </form>
                    )}

                    {panel('Network Metrics', 'Simulated 5G telecommunication telemetry',
                      <div className="space-y-4">
                        {[
                          ['Active connections', stats?.active_sessions ?? 0],
                          ['Packets transmitted', stats?.packet_count ?? 0],
                          ['Data transferred', `${stats?.bytes_transferred ?? 0} bytes`],
                          ['Simulated request rate', `${stats?.request_rate ?? '—'} req/s`],
                          ['Estimated 5G latency', `${stats?.avg_latency_ms ?? '—'} ms`],
                          ['Encryption cipher', 'AES-256-GCM (256-bit)']
                        ].map(([a, b]) => (
                          <div className="flex justify-between border-b border-slate-800 pb-3 text-sm last:border-0" key={a}>
                            <span className="text-slate-400">{a}</span>
                            <b className="text-slate-200">{b}</b>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ATTACK SIMULATOR */}
          {page === 'Attack Simulator' && (
            <div className="grid gap-5 xl:grid-cols-2">
              {panel('Safe attack simulation', 'Attacks are generated only inside this local simulation',
                <form onSubmit={e => {
                  e.preventDefault();
                  action(async () => {
                    const res = await req('/attacks/simulate', {
                      method: 'POST',
                      body: JSON.stringify({
                        attack_type: attack.type,
                        target_device_id: attack.id,
                        threshold: Number(attack.threshold)
                      })
                    });
                    setAttackResult(res);
                  }, 'Attack simulation completed');
                }}>
                  {select('Attack scenario', attack.type, v => setAttack({ ...attack, type: v }), ['replay', 'brute_force', 'dos', 'fake_device'])}
                  <div className="mb-4 text-xs text-slate-500">
                    {({
                      replay: 'Resends a simulated captured request; nonce reuse should be rejected.',
                      brute_force: 'Adds failed attempts and blocks after the selected threshold.',
                      dos: 'Generates simulated excessive request volume and applies risk-based rate limiting.',
                      fake_device: 'Attempts access with an unregistered identity.'
                    })[attack.type]}
                  </div>
                  {attack.type !== 'fake_device' && (
                    <label className="mb-3 block text-xs text-slate-400">
                      Target virtual device
                      <select
                        required
                        value={attack.id}
                        onChange={e => setAttack({ ...attack, id: e.target.value })}
                        className="mt-2 w-full rounded-xl border border-slate-700 bg-[#080f1c] p-3 text-sm text-white"
                      >
                        {devices.map(d => (
                          <option key={d.id} value={d.id}>
                            {d.name} · risk {d.risk}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {attack.type !== 'fake_device' && field('Attempt intensity / threshold', attack.threshold, v => setAttack({ ...attack, threshold: v }), '5', 'number')}
                  <button className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 py-3 text-sm font-bold text-white hover:bg-rose-600 transition">
                    <Flame size={16} /> Launch simulated attack
                  </button>
                </form>
              )}
              {panel('Attack outcome', 'Detection, risk score and response',
                attackResult?.attack ? (
                  <>
                    <div className="mb-4 flex items-center gap-3">
                      <div className="rounded-xl bg-rose-400/10 p-3 text-rose-300"><AlertTriangle /></div>
                      <div>
                        <div className="font-semibold">{attackResult.attack}</div>
                        <div className="text-xs text-slate-500">Target: {attackResult.target}</div>
                      </div>
                      {badge(attackResult.action)}
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#080f1c] p-4">
                      <div className="text-xs text-slate-500">Detection result</div>
                      <p className="mt-2 text-sm leading-6">{attackResult.result}</p>
                      <div className="mt-4 flex items-end justify-between">
                        <span className="text-xs text-slate-500">Risk score</span>
                        <b className="text-3xl">{attackResult.risk_score}<small className="text-sm text-slate-500">/100</small></b>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-rose-400" style={{ width: `${attackResult.risk_score}%` }} />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="py-12 text-center text-sm text-slate-500">Launch a scenario to inspect the security engine response.</div>
                )
              )}
            </div>
          )}

          {/* RISK ANALYSIS */}
          {page === 'Risk Analysis' && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                {stat('Low risk', risk?.distribution?.[0]?.value ?? 0, 'Score 0–30', CheckCircle2, 'text-emerald-300 bg-emerald-300/10')}
                {stat('High + critical', ((risk?.distribution?.[2]?.value || 0) + (risk?.distribution?.[3]?.value || 0)), 'Score 61–100', AlertTriangle, 'text-rose-300 bg-rose-300/10')}
                {stat('Auth failures', risk?.total_failures ?? 0, 'Cumulative failures', KeyRound, 'text-amber-300 bg-amber-300/10')}
              </div>
              <div className="grid gap-5 xl:grid-cols-2">
                {panel('Risk distribution', 'Number of virtual devices by risk level',
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={risk?.distribution || []}>
                        <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                        <XAxis dataKey="name" stroke="#64748b" />
                        <YAxis stroke="#64748b" />
                        <Tooltip contentStyle={{ background: '#0b1320', border: '1px solid #263348' }} />
                        <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                          {(risk?.distribution || []).map((x, i) => <Cell key={x.name} fill={colors[i]} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                {panel('Highest-risk devices', 'Prioritized list for investigation',
                  risk?.suspicious_devices?.length ? table(
                    ['Device', 'Score', 'Status'],
                    risk.suspicious_devices.map(d => (
                      <tr className={rowClass} key={d.id}>
                        <td className="px-3 py-3">
                          {d.name}
                          <div className="text-xs text-slate-500">{d.id}</div>
                        </td>
                        <td className="px-3 py-3">{badge(`${d.risk}/100`)}</td>
                        <td className="px-3 py-3">{badge(d.status)}</td>
                      </tr>
                    ))
                  ) : noData
                )}
              </div>
              <div className="mt-5">
                {panel('Risk scoring rules', 'Transparent rule-based score; not a machine-learning model',
                  <div className="grid gap-3 md:grid-cols-4">
                    {[['0–30', 'LOW', 'Allow'], ['31–60', 'MEDIUM', 'Monitor'], ['61–80', 'HIGH', 'Restrict'], ['81–100', 'CRITICAL', 'Block']].map((x, i) => (
                      <div className="rounded-xl border border-slate-800 bg-[#080f1c] p-4" key={x[1]}>
                        <div style={{ color: colors[i] }} className="text-xl font-bold">{x[0]}</div>
                        <div className="mt-2 text-sm font-semibold">{x[1]}</div>
                        <div className="mt-1 text-xs text-slate-500">{x[2]}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* SECURITY LOGS */}
          {page === 'Security Logs' && panel('Security event stream', 'Filter audit events recorded by the backend',
            <>
              <div className="mb-4 flex flex-wrap gap-3">
                <input
                  value={logFilter}
                  onChange={e => setLogFilter(e.target.value)}
                  placeholder="Filter event type..."
                  className="rounded-xl border border-slate-700 bg-[#080f1c] px-3 py-2 text-sm outline-none text-white focus:border-cyan-400"
                />
                <select
                  value={severity}
                  onChange={e => setSeverity(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-[#080f1c] px-3 py-2 text-sm text-white"
                >
                  <option value="">All severities</option>
                  {['INFO', 'MEDIUM', 'HIGH', 'CRITICAL'].map(x => <option key={x} value={x}>{x}</option>)}
                </select>
                <button onClick={refresh} className="rounded-xl border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800">
                  <RefreshCw size={15} />
                </button>
              </div>
              {shownLogs.length ? table(
                ['Time', 'Device', 'Event', 'Severity', 'Risk', 'Action'],
                shownLogs.map(l => (
                  <tr className={rowClass} key={l.id}>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-400">{new Date(l.timestamp).toLocaleString()}</td>
                    <td className="px-3 py-3 text-xs text-cyan-300">{l.device_id}</td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-white">{l.event_type}</div>
                      <div className="max-w-sm text-xs text-slate-500">{l.description}</div>
                    </td>
                    <td className="px-3 py-3">{badge(l.severity)}</td>
                    <td className="px-3 py-3 text-xs">{l.risk}/100</td>
                    <td className="px-3 py-3 text-xs text-slate-300">{l.action}</td>
                  </tr>
                ))
              ) : noData}
            </>
          )}

          {/* SETTINGS */}
          {page === 'Settings' && (
            <div className="grid gap-5 lg:grid-cols-2">
              {panel('Runtime configuration', 'Local-only demonstration environment',
                <div className="space-y-4 text-sm">
                  {[
                    ['Frontend', 'React + Vite + Tailwind CSS'],
                    ['Backend', 'Python FastAPI'],
                    ['Database', 'SQLite'],
                    ['Encryption', 'AES-256-GCM'],
                    ['Credential digest', 'SHA-256'],
                    ['Network', 'Simulated 5G only'],
                    ['Hardware', 'Not required'],
                    ['External APIs', 'None']
                  ].map(([a, b]) => (
                    <div className="flex justify-between gap-4 border-b border-slate-800 pb-3" key={a}>
                      <span className="text-slate-400">{a}</span>
                      <b className="text-right text-slate-200">{b}</b>
                    </div>
                  ))}
                </div>
              )}
              {panel('Safety & reset', 'Reset clears all local simulation records',
                <>
                  <div className="mb-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm leading-6 text-amber-100">
                    All attack events are synthetic application events. This project does not send real network attacks, interact with real IoT devices, or implement a 5G protocol stack.
                  </div>
                  {btn('Reset Simulation', () => {
                    if (confirm('Delete all local simulation data?')) action(() => req('/reset', { method: 'POST' }), 'Simulation reset');
                  }, RefreshCw, 'danger')}
                </>
              )}
            </div>
          )}

          {/* REGISTER DEVICE MODAL */}
          {modal && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0d1524] p-6 shadow-2xl">
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="text-lg font-bold text-white">Register virtual device</h3>
                  <button onClick={() => setModal(false)} className="text-slate-400 hover:text-white"><X /></button>
                </div>
                <form onSubmit={e => {
                  e.preventDefault();
                  action(async () => {
                    await req('/devices', { method: 'POST', body: JSON.stringify(form) });
                    setModal(false);
                    setForm({ name: '', type: 'Smart Meter', ip: '10.5.0.20', secret: '' });
                  }, 'Virtual device registered');
                }}>
                  {field('Device name', form.name, v => setForm({ ...form, name: v }), 'e.g. Lab Smart Meter')}
                  {select('Device type', form.type, v => setForm({ ...form, type: v }), [
                    'Smart Meter', 'Health Sensor', 'Traffic Sensor', 'Smart Camera', 'Vehicle Sensor'
                  ])}
                  {field('Simulated IP address', form.ip, v => setForm({ ...form, ip: v }), '10.5.0.20')}
                  {field('Device secret (8+ characters)', form.secret, v => setForm({ ...form, secret: v }), 'Use a demo-only secret', 'password')}
                  <p className="mb-4 text-xs text-slate-500">The backend stores a SHA-256 digest only. The secret cannot be recovered later.</p>
                  <div className="flex justify-end gap-2">
                    {btn('Cancel', () => setModal(false), null, 'secondary')}
                    <button disabled={busy} className="rounded-xl bg-cyan-400 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-cyan-300">
                      Register device
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>

        <footer className="border-t border-slate-800 px-5 py-4 text-center text-[11px] text-slate-600">
          5G IoT Authentication & Security Framework · Academic software simulation · No physical hardware
        </footer>
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-slate-700 bg-[#101b2c] px-4 py-3 text-sm text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
