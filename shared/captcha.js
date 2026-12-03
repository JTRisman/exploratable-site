// Cloudflare Turnstile (the invisible bot check) for the admin web pages' email + password
// sign-in (2026-12-03). Needed once Supabase's CAPTCHA setting is on, or sign-in is refused.
// Site key comes from ../spend/config.js (written by scripts/publish-site.sh from .env.local).
// No key (e.g. local preview without it) → resolves to undefined and sign-in works as before.
(function () {
  let loading = null;
  function loadScript() {
    if (window.turnstile) return Promise.resolve();
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Could not load the bot check. Check your connection.'));
        document.head.appendChild(s);
      });
    }
    return loading;
  }
  let box = null;
  let widget;
  window.getCaptchaToken = async function () {
    const key = window.EXPLORATABLE && window.EXPLORATABLE.turnstileSiteKey;
    if (!key) return undefined;
    await loadScript();
    if (!box) {
      box = document.createElement('div');
      box.style.cssText = 'display:flex;justify-content:center;margin-top:12px';
      document.body.appendChild(box);
    }
    return new Promise((resolve, reject) => {
      if (widget !== undefined) window.turnstile.remove(widget);
      widget = window.turnstile.render(box, {
        sitekey: key,
        appearance: 'interaction-only',
        callback: (t) => resolve(t),
        'error-callback': (e) => { reject(new Error('Bot check failed (' + e + '). Try again.')); return true; },
      });
    });
  };
})();
