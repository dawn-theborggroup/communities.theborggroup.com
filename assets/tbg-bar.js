/*
 * The Borg Group — second-step bar + click tracking
 * ---------------------------------------------------------------------------
 * WHAT THIS IS
 *   The fixed bar that slides up at the bottom of the page ("What is your home
 *   worth in today's market?") plus the click tracking that reports phone,
 *   text, email, home-value, tool, listing-alert and contact clicks to GA4.
 *
 * WHO LOADS IT
 *   www.theborggroup.com (the BoldTrail site) loads this file from its
 *   Custom Footer Code box with a single <script defer src> line.
 *
 * WHY IT LIVES HERE INSTEAD OF IN BOLDTRAIL
 *   1. BoldTrail's Custom Footer Code box stops rendering past ~15,008
 *      characters and was sitting exactly on that ceiling, which blocked any
 *      further homepage work.
 *   2. BoldTrail has stripped backslashes from saved custom code before. That
 *      silently breaks regular expressions (a stripped /^\/pages\/x/ becomes an
 *      invalid /^/pages/x/ and throws, killing the whole script). A real .js
 *      file is served byte-for-byte, so that class of bug cannot happen here.
 *
 * TO CHANGE THE BAR
 *   Edit this file and open a pull request. Merging publishes it, and
 *   theborggroup.com picks it up on the next page load. Do not paste this code
 *   back into BoldTrail.
 *
 * NOTE
 *   The community pages in this repo carry their own inline copy of the bar
 *   (merged in #8). They are not affected by this file. Collapsing those into
 *   this one file is a worthwhile follow-up, but is deliberately not bundled
 *   with this change.
 */
(function () {
  'use strict';

  // Never render inside an embedded widget (the sell-with-us iframe, etc.)
  if (window.top !== window.self) return;

  var SELL = 'https://communities.theborggroup.com/widgets/sell-with-us/?mode=fresh';

  function ev(name, params) {
    try { if (window.gtag) window.gtag('event', name, params || {}); } catch (e) {}
  }

  /* ---------------------------------------------------------------------
   * 1) Second-step tracking — one delegated listener for the whole page
   * ------------------------------------------------------------------ */
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a') : null;
    if (!a) return;
    var h = (a.getAttribute('href') || '').toLowerCase();
    var t = (a.textContent || '').trim().slice(0, 60);
    var src = a.closest('#tbg-sbar') ? 'seller_bar' : 'page';

    if (h.indexOf('tel:') === 0) ev('phone_click', { link_text: t });
    else if (h.indexOf('sms:') === 0) ev('text_click', { link_text: t });
    else if (h.indexOf('mailto:') === 0) ev('email_click', { link_text: t });
    else if (h.indexOf('sell-with-us') > -1 || /home.?s? (value|worth)|what.?s (my|your) home/i.test(t)) {
      ev('home_value_click', { link_text: t, placement: src });
    }
    else if (h.indexOf('blog.theborggroup.com/resources/') > -1) ev('tool_click', { link_text: t });
    else if (h.indexOf('login.php?login=1') > -1 && /alert/i.test(t)) ev('listing_alerts_click', { link_text: t });
    else if (h.indexOf('/pages/contact-us') > -1) ev('contact_click', { link_text: t });
  }, true);

  // Contact form attempts.
  //
  // This used to watch for a /pages/thank-you landing, which never happens: the
  // contact form posts by script and swaps itself for a thank-you message in
  // place, so nobody ever changes page. The event could not fire at all.
  //
  // We listen for the submit instead, in the capture phase so it runs whatever
  // the page's own handler does with the event. That records the ATTEMPT, not
  // the delivery — which is the more useful of the two here, because the form
  // shows "Thank you!" whether or not the send actually succeeded. If these
  // events ever outnumber what lands in Netlify, submissions are failing
  // silently and nobody would otherwise know.
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || f.tagName !== 'FORM') return;
    if ((f.getAttribute('name') || '').toLowerCase() !== 'contact') return;
    ev('contact_form_submit', { form_id: f.id || 'unnamed' });
  }, true);

  /* ---------------------------------------------------------------------
   * 2) The bar itself
   * ------------------------------------------------------------------ */
  var path = location.pathname.toLowerCase();
  // Don't show it where it would be redundant or intrusive.
  if (/sell|contact|thank-you|login|register|privacy|terms/.test(path)) return;

  // Respect a dismissal for 30 days.
  try {
    var dismissed = localStorage.getItem('tbgSbarHide');
    if (dismissed && Date.now() - (+dismissed) < 30 * 864e5) return;
  } catch (e) {}

  function addStyles() {
    // Only request Jost if the host page has not already asked for it.
    //
    // Measured on the homepage Dec 4 2026: five separate render-blocking
    // stylesheet requests to fonts.googleapis.com, three of them ours and
    // duplicates of one another (this file, the FAQ block and the contact
    // block each loaded their own). Every one of them sits in <head> on the
    // critical path, and the page was scoring 47 on mobile with a 11.4s
    // largest-contentful-paint. A font the page has already requested does
    // not need requesting again.
    //
    // The guard keeps this file self-contained for any page that does NOT
    // already load Jost: there, it still loads it itself.
    if (!document.querySelector('link[href*="fonts.googleapis.com"][href*="Jost"]')) {
      var font = document.createElement('link');
      font.rel = 'stylesheet';
      font.href = 'https://fonts.googleapis.com/css2?family=Jost:wght@300;400;500&display=swap';
      document.head.appendChild(font);
    }

    var css = document.createElement('style');
    css.textContent = [
      "#tbg-sbar{position:fixed;left:0;right:0;bottom:0;z-index:9990;background:#242428;color:#FAF8F4;font-family:'Jost',sans-serif;border-top:2px solid #C4947A;transform:translateY(110%);transition:transform .35s ease;box-shadow:0 -6px 20px rgba(0,0,0,.18)}",
      "#tbg-sbar.on{transform:translateY(0)}",
      "#tbg-sbar .in{max-width:1180px;margin:0 auto;padding:12px 96px 12px 24px;display:flex;align-items:center;justify-content:center;gap:18px}",
      "#tbg-sbar .q{font-size:16px;font-weight:300;letter-spacing:.01em;margin:0}",
      "#tbg-sbar .q b{font-weight:500;color:#EAD8CF}",
      "#tbg-sbar .q .sm{display:none}",
      "#tbg-sbar a.go{background:#C4947A;color:#fff;text-decoration:none;font-size:12px;font-weight:500;letter-spacing:.16em;text-transform:uppercase;padding:11px 20px;white-space:nowrap;transition:background .2s}",
      "#tbg-sbar a.go:hover{background:#C8A96E}",
      "#tbg-sbar button.x{position:absolute;left:10px;top:50%;transform:translateY(-50%);background:none;border:0;color:#B8BEC8;font-size:20px;line-height:1;cursor:pointer;padding:6px}",
      "@media (max-width:640px){#tbg-sbar .in{padding:10px 56px 10px 34px;gap:10px;justify-content:space-between}#tbg-sbar .q{font-size:13.5px;line-height:1.35}#tbg-sbar .q .lg{display:none}#tbg-sbar .q .sm{display:inline}#tbg-sbar a.go{font-size:11px;letter-spacing:.08em;padding:10px 11px}}"
    ].join('\n');
    document.head.appendChild(css);
  }

  function build() {
    if (document.getElementById('tbg-sbar')) return;
    addStyles();

    var bar = document.createElement('div');
    bar.id = 'tbg-sbar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Home value');

    var close = document.createElement('button');
    close.className = 'x';
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.innerHTML = '&times;';

    var inner = document.createElement('div');
    inner.className = 'in';

    var q = document.createElement('p');
    q.className = 'q';
    // Two messages: the full one on desktop, a short one on phones so the
    // bar stays a single line instead of wrapping to three.
    q.innerHTML = '<span class="lg">What is your home worth <b>in today’s market?</b>' +
                  ' We’ll show you what’s selling near you.</span>' +
                  '<span class="sm">What’s your <b>home worth?</b></span>';

    var go = document.createElement('a');
    go.className = 'go';
    go.setAttribute('href', SELL);
    go.textContent = 'Get My Home’s Value →';

    inner.appendChild(q);
    inner.appendChild(go);
    bar.appendChild(close);
    bar.appendChild(inner);
    document.body.appendChild(bar);

    close.addEventListener('click', function () {
      bar.classList.remove('on');
      try { localStorage.setItem('tbgSbarHide', Date.now()); } catch (e) {}
      ev('seller_bar_dismiss');
    });

    var shown = false;
    function reveal() {
      if (shown) return;
      shown = true;
      bar.classList.add('on');
      ev('seller_bar_view');
    }
    function onScroll() { if (window.scrollY > 500) reveal(); }
    window.addEventListener('scroll', onScroll, { passive: true });
    setTimeout(reveal, 12000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();
