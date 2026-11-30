'use strict';
/**
 * teaser.js — cinematic topic videos (a "hook", not a whole lecture).
 *
 * Visuals are built as a deterministic HTML timeline: window.__seek(p) drives a
 * camera push-in, parallax, kinetic type, particle drift, cartoon draw-on and a
 * dip-to-black, so Playwright can screenshot exact frames for the whole scene.
 * The lesson's own passage cartoons are reused (extracted by keyword), and the
 * final cut gets a film grade, grain and a low ambient score.
 *
 * Runs on CI:  node scripts/lesson-video/teaser.js --next --tts piper
 *              node scripts/lesson-video/teaser.js --topic ashoka-kalinga --tts piper
 *              node scripts/lesson-video/teaser.js --remaining
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { sapi, silentWav, ffprobeDuration } = require('./render');

const ROOT = path.resolve(__dirname, '..', '..');
const STATE = path.join(ROOT, 'data', 'teaser-state.json');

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

// ------------------------------------------------------- lesson cartoons
// Remove the lesson's baked-in section caption (e.g. "4. Mahajanapadas and the
// Rise of Magadha") from a cartoon: at video scale it reads as leftover
// textbook metadata and cheapens the frame.
function stripSectionTitle(svg) {
  return String(svg || '').replace(/<text([^>]*)>([\s\S]*?)<\/text>/g, (m, attrs, inner) =>
    /^\s*\d+\.\s/.test(String(inner).replace(/<[^>]+>/g, '')) ? '' : m);
}

const CARTOON_RE = /<figure class="passage-cartoon"[\s\S]*?<\/figure>/g;
const cartoonCache = {};
function lessonCartoon(lessonRel, keyword) {
  if (!keyword) return '';
  if (!cartoonCache[lessonRel]) cartoonCache[lessonRel] = fs.readFileSync(path.join(ROOT, lessonRel), 'utf8');
  const html = cartoonCache[lessonRel];
  const figs = html.match(CARTOON_RE) || [];
  const re = new RegExp(keyword, 'i');
  const blk = figs.find((b) => re.test(b));
  if (!blk) { console.error('  no cartoon matching /' + keyword + '/ in ' + lessonRel); return ''; }
  const svg = stripSectionTitle((blk.match(/<svg[\s\S]*?<\/svg>/) || [''])[0]);
  return svg.replace(/<svg\b([^>]*?)\/?>/i, (m, a) => {
    const clean = a.replace(/\s(width|height|class)="[^"]*"/gi, '').replace(/\sviewBox="[^"]*"/gi, '');
    const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 560 320';
    return '<svg class="draw" viewBox="' + vb + '" preserveAspectRatio="xMidYMid meet" ' + clean + '>';
  });
}

function stripSvg(svg) {
  if (!svg) return '';
  const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 560 320';
  return stripSectionTitle(svg).replace(/<svg\b([^>]*?)\/?>/i, (m, a) => {
    const clean = a.replace(/\s(width|height|class|viewBox|preserveAspectRatio)="[^"]*"/gi, '');
    return '<svg class="draw" viewBox="' + vb + '" preserveAspectRatio="xMidYMid meet" ' + clean + '>';
  });
}

// ------------------------------------------------------- beat "modes"
// Pick a demonstration style from the text so the film is not cartoon-only.
function extractYears(text) {
  const out = [];
  const re = /\b(?:c\.\s*)?(1\d{3}|20\d{2}|\d{1,3})\s*(BCE|BC|CE|AD)\b|\b(1\d{3}|20\d{2})\b/gi;
  let m;
  while ((m = re.exec(text))) { out.push(String(m[0]).replace(/\s+/g, ' ').trim()); if (out.length >= 4) break; }
  return Array.from(new Set(out));
}
function extractStats(text) {
  const out = [];
  const re = /\b(\d[\d,.]*)\s*(%|crore|lakh|million|billion|km|kg|tonnes|years?|dinaras?)\b/gi;
  let m;
  while ((m = re.exec(text))) { out.push({ value: m[1], unit: m[2] }); if (out.length >= 3) break; }
  return out;
}
function pickMode(text) {
  const t = String(text || '');
  if (extractYears(t).length >= 2) return 'timeline';
  const cmp = t.split(/\b(?:whereas|while|but|versus|vs\.?|compared\s+(?:to|with))\b/i).map((x) => x.trim()).filter(Boolean);
  if (cmp.length >= 2 && cmp[0].length > 24 && cmp.slice(1).join(' ').length > 24) return 'compare';
  if (extractStats(t).length >= 2) return 'stat';
  const steps = t.split(/\s*;\s*|\s+→\s+|\s+(?:then|next|finally|first)\s+/i).map((x) => x.trim()).filter(Boolean);
  if (steps.length >= 2 && steps.length <= 5) return 'flow';
  return 'visual';
}

// Build a cinematic film for ONE chapter of a lesson: every bullet, table and
// cartoon in that chapter becomes a scene, so it is a real lesson, not a hook.
function buildLessonScenes(rel, chapterFilter) {
  const { parseLesson } = require('../lib/lesson-doc');
  const { planLesson } = require('./plan');
  const { status } = require('./audit-gate');
  const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const doc = parseLesson(html, { rel });
  const gate = status(rel, doc);
  if (!gate.eligible && !process.argv.includes('--allow-unaudited')) {
    throw new Error('refusing to film an unaudited lesson: ' + gate.reasons.join('; '));
  }
  const plan = planLesson(doc, {});
  const groups = [];
  let cur = null;
  for (const s of plan.slides) {
    if (s.kind === 'section' && s.level === 2) { cur = { heading: s.heading, slides: [] }; groups.push(cur); }
    if (!cur) { cur = { heading: 'Introduction', slides: [] }; groups.push(cur); }
    cur.slides.push(s);
  }
  const want = String(chapterFilter || '').toLowerCase();
  const chosen = want === 'all' ? groups
    : [groups.find((x) => want && x.heading.toLowerCase().includes(want)) || groups[1] || groups[0]];

  const { sentences } = require('./plan');
  const scenes = [];
  for (const g of chosen) {
    // Art available per section (h3) and a chapter-level thematic fallback.
    const sectionArt = {};
    let chapterSvg = '';
    for (const s of g.slides) {
      if (s.kind === 'cartoon' && s.svg) {
        if (!sectionArt[s.section]) sectionArt[s.section] = s.svg;
        if (!chapterSvg) chapterSvg = s.svg;
      }
    }
    scenes.push({ kind: 'split', kicker: 'Chapter', headline: g.heading, grad: true, lines: [], narration: g.heading + '.', min: 4.5 });
    const chunkSent = (text, max) => {
      const ss = sentences(text), out = []; let cur = '';
      for (const x of ss) {
        const wx = x.split(/\s+/).filter(Boolean);
        if (wx.length > max) {
          if (cur) { out.push(cur); cur = ''; }
          for (let i = 0; i < wx.length; i += max) out.push(wx.slice(i, i + max).join(' '));
          continue;
        }
        if (cur && (cur + ' ' + x).split(/\s+/).length > max) { out.push(cur); cur = ''; }
        cur = cur ? cur + ' ' + x : x;
      }
      if (cur) out.push(cur);
      return out.length ? out : [String(text || '')];
    };
    const CAMS = [
      { zoom: 0.05, cam: [0, 0] }, { zoom: 0.12, cam: [-40, 10] }, { zoom: 0.14, cam: [40, -10] },
      { zoom: 0.10, cam: [0, 25] }, { zoom: 0.16, cam: [-25, -20] }, { zoom: 0.09, cam: [25, 20] }
    ];
    let beat = 0;
    for (const s of g.slides) {
      if (s.kind === 'title' || s.kind === 'takeaways') continue;
      if (s.kind === 'section') {
        // A short card for every subsection keeps the rhythm visual.
        if (s.level > 2) scenes.push({ kind: 'split', kicker: 'Section', headline: s.heading, lines: [], narration: s.heading + '.', min: 2.5 });
        continue;
      }
      if (s.kind === 'cartoon') continue;
      const nar = s.narration || s.heading || '';
      if (s.table) { scenes.push({ kind: 'content', chapter: g.heading, heading: s.heading, bullets: [], table: s.table, svg: '', narration: nar, min: 4 }); continue; }
      const art = sectionArt[s.section] || chapterSvg || '';
      // One beat per ~22 words => ~8s scenes, each with a different camera.
      for (const chunk of chunkSent(nar, 22)) {
        const c = CAMS[beat++ % CAMS.length];
        const mode = pickMode(chunk);
        const base = { chapter: g.heading, heading: s.heading, narration: chunk, min: 4, zoom: c.zoom, cam: c.cam };
        if (mode === 'timeline') {
          scenes.push(Object.assign({}, base, { kind: 'timeline', years: extractYears(chunk) }));
        } else if (mode === 'stat') {
          scenes.push(Object.assign({}, base, { kind: 'stat', stats: extractStats(chunk) }));
        } else if (mode === 'compare') {
          const parts = chunk.split(/\b(?:whereas|while|but|versus|vs\.?|compared\s+(?:to|with))\b/i).map((x) => x.trim()).filter(Boolean);
          scenes.push(Object.assign({}, base, { kind: 'compare', left: parts[0], right: parts.slice(1).join(' — ') }));
        } else if (mode === 'flow') {
          const steps = chunk.split(/\s*;\s*|\s+→\s+|\s+(?:then|next|finally|first)\s+/i).map((x) => x.trim()).filter(Boolean);
          scenes.push(Object.assign({}, base, { kind: 'flow', steps: steps }));
        } else if (art) {
          scenes.push(Object.assign({}, base, { kind: 'visual', svg: stripSvg(art), captions: sentences(chunk).slice(0, 4) }));
        } else {
          scenes.push(Object.assign({}, base, { kind: 'content', bullets: sentences(chunk).slice(0, 4), table: null, svg: s.svg ? stripSvg(s.svg) : '', min: 3.5 }));
        }
      }
    }
  }
  const heading = chosen.length === 1 ? chosen[0].heading : 'Full lesson';
  return { heading, scenes, coverage: plan.coverage };
}

// ------------------------------------------------------- tiny icon set
const I = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';
const ICONS = {
  dove: `<svg class="draw" data-art-at="0.22" viewBox="0 0 120 120" ${I} stroke="#22d3ee" stroke-width="5"><path d="M58 34 C70 20 96 22 104 42 C112 62 98 80 78 80 C72 90 58 92 50 84 C40 90 26 84 28 72 C16 72 10 58 18 50 C26 42 38 44 44 52 C46 42 50 38 58 34 Z"/><path d="M58 34 L58 22 L70 26"/><circle cx="86" cy="44" r="2.6" fill="#22d3ee" stroke="none"/></svg>`,
  lotus: `<svg class="draw" data-art-at="0.26" viewBox="0 0 120 120" ${I} stroke="#f5b301" stroke-width="5"><path d="M60 34 C50 50 50 70 60 84 C70 70 70 50 60 34 Z"/><path d="M60 84 C46 78 30 80 20 90 C32 100 50 98 60 84 Z"/><path d="M60 84 C74 78 90 80 100 90 C88 100 70 98 60 84 Z"/><path d="M60 84 C56 94 54 102 56 108 C62 104 64 96 60 84 Z"/></svg>`,
  well: `<svg class="draw" data-art-at="0.30" viewBox="0 0 120 120" ${I} stroke="#22d3ee" stroke-width="5"><path d="M30 52 L90 52 L82 104 L38 104 Z"/><path d="M30 52 L38 42 L82 42 L90 52"/><path d="M42 18 L78 18 M60 18 L60 42"/><path d="M60 42 L60 58"/><circle cx="60" cy="64" r="6"/><path d="M42 80 C50 88 70 88 78 80"/></svg>`,
  grid: `<svg class="draw" data-art-at="0.22" viewBox="0 0 120 120" ${I} stroke="#22d3ee" stroke-width="5"><rect x="22" y="22" width="76" height="76" rx="6"/><path d="M22 48 L98 48 M22 74 L98 74 M48 22 L48 98 M74 22 L74 98"/></svg>`,
  drop: `<svg class="draw" data-art-at="0.26" viewBox="0 0 120 120" ${I} stroke="#22d3ee" stroke-width="5"><path d="M60 20 C80 48 92 66 92 80 C92 98 78 108 60 108 C42 108 28 98 28 80 C28 66 40 48 60 20 Z"/><path d="M46 82 C50 90 60 92 68 88"/></svg>`,
  brick: `<svg class="draw" data-art-at="0.30" viewBox="0 0 120 120" ${I} stroke="#f5b301" stroke-width="5"><rect x="18" y="30" width="84" height="62" rx="4"/><path d="M18 51 L102 51 M18 72 L102 72 M46 30 L46 51 M74 51 L74 72 M46 72 L46 93"/></svg>`,
  zero: `<svg class="draw" data-art-at="0.22" viewBox="0 0 120 120" ${I} stroke="#f5b301" stroke-width="6"><ellipse cx="60" cy="60" rx="30" ry="40"/></svg>`,
  book: `<svg class="draw" data-art-at="0.26" viewBox="0 0 120 120" ${I} stroke="#22d3ee" stroke-width="5"><path d="M60 30 C46 20 26 20 18 26 L18 92 C26 86 46 86 60 96 C74 86 94 86 102 92 L102 26 C94 20 74 20 60 30 Z"/><path d="M60 30 L60 96"/></svg>`,
  star: `<svg class="draw" data-art-at="0.30" viewBox="0 0 120 120" ${I} stroke="#f5b301" stroke-width="5"><path d="M60 18 L74 48 L106 52 L82 74 L88 106 L60 90 L32 106 L38 74 L14 52 L46 48 Z"/></svg>`,
};

// ------------------------------------------------------- topics
const TOPICS = {
  'ashoka-kalinga': {
    tag: 'teaser-ashoka',
    lesson: 'upsc/course/mains-gs1/lesson-ancient-india.html',
    scenes: [
      { kind: 'hook', kicker: '261 BCE', headline: '<span class="red">Kalinga</span> refused&nbsp;to&nbsp;kneel.', sub: 'The war that followed broke the man who won it.', narration: '261 BCE. In eastern India, one kingdom refused to kneel. The war that followed would break the man who won it.' },
      { kind: 'split', kicker: 'The Emperor', headline: 'ASHOKA', grad: true, lines: ['Conscience over conquest.'], cartoon: 'ASHOKA', narration: 'Ashoka. The emperor who chose conscience over conquest.' },
      { kind: 'split', kicker: 'The War', headline: 'One kingdom stood <span class="gold">independent</span>.', lines: ['Ashoka\u2019s armies <span class="red">crushed</span> Kalinga.', 'Victory had a price.'], cartoon: 'SIEGE', narration: 'Kalinga was rich, independent and proud. Ashoka\u2019s armies crushed it \u2014 but victory came with a body count no throne could justify.' },
      { kind: 'stats', kicker: 'The Cost', stats: [{ value: 100000, label: 'killed', cls: 'red' }, { value: 150000, label: 'taken away', cls: 'gold' }], narration: 'The edicts record it plainly. Over one hundred thousand dead. One hundred and fifty thousand taken away.' },
      { kind: 'quote', kicker: 'Rock Edict XIII', quote: 'The slaughter, the death, the deportation \u2014 weighed heavily on the Beloved of the Gods.', by: '\u2014 Ashoka, on Kalinga', cartoon: 'Edict', narration: 'In Rock Edict Thirteen he writes: the slaughter, the death, the deportation \u2014 weighed heavily on the Beloved of the Gods. This is a king, confessing.' },
      { kind: 'cards', kicker: 'The Turn', cards: [{ icon: 'dove', title: 'Ahimsa', text: 'Non-violence as policy.' }, { icon: 'lotus', title: 'Tolerance', text: 'Respect for every sect.' }, { icon: 'well', title: 'Welfare', text: 'Roads, wells, hospitals.' }], narration: 'So he changed course. Ahimsa, non-violence. Tolerance for every sect. And welfare: roads, wells, hospitals. Power, redirected.' },
      { kind: 'split', kicker: 'The Legacy', headline: 'Dhamma crossed <span class="grad">borders</span>.', lines: ['<span class="cyan">Sri Lanka</span> \u00b7 <span class="gold">Central Asia</span> \u00b7 the <span class="cyan">Greek world</span>', 'The lion capital still stands on India\u2019s emblem.'], cartoon: 'ASHOKA', narration: 'His Dhamma crossed borders \u2014 to Sri Lanka, to Central Asia, to the Greek world. The lion capital still stands on India\u2019s emblem today.' },
      { kind: 'mcq', kicker: 'Quick Check', q: 'What did Ashoka do after Kalinga?', options: ['Built a larger army', 'Embraced Dhamma', 'Abandoned India'], answer: 1, narration: 'Quick check. What did Ashoka do after Kalinga? ... He embraced Dhamma. Not conquest \u2014 conscience.' },
      { kind: 'close', lines: ['History isn\u2019t dates.', 'It\u2019s <span class="gold">decisions</span>.'], mark: 'vlymbooq', narration: 'History isn\u2019t just dates. It\u2019s decisions. vlymbooq.' },
    ],
  },
  'indus-cities': {
    tag: 'teaser-indus',
    lesson: 'upsc/course/mains-gs1/lesson-ancient-india.html',
    scenes: [
      { kind: 'hook', kicker: '2500 BCE', headline: 'A city on a <span class="cyan">grid</span>.', sub: 'With drains some cities still envy.', narration: '2500 BCE. A city laid out on a perfect grid, with covered drains running under the streets.' },
      { kind: 'split', kicker: 'The Plan', headline: 'MOHENJO-DARO', grad: true, lines: ['North\u2013south and east\u2013west streets.', 'A citadel above a lower town.'], cartoon: 'Citadel', narration: 'Mohenjo-daro. Streets ran north to south and east to west, with a raised citadel above the lower town.' },
      { kind: 'cards', kicker: 'The Engineering', cards: [{ icon: 'grid', title: 'Grid streets', text: 'Aligned, wide, planned.' }, { icon: 'drop', title: 'Covered drains', text: 'House to street to soak-pit.' }, { icon: 'brick', title: 'Standard bricks', text: 'Same ratio, everywhere.' }], narration: 'Grid streets. Covered drains connecting every house to the street. And bricks cut to one standard ratio across a thousand kilometres.' },
      { kind: 'split', kicker: 'The Great Bath', headline: 'Water at the <span class="cyan">centre</span>.', lines: ['A tank sealed with bitumen.', 'Steps down on every side.'], cartoon: 'Grid Streets', narration: 'At the centre, the Great Bath: a tank sealed with bitumen, with steps down on every side.' },
      { kind: 'split', kicker: 'The Decline', headline: 'The cities <span class="red">emptied</span>.', lines: ['Rivers shifted; trade thinned.', 'The script remains unread.'], cartoon: 'Standard Bricks', narration: 'Then the rivers shifted and the trade thinned. The cities emptied \u2014 and their script is still unread.' },
      { kind: 'mcq', kicker: 'Quick Check', q: 'What defines an Indus city?', options: ['Temple pyramids', 'Grid streets and covered drains', 'Iron weapons'], answer: 1, narration: 'Quick check. What defines an Indus city? Grid streets and covered drains.' },
      { kind: 'close', lines: ['Cities that planned', 'for <span class="gold">people</span>.'], mark: 'vlymbooq', narration: 'Cities that planned for people. vlymbooq.' },
    ],
  },
  'gupta-golden-age': {
    tag: 'teaser-gupta',
    lesson: 'upsc/course/mains-gs1/lesson-ancient-india.html',
    scenes: [
      { kind: 'hook', kicker: '320\u2013550 CE', headline: 'Zero. Decimal. <span class="gold">Gold.</span>', sub: 'The age India still calls golden.', narration: '320 to 550 CE. Zero, the decimal place, and gold. The age India still calls golden.' },
      { kind: 'split', kicker: 'The Science', headline: 'GUPTA INDIA', grad: true, lines: ['Aryabhata\u2019s Aryabhatiya, 499 CE.', 'Place value and the zero sign.'], cartoon: 'Archer Type', narration: 'Aryabhata\u2019s Aryabhatiya in 499 CE set out place value and the zero sign.' },
      { kind: 'cards', kicker: 'The Achievements', cards: [{ icon: 'zero', title: 'Zero', text: 'A number, not a gap.' }, { icon: 'star', title: 'Astronomy', text: 'Eclipses, planetary motion.' }, { icon: 'book', title: 'Nalanda', text: 'A university of the world.' }], narration: 'Zero became a number. Astronomers tracked the planets. And Nalanda drew students from across Asia.' },
      { kind: 'split', kicker: 'The Art', headline: 'Stone into <span class="gold">poetry</span>.', lines: ['Temples at Deogarh and Udayagiri.', 'Kalidasa\u2019s plays and verse.'], cartoon: 'Var\u0101ha Relief', narration: 'Temples at Deogarh and Udayagiri turned stone into poetry, while Kalidasa wrote plays and verse.' },
      { kind: 'mcq', kicker: 'Quick Check', q: 'Who wrote the Aryabhatiya?', options: ['Varahamihira', 'Aryabhata', 'Brahmagupta'], answer: 1, narration: 'Quick check. Who wrote the Aryabhatiya? Aryabhata.' },
      { kind: 'close', lines: ['An age that', 'counted <span class="gold">everything</span>.'], mark: 'vlymbooq', narration: 'An age that counted everything. vlymbooq.' },
    ],
  },
  'vedic-society': {
    tag: 'teaser-vedic',
    lesson: 'upsc/course/mains-gs1/lesson-ancient-india.html',
    scenes: [
      { kind: 'hook', kicker: '1500 BCE', headline: 'Hymns before <span class="gold">writing</span>.', sub: 'The Vedas were remembered, not written.', narration: '1500 BCE. Long before writing, the Vedas were remembered and recited.' },
      { kind: 'split', kicker: 'The Society', headline: 'RIGVEDIC INDIA', grad: true, lines: ['Tribes led by a <span class="gold">rajan</span>.', 'Cattle, ritual and the hymn.'], cartoon: 'Yajna', narration: 'Rigvedic India. Tribes led by a rajan, a world of cattle, ritual and the hymn.' },
      { kind: 'cards', kicker: 'The Varna', cards: [{ icon: 'book', title: 'Brahmana', text: 'The priest and the hymn.' }, { icon: 'star', title: 'Kshatriya', text: 'The warrior and the king.' }, { icon: 'grid', title: 'Vaishya', text: 'Herder, farmer, trader.' }], narration: 'Society divided into varnas: the brahmana priest, the kshatriya warrior, the vaishya herder and trader.' },
      { kind: 'mcq', kicker: 'Quick Check', q: 'Which Veda is the oldest?', options: ['Samaveda', 'Rigveda', 'Atharvaveda'], answer: 1, narration: 'Quick check. Which Veda is oldest? The Rigveda.' },
      { kind: 'close', lines: ['A world held', 'in <span class="gold">memory</span>.'], mark: 'vlymbooq', narration: 'A world held in memory. vlymbooq.' },
    ],
  },
  'mahajanapadas': {
    tag: 'teaser-mahajanapadas',
    lesson: 'upsc/course/mains-gs1/lesson-ancient-india.html',
    scenes: [
      { kind: 'hook', kicker: '600 BCE', headline: 'Sixteen states. <span class="gold">One rises</span>.', sub: 'Iron, coins, and a new kind of war.', narration: '600 BCE. Sixteen states. Iron, coins, and a new kind of war.' },
      { kind: 'split', kicker: 'The Map', headline: 'MAHAJANAPADAS', grad: true, lines: ['Sixteen territorial states.', 'Magadha wins the long game.'], cartoon: 'SIEGE', narration: 'The mahajanapadas: sixteen territorial states, and Magadha wins the long game.' },
      { kind: 'cards', kicker: 'Why Magadha', cards: [{ icon: 'brick', title: 'Iron', text: 'Mines and better weapons.' }, { icon: 'drop', title: 'Rivers', text: 'Ganga and Son trade routes.' }, { icon: 'star', title: 'Elephants', text: 'A war machine of the age.' }], narration: 'Why Magadha? Iron mines, the Ganga and Son routes, and a battle-winning elephant corps.' },
      { kind: 'mcq', kicker: 'Quick Check', q: 'Which state rose to empire?', options: ['Kosala', 'Magadha', 'Avanti'], answer: 1, narration: 'Quick check. Which state rose to empire? Magadha.' },
      { kind: 'close', lines: ['From sixteen states,', 'one <span class="gold">empire</span>.'], mark: 'vlymbooq', narration: 'From sixteen states, one empire. vlymbooq.' },
    ],
  },
  'buddhism': {
    tag: 'teaser-buddhism',
    lesson: 'upsc/course/mains-gs1/lesson-ancient-india.html',
    scenes: [
      { kind: 'hook', kicker: '528 BCE', headline: 'A prince walks <span class="cyan">away</span>.', sub: 'And returns with a middle path.', narration: '528 BCE. A prince walks away from his palace, and returns with a middle path.' },
      { kind: 'split', kicker: 'The Teaching', headline: 'THE MIDDLE PATH', grad: true, lines: ['The Four Noble Truths.', 'The Eightfold Path.'], cartoon: 'SCHISM', narration: 'The teaching: the Four Noble Truths, and the Eightfold Path between indulgence and denial.' },
      { kind: 'cards', kicker: 'The Three Jewels', cards: [{ icon: 'lotus', title: 'Buddha', text: 'The awakened teacher.' }, { icon: 'book', title: 'Dhamma', text: 'The teaching itself.' }, { icon: 'dove', title: 'Sangha', text: 'The community of monks.' }], narration: 'The three jewels: the Buddha, the Dhamma, and the Sangha.' },
      { kind: 'mcq', kicker: 'Quick Check', q: 'Where did the Buddha attain enlightenment?', options: ['Lumbini', 'Bodh Gaya', 'Sarnath'], answer: 1, narration: 'Quick check. Where did the Buddha attain enlightenment? Bodh Gaya.' },
      { kind: 'close', lines: ['One mind,', 'a <span class="gold">middle way</span>.'], mark: 'vlymbooq', narration: 'One mind, a middle way. vlymbooq.' },
    ],
  },
  'mauryan-admin': {
    tag: 'teaser-mauryan-admin',
    lesson: 'upsc/course/mains-gs1/lesson-ancient-india.html',
    scenes: [
      { kind: 'hook', kicker: '320 BCE', headline: 'An empire on <span class="gold">paper</span>.', sub: 'Taxes, spies, and the Arthashastra.', narration: '320 BCE. An empire run on paper: taxes, spies, and the Arthashastra.' },
      { kind: 'split', kicker: 'The Machine', headline: 'MAURYAN STATE', grad: true, lines: ['Provincial governors, the <span class="gold">kumara</span>.', 'A collector-general, the samaharta.'], cartoon: 'ASHOKA', narration: 'The Mauryan state: provincial governors called kumaras, and a collector-general, the samaharta.' },
      { kind: 'cards', kicker: 'The Pillars', cards: [{ icon: 'brick', title: 'Taxation', text: 'Bhaga on the harvest.' }, { icon: 'grid', title: 'Espionage', text: 'Spies in every office.' }, { icon: 'well', title: 'Roads', text: 'Uttarapatha and Dakshinapatha.' }], narration: 'Its pillars: the bhaga land tax, a network of spies, and the great roads north and south.' },
      { kind: 'mcq', kicker: 'Quick Check', q: 'Who wrote the Arthashastra?', options: ['Kautilya', 'Panini', 'Kalidasa'], answer: 0, narration: 'Quick check. Who wrote the Arthashastra? Kautilya.' },
      { kind: 'close', lines: ['Power,', 'written <span class="gold">down</span>.'], mark: 'vlymbooq', narration: 'Power, written down. vlymbooq.' },
    ],
  },
};

// ------------------------------------------------------- cinematic shell
const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:#05050a;color:#f6f6f8;
  font-family:Inter,'Segoe UI',system-ui,Arial,sans-serif;-webkit-font-smoothing:antialiased}
.viewport{position:absolute;inset:0;overflow:hidden;background:#05050a}
.bg{position:absolute;inset:-12%;
  background:
    radial-gradient(1200px 760px at 78% -8%,rgba(245,179,1,.20),transparent 58%),
    radial-gradient(900px 640px at -8% 112%,rgba(34,211,238,.15),transparent 60%),
    radial-gradient(760px 520px at 52% 122%,rgba(239,68,68,.10),transparent 60%),
    #05050a}
.world{position:absolute;inset:0;transform-origin:50% 46%;will-change:transform}
.sweep{position:absolute;top:-40%;left:-30%;width:20%;height:180%;transform:rotate(16deg);
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.07),transparent);filter:blur(8px);z-index:8}
.p{position:absolute;width:5px;height:5px;border-radius:50%;background:rgba(245,179,1,.55);
  filter:blur(.6px);z-index:9;box-shadow:0 0 12px rgba(245,179,1,.5)}
.content{position:absolute;inset:0;padding:96px 128px 140px;display:flex;flex-direction:column;justify-content:center;z-index:20}
.content.center{align-items:center;text-align:center}
.grade{position:absolute;inset:0;z-index:30;pointer-events:none;
  background:radial-gradient(130% 110% at 50% 48%,transparent 52%,rgba(0,0,0,.62) 100%)}
.bars:before,.bars:after{content:'';position:absolute;left:0;right:0;height:6.2%;background:#000;z-index:40}
.bars:before{top:0}.bars:after{bottom:0}
.fade{position:absolute;inset:0;background:#000;z-index:45;opacity:0}
.kicker{color:#f5b301;font-weight:800;letter-spacing:.30em;text-transform:uppercase;font-size:22px;margin-bottom:26px;
  text-shadow:0 0 22px rgba(245,179,1,.35)}
.huge{font-size:150px;line-height:.98;font-weight:900;letter-spacing:-.035em;text-shadow:0 0 60px rgba(245,179,1,.18)}
.big{font-size:96px;line-height:1.06;font-weight:900;letter-spacing:-.02em;text-shadow:0 0 50px rgba(245,179,1,.16)}
.mid{font-size:54px;line-height:1.22;font-weight:700;color:#f2f2f5}
.small{font-size:30px;color:#d6d6dc;line-height:1.45}
.gold{color:#f5b301}.red{color:#ef4444}.cyan{color:#22d3ee}.green{color:#22c55e}
.grad{background:linear-gradient(92deg,#f5b301,#fb7185);-webkit-background-clip:text;background-clip:text;color:transparent}
.rule{width:104px;height:6px;border-radius:99px;background:linear-gradient(90deg,#f5b301,#fb7185);margin:26px 0;box-shadow:0 0 24px rgba(245,179,1,.5)}
.rule.c{margin-left:auto;margin-right:auto}
.heart{width:560px;height:3px;background:linear-gradient(90deg,#ef4444,#fb7185);border-radius:99px;transform-origin:left center;margin:30px auto;box-shadow:0 0 18px rgba(239,68,68,.7)}
.count{font-size:176px;font-weight:900;letter-spacing:-.045em;line-height:.98;text-shadow:0 0 30px rgba(0,0,0,.6)}
.lbl{color:#c7c7cf;font-size:28px;margin-top:8px;letter-spacing:.04em}
.stack{display:flex;flex-direction:column;width:100%;gap:14px;align-items:center;text-align:center}
.band{width:100%;height:520px;margin-top:16px}
.band .card{height:100%;display:flex;align-items:center;justify-content:center}
.card{background:linear-gradient(180deg,rgba(245,179,1,.07),rgba(10,10,16,.55));border:1px solid rgba(245,179,1,.22);
  border-radius:24px;padding:20px;box-shadow:0 30px 90px rgba(0,0,0,.55),inset 0 0 40px rgba(245,179,1,.05)}
.card svg{max-width:100%;max-height:100%;display:block;filter:drop-shadow(0 0 16px rgba(245,179,1,.22))}
.cards{display:flex;gap:26px;margin-top:14px;width:100%}
.cards .card{flex:1;text-align:center;padding:26px 20px}
.cards .card svg{width:120px;height:120px;margin:0 auto 12px}
.cards h3{font-size:40px;margin-bottom:10px}
.cards p{color:#d6d6dc;font-size:26px;line-height:1.4}
.quote{font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:64px;line-height:1.22;max-width:24ch}
.word{display:inline-block;margin-right:.26em}
.mcq{margin-top:16px;display:flex;flex-direction:column;gap:18px;width:1150px;max-width:100%}
.opt{font-size:38px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.13);border-radius:16px;padding:20px 28px;text-align:left}
.opt.right{background:rgba(245,179,1,.16);border-color:#f5b301;box-shadow:0 0 0 1px #f5b301 inset,0 0 40px rgba(245,179,1,.35)}
.opt .tick{float:right;font-weight:900;color:#f5b301;opacity:0}
.opt.right .tick{opacity:1}
.bullets{list-style:none;display:flex;flex-direction:column;gap:18px;margin-top:12px;text-align:left;width:100%;max-width:1200px}
.bullets li{position:relative;padding-left:36px;font-size:32px;line-height:1.4;color:#f0f0f3}
.bullets li:before{content:'';position:absolute;left:0;top:.6em;width:12px;height:12px;border-radius:4px;background:linear-gradient(135deg,#f5b301,#22d3ee)}
.split{display:flex;align-items:center;gap:70px;width:100%}
.split .text{flex:1;min-width:0;text-align:left}
.split .art{flex:0 0 50%;min-width:0}
.split .big,.split .quote,.split .small{text-align:left}
table.tbl{width:100%;border-collapse:collapse;font-size:22px;margin-top:14px;text-align:left}
table.tbl th,table.tbl td{text-align:left;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,.10)}
table.tbl th{color:#f5b301;font-size:15px;text-transform:uppercase;letter-spacing:.08em}
.content.bare{padding:0}
.vf{position:absolute;inset:0}
.vf-art{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:130px 120px 220px}
.vf-art svg{width:100%;height:100%;max-height:100%;display:block;filter:drop-shadow(0 0 26px rgba(245,179,1,.22))}
.vf-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,5,10,.45) 0%,rgba(5,5,10,.05) 28%,rgba(5,5,10,.35) 62%,rgba(5,5,10,.94) 100%)}
.vf-top{position:absolute;left:128px;right:128px;top:92px}
.vf-head{font-size:62px;font-weight:900;letter-spacing:-.02em;text-shadow:0 2px 30px rgba(0,0,0,.85)}
.vf-caps{position:absolute;left:128px;right:128px;bottom:140px;min-height:170px}
.vf-cap{font-size:40px;line-height:1.34;font-weight:600;color:#f4f4f6;text-shadow:0 2px 22px rgba(0,0,0,.95);opacity:0;transform:translateY(14px)}
.tl{position:absolute;left:128px;right:128px;top:44%}
.tl-line{height:5px;border-radius:99px;background:linear-gradient(90deg,#f5b301,#22d3ee);transform-origin:left}
.tl-ticks{display:flex;justify-content:space-between;margin-top:-14px}
.tl-tick{display:flex;flex-direction:column;align-items:center;gap:10px}
.tl-tick i{display:block;width:26px;height:26px;border-radius:50%;background:#f5b301;box-shadow:0 0 20px rgba(245,179,1,.6)}
.tl-tick span{font-size:30px;font-weight:800;color:#fff}
.stats{position:absolute;left:128px;right:128px;top:34%;display:flex;gap:56px;justify-content:center;align-items:flex-end}
.stats .st{text-align:center}
.stats .st b{display:block;font-size:150px;font-weight:900;letter-spacing:-.04em;background:linear-gradient(90deg,#f5b301,#fb7185);-webkit-background-clip:text;background-clip:text;color:transparent}
.stats .st span{font-size:26px;color:#d6d6dc;text-transform:uppercase;letter-spacing:.18em}
.cmp{position:absolute;left:128px;right:128px;top:30%;display:flex;align-items:stretch;gap:24px}
.cmp .p{flex:1;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:20px;padding:34px;font-size:36px;line-height:1.35}
.cmp .vs{display:flex;align-items:center;font-weight:900;color:#f5b301;font-size:32px;letter-spacing:.1em}
.flow{position:absolute;left:128px;right:128px;top:34%;display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:center}
.flow .s{background:rgba(245,179,1,.10);border:1px solid rgba(245,179,1,.35);border-radius:16px;padding:22px 28px;font-size:30px;font-weight:700;max-width:460px}
.flow .a{color:#f5b301;font-size:38px;font-weight:900}
`;

let seed = 1337;
function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
function particles(n) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = (rnd() * 100).toFixed(2), y = (rnd() * 100).toFixed(2);
    const dx = ((rnd() * 2 - 1) * 60).toFixed(0), dy = ((rnd() * 2 - 1) * 40 - 30).toFixed(0);
    const size = (2 + rnd() * 4).toFixed(1);
    out += `<i class="p" style="left:${x}%;top:${y}%;width:${size}px;height:${size}px" data-dx="${dx}" data-dy="${dy}"></i>`;
  }
  return out;
}

function renderTable(t) {
  if (!t) return '';
  const h = t.header || [], rows = t.rows || [];
  return '<table class="tbl" data-at="0.10"><thead><tr>' + h.map((c) => '<th>' + esc(c) + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map((r) => '<tr>' + r.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table>';
}

function bodyFor(s) {
  if (s.kind === 'hook') {
    return `<div class="kicker" data-at="0.01">${esc(s.kicker)}</div>
      <div class="huge" data-at="0.06">${s.headline}</div>
      <div class="heart" data-at="0.02" data-dur="0.85" data-tr="none" style="transform:scaleX(0)"></div>
      <div class="mid" data-at="0.44">${s.sub}</div>`;
  }
  if (s.kind === 'split') {
    const lines = (s.lines || []).map((l, i) => `<div class="small" data-at="${(0.34 + i * 0.12).toFixed(2)}" style="margin-top:12px">${l}</div>`).join('');
    const head = `<div class="${s.huge ? 'huge' : 'big'}${s.grad ? ' grad' : ''}" data-at="0.06">${s.headline}</div>`;
    const art = s.cartoon ? `<div class="band" data-at="0.10" data-tr="scale"><div class="card">${lessonCartoon(s.lesson, s.cartoon)}</div></div>` : '';
    return `<div class="stack"><div class="kicker" data-at="0.01">${esc(s.kicker)}</div>${head}${lines}${art}</div>`;
  }
  if (s.kind === 'stats') {
    const st = (s.stats || []).map((x, i) => `<div class="count ${x.cls || ''}" id="k${i}" style="font-size:${i ? 100 : 128}px;margin-top:${i ? 24 : 0}px">0</div><div class="lbl" data-at="0.04">${esc(x.label)}</div>`).join('');
    return `<div class="kicker" data-at="0.01">${esc(s.kicker)}</div>${st}`;
  }
  if (s.kind === 'quote') {
    const w = s.quote.split(/\s+/).filter(Boolean).map((x, i) => `<span class="word" data-at="${(0.08 + i * 0.04).toFixed(3)}">${esc(x)}</span>`).join('');
    const art = s.cartoon ? `<div class="band" data-at="0.10" data-tr="scale"><div class="card">${lessonCartoon(s.lesson, s.cartoon)}</div></div>` : '';
    return `<div class="stack"><div class="kicker" data-at="0.01">${esc(s.kicker)}</div><div class="quote">${w}</div><div class="small" data-at="0.66" style="margin-top:10px">${esc(s.by || '')}</div>${art}</div>`;
  }
  if (s.kind === 'content') {
    const bullets = (s.bullets || []).map((b, i) => `<li data-at="${(0.06 + i * 0.10).toFixed(2)}">${esc(b)}</li>`).join('');
    const head = `<div class="kicker" data-at="0.01">${esc(s.chapter || '')}</div><div class="big" data-at="0.05">${esc(s.heading || '')}</div>`;
    if (s.svg) {
      return `<div class="split"><div class="text">${head}<ul class="bullets">${bullets}</ul>${renderTable(s.table)}</div><div class="art" data-at="0.08"><div class="card">${s.svg}</div></div></div>`;
    }
    return `<div class="stack" style="gap:10px">${head}<ul class="bullets">${bullets}</ul>${renderTable(s.table)}</div>`;
  }
  if (s.kind === 'timeline') {
    const ticks = (s.years || []).map((y, i) => `<div class="tl-tick" data-at="${(0.08 + i * 0.12).toFixed(2)}"><i></i><span>${esc(y)}</span></div>`).join('');
    return `<div class="vf"><div class="vf-top"><div class="kicker" data-at="0.01">${esc(s.chapter || '')}</div><div class="vf-head" data-at="0.03">${esc(s.heading || '')}</div></div><div class="tl"><div class="tl-line" data-at="0.05"></div><div class="tl-ticks">${ticks}</div></div></div>`;
  }
  if (s.kind === 'stat') {
    const st = (s.stats || []).map((x, i) => `<div class="st" data-at="${(0.06 + i * 0.12).toFixed(2)}"><b>${esc(x.value)}</b><span>${esc(x.unit || '')}</span></div>`).join('');
    return `<div class="vf"><div class="vf-top"><div class="kicker" data-at="0.01">${esc(s.chapter || '')}</div><div class="vf-head" data-at="0.03">${esc(s.heading || '')}</div></div><div class="stats">${st}</div></div>`;
  }
  if (s.kind === 'compare') {
    return `<div class="vf"><div class="vf-top"><div class="kicker" data-at="0.01">${esc(s.chapter || '')}</div><div class="vf-head" data-at="0.03">${esc(s.heading || '')}</div></div><div class="cmp"><div class="p" data-at="0.06">${esc(s.left || '')}</div><div class="vs" data-at="0.18">VS</div><div class="p" data-at="0.14">${esc(s.right || '')}</div></div></div>`;
  }
  if (s.kind === 'flow') {
    const list = s.steps || [];
    const steps = list.map((x, i) => `<div class="s" data-at="${(0.06 + i * 0.10).toFixed(2)}">${esc(x)}</div>` + (i < list.length - 1 ? '<div class="a" data-at="' + (0.10 + i * 0.10).toFixed(2) + '">→</div>' : '')).join('');
    return `<div class="vf"><div class="vf-top"><div class="kicker" data-at="0.01">${esc(s.chapter || '')}</div><div class="vf-head" data-at="0.03">${esc(s.heading || '')}</div></div><div class="flow">${steps}</div></div>`;
  }
  if (s.kind === 'visual') {
    const caps = (s.captions || []).map((c) => `<div class="vf-cap">${esc(c)}</div>`).join('');
    return `<div class="vf"><div class="vf-art">${s.svg}</div><div class="vf-shade"></div>` +
      `<div class="vf-top"><div class="kicker" data-at="0.01">${esc(s.chapter || '')}</div><div class="vf-head" data-at="0.03">${esc(s.heading || '')}</div></div>` +
      `<div class="vf-caps">${caps}</div></div>`;
  }
  if (s.kind === 'cards') {
    const cards = (s.cards || []).map((c, i) => `<div class="card" data-at="${(0.10 + i * 0.16).toFixed(2)}" data-tr="scale">${ICONS[c.icon] || ''}<h3>${esc(c.title)}</h3><p>${esc(c.text)}</p></div>`).join('');
    return `<div class="kicker" data-at="0.01">${esc(s.kicker)}</div><div class="cards">${cards}</div>`;
  }
  if (s.kind === 'mcq') {
    const opts = (s.options || []).map((o, i) => `<div class="opt" id="o${i}" data-at="${(0.20 + i * 0.08).toFixed(2)}" data-tr="x">${String.fromCharCode(65 + i)}. ${esc(o)} <span class="tick">✓</span></div>`).join('');
    return `<div class="kicker" data-at="0.01">${esc(s.kicker)}</div><div class="mid" data-at="0.06" style="font-size:36px;max-width:920px">${esc(s.q)}</div><div class="mcq">${opts}</div>`;
  }
  if (s.kind === 'close') {
    const lines = (s.lines || []).map((l, i) => `<div class="huge${i === 0 ? ' grad' : ''}" data-at="${(0.04 + i * 0.22).toFixed(2)}" style="margin-top:${i ? 6 : 0}px">${l}</div>`).join('');
    return `${lines}<div class="kicker" data-at="0.60" style="margin-top:40px">${esc(s.mark || 'vlymbooq')}</div>`;
  }
  return '';
}

function tickFor(s) {
  if (s.kind === 'hook') return `var h=document.querySelector('.heart'); if(h){ h.style.transform='scaleX('+clamp((p-0.02)/0.86)+')'; h.style.opacity=0.35+0.65*Math.abs(Math.sin(p*22)); }`;
  if (s.kind === 'stats') {
    return (s.stats || []).map((x, i) => `var e${i}=document.getElementById('k${i}'); if(e${i}) e${i}.textContent=Math.round(${x.value}*clamp((p-${(0.12 + i * 0.34).toFixed(2)})/0.40)).toLocaleString('en-US');`).join(' ');
  }
  if (s.kind === 'visual') {
    return `var caps=document.querySelectorAll('.vf-cap'); var nc=caps.length; caps.forEach(function(el,i){ var s0=i/nc, e0=(i+1)/nc; var on=(p>=s0-0.015 && p<e0+0.015); el.style.opacity=on?1:0; el.style.transform='translateY('+(on?0:14)+'px)'; });`;
  }
  if (s.kind === 'mcq') {
    return `var o=document.getElementById('o${s.answer}'); if(o){ if(p>0.60) o.classList.add('right'); else o.classList.remove('right'); }`;
  }
  return '';
}

function sceneHtml(s, duration) {
  const fa = (0.22 / Math.max(1, duration)).toFixed(4);
  const zoom = s.zoom != null ? s.zoom : 0.06;
  const camx = (s.cam && s.cam[0]) || 0;
  const camy = (s.cam && s.cam[1]) || 0;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<div class="viewport">
  <div class="bg"></div>
  <div class="world" id="world">
    <div class="sweep" id="sweep"></div>
    ${particles(18)}
    <div class="content ${['split','quote','cards','stats','visual','timeline','stat','compare','flow'].indexOf(s.kind) !== -1 ? '' : 'center'}${['visual','timeline','stat','compare','flow'].indexOf(s.kind) !== -1 ? ' bare' : ''}">${bodyFor(s)}</div>
  </div>
  <div class="grade"></div><div class="bars"></div><div class="fade" id="fade"></div>
</div>
<script>
(function(){
  function clamp(x){return Math.max(0,Math.min(1,x));}
  var ZOOM=${zoom}, CAMX=${camx}, CAMY=${camy}, FA=${fa};
  var world=document.getElementById('world'), sweep=document.getElementById('sweep'), fade=document.getElementById('fade');
  var ps=Array.prototype.slice.call(document.querySelectorAll('.p'));
  function prep(svg){ var a=[]; svg.querySelectorAll('path,line,polyline,polygon,circle,ellipse,rect').forEach(function(el){ var len=0; try{len=el.getTotalLength?el.getTotalLength():0;}catch(e){len=0;} a.push({el:el,len:len}); }); return a; }
  function seek(p){
    p=clamp(p);
    if(world) world.style.transform='scale('+(1+ZOOM*p).toFixed(4)+') translate('+(((0.5-p)*CAMX)).toFixed(1)+'px,'+(((0.5-p)*CAMY)).toFixed(1)+'px)';
    if(sweep) sweep.style.transform='rotate(16deg) translateX('+(-40+p*180).toFixed(1)+'%)';
    ps.forEach(function(el){ var dx=parseFloat(el.dataset.dx||'0'), dy=parseFloat(el.dataset.dy||'0'); el.style.transform='translate('+(dx*p).toFixed(1)+'px,'+(dy*p).toFixed(1)+'px)'; el.style.opacity=(0.25+0.75*Math.abs(Math.sin((p*6)+dx))).toFixed(3); });
    document.querySelectorAll('[data-at]').forEach(function(el){
      var at=parseFloat(el.dataset.at||'0'), d=parseFloat(el.dataset.dur||'0.32'); var lp=clamp((p-at)/d);
      el.style.opacity=lp.toFixed(3);
      el.style.filter='blur('+((1-lp)*7).toFixed(2)+'px)';
      var tr=el.dataset.tr||'y';
      if(tr==='x') el.style.transform='translateX('+((1-lp)*46).toFixed(1)+'px)';
      else if(tr==='scale') el.style.transform='scale('+(0.86+lp*0.14).toFixed(3)+')';
      else if(tr==='none') el.style.transform='none';
      else el.style.transform='translateY('+((1-lp)*26).toFixed(1)+'px)';
    });
    document.querySelectorAll('svg.draw').forEach(function(svg){
      if(!svg.__s) svg.__s=prep(svg);
      var at=parseFloat(svg.dataset.artAt||'0.08'); var draw=clamp((p-at)/0.5);
      svg.__s.forEach(function(o){ if(o.len>1){ o.el.style.strokeDasharray=o.len; o.el.style.strokeDashoffset=o.len*(1-draw); } else { o.el.style.opacity=draw; } });
    });
    if(fade){ var fin=clamp(p/FA), fout=clamp((1-p)/FA); fade.style.opacity=(1-Math.min(fin,fout)).toFixed(3); }
    ${tickFor(s)}
  }
  window.__seek=seek; seek(0);
})();
</script></body></html>`;
}

// ------------------------------------------------------- main
async function main() {
  // A topic counts as done once its Release asset exists, so progress survives
  // without committing a state file. The lane re-queues while topics remain.
  const haveGh = (() => { try { return spawnSync('gh', ['--version'], { stdio: 'ignore' }).status === 0; } catch (e) { return false; } })();
  function stateDone() { let st = { done: {} }; try { st = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) {} return (st.done = st.done || {}); }
  function published(tag) {
    if (haveGh) return spawnSync('gh', ['release', 'view', tag], { stdio: 'ignore' }).status === 0;
    return !!stateDone()[Object.keys(TOPICS).find((k) => TOPICS[k].tag === tag) || ''];
  }
  const missing = () => Object.keys(TOPICS).filter((k) => !published(TOPICS[k].tag));

  if (process.argv.includes('--remaining')) { console.log('LANE_REMAINING=' + missing().length); return; }

  let topicKey = String(arg('topic', ''));
  let topic;
  if (process.argv.includes('--lesson-film')) {
    // Detailed lesson film: one whole chapter, every bullet and cartoon.
    const rel = String(arg('lesson', 'upsc/course/mains-gs1/lesson-ancient-india.html'));
    if (process.argv.includes('--audit')) {
      console.log('fact-audit before film: ' + rel);
      const ar = spawnSync(process.execPath, ['scripts/audit-lesson-facts.js', '--file', rel, '--apply'],
        { cwd: ROOT, stdio: 'inherit', env: process.env });
      if (ar.error) console.error('  audit could not start: ' + ar.error.message);
      else if (ar.status !== 0) console.log('  audit exited ' + ar.status + ' (the gate still decides)');
    }
    const built = buildLessonScenes(rel, String(arg('chapter', '')));
    const slugf = String(built.heading).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'chapter';
    topicKey = 'lessonfilm-' + slugf;
    topic = { tag: topicKey, lesson: rel, scenes: built.scenes, heading: built.heading };
    console.log('lesson film: ' + built.heading + ' — ' + built.scenes.length + ' scenes');
  } else {
    if (process.argv.includes('--next') || !topicKey) {
      const m = missing();
      if (!m.length) { console.log('LANE_REMAINING=0'); console.log('ALL_TOPICS_DONE=1'); return; }
      topicKey = m[0];
    }
    topic = TOPICS[topicKey];
    if (!topic) throw new Error('unknown topic ' + topicKey);
    topic.lesson = topic.lesson || 'upsc/course/mains-gs1/lesson-ancient-india.html';
    topic.scenes.forEach((s) => { s.lesson = topic.lesson; });
  }

  const outDir = path.resolve(String(arg('out', 'out/' + topic.tag)));
  const fps = parseInt(arg('fps', '24'), 10) || 24;
  const tts = String(arg('tts', 'sapi'));
  const width = 1920, height = 1080;
  const framesRoot = path.join(outDir, 'frames');
  const clipsDir = path.join(outDir, 'clips');
  fs.mkdirSync(framesRoot, { recursive: true });
  fs.mkdirSync(clipsDir, { recursive: true });

  let piperAudio = null;
  if (tts === 'piper') {
    const pdir = path.join(outDir, 'vo');
    fs.mkdirSync(pdir, { recursive: true });
    const input = path.join(outDir, 'narration.json');
    fs.writeFileSync(input, JSON.stringify({ texts: topic.scenes.map((s) => s.narration) }, null, 1));
    const voice = String(arg('voice', process.env.PIPER_VOICE || 'en_US-lessac-medium'));
    const dataDir = process.env.PIPER_DATA_DIR || path.join(process.cwd(), '.cache', 'piper');
    const py = process.env.PYTHON || 'python3';
    const r = spawnSync(py, ['scripts/film/piper-tts.py', '--input', input, '--out-dir', pdir,
      '--voice', voice, '--data-dir', dataDir], { cwd: process.cwd(), stdio: 'inherit', env: process.env });
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error('piper batch failed (' + r.status + ')');
    const durs = JSON.parse(fs.readFileSync(path.join(pdir, 'durations.json'), 'utf8')).durations;
    piperAudio = topic.scenes.map((_, i) => ({ file: path.join(pdir, 'audio-' + String(i).padStart(4, '0') + '.wav'), duration: durs[i] || 0 }));
  }

  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const clips = [];
  let total = 0;
  try {
    for (let i = 0; i < topic.scenes.length; i++) {
      const s = topic.scenes[i];
      // Narration first: the scene lasts exactly as long as the voice.
      let wav = path.join(outDir, 'voice-' + i + '.wav'), audioDur = 0;
      try {
        if (piperAudio) { wav = piperAudio[i].file; audioDur = piperAudio[i].duration || ffprobeDuration(wav); }
        else if (tts === 'sapi') { sapi(s.narration, wav); audioDur = ffprobeDuration(wav); }
        else throw new Error('tts=none');
      } catch (e) {
        console.error('  tts failed (' + s.kind + '): ' + e.message);
        silentWav(wav, Math.max(4, s.narration.split(/\s+/).length / 2.5));
        audioDur = ffprobeDuration(wav);
      }
      const duration = Math.max(s.min || 4.5, audioDur + 0.55);
      const dir = path.join(framesRoot, String(i).padStart(2, '0'));
      fs.mkdirSync(dir, { recursive: true });
      await page.setContent(sceneHtml(s, duration), { waitUntil: 'load' });
      const n = Math.max(2, Math.round(fps * duration));
      for (let f = 0; f < n; f++) {
        await page.evaluate((x) => window.__seek(x), n === 1 ? 1 : f / (n - 1));
        await page.screenshot({ path: path.join(dir, String(f).padStart(5, '0') + '.png') });
      }
      const clip = path.join(clipsDir, 'scene-' + String(i).padStart(2, '0') + '.mp4');
      sh('ffmpeg', ['-y', '-framerate', String(fps), '-i', path.join(dir, '%05d.png'), '-i', wav,
        '-af', 'apad', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2', '-t', duration.toFixed(3), clip]);
      clips.push(clip);
      total += duration;
      console.log('  ' + s.kind + ': ' + duration.toFixed(1) + 's (' + n + ' frames)');
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    }
  } finally {
    await browser.close();
  }

  const listFile = path.join(outDir, 'clips.txt');
  fs.writeFileSync(listFile, clips.map((c) => "file '" + path.resolve(c).replace(/'/g, "'\\''") + "'").join('\n') + '\n');
  const raw = path.join(outDir, 'raw.mp4');
  sh('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', raw]);

  // Ambient score: a low drone with a slow tremolo swell.
  const bed = path.join(outDir, 'bed.wav');
  sh('ffmpeg', ['-y', '-f', 'lavfi', '-i',
    'aevalsrc=0.06*sin(2*PI*55*t)+0.04*sin(2*PI*82.41*t)+0.025*sin(2*PI*110*t):s=44100:d=' + total.toFixed(2),
    '-af', 'tremolo=f=0.12:d=0.35,lowpass=f=900,aformat=sample_rates=44100:channel_layouts=stereo,afade=t=in:st=0:d=2,afade=t=out:st=' + (total - 3).toFixed(2) + ':d=3,volume=0.9', bed]);

  // Film grade + grain, and the bed under the narration.
  const outFile = path.join(outDir, 'teaser.mp4');
  sh('ffmpeg', ['-y', '-i', raw, '-i', bed, '-filter_complex',
    '[0:v]curves=preset=medium_contrast,eq=saturation=1.12:contrast=1.05,vignette=PI/6[v];' +
    '[1:a]volume=0.16[b];[0:a][b]amix=inputs=2:duration=first:dropout_transition=0[a]',
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k', outFile]);

  const dur = ffprobeDuration(outFile);
  // Record completion for the continuous lane.
  let st = { done: {} };
  try { st = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) {}
  st.done = st.done || {};
  st.done[topicKey] = { at: new Date().toISOString(), durationSec: Math.round(dur), tag: topic.tag };
  try { fs.writeFileSync(STATE, JSON.stringify(st, null, 1) + '\n', 'utf8'); } catch (e) {}
  console.log('DONE ' + outFile + ' (' + dur.toFixed(1) + 's, ' + topic.scenes.length + ' scenes)');
  console.log('LANE_DONE=1 LANE_REMAINING=' + Object.keys(TOPICS).filter((k) => !st.done[k]).length);
  console.log('TAG=' + topic.tag + ' TOPIC=' + topicKey);
  return { video: outFile, durationSec: dur, topic: topicKey, tag: topic.tag };
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { buildSceneHtml: sceneHtml, buildLessonScenes, TOPICS };