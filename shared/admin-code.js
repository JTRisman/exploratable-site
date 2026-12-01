// 2-step sign-in for the web admin pages (review, spend) — 2026-12-01.
// After the email + password step, admins type the 6-digit code from their authenticator app
// (asked once per sign-in, at most every 12 hours). First time: set it up here or in the app.
// The database refuses admin data without a fresh code (is_app_admin → admin_code_fresh).
const HOURS = 12;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const INPUT = 'font:inherit;font-size:22px;letter-spacing:.3em;font-weight:800;padding:12px 14px;border-radius:14px;border:1.5px solid var(--line);background:#fff;max-width:220px';

async function gate(sb) {
  const { data: admin } = await sb.rpc('is_admin_account');
  if (!admin) return { state: 'not_admin' };
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  const since = Date.now() / 1000 - HOURS * 3600;
  const fresh = aal?.currentLevel === 'aal2' &&
    (aal.currentAuthenticationMethods || []).some((m) => m.method === 'totp' && m.timestamp > since);
  if (fresh) return { state: 'ok' };
  const { data } = await sb.auth.mfa.listFactors();
  const f = (data?.totp || []).find((x) => x.status === 'verified');
  return f ? { state: 'code', factorId: f.id } : { state: 'setup' };
}

function qrSrc(qr) {
  if (!qr) return '';
  if (qr.startsWith('data:')) return qr;
  return URL.createObjectURL(new Blob([qr], { type: 'image/svg+xml' }));
}

/** Resolves true once the code is checked (or was already), false if not an admin. */
export async function adminCodeStep(sb, host) {
  let g = await gate(sb);
  if (g.state === 'ok') return true;
  if (g.state === 'not_admin') return false;
  host.classList.remove('hidden');
  return new Promise((resolve) => {
    const form = (title, intro, extra, button) => {
      host.innerHTML = `<h2 style="margin:0 0 4px">${title}</h2><div class="sub" style="margin-bottom:12px">${intro}</div>
        ${extra}
        <form id="mfaForm"><input id="mfaCode" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" style="${INPUT}" required>
        <button class="primary" type="submit">${button}</button><div id="mfaErr" class="err"></div></form>`;
      host.querySelector('#mfaCode').focus();
    };
    const wire = (factorId) => {
      host.querySelector('#mfaForm').onsubmit = async (e) => {
        e.preventDefault();
        const code = host.querySelector('#mfaCode').value.replace(/\D/g, '');
        const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
        if (error) {
          host.querySelector('#mfaErr').textContent = /invalid|expired/i.test(error.message)
            ? 'That code didn’t work. Try the newest code.' : error.message;
          return;
        }
        host.classList.add('hidden'); host.innerHTML = '';
        resolve(true);
      };
    };
    if (g.state === 'code') {
      form('Enter your admin code', `Step 2 of 2 · the 6-digit code from your authenticator app. Asked every ${HOURS} hours.`, '', 'Continue');
      wire(g.factorId);
      return;
    }
    // First time: set it up.
    host.innerHTML = `<h2 style="margin:0 0 4px">Protect admin pages</h2>
      <div class="sub" style="margin-bottom:12px">Admin pages can change place data, so they need a second step: a 6-digit code from an authenticator app (the iPhone Passwords app, 1Password, Google Authenticator…). You set it up once; it then works here and in the app.</div>
      <button class="primary" id="mfaStart" type="button">Set it up</button><div id="mfaErr" class="err"></div>`;
    host.querySelector('#mfaStart').onclick = async () => {
      const { data: list } = await sb.auth.mfa.listFactors();
      for (const f of list?.all || []) if (f.factor_type === 'totp' && f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Exploratable admin ${new Date().toISOString().slice(0, 10)}`, issuer: 'Exploratable' });
      if (error) { host.querySelector('#mfaErr').textContent = error.message; return; }
      form('Protect admin pages',
        '1. Scan this with your iPhone camera and choose to add it to Passwords (or scan it in 1Password).<br>2. Type the 6-digit code it shows.',
        `<img alt="Setup code to scan" src="${esc(qrSrc(data.totp.qr_code))}" style="width:180px;height:180px;background:#fff;border-radius:12px;padding:8px;margin-bottom:8px">
         <div class="sub" style="margin-bottom:12px">Can’t scan? Type this setup key: <b style="user-select:all;color:var(--text)">${esc(data.totp.secret)}</b></div>`,
        'Turn on');
      wire(data.id);
    };
  });
}
