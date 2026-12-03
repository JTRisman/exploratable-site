// Share pages for people without the app (friends-growth Part 3 step 5).
//   /p/<code> plan · /l/<code> list · /s/<code> one place · /i/<code> invite
// On GitHub Pages these paths don't exist as files, so 404.html runs this script. For testing
// on the Mac: share.html?p=CODE (or l= / s= / i=).
// Data comes from public database functions (web_plan, web_list, web_place_share, web_invite)
// that return only what each link is meant to show.
const cfg = window.EXPLORATABLE || {};
const app = document.getElementById('app');

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function rpc(name, code) {
  const r = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: cfg.publishableKey,
      Authorization: `Bearer ${cfg.publishableKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_code: code }),
  });
  if (!r.ok) throw new Error('Could not load this page.');
  return r.json();
}

function route() {
  const q = new URLSearchParams(location.search);
  for (const k of ['p', 'l', 's', 'i']) if (q.get(k)) return { kind: k, code: q.get(k) };
  const m = location.pathname.match(/^\/(p|l|s|i)\/([A-Za-z0-9]{4,12})\/?$/);
  return m ? { kind: m[1], code: m[2] } : null;
}

const area = (p) => [p?.street, p?.locality].filter(Boolean).join(', ');
const nice = (s) => (s ? s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '');
const placeLine = (p) => [nice(p?.category), area(p)].filter(Boolean).join(' · ');
const mapsUrl = (p) =>
  p?.lat != null
    ? `https://maps.apple.com/?q=${encodeURIComponent(p.name)}&ll=${p.lat},${p.lng}`
    : `https://maps.apple.com/?q=${encodeURIComponent([p?.name, area(p)].filter(Boolean).join(' '))}`;
const stars = (n) =>
  n ? `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>` : '';
const tile = (p) => `<span class="tile">${p?.type === 'bar' ? '🍸' : '🍽️'}</span>`;
const nameOf = (person) => `${person?.first_name ?? 'A friend'}${person?.initial ? ` ${person.initial}.` : ''}`;

function whenText(d) {
  if (d.when_mode === 'datetime' && d.starts_at) {
    const t = new Date(d.starts_at);
    return `${t.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · ${t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  }
  if (d.when_mode === 'date' && d.on_date) {
    const [y, m, day] = d.on_date.split('-').map(Number);
    return new Date(y, m - 1, day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }
  return 'Date to be decided';
}

function calendarLinks(d, place) {
  let start, end, allDay;
  if (d.when_mode === 'datetime' && d.starts_at) {
    start = new Date(d.starts_at);
    end = new Date(start.getTime() + 2 * 3600e3);
  } else if (d.when_mode === 'date' && d.on_date) {
    allDay = true;
    const [y, m, day] = d.on_date.split('-').map(Number);
    start = new Date(y, m - 1, day);
    end = new Date(y, m - 1, day + 1);
  } else return '';
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = (t) =>
    allDay
      ? `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}`
      : t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const title = `${d.name} · ${place?.name ?? ''}`;
  const loc = [place?.name, area(place)].filter(Boolean).join(', ');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Exploratable//EN', 'BEGIN:VEVENT',
    `UID:${d.code}@exploratable.com`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    allDay ? `DTSTART;VALUE=DATE:${stamp(start)}` : `DTSTART:${stamp(start)}`,
    allDay ? `DTEND;VALUE=DATE:${stamp(end)}` : `DTEND:${stamp(end)}`,
    `SUMMARY:${title.replace(/[,;]/g, ' ')}`, `LOCATION:${loc.replace(/[,;]/g, ' ')}`,
    `URL:${location.href}`, 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const icsUrl = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
  const g = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${stamp(start)}/${stamp(end)}`, location: loc, details: location.href });
  return `<a class="ghost" href="${icsUrl}" download="plan.ics">Add to calendar</a><a class="ghost" href="https://calendar.google.com/calendar/render?${g}" target="_blank" rel="noopener">Google Calendar</a>`;
}

function codeBox(code, line) {
  if (!code) return '';
  return `<div class="code"><span>${esc(line)}<b>${esc(code)}</b></span><button type="button" data-copy="${esc(code)}">Copy</button></div>`;
}

