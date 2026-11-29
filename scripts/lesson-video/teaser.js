'use strict';
/**
 * teaser.js — a short, high-motion "hook" video for one topic.
 *
 * The long lecture renderer (render.js) narrates a whole lesson slide by slide.
 * This is the opposite: ~90 seconds, one idea, kinetic typography, animated
 * counters and a quote that lands word by word, ending on a quick check.
 *
 * Frames are driven by window.__seek(p), so Playwright screenshots exact frames
 * at p = t/duration for the *whole* scene — animation runs the entire time, not
 * just for the first few seconds.
 *
 * Usage:
 *   node scripts/lesson-video/teaser.js --out out/teaser-ashoka --fps 24
 *   node scripts/lesson-video/teaser.js --tts piper --piper-model /path/en_US-lessac-medium.onnx
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { sapi, silentWav, ffprobeDuration } = require('./render');

function sh(cmd, args, opts) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, ...(opts || {}) });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(cmd + ' failed (' + r.status + '): ' + ((r.stderr || '') + (r.stdout || '')).slice(-800));
  return (r.stdout || '').trim();
}
function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return v && v[0] !== '-' ? v : true;
}
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:#07070c;color:#f6f6f8;
  font-family:Inter,'Segoe UI',system-ui,Arial,sans-serif;-webkit-font-smoothing:antialiased}
.stage{position:absolute;inset:0;padding:66px 84px 92px;display:flex;flex-direction:column;justify-content:center;
  background:
    radial-gradient(1200px 720px at 82% -12%,rgba(245,179,1,.12),transparent 60%),
    radial-gradient(900px 620px at -12% 112%,rgba(34,211,238,.11),transparent 60%),
    #07070c}
.center{align-items:center;text-align:center}
.kicker{color:#f5b301;font-weight:800;letter-spacing:.30em;text-transform:uppercase;font-size:16px;margin-bottom:24px}
.huge{font-size:108px;line-height:.98;font-weight:900;letter-spacing:-.035em}
.big{font-size:70px;line-height:1.06;font-weight:900;letter-spacing:-.02em}
.mid{font-size:40px;line-height:1.22;font-weight:700;color:#e9e9ef}
.small{font-size:26px;color:#a9a9b4;line-height:1.4}
.gold{color:#f5b301}.red{color:#ef4444}.cyan{color:#22d3ee}.green{color:#22c55e}
.grad{background:linear-gradient(92deg,#f5b301,#fb7185);-webkit-background-clip:text;background-clip:text;color:transparent}
.rule{width:104px;height:6px;border-radius:99px;background:linear-gradient(90deg,#f5b301,#fb7185);margin:26px 0}
.rule.c{margin-left:auto;margin-right:auto}
.progress{position:absolute;left:84px;right:84px;bottom:44px;height:4px;border-radius:99px;background:rgba(255,255,255,.08)}
.progress>i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#f5b301,#22d3ee)}
.heart{width:560px;height:3px;background:linear-gradient(90deg,#ef4444,#fb7185);border-radius:99px;transform-origin:left center;margin:30px auto}
.count{font-size:136px;font-weight:900;letter-spacing:-.045em;line-height:.98}
.lbl{color:#9ca3af;font-size:22px;margin-top:8px;letter-spacing:.04em}
.cards{display:flex;gap:26px;margin-top:14px;width:100%}
.card{flex:1;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.10);border-radius:22px;padding:30px;text-align:left}
.card .num{font-size:40px;font-weight:900;color:#f5b301;letter-spacing:-.02em;margin-bottom:12px}
.card h3{font-size:30px;margin-bottom:8px}
.card p{color:#b7b7c2;font-size:20px;line-height:1.4}
.quote{font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:52px;line-height:1.24;max-width:23ch}
.word{display:inline-block;margin-right:.26em}
.mcq{margin-top:16px;display:flex;flex-direction:column;gap:16px;width:900px;max-width:100%}
.opt{font-size:30px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.13);border-radius:16px;padding:18px 24px;text-align:left;transition:none}
.opt.right{background:rgba(34,197,94,.16);border-color:#22c55e;box-shadow:0 0 0 1px #22c55e inset}
.opt .tick{float:right;font-weight:900;color:#22c55e;opacity:0}
.opt.right .tick{opacity:1}
`;

function sceneHtml(s) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<div class="stage ${s.center === false ? '' : 'center'}">
${s.body}
<div class="progress"><i></i></div>
</div>
<script>
(function(){
  function clamp(x){return Math.max(0,Math.min(1,x));}
  function seek(p){
    p=clamp(p);
    document.querySelectorAll('[data-at]').forEach(function(el){
      var at=parseFloat(el.dataset.at||'0'), d=parseFloat(el.dataset.dur||'0.32');
      var lp=clamp((p-at)/d);
      el.style.opacity=lp;
      var tr=el.dataset.tr||'y';
      if(tr==='x') el.style.transform='translateX('+((1-lp)*46)+'px)';
      else if(tr==='scale') el.style.transform='scale('+(0.82+lp*0.18)+')';
      else if(tr==='none') el.style.transform='none';
      else el.style.transform='translateY('+((1-lp)*26)+'px)';
    });
    var bar=document.querySelector('.progress>i'); if(bar) bar.style.width=(p*100)+'%';
    ${s.tick || ''}
  }
  window.__seek=seek; seek(0);
})();
</script></body></html>`;
}

const words = (text, start, step) =>
  text.split(/\s+/).filter(Boolean).map((w, i) =>
    `<span class="word" data-at="${(start + i * step).toFixed(3)}">${esc(w)}</span>`).join('');

const SCENES = [
  {
    name: 'hook', min: 8,
    narration: "261 BCE. In eastern India, one kingdom refused to kneel. The war that followed would break the man who won it.",
    body: `
      <div class="kicker" data-at="0.01">261 BCE</div>
      <div class="huge" data-at="0.08"><span class="red">Kalinga</span> refused&nbsp;to&nbsp;kneel.</div>
      <div class="heart" data-at="0.02" data-dur="0.85" data-tr="none" style="transform:scaleX(0)"></div>
      <div class="mid" data-at="0.46">The war that followed broke the man who won&nbsp;it.</div>`,
    tick: `var h=document.querySelector('.heart'); if(h){ h.style.transform='scaleX('+clamp((p-0.02)/0.86)+')'; h.style.opacity=0.35+0.65*Math.abs(Math.sin(p*22)); }`,
  },
  {
    name: 'title', min: 5,
    narration: "Ashoka. The emperor who chose conscience over conquest.",
    body: `
      <div class="kicker" data-at="0.01">The Emperor</div>
      <div class="huge grad" data-at="0.06">ASHOKA</div>
      <div class="rule c" data-at="0.28"></div>
      <div class="mid" data-at="0.40">Conscience over conquest.</div>`,
  },
  {
    name: 'war', min: 10,
    narration: "Kalinga was rich, independent and proud. Ashoka's armies crushed it — but victory came with a body count no throne could justify.",
    body: `
      <div class="kicker" data-at="0.01">The War</div>
      <div class="big" data-at="0.06">One kingdom stood <span class="gold">independent</span>.</div>
      <div class="mid" data-at="0.40" style="margin-top:22px">Ashoka's armies <span class="red">crushed</span> Kalinga.</div>
      <div class="mid" data-at="0.66" style="margin-top:14px" class="small">But victory had a price.</div>`,
  },
  {
    name: 'cost', min: 9,
    narration: "The edicts record it plainly. Over one hundred thousand dead. One hundred and fifty thousand taken away.",
    body: `
      <div class="kicker" data-at="0.01">The Cost</div>
      <div class="count red" id="k1">0</div>
      <div class="lbl" data-at="0.04">killed</div>
      <div class="count gold" id="k2" style="font-size:104px;margin-top:30px">0</div>
      <div class="lbl" data-at="0.04">taken away</div>`,
    tick: `var a=document.getElementById('k1'), b=document.getElementById('k2');
      if(a) a.textContent=Math.round(100000*clamp((p-0.10)/0.42)).toLocaleString('en-US');
      if(b) b.textContent=Math.round(150000*clamp((p-0.46)/0.42)).toLocaleString('en-US');`,
  },
  {
    name: 'quote', min: 11,
    narration: "In Rock Edict Thirteen he writes: the slaughter, the death, the deportation — weighed heavily on the Beloved of the Gods. This is a king, confessing.",
    body: `
      <div class="kicker" data-at="0.01">Rock Edict XIII</div>
      <div class="quote">${words('The slaughter, the death, the deportation — weighed heavily on the Beloved of the Gods.', 0.10, 0.045)}</div>
      <div class="mid" data-at="0.66" style="margin-top:28px;color:#9ca3af;font-size:28px">— Ashoka, on Kalinga</div>`,
  },
  {
    name: 'turn', min: 11,
    narration: "So he changed course. Ahimsa, non-violence. Tolerance for every sect. And welfare: roads, wells, hospitals. Power, redirected.",
    center: false,
    body: `
      <div class="kicker" data-at="0.01" style="text-align:center">The Turn</div>
      <div class="cards">
        <div class="card" data-at="0.10" data-tr="scale"><div class="num">01</div><h3>Ahimsa</h3><p>Non-violence as state policy.</p></div>
        <div class="card" data-at="0.26" data-tr="scale"><div class="num">02</div><h3>Tolerance</h3><p>Respect for every sect.</p></div>
        <div class="card" data-at="0.42" data-tr="scale"><div class="num">03</div><h3>Welfare</h3><p>Roads, wells, hospitals.</p></div>
      </div>`,
  },
  {
    name: 'legacy', min: 10,
    narration: "His Dhamma crossed borders — to Sri Lanka, to Central Asia, to the Greek world. The lion capital still stands on India's emblem today.",
    body: `
      <div class="kicker" data-at="0.01">The Legacy</div>
      <div class="big" data-at="0.06">Dhamma crossed <span class="grad">borders</span>.</div>
      <div class="mid" data-at="0.38" style="margin-top:22px"><span class="cyan">Sri Lanka</span> · <span class="gold">Central Asia</span> · the <span class="cyan">Greek world</span></div>
      <div class="mid" data-at="0.62" style="margin-top:14px;color:#9ca3af;font-size:30px">The lion capital still stands on India's emblem.</div>`,
  },
  {
    name: 'question', min: 9,
    narration: "Quick check. What did Ashoka do after Kalinga? ... He embraced Dhamma. Not conquest — conscience.",
    body: `
      <div class="kicker" data-at="0.01">Quick Check</div>
      <div class="mid" data-at="0.08" style="font-size:36px;max-width:920px">What did Ashoka do after Kalinga?</div>
      <div class="mcq">
        <div class="opt" data-at="0.22" data-tr="x">A. Built a larger army</div>
        <div class="opt" id="optB" data-at="0.30" data-tr="x">B. Embraced Dhamma <span class="tick">✓</span></div>
        <div class="opt" data-at="0.38" data-tr="x">C. Abandoned India</div>
      </div>`,
    tick: `var b=document.getElementById('optB'); if(b){ if(p>0.58) b.classList.add('right'); else b.classList.remove('right'); }`,
  },
  {
    name: 'close', min: 5,
    narration: "History isn't just dates. It's decisions. vlymbooq.",
    body: `
      <div class="huge grad" data-at="0.04">History isn't dates.</div>
      <div class="huge" data-at="0.26" style="margin-top:6px">It's <span class="gold">decisions</span>.</div>
      <div class="kicker" data-at="0.60" style="margin-top:40px">vlymbooq</div>`,
  },
];

async function main() {
  const outDir = path.resolve(String(arg('out', 'out/teaser-ashoka')));
  const fps = parseInt(arg('fps', '24'), 10) || 24;
  const tts = String(arg('tts', 'sapi'));
  const width = 1280, height = 720;
  const framesRoot = path.join(outDir, 'frames');
  const clipsDir = path.join(outDir, 'clips');
  fs.mkdirSync(framesRoot, { recursive: true });
  fs.mkdirSync(clipsDir, { recursive: true });

  // Piper: synthesize every scene in one batch so the voice loads once and is
  // downloaded on first use (same wrapper the lecture renderer uses).
  let piperAudio = null;
  if (tts === 'piper') {
    const pdir = path.join(outDir, 'vo');
    fs.mkdirSync(pdir, { recursive: true });
    const input = path.join(outDir, 'narration.json');
    fs.writeFileSync(input, JSON.stringify({ texts: SCENES.map((s) => s.narration) }, null, 1));
    const voice = String(arg('voice', process.env.PIPER_VOICE || 'en_US-lessac-medium'));
    const dataDir = process.env.PIPER_DATA_DIR || path.join(process.cwd(), '.cache', 'piper');
    const py = process.env.PYTHON || 'python3';
    const r = spawnSync(py, ['scripts/film/piper-tts.py', '--input', input, '--out-dir', pdir,
      '--voice', voice, '--data-dir', dataDir], { cwd: process.cwd(), stdio: 'inherit', env: process.env });
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error('piper batch failed (' + r.status + ')');
    const durs = JSON.parse(fs.readFileSync(path.join(pdir, 'durations.json'), 'utf8')).durations;
    piperAudio = SCENES.map((_, i) => ({ file: path.join(pdir, 'audio-' + String(i).padStart(4, '0') + '.wav'), duration: durs[i] || 0 }));
  }

  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const clips = [];
  let total = 0;
  try {
    for (let i = 0; i < SCENES.length; i++) {
      const s = SCENES[i];
      const dir = path.join(framesRoot, String(i).padStart(2, '0'));
      fs.mkdirSync(dir, { recursive: true });
      await page.setContent(sceneHtml(s), { waitUntil: 'load' });

      // Narration first, so the scene lasts exactly as long as the voice.
      let wav = path.join(dir, 'voice.wav'), audioDur = 0;
      try {
        if (piperAudio) { wav = piperAudio[i].file; audioDur = piperAudio[i].duration || ffprobeDuration(wav); }
        else if (tts === 'sapi') { sapi(s.narration, wav); audioDur = ffprobeDuration(wav); }
        else throw new Error('tts=none');
      } catch (e) {
        console.error('  tts failed (' + s.name + '): ' + e.message);
        silentWav(wav, Math.max(s.min || 5, s.narration.split(/\s+/).length / 2.5));
        audioDur = ffprobeDuration(wav);
      }
      const duration = Math.max(s.min || 4, audioDur + 0.55);
      const n = Math.max(2, Math.round(fps * duration));
      for (let f = 0; f < n; f++) {
        await page.evaluate((x) => window.__seek(x), n === 1 ? 1 : f / (n - 1));
        await page.screenshot({ path: path.join(dir, String(f).padStart(5, '0') + '.png') });
      }
      const clip = path.join(clipsDir, 'scene-' + String(i).padStart(2, '0') + '.mp4');
      sh('ffmpeg', ['-y', '-framerate', String(fps), '-i', path.join(dir, '%05d.png'), '-i', wav,
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2', '-shortest', clip]);
      clips.push(clip);
      total += duration;
      console.log('  ' + s.name + ': ' + duration.toFixed(1) + 's (' + n + ' frames)');
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    }
  } finally {
    await browser.close();
  }

  const listFile = path.join(outDir, 'clips.txt');
  fs.writeFileSync(listFile, clips.map((c) => "file '" + path.resolve(c).replace(/'/g, "'\\''") + "'").join('\n') + '\n');
  const outFile = path.join(outDir, 'teaser.mp4');
  sh('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', outFile]);
  const dur = ffprobeDuration(outFile);
  console.log('DONE ' + outFile + ' (' + dur.toFixed(1) + 's, ' + SCENES.length + ' scenes)');
  return { video: outFile, durationSec: dur };
}

main().catch((e) => { console.error(e); process.exit(1); });