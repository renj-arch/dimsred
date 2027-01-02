/* DIVINITY — router / bootstrap */
(function () {
  'use strict';
  var DV = window.DV;
  function init() {
    DV.initTheme();
    DV.initChrome();
    var yr = document.getElementById('year'); if (yr) yr.textContent = new Date().getFullYear();
    var page = document.body.getAttribute('data-page') || 'home';
    var root = DV.qs('#app');
    if (!root) return;
    DV.loadData().then(function (data) {
      var fn = DV.pages[page] || DV.pages.home;
      try { fn(root, data); }
      catch (e) { if (window.console) console.error(e); root.innerHTML = DV.errorBlock('An error occurred while rendering this page (' + (e && e.message ? e.message : 'unknown error') + ').'); }
      DV.initReveal(root);
      if (location.hash && /^#[A-Za-z][\w-]*$/.test(location.hash)) {
        var target = document.getElementById(location.hash.slice(1));
        if (target) { try { target.scrollIntoView({ block: 'start' }); } catch (e) {} }
      }
    }).catch(function (e) {
      root.innerHTML = DV.errorBlock('The knowledge data could not be loaded (' + (e && e.message ? e.message : 'network error') + '). Please check your connection and reload.');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