function getApp(d) {
  return esc(d.download_url || 'https://exploratable.com');
}

const footer = `<p class="small">For iPhone · US restaurants and bars</p>`;

function notFound(msg) {
  document.title = 'Exploratable';
  app.innerHTML = `<div class="share"><h1>${esc(msg || 'This link doesn’t work anymore')}</h1>
    <p class="lede">It may have ended or been turned off. Ask the person who sent it for a new one.</p>
    <p><a class="button" href="/">About Exploratable</a></p></div>`;
}

function renderPlan(d) {
  if (!d.found) return notFound();
  if (d.canceled) return notFound(`${d.name} was canceled`);
  if (d.ended) return notFound(`${d.name} has ended`);
  // Before the group picks, a forwarded link shows no names, places or date (Tucker 2026-12-02).
  if (d.blurred) {
    const host = d.host?.first_name ?? 'A friend';
    document.title = `${d.name} · Exploratable`;
    const blurRows = Array.from({ length: Math.min(d.place_count || 2, 4) }, () =>
      `<div class="card blurred"><div class="row"><div class="tile"></div><div style="flex:1"><div class="pname">Place name hidden</div><div class="sub">Category · Neighborhood</div></div></div></div>`).join('');
    app.innerHTML = `<div class="share"><p class="who">${esc(host)} invited you to</p><h1>${esc(d.name)}</h1>
      <p class="who">${d.place_count > 1 ? `${d.place_count} places to vote on` : 'One place'} · ${d.people_count} people</p>
      <div class="blurwrap">${blurRows}</div>
      <div class="card cta"><h2>See the places and vote in the app</h2>
      <p>The places, date and who’s coming show once you join.</p>
      <a class="get" href="${getApp(d)}">Get the app</a>${codeBox(d.code, 'When you sign up, type this code to join the plan')}</div>${footer}</div>`;
    return;
  }
  document.title = `${d.name} · Exploratable`;
  const host = d.host?.first_name ?? 'A friend';
  const names = d.members.map((m) => m.first_name);
  const people = [...names, 'you'];
  const peopleLine = people.length > 2 ? `${people.slice(0, -1).join(', ')} and ${people.at(-1)}` : people.join(' and ');
  const voted = d.members.filter((m) => m.voted).length;
  let body;
  if (d.picked) {
    const p = d.picked.place;
    body = `<div class="card picked"><div class="label">THE GROUP PICKED</div>
      <div class="row" style="margin-top:8px">${tile(p)}<div><div class="pname">${esc(p?.name ?? 'A place')}</div><div class="sub">${esc(placeLine(p))}</div></div></div>
      <div class="when">📅 ${esc(whenText(d))}</div>
      ${d.picked.message ? `<p class="note">${esc(d.picked.message)}</p>` : ''}
      <div class="btns">${calendarLinks(d, p)}<a class="ghost" href="${mapsUrl(p)}" target="_blank" rel="noopener">Open in Maps</a></div>
      <div class="people">${esc(peopleLine)}</div></div>
      <div class="card cta"><h2>Plan the next one in Exploratable</h2><p>Vote on places, save spots you want to try and see what ${esc(host)} rates.</p>
      <a class="get" href="${getApp(d)}">Get the app</a>${codeBox(d.code, `Type this code when you sign up to be friends with ${host}`)}</div>`;
  } else if (d.places.length === 1) {
    const p = d.places[0].place;
    const ins = d.members.filter((m) => m.is_host ? m.answer !== -1 : m.answer === 1).map((m) => m.first_name);
    const waiting = d.members.filter((m) => !m.is_host && m.answer == null).map((m) => m.first_name);
    body = `<div class="card"><div class="row">${tile(p)}<div><div class="pname">${esc(p?.name ?? 'A place')}</div><div class="sub">${esc(placeLine(p))}</div></div></div>
      <div class="when">📅 ${esc(whenText(d))}</div>
      <div class="btns">${calendarLinks(d, p)}<a class="ghost" href="${mapsUrl(p)}" target="_blank" rel="noopener">Open in Maps</a></div>
      <div class="people">${esc(ins.join(' and '))} ${ins.length === 1 ? 'is' : 'are'} in${waiting.length ? ` · ${esc(waiting.join(', '))} ${waiting.length === 1 ? 'hasn’t' : 'haven’t'} answered` : ''}</div></div>
      <div class="card cta"><h2>Let ${esc(host)} know you’re in</h2>
      <a class="get" href="${getApp(d)}">Get the app to say I’m in</a>${codeBox(d.code, 'When you sign up, type this code to join')}
      <p class="small" style="margin-top:10px">Or just reply to ${esc(host)}’s text.</p></div>`;
  } else {
    body = `<div class="people">${esc(peopleLine)} · ${voted} voted</div>` +
      d.places.map(({ place: p }) => `<div class="card"><div class="row">${tile(p)}<div style="flex:1"><div class="pname">${esc(p?.name ?? 'A place')}</div><div class="sub">${esc(placeLine(p))}</div></div><a class="maps" href="${mapsUrl(p)}" target="_blank" rel="noopener">Maps</a></div></div>`).join('') +
      `<div class="card cta"><h2>Vote in the Exploratable app</h2><p>Tap I’m in or Not here on each place to see where the group wants to go.</p>
      <a class="get" href="${getApp(d)}">Get the app to vote</a>${codeBox(d.code, 'When you sign up, type this code to join the plan')}</div>`;
  }
  app.innerHTML = `<div class="share"><p class="who">${esc(host)} invited you to</p><h1>${esc(d.name)}</h1>
    ${d.picked || d.places.length === 1 ? '' : `<p class="who">📅 ${esc(whenText(d))}</p>`}${body}${footer}</div>`;
}

function placeCard(item, owner) {
  const p = item.place;
  return `<div class="card"><div class="row">${tile(p)}<div style="flex:1"><div class="pname">${esc(p?.name ?? 'A place')}</div>
    <div class="sub">${esc(placeLine(p))}${item.rating ? ` · ${stars(item.rating)}` : ''}</div></div>
    <a class="maps" href="${mapsUrl(p)}" target="_blank" rel="noopener">Maps</a></div>
    ${(item.known_for || []).length ? `<div class="chips">${item.known_for.map((k) => `<span class="chip">${esc(k)}</span>`).join('')}</div>` : ''}</div>`;
}

const FAKE = [
  ['Trattoria Nome', 5, ['Date night', 'Great pasta', 'Cozy']],
  ['Osteria Posto', 5, ['Great pasta', 'Special occasion']],
  ['Ristorante Luogo', 5, ['Bar seating', 'Great wine']],
  ['Pizzeria Esempio', 4, ['Groups', 'Pizza']],
  ['Enoteca Finta', 4, ['Wine', 'Cozy']],
];

function renderList(d) {
  if (!d.found) return notFound();
  const owner = d.owner?.first_name ?? 'A friend';
  document.title = `${d.name} · Exploratable`;
  const head = `<div class="row" style="margin-top:4px"><span class="tile" style="border-radius:50%">${esc(owner[0])}</span><div><h1 style="font-size:26px;margin:0">${esc(d.name)}</h1>
    <div class="sub">${esc(nameOf(d.owner))} · ${d.count} ${d.count === 1 ? 'place' : 'places'}</div></div></div>`;
  const code = codeBox(d.owner?.invite_code, `Type this code when you sign up to be friends with ${owner}`);
  if (!d.open) {
    // Blurred teaser: made-up places, never the real ones (they never leave the database).
    const fake = FAKE.map(([n, s, k]) => placeCard({ place: { name: n, locality: 'Neighborhood' }, rating: s, known_for: k })).join('');
    app.innerHTML = `<div class="share">${head}<div class="teaser"><div class="blur" aria-hidden="true">${fake}</div>
      <div class="lock card cta"><div style="font-size:28px">🔒</div><h2>See ${esc(owner)}’s ${d.count} ${d.count === 1 ? 'place' : 'places'}</h2>
      <p>${esc(owner)} shared this list with you. Get the app to open it.</p>
      <a class="get" href="${getApp(d)}">Get the app to see it</a>${code}</div></div>${footer}</div>`;
    return;
  }
  app.innerHTML = `<div class="share">${head}${d.places.map((x) => placeCard(x)).join('')}
    <div class="card cta"><h2>Save these in Exploratable</h2><p>Keep your own list of places you love and want to try, and see ${esc(owner)}’s ratings.</p>
    <a class="get" href="${getApp(d)}">Get the app to save these</a>${code}</div>${footer}</div>`;
}

function renderPlace(d) {
  if (!d.found) return notFound();
  const p = d.place;
  const who = d.sender?.first_name ?? 'A friend';
  document.title = `${who} recommends ${p?.name ?? 'a place'} · Exploratable`;
  app.innerHTML = `<div class="share"><h1>${esc(p?.name ?? 'A place')}</h1><p class="who">${esc(placeLine(p))}</p>
    <div class="card"><div class="row"><span class="tile" style="border-radius:50%">${esc(who[0])}</span><div><div class="pname" style="font-size:16px">${esc(nameOf(d.sender))}</div>${stars(d.rating)}</div></div>
    ${d.note ? `<p class="note">“${esc(d.note)}”</p>` : ''}
    ${(d.known_for || []).length ? `<div class="label" style="margin-top:12px">KNOWN FOR</div><div class="chips">${d.known_for.map((k) => `<span class="chip">${esc(k)}</span>`).join('')}</div>` : ''}
    <div class="btns"><a class="ghost" href="${mapsUrl(p)}" target="_blank" rel="noopener">Open in Maps</a></div></div>
    <div class="card cta"><h2>Save it to try later</h2><p>Keep a list of places you love and want to try, and see what ${esc(who)} rates.</p>
    <a class="get" href="${getApp(d)}">Get the app</a>${codeBox(d.sender?.invite_code, `Type this code when you sign up to be friends with ${who}`)}</div>${footer}</div>`;
}

function renderInvite(d) {
  if (!d.found) return notFound('That invite code doesn’t exist');
  // iPhones go straight to the App Store (TestFlight before launch); the code they type at
  // sign-up is the end of the link in their text (Tucker, 2026-12-03). With the app installed,
  // the link opens the app instead and this page never loads.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && d.download_url && !new URLSearchParams(location.search).has('web')) {
    location.replace(d.download_url);
    return;
  }
  const who = d.person?.first_name ?? 'A friend';
  document.title = `${who} invited you to Exploratable`;
  app.innerHTML = `<div class="share cta" style="text-align:left"><span class="tile" style="border-radius:50%;width:64px;height:64px;font-size:28px">${esc(who[0])}</span>
    <h1>${esc(who)} invited you<br>to Exploratable</h1>
    <p class="lede">Join and you’ll be friends right away: see ${esc(who)}’s favorite places and what they want to try.</p>
    <div class="check">✓ Save places you love and want to try</div><div class="check">✓ See your friends’ ratings and picks</div><div class="check">✓ Pick where to eat together</div>
    <div class="card"><a class="get" href="${getApp(d)}">Get the app</a>${codeBox(d.person?.invite_code, 'Your invite code')}</div>${footer}</div>`;
}

app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  navigator.clipboard?.writeText(b.dataset.copy).then(() => {
    b.textContent = 'Copied';
    setTimeout(() => (b.textContent = 'Copy'), 1500);
  });
});

(async () => {
  const r = route();
  if (!r) {
    document.title = 'Page not found · Exploratable';
    app.innerHTML = `<h1>Page not found</h1><p class="lede">That page doesn’t exist.</p><p><a class="button" href="/">Go to Exploratable</a></p>`;
    return;
  }
  app.innerHTML = '<p class="lede">Loading…</p>';
  // Part 7: count the visit (kind of link + whether the code is real + the day; nothing about
  // the visitor). keepalive: it still arrives if an iPhone is sent on to the App Store.
  fetch(`${cfg.supabaseUrl}/rest/v1/rpc/log_link_open`, {
    method: 'POST',
    keepalive: true,
    headers: {
      apikey: cfg.publishableKey,
      Authorization: `Bearer ${cfg.publishableKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_kind: r.kind, p_code: r.code, p_via: 'web' }),
  }).catch(() => {});
  try {
    const fn = { p: 'web_plan', l: 'web_list', s: 'web_place_share', i: 'web_invite' }[r.kind];
    const d = await rpc(fn, r.code);
    ({ p: renderPlan, l: renderList, s: renderPlace, i: renderInvite })[r.kind](d);
  } catch {
    notFound('Something went wrong');
  }
})();
