const fs = require('fs');
const path = require('path');
function walk(d, o) {
  let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (x) { return o; }
  for (const e of es) {
    if (['node_modules', '.git', '.github', 'out'].includes(e.name)) continue;
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f, o); else if (/^lesson-.*\.html$/.test(e.name)) o.push(f);
  }
  return o;
}
function runtime(slug) {
  return '<script>\n' +
  'var answered={},correctCount=0,lessonSlug="' + slug + '";\n' +
  'function __lc(s){return String(s||"").trim().charAt(0).toLowerCase();}\n' +
  'function __cl(qId){var s=document.getElementById("soln-"+qId);if(!s)return"";var m=(s.textContent||"").match(/Correct\\s*:\\s*([a-d])/i);return m?m[1].toLowerCase():"";}\n' +
  'function selectOpt(qId,idx){if(answered[qId])return;var card=document.getElementById("q-"+qId);if(!card)return;var opts=card.querySelectorAll(".q-opt");var clicked=opts[idx];if(!clicked)return;answered[qId]=true;var cl=__cl(qId);for(var i=0;i<opts.length;i++)opts[i].classList.add("disabled");var res=document.getElementById("result-"+qId);var ok=cl&&__lc(clicked.textContent)===cl;if(cl){if(ok){clicked.classList.add("correct");if(res)res.textContent="\\u2713 Correct";correctCount++;}else{clicked.classList.add("wrong");if(res)res.textContent="\\u2717 Wrong";for(var j=0;j<opts.length;j++){if(__lc(opts[j].textContent)===cl)opts[j].classList.add("correct");}}}var sol=document.getElementById("soln-"+qId);if(sol)sol.classList.add("show");updateProgress();}\n' +
  'function updateProgress(){var cards=document.querySelectorAll("#practice-qs .q-card");var t=Object.keys(answered).length;var s=document.getElementById("score-display");if(!s)return;s.textContent="Attempted: "+t+"/"+cards.length+" | Correct: "+correctCount+" | Accuracy: "+(t>0?Math.round(correctCount/t*100):0)+"%";}\n' +
  'function resetPractice(){if(!confirm("Reset all answers?"))return;answered={};correctCount=0;document.querySelectorAll("#practice-qs .q-opt").forEach(function(e){e.className="q-opt";});document.querySelectorAll("#practice-qs .q-soln").forEach(function(e){e.classList.remove("show");});document.querySelectorAll("#practice-qs .q-result").forEach(function(e){e.textContent="";e.className="q-result";});updateProgress();}\n' +
  'function markComplete(){try{var done=JSON.parse(localStorage.getItem("vlymbooq-course-done")||"[]");if(done.indexOf(lessonSlug)===-1){done.push(lessonSlug);localStorage.setItem("vlymbooq-course-done",JSON.stringify(done));var b=document.getElementById("complete-btn");if(b){b.textContent="\\u2713 Completed!";b.style.opacity="0.6";}}}catch(e){alert("Progress saved locally");}}\n' +
  'updateProgress();\n' +
  'try{var done=JSON.parse(localStorage.getItem("vlymbooq-course-done")||"[]");if(done.indexOf(lessonSlug)!==-1){var b=document.getElementById("complete-btn");if(b){b.textContent="\\u2713 Completed!";b.style.opacity="0.6";}}}catch(e){}\n' +
  '</script>';
}
let changed = 0;
for (const f of walk('.', [])) {
  let s; try { s = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  const hasIdFirst = /onclick="(selectOpt|selOpt|selectOption|checkAnswer)\(\s*\d/.test(s);
  const hasDef = /function\s+selectOpt\b/.test(s);
  const emptyScr = /<script>\s*<\/script>/.test(s);
  if (!hasIdFirst || hasDef || !emptyScr) continue;
  const m = f.match(/([^\/]+)\/lesson-([a-z0-9-]+)\.html$/);
  const slug = m ? m[2] : path.basename(f, '.html');
  fs.writeFileSync(f, s.replace(/<script>\s*<\/script>/, runtime(slug)), 'utf8');
  changed++;
}
console.log('fix-practice-runtime: ' + changed + ' pages');