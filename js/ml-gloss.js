/* Malayalam word gloss for the course.
 *
 * Hover any Malayalam word: a tooltip gives its English gloss and synonyms.
 * Select several words: a panel repeats the selection with the gloss of each
 * known word. Only words in data/ml-lexicon.json are glossed - the dictionary
 * grows by script, and nothing here invents a translation.
 */
(function () {
  'use strict';
  var ML = /[\u0D00-\u0D7F]/;
  var lex = null;
  var page = null;

  function load() {
    if (lex) return Promise.resolve(lex);
    return fetch('/data/ml-lexicon.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : { entries: [] }; })
      .then(function (d) {
        lex = {};
        (d.entries || []).forEach(function (e) { if (e && e.ml) lex[e.ml] = e; });
        return lex;
      })
      .catch(function () { lex = {}; return lex; });
  }

  function tip(e) {
    var t = e.en;
    if (e.syn && e.syn.length) t += '  ·  ' + e.syn.join(', ');
    return t;
  }

  function wrap(root, map) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    var n;
    while ((n = walker.nextNode())) {
      if (ML.test(n.nodeValue) && !n.parentNode.closest('script,style,title')) nodes.push(n);
    }
    nodes.forEach(function (node) {
      var text = node.nodeValue;
      var re = /[\u0D00-\u0D7F]+/g;
      var frag = document.createDocumentFragment();
      var last = 0, m, any = false;
      while ((m = re.exec(text))) {
        var word = m[0];
        var e = map[word];
        if (!e) continue;
        any = true;
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        var span = document.createElement('span');
        span.textContent = word;
        span.className = 'mlw';
        span.setAttribute('data-gloss', tip(e));
        span.style.cssText = 'border-bottom:1px dotted #34d399;cursor:help';
        frag.appendChild(span);
        last = m.index + word.length;
      }
      if (!any) return;
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function panel() {
    if (page) return page;
    page = document.createElement('div');
    page.style.cssText = 'position:fixed;right:14px;bottom:14px;max-width:320px;background:#0b1220;color:#dbeafe;' +
      'border:1px solid #1e3a8a;border-radius:12px;padding:12px 14px;font:14px/1.5 Inter,system-ui,sans-serif;' +
      'box-shadow:0 8px 30px rgba(0,0,0,.5);display:none;z-index:9999';
    document.body.appendChild(page);
    return page;
  }

  function showSelection(map) {
    var sel = String(window.getSelection ? window.getSelection().toString() : '').trim();
    if (!sel || !ML.test(sel)) return;
    var words = sel.match(/[\u0D00-\u0D7F]+/g) || [];
    var known = words.map(function (w) { return map[w] ? w + ' — ' + map[w].en : null; }).filter(Boolean);
    var p = panel();
    p.innerHTML = '<div style="font-weight:700;color:#a78bfa;margin-bottom:6px">Selection</div>' +
      '<div style="font-size:1.05em;margin-bottom:6px">' + sel.replace(/[<>&]/g, '') + '</div>' +
      (known.length
        ? '<div style="color:#9ca3af;font-size:.9em">' + known.slice(0, 12).map(function (k) { return k.replace(/[<>&]/g, ''); }).join('<br>') + '</div>'
        : '<div style="color:#fbbf24;font-size:.9em">None of these words are in the dictionary yet.</div>') +
      '<div style="margin-top:8px;text-align:right"><button style="background:none;border:1px solid #374151;color:#9ca3af;' +
      'border-radius:6px;padding:2px 8px;font-size:12px;cursor:pointer" id="mlp-close">close</button></div>';
    p.style.display = 'block';
    var b = document.getElementById('mlp-close');
    if (b) b.onclick = function () { p.style.display = 'none'; };
  }

  function start() {
    var root = document.querySelector('.lesson-body') || document.body;
    load().then(function (map) {
      if (!Object.keys(map).length) return;
      wrap(root, map);
      document.addEventListener('mouseup', function () { setTimeout(function () { showSelection(map); }, 10); });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();