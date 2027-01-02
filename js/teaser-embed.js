/* lesson-media.js — put the lesson's videos on the lesson page.
 *
 * Reads the public Releases feed and, for a lesson that has video, injects:
 *   1. the FULL lesson lecture (long-form, every slide narrated) as the primary
 *      player,
 *   2. the chapter film and the cinematic teaser as expandable extras.
 * preload="none" so the page stays light until the reader presses play. No
 * manifest to maintain: a new Release appears here automatically.
 */
(function () {
  'use strict';
  var path = location.pathname.replace(/\/+$/, '').toLowerCase();
  var base = path.split('/').pop(); // e.g. lesson-ancient-india
  // Only lessons that actually carry a lecture are handled here.
  if (!base || path.indexOf('lesson-') === -1) return;

  var REPO = 'renj-arch/dimsred';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function money(bytes) { return (bytes / 1048576).toFixed(0) + ' MB'; }
  function rel(r) { return { tag: r.tag_name, name: r.name || '', at: r.published_at || r.created_at, asset: r.assets[0] }; }
  function newest(list) { return list.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); })[0]; }

  fetch('https://api.github.com/repos/' + REPO + '/releases?per_page=100&cb=' + Date.now(), { headers: { Accept: 'application/vnd.github+json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (list) {
      if (!Array.isArray(list)) return;
      var withAsset = list.filter(function (r) { return (r.assets || []).length; });
      // The lecture Release names the lesson path; match it to this page.
      var lecture = withAsset.filter(function (r) {
        return /^lecture-/.test(r.tag_name) && String(r.name || '').toLowerCase().indexOf(base) !== -1;
      }).map(rel);
      if (!lecture.length) return; // no full lecture for this lesson yet
      var main = newest(lecture);

      var films = withAsset.filter(function (r) { return /^lessonfilm-/.test(r.tag_name); }).map(rel);
      var teasers = withAsset.filter(function (r) { return /^teaser-/.test(r.tag_name); }).map(rel);

      var host = document.getElementById('lesson-body') || document.querySelector('.lesson-body') || document.querySelector('h1');
      if (!host) return;

      var sec = document.createElement('section');
      sec.setAttribute('role', 'region');
      sec.setAttribute('aria-label', 'Lesson videos');
      sec.setAttribute('style', 'margin:20px 0 28px;border:1px solid rgba(245,179,1,.30);border-radius:16px;overflow:hidden;background:#0b0b12');
      var html =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.08)">' +
          '<b style="font-weight:800;letter-spacing:.02em">🎬 Full lesson video</b>' +
          '<a href="/lesson-videos" style="font-size:.8em;color:#f5b301;text-decoration:none">All videos →</a>' +
        '</div>' +
        '<video controls preload="none" playsinline src="' + esc(main.asset.browser_download_url) + '" style="width:100%;display:block;aspect-ratio:16/9;background:#000"></video>' +
        '<div style="padding:8px 16px 12px;color:#a1a1aa;font-size:.78em;line-height:1.5">Long-form lecture — every slide narrated · ' + money(main.asset.size) + '</div>';

      function extra(title, item, note) {
        if (!item) return '';
        return '<details style="border-top:1px solid rgba(255,255,255,.08)">' +
          '<summary style="cursor:pointer;padding:12px 16px;font-weight:700;font-size:.9em;color:#f5b301">' + esc(title) + ' <span style="color:#71717a;font-weight:400">— ' + esc(note) + '</span></summary>' +
          '<video controls preload="none" playsinline src="' + esc(item.asset.browser_download_url) + '" style="width:100%;display:block;aspect-ratio:16/9;background:#000"></video>' +
          '<div style="padding:8px 16px 12px;color:#a1a1aa;font-size:.76em">' + money(item.asset.size) + '</div>' +
        '</details>';
      }
      html += extra('Chapter film', newest(films), 'one chapter, full detail');
      html += extra('Cinematic teaser', newest(teasers), '60-second hook');
      sec.innerHTML = html;

      if (host.id === 'lesson-body' || host.className === 'lesson-body') host.insertBefore(sec, host.firstChild);
      else host.insertAdjacentElement('afterend', sec);
    })
    .catch(function () { /* no feed — leave the page alone */ });
})();