#!/usr/bin/env node
'use strict';
// Unlock text selection/copy for the owner account only (red835699@gmail.com).
// Many lesson pages carry inline `body{user-select:none}` and
// `<body oncontextmenu="return false">`. The site logs users in via Supabase and
// stores the user object in localStorage.sb_user. On pages that carry the
// restriction, inject a tiny script that removes the restriction when the
// signed-in email matches the owner account. Idempotent; deploy-time helper.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const MARK = '<!-- owner-copy-unlock -->';
const SCRIPT = MARK + '<script>(function(){' +
  'function unlock(){try{' +
  'var raw=localStorage.getItem("sb_user");if(!raw)return false;' +
  'var u=JSON.parse(raw);var email=String((u&&u.email)||(u&&u.user&&u.user.email)||"").toLowerCase();' +
  'if(email!=="red835699@gmail.com")return false;' +
  'if(!document.getElementById("owner-copy-unlock-style")){' +
  'var st=document.createElement("style");st.id="owner-copy-unlock-style";' +
  'st.textContent="body{-webkit-user-select:text!important;-moz-user-select:text!important;user-select:text!important;-webkit-touch-callout:default!important}";' +
  '(document.head||document.documentElement).appendChild(st);}' +
  'if(document.body&&document.body.hasAttribute("oncontextmenu"))document.body.removeAttribute("oncontextmenu");' +
  'document.documentElement.classList.add("owner-copy-unlocked");return true;' +
  '}catch(e){return false;}}' +
  'function stop(e){if(document.documentElement.classList.contains("owner-copy-unlocked"))e.stopPropagation();}' +
  'document.addEventListener("copy",stop,true);document.addEventListener("cut",stop,true);' +
  'document.addEventListener("selectstart",stop,true);document.addEventListener("contextmenu",stop,true);' +
  'if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",unlock);else unlock();' +
  'setTimeout(unlock,1500);setTimeout(unlock,4000);' +
  '})();</script>';

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const ent of entries) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === '.deploy' || ent.name === 'live-dist') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) { walk(full, out); continue; }
    if (ent.name.endsWith('.html')) out.push(full);
  }
}

const files = [];
walk(ROOT, files);
let changed = 0;
for (const fp of files) {
  let s;
  try { s = fs.readFileSync(fp, 'utf8'); } catch (e) { continue; }
  if (s.indexOf(MARK) !== -1) continue;
  const restricted = /user-select\s*:\s*none/i.test(s) || /oncontextmenu\s*=\s*["']return\s+false["']/i.test(s);
  if (!restricted) continue;
  const idx = s.lastIndexOf('</body>');
  if (idx < 0) continue;
  const out = s.slice(0, idx) + SCRIPT + '\n' + s.slice(idx);
  fs.writeFileSync(fp, out, 'utf8');
  changed++;
}
console.log('[owner-copy-unlock] injected into ' + changed + ' restricted page(s)');
