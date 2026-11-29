/* teaser-embed.js — put the cinematic teaser on its lesson page.
 *
 * Reads the public Releases feed and, on a lesson that has a teaser, injects a
 * click-to-play player under the title. preload="none" so the page stays light
 * until the reader presses play. No manifest, no build step: new teasers show up
 * as soon as their Release is published.
 */
(function () {
  'use strict';
  var path = location.pathname.replace(/\/+$/, '').toLowerCase();
  // Only the lesson that currently has teasers (keeps other pages untouched).
  if (path.indexOf('lesson-ancient-india') === -1) return;

  var REPO = 'renj-arch/dimsred';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  fetch('https://api.github.com/repos/' + REPO + '/releases?per_page=100&cb=' + Date.now(), { headers: { Accept: 'application/vnd.github+json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (list) {
      if (!Array.isArray(list)) return;
      var it = list.filter(function (r) { return /^teaser-/.test(r.tag_name) && (r.assets || []).length; })
        .sort(function (a, b) { return String(b.published_at || '').localeCompare(String(a.published_at || '')); })[0];
      if (!it) return;
      var host = document.getElementById('lesson-body') || document.querySelector('h1');
      if (!host) return;
      var sec = document.createElement('section');
      sec.setAttribute('role', 'region');
      sec.setAttribute('aria-label', 'Cinematic teaser video');
      sec.setAttribute('style', 'margin:18px 0 26px;border:1px solid rgba(245,179,1,.30);border-radius:16px;overflow:hidden;background:#0b0b12');
      sec.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.08)">' +
          '<b style="font-weight:800;letter-spacing:.02em">🎬 Cinematic teaser</b>' +
          '<a href="/teasers" style="font-size:.8em;color:#f5b301;text-decoration:none">All teasers →</a>' +
        '</div>' +
        '<video controls preload="none" playsinline src="' + esc(it.assets[0].browser_download_url) + '" style="width:100%;display:block;aspect-ratio:16/9;background:#000"></video>';
      if (host.id === 'lesson-body') host.insertBefore(sec, host.firstChild);
      else host.insertAdjacentElement('afterend', sec);
    })
    .catch(function () { /* no feed — leave the page alone */ });
})();