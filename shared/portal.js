// Pind admin portal (2026-12-01): one Supabase client and one top bar for every admin
// page (Overview, Funnel analytics, Sign-ups, Place review, Google costs, Bug reports). Same website, so signing in on one page signs you
// in on all of them (the browser keeps one session); the 6-digit code covers all pages for 12 h.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const PAGES = [
  { id: 'overview', href: '/admin/', label: 'Overview' },
  { id: 'funnel', href: '/funnel/', label: 'Funnel analytics' },
  { id: 'signups', href: '/signups/', label: 'Sign-ups' },
  { id: 'reports', href: '/reports/', label: 'Reports' },
  { id: 'review', href: '/review/', label: 'Place review' },
  { id: 'spend', href: '/spend/', label: 'Google costs' },
  { id: 'bugs', href: '/bugs/', label: 'Bug reports' },
];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let client;
export function portalClient() {
  if (!client) {
    const cfg = window.EXPLORATABLE || {};
    client = createClient(cfg.supabaseUrl, cfg.publishableKey);
  }
  return client;
}

/** Draws the top bar into <header id="portal-nav">. `badges` = { review: 3 } adds red counts. */
export function mountNav(active, email, badges = {}) {
  const host = document.getElementById('portal-nav');
  if (!host) return;
  host.className = 'portal-bar';
  host.innerHTML = `<div class="portal-in">
    <a class="portal-brand" href="/admin/"><span class="logo"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg></span>Pind <small>Admin</small></a>
    <nav class="portal-nav">${PAGES.map((p) => `<a href="${p.href}"${p.id === active ? ' aria-current="page"' : ''}>${esc(p.label)}${badges[p.id] ? `<span class="n">${badges[p.id]}</span>` : ''}</a>`).join('')}</nav>
    ${email ? `<div class="portal-user"><button type="button" id="portal-out" title="Signed in as ${esc(email)}">Sign out</button></div>` : ''}
  </div>`;
  const out = document.getElementById('portal-out');
  if (out) out.onclick = async () => { await portalClient().auth.signOut(); location.href = '/admin/'; };
}
