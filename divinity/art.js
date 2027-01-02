/* DIVINITY — original SVG art & icon library. All illustrations are authored for DIVINITY. */
(function () {
  'use strict';
  var DV = window.DV = window.DV || {};
  var A = DV.art = {};

  /* ---------- icons ---------- */
  var ICONS = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    bookmark: '<path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-3.6L6 20V5.5a1 1 0 0 1 1-1Z"/>',
    bookmarkFill: '<path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-3.6L6 20V5.5a1 1 0 0 1 1-1Z" fill="currentColor"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
    moon: '<path d="M20 14.5A8.2 8.2 0 0 1 9.5 4a8.2 8.2 0 1 0 10.5 10.5Z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    user: '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/>',
    library: '<path d="M4 5h4v14H4zM10 5h4v14h-4zM17 5.4l3 .8-3.4 13-3-.8z"/>',
    arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    external: '<path d="M13 5h6v6M19 5l-8 8M11 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5"/>',
    copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 0 1 2-2h9"/>',
    share: '<circle cx="6" cy="12" r="2.3"/><circle cx="17.5" cy="5.5" r="2.3"/><circle cx="17.5" cy="18.5" r="2.3"/><path d="m8 11 7.4-4.3M8 13l7.4 4.3"/>',
    check: '<path d="m5 12.5 4.2 4L19 6.8"/>',
    note: '<path d="M5 4.5h14v15H5zM8.5 9h7M8.5 12.5h7M8.5 16h4"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    graph: '<circle cx="6" cy="17" r="2.2"/><circle cx="12" cy="6" r="2.2"/><circle cx="18.5" cy="15" r="2.2"/><path d="m7.6 15.2 3-7M13.8 7.6l3.5 5.6M8.2 17.2l8.1-.2"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    leaf: '<path d="M5 19C6 11 11 5 20 4c-1 9-6 14-13 15M5 19c2-4 5-7 9-9"/>',
    book: '<path d="M4 5.5c3-1 5.5-.6 8 1 2.5-1.6 5-2 8-1V19c-3-1-5.5-.6-8 1-2.5-1.6-5-2-8-1zM12 6.5V20"/>',
    flask: '<path d="M9.5 4h5M10.5 4v5L5 18.5A1.5 1.5 0 0 0 6.3 21h11.4a1.5 1.5 0 0 0 1.3-2.5L13.5 9V4M8 15h8"/>',
    globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.6 2.3 3.8 5 3.8 8s-1.2 5.7-3.8 8c-2.6-2.3-3.8-5-3.8-8S9.4 6.3 12 4Z"/>',
    sparkle: '<path d="M12 3.5 13.8 9l5.7 1.8-5.7 1.8L12 18.5l-1.8-5.9L4.5 10.8 10.2 9zM18.5 16l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M5 7h14M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7M10 10.5v5.5M14 10.5v5.5"/>',
    download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14"/>',
    upload: '<path d="M12 15.5V4.5M7.5 8.5 12 4l4.5 4.5M5 19.5h14"/>',
    left: '<path d="m14 6-6 6 6 6"/>',
    right: '<path d="m10 6 6 6-6 6"/>',
    reset: '<path d="M5 12a7 7 0 1 0 2.2-5.1M5 4.5V8h3.5"/>',
    zoomIn: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5M11 8.5v5"/>',
    zoomOut: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5"/>',
    info: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 7.8v.4"/>',
    shield: '<path d="M12 3.5 19 6v6c0 4-3 6.8-7 8.5-4-1.7-7-4.5-7-8.5V6z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
    quote: '<path d="M9.5 7C6.5 8 5 10.3 5 13.5V17h5v-5H7.6c.2-1.6 1-2.7 2.6-3.3zM19 7c-3 1-4.5 3.3-4.5 6.5V17h5v-5h-2.4c.2-1.6 1-2.7 2.6-3.3z"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5zM4 12.5 12 17l8-4.5M4 16.5 12 21l8-4.5"/>',
    home: '<path d="M4 11.5 12 4l8 7.5V20h-5.5v-5.5h-5V20H4z"/>',
    eye: '<path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.6"/>'
  };
  DV.icon = function (name, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
  };

  /* ---------- deterministic RNG ---------- */
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var t = hash(String(seed)); return function () { t += 0x6D2B79F5; var r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  DV.hash = hash;

  /* ---------- cinematic hero illustration ---------- */
  A.hero = function () {
    var stars = [[60, 70, 1.6], [120, 130, 1], [205, 62, 1.3], [262, 128, 1.1], [90, 190, 1], [548, 60, 1.4], [602, 110, 1], [580, 260, 1.2], [40, 300, 1.1], [140, 360, 1]];
    var starSvg = stars.map(function (s, i) { return '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '" fill="#B99A60" opacity="' + (i % 2 ? '.7' : '.5') + '"/>'; }).join('');
    var rays = '';
    for (var i = 0; i < 24; i++) {
      var a = (i * 15) * Math.PI / 180, r1 = 86, r2 = i % 3 === 0 ? 112 : 100;
      rays += '<line x1="' + (472 + Math.cos(a) * r1).toFixed(1) + '" y1="' + (142 + Math.sin(a) * r1).toFixed(1) + '" x2="' + (472 + Math.cos(a) * r2).toFixed(1) + '" y2="' + (142 + Math.sin(a) * r2).toFixed(1) + '" stroke="#B99A60" stroke-width="' + (i % 3 === 0 ? 1.6 : 1) + '" opacity=".65"/>';
    }
    var leaves = '';
    var lp = [[88, 520, -35, 46, 13], [118, 490, -70, 44, 12], [140, 466, 10, 42, 11], [160, 448, -40, 40, 11], [176, 430, 20, 38, 10], [196, 412, -55, 36, 10], [112, 530, 30, 38, 10], [66, 548, -10, 36, 10]];
    lp.forEach(function (l) {
      leaves += '<g transform="translate(' + l[0] + ' ' + l[1] + ') rotate(' + l[2] + ')"><path d="M0 0 C ' + (l[3] * .3) + ' ' + (-l[4]) + ', ' + (l[3] * .7) + ' ' + (-l[4]) + ', ' + l[3] + ' 0 C ' + (l[3] * .7) + ' ' + l[4] + ', ' + (l[3] * .3) + ' ' + l[4] + ', 0 0 Z" fill="#A9B8A0"/><path d="M2 0 H ' + (l[3] - 4) + '" stroke="#183D35" stroke-width=".8" opacity=".5"/></g>';
    });
    var pageLines = '';
    for (var j = 0; j < 8; j++) pageLines += '<path d="M' + (128 + (j === 0 ? 0 : 0)) + ' ' + (232 + j * 17) + ' h' + (j === 7 ? 86 : 144) + '" stroke="#8C6F45" stroke-width="1.6" opacity=".5" stroke-linecap="round"/>';
    return '<svg viewBox="0 0 640 600" role="img" aria-labelledby="dvHeroTitle" xmlns="http://www.w3.org/2000/svg">' +
      '<title id="dvHeroTitle">Original DIVINITY illustration: a manuscript page, botanical branch, celestial sun, architectural arch and orbital diagram meet above a dark green horizon</title>' +
      '<defs>' +
      '<linearGradient id="dvPaper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6F0E1"/><stop offset=".55" stop-color="#EFE5CF"/><stop offset="1" stop-color="#E2D4B8"/></linearGradient>' +
      '<radialGradient id="dvSunGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#B99A60" stop-opacity=".35"/><stop offset="1" stop-color="#B99A60" stop-opacity="0"/></radialGradient>' +
      '<pattern id="dvGrain" width="34" height="34" patternUnits="userSpaceOnUse"><circle cx="4" cy="6" r=".9" fill="#8C6F45" opacity=".28"/><circle cx="21" cy="17" r=".7" fill="#183D35" opacity=".2"/><path d="M9 28h11" stroke="#8C6F45" stroke-width=".6" opacity=".22"/><circle cx="30" cy="4" r=".5" fill="#183D35" opacity=".22"/></pattern>' +
      '<linearGradient id="dvHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#21493F"/><stop offset="1" stop-color="#122E28"/></linearGradient>' +
      '</defs>' +
      '<rect width="640" height="600" rx="30" fill="url(#dvPaper)"/>' +
      '<rect width="640" height="600" rx="30" fill="url(#dvGrain)"/>' +
      '<rect x="10" y="10" width="620" height="580" rx="22" fill="none" stroke="#B99A60" stroke-width="1" opacity=".55"/>' +
      starSvg +
      '<g class="float-a"><circle cx="472" cy="142" r="130" fill="url(#dvSunGlow)"/>' + rays +
      '<circle cx="472" cy="142" r="76" fill="none" stroke="#B99A60" stroke-width="1.8"/><circle cx="472" cy="142" r="60" fill="none" stroke="#B99A60" stroke-width="1" opacity=".7" stroke-dasharray="2 6"/>' +
      '<path d="M472 96a46 46 0 1 0 34 78 38 38 0 1 1-34-78Z" fill="#B99A60" opacity=".85"/></g>' +
      '<g opacity=".8" stroke="#183D35" fill="none" stroke-width="1.3">' +
      '<path d="M330 476V296c0-62 30-104 72-136 42 32 72 74 72 136v180" /><path d="M352 476V300c0-52 22-86 50-112 28 26 50 60 50 112v176" opacity=".55"/>' +
      '<path d="M366 476V304c0-42 16-70 36-92 20 22 36 50 36 92v172" opacity=".35"/>' +
      '<path d="M330 476h144M344 476v-12M460 476v-12" stroke-width="2"/>' +
      '<path d="M402 196v-26M402 170l-9 9M402 170l9 9" opacity=".7"/></g>' +
      '<g transform="rotate(-7 210 320)" class="float-b">' +
      '<rect x="112" y="188" width="188" height="256" rx="6" fill="#FCF8EE" stroke="#C9B48A" stroke-width="1.4"/>' +
      '<rect x="112" y="188" width="188" height="256" rx="6" fill="none" stroke="#183D35" stroke-width=".8" opacity=".25" transform="translate(5 5)"/>' +
      '<rect x="128" y="204" width="40" height="40" rx="3" fill="#B06A4A" opacity=".9"/><path d="M148 212v24M136 224h24" stroke="#F6F0E1" stroke-width="2"/>' +
      pageLines +
      '<path d="M128 408h60M128 420h96" stroke="#8C6F45" stroke-width="1.4" opacity=".45" stroke-linecap="round"/>' +
      '<circle cx="262" cy="410" r="12" fill="none" stroke="#B99A60" stroke-width="1.4"/><path d="M262 402v16M254 410h16" stroke="#B99A60" stroke-width="1"/>' +
      '</g>' +
      '<g class="float-a" transform="translate(60 356)">' +
      '<path d="M0 200 C 50 140, 80 96, 150 36" fill="none" stroke="#183D35" stroke-width="3.2" stroke-linecap="round"/>' +
      '<path d="M44 152 C 64 100, 96 88, 122 96" fill="none" stroke="#183D35" stroke-width="2.2" stroke-linecap="round"/>' + leaves +
      '<circle cx="150" cy="36" r="6" fill="#B06A4A"/><circle cx="128" cy="52" r="4.5" fill="#B99A60"/><circle cx="118" cy="70" r="4" fill="#B06A4A"/><circle cx="84" cy="122" r="4" fill="#B99A60"/>' +
      '</g>' +
      '<g class="float-b" transform="translate(0 0)">' +
      '<circle cx="530" cy="420" r="56" fill="none" stroke="#183D35" stroke-width="1.6" opacity=".8"/>' +
      '<ellipse cx="530" cy="420" rx="86" ry="30" fill="none" stroke="#8C6F45" stroke-width="1.3" opacity=".8" transform="rotate(-24 530 420)"/>' +
      '<ellipse cx="530" cy="420" rx="86" ry="30" fill="none" stroke="#8C6F45" stroke-width="1.1" opacity=".55" transform="rotate(38 530 420)"/>' +
      '<circle cx="530" cy="420" r="8" fill="#B99A60"/><circle cx="608" cy="392" r="4.5" fill="#183D35"/><circle cx="476" cy="454" r="4" fill="#B06A4A"/>' +
      '<path d="M530 352v-18M530 506v-18M462 420h-18M616 420h-18" stroke="#183D35" stroke-width="1.2" opacity=".6"/>' +
      '</g>' +
      '<path d="M0 486 Q 320 424 640 486 V 600 H 0 Z" fill="url(#dvHill)"/>' +
      '<path d="M0 486 Q 320 424 640 486" fill="none" stroke="#B99A60" stroke-width="1.6" opacity=".8"/>' +
      '<g fill="none" stroke="#B99A60" stroke-width="1.1" opacity=".65">' +
      '<path d="M70 540 Q 320 480 570 540"/><path d="M150 566 Q 320 524 490 566"/>' +
      '<circle cx="320" cy="512" r="3" fill="#E4CE9D" stroke="none"/><circle cx="190" cy="532" r="2" fill="#E4CE9D" stroke="none"/><circle cx="450" cy="532" r="2" fill="#E4CE9D" stroke="none"/>' +
      '</g>' +
      '<text x="44" y="572" font-family="Cormorant Garamond, Georgia, serif" font-size="17" letter-spacing="5" fill="#E4CE9D" opacity=".9">DIVINITY</text>' +
      '<text x="596" y="572" text-anchor="end" font-family="Inter, sans-serif" font-size="9" letter-spacing="2.5" fill="#E4CE9D" opacity=".7">ANCIENT · MODERN · ONE</text>' +
      '</svg>';
  };

  /* ---------- category motifs (line art uses currentColor) ---------- */
  var MOTIF = {
    divinity: '<circle cx="160" cy="100" r="30" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="160" cy="100" r="46" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 7"/><path d="M160 30v22M160 148v22M90 100h22M208 100h22M110 50l16 16M194 134l16 16M210 50l-16 16M126 134l-16 16" stroke="currentColor" stroke-width="1.4"/><path d="M160 84l14 16-14 16-14-16z" fill="none" stroke="currentColor" stroke-width="1.4"/>',
    religions: '<circle cx="130" cy="100" r="34" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="190" cy="100" r="34" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="160" cy="66" r="34" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="160" cy="100" r="4" fill="currentColor"/>',
    saints: '<path d="M160 42c-26 0-42 18-42 44v44h84V86c0-26-16-44-42-44Z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="160" cy="88" r="18" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M160 62v10M160 104v10M134 88h10M176 88h10M142 142c8-12 28-12 36 0" fill="none" stroke="currentColor" stroke-width="1.4"/>',
    scriptures: '<path d="M92 68c22-8 44-6 68 8 24-14 46-16 68-8v72c-22-8-44-6-68 8-24-14-46-16-68-8z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M160 76v72M108 86h36M108 98h36M108 110h28M176 86h36M176 98h36M176 110h28" stroke="currentColor" stroke-width="1.2" opacity=".8"/>',
    medicine: '<path d="M116 88h88c0 34-18 56-44 56s-44-22-44-56Z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M160 88V56M146 46h28M132 144h56" stroke="currentColor" stroke-width="1.6"/><path d="M160 118c-16-10-18-26-6-32 6-3 12 0 6 6 8-10 22-6 22 6 0 10-10 16-22 20Z" fill="none" stroke="currentColor" stroke-width="1.3"/>',
    plants: '<path d="M160 164V70" stroke="currentColor" stroke-width="1.8"/><path d="M160 96c-22-2-34-16-34-34 20 0 34 12 34 34ZM160 120c24-2 38-16 38-36-22 0-38 14-38 36ZM160 142c-20-1-30-12-32-28 18 1 30 12 32 28Z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="160" cy="58" r="7" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="176" cy="70" r="4" fill="currentColor"/>',
    healing: '<path d="M96 112c14-24 34-34 64-34s50 10 64 34" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M100 132h34l10-22 14 40 10-18h32" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M126 86l10 14M194 86l-10 14" stroke="currentColor" stroke-width="1.3"/>',
    anatomy: '<path d="M160 140c-22-18-36-34-36-52a20 20 0 0 1 36-12 20 20 0 0 1 36 12c0 18-14 34-36 52Z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M160 64v-16M160 48l-10 8M160 48l10 8M112 96c-14 8-22 22-22 40M208 96c14 8 22 22 22 40" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".8"/>',
    philosophy: '<path d="M104 70h112M116 80h88M124 80v58M150 80v58M170 80v58M196 80v58M108 146h104" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="160" cy="104" r="12" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M160 92v24M148 104h24" stroke="currentColor" stroke-width="1.1"/>',
    civilizations: '<path d="M100 144h120M114 144l18-36h56l18 36M130 108l14-28h32l14 28M144 80l8-18h16l8 18" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="160" cy="42" r="9" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M160 28v-8M176 34l6-6M144 34l-6-6" stroke="currentColor" stroke-width="1.2"/>',
    spirituality: '<path d="M160 52c10 16 16 28 16 40a16 16 0 0 1-32 0c0-12 6-24 16-40Z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M160 132c-26 0-48-12-58-34 24-4 44 6 58 34ZM160 132c26 0 48-12 58-34-24-4-44 6-58 34ZM160 132c-14 14-32 20-52 18 4-18 22-28 52-18ZM160 132c14 14 32 20 52 18-4-18-22-28-52-18Z" fill="none" stroke="currentColor" stroke-width="1.4"/>',
    science: '<circle cx="160" cy="100" r="8" fill="currentColor"/><ellipse cx="160" cy="100" rx="58" ry="24" fill="none" stroke="currentColor" stroke-width="1.5"/><ellipse cx="160" cy="100" rx="58" ry="24" fill="none" stroke="currentColor" stroke-width="1.5" transform="rotate(60 160 100)"/><ellipse cx="160" cy="100" rx="58" ry="24" fill="none" stroke="currentColor" stroke-width="1.5" transform="rotate(120 160 100)"/><circle cx="214" cy="100" r="4" fill="currentColor"/><circle cx="133" cy="50" r="4" fill="currentColor"/>',
    consciousness: '<path d="M96 100c18-30 40-44 64-44s46 14 64 44c-18 30-40 44-64 44s-46-14-64-44Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="160" cy="100" r="20" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="160" cy="100" r="8" fill="currentColor"/><path d="M160 40v-12M160 172v-12M84 100H72M248 100h-12" stroke="currentColor" stroke-width="1.3"/>',
    history: '<circle cx="160" cy="100" r="48" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M160 66v34l22 14M160 52v8M160 140v8M112 100h8M200 100h8" stroke="currentColor" stroke-width="1.5"/><path d="M160 28l8 12h-16zM160 172l8-12h-16z" fill="currentColor"/>'
  };
  A.category = function (id) {
    return '<svg viewBox="0 0 320 200" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><g>' + (MOTIF[id] || MOTIF.divinity) + '</g></svg>';
  };

  /* ---------- seeded geometric emblem (original mandala-like art) ---------- */
  A.emblem = function (seed, opts) {
    opts = opts || {};
    var r = rng(seed), petals = 6 + Math.floor(r() * 5), cx = 160, cy = 100, R = opts.r || 52;
    var tones = ['#B99A60', '#183D35', '#A9B8A0', '#B06A4A', '#8C6F45', '#7C8FA3'];
    var c1 = tones[Math.floor(r() * tones.length)], c2 = tones[Math.floor(r() * tones.length)];
    var inner = '';
    for (var i = 0; i < petals; i++) {
      var a = (360 / petals) * i;
      inner += '<path d="M' + cx + ' ' + (cy - R) + ' C ' + (cx + R * .55) + ' ' + (cy - R * .7) + ', ' + (cx + R * .55) + ' ' + (cy - R * .25) + ', ' + cx + ' ' + (cy - R * .15) + ' C ' + (cx - R * .55) + ' ' + (cy - R * .25) + ', ' + (cx - R * .55) + ' ' + (cy - R * .7) + ', ' + cx + ' ' + (cy - R) + ' Z" transform="rotate(' + a + ' ' + cx + ' ' + cy + ')" fill="none" stroke="' + (i % 2 ? c1 : c2) + '" stroke-width="1.5" opacity=".85"/>';
    }
    var dots = '';
    for (var k = 0; k < 8; k++) { var da = (k / 8) * Math.PI * 2 + r(); dots += '<circle cx="' + (cx + Math.cos(da) * (R + 22)).toFixed(1) + '" cy="' + (cy + Math.sin(da) * (R + 22)).toFixed(1) + '" r="' + (1.5 + r() * 2.2).toFixed(1) + '" fill="' + (k % 2 ? c1 : c2) + '" opacity=".7"/>'; }
    return '<svg viewBox="0 0 320 200" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="160" cy="100" r="' + (R + 30) + '" fill="none" stroke="' + c1 + '" stroke-width="1" opacity=".4" stroke-dasharray="2 6"/>' +
      '<circle cx="160" cy="100" r="' + R + '" fill="none" stroke="' + c2 + '" stroke-width="1.6" opacity=".7"/>' + inner +
      '<circle cx="160" cy="100" r="' + (R * .3) + '" fill="' + c1 + '" opacity=".85"/><circle cx="160" cy="100" r="' + (R * .12) + '" fill="#F8F5ED" opacity=".9"/>' + dots + '</svg>';
  };

  /* ---------- botanical illustration helpers ---------- */
  function leaf(x, y, len, ang, w, fill, vein) {
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + ang + ')"><path d="M0 0 C ' + (len * .28).toFixed(1) + ' ' + (-w) + ', ' + (len * .72).toFixed(1) + ' ' + (-w) + ', ' + len + ' 0 C ' + (len * .72).toFixed(1) + ' ' + w + ', ' + (len * .28).toFixed(1) + ' ' + w + ', 0 0 Z" fill="' + fill + '"/><path d="M2 0 H ' + (len - 4) + '" stroke="' + (vein || '#183D35') + '" stroke-width=".9" opacity=".45"/></g>';
  }
  function pairLeaves(stemX, ys, len, spread, fill, vein) {
    var s = '';
    ys.forEach(function (y, i) {
      var k = 1 - i * .07;
      s += leaf(stemX, y, len * k, -spread - (i % 2) * 6, len * .3, fill, vein) + leaf(stemX, y, len * k, spread + (i % 2) * 6, len * .3, fill, vein);
    });
    return s;
  }
  function potBase() { return '<ellipse cx="240" cy="316" rx="120" ry="14" fill="#183D35" opacity=".08"/>'; }
  A.plant = function (id) {
    var bg = { tulsi: '#E7EEE2', ashwagandha: '#EFE9DA', turmeric: '#F1E7D2', aloe: '#E3EDE6', neem: '#E6EEE0', brahmi: '#E4EEE9', ginger: '#EFE9D8', garlic: '#F0EBDF', lavender: '#EAE6F1', peppermint: '#E4EEE7' }[id] || '#EDE5D5';
    var body = '';
    if (id === 'tulsi') {
      body += '<path d="M240 310 C 238 260, 242 200, 240 128" stroke="#183D35" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
        pairLeaves(240, [280, 252, 224, 196, 168], 62, 52, '#6F8E6B', '#183D35') +
        leaf(240, 290, 54, 155, 15, '#7E9C78') + leaf(240, 290, 54, 25, 15, '#7E9C78') +
        '<g stroke="#7C5E86" stroke-width="2" fill="#A98BB3">' +
        [[240, 128, 0], [232, 116, -18], [248, 114, 18], [226, 102, -26], [254, 100, 26], [236, 90, -10], [244, 88, 10], [240, 76, 0]].map(function (f) { return '<ellipse cx="' + f[0] + '" cy="' + f[1] + '" rx="5" ry="8" transform="rotate(' + f[2] + ' ' + f[0] + ' ' + f[1] + ')"/>'; }).join('') + '</g>' +
        '<circle cx="214" cy="170" r="4" fill="#B06A4A"/><circle cx="266" cy="196" r="4" fill="#B06A4A"/>';
    } else if (id === 'ashwagandha') {
      body += '<path d="M240 310 C 236 250, 244 200, 240 150" stroke="#183D35" stroke-width="3.2" fill="none" stroke-linecap="round"/>' +
        '<path d="M240 250 C 210 226, 190 200, 178 170M240 236 C 270 214, 290 190, 300 160M240 196 C 218 178, 206 158, 200 134M240 190 C 262 172, 276 154, 282 132" stroke="#183D35" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        leaf(240, 284, 56, 160, 17, '#8A9B72') + leaf(240, 284, 56, 20, 17, '#8A9B72') +
        leaf(178, 170, 44, -150, 13, '#8A9B72') + leaf(300, 160, 44, -30, 13, '#8A9B72') +
        leaf(200, 134, 38, -140, 11, '#93A47B') + leaf(282, 132, 38, -40, 11, '#93A47B') +
        leaf(240, 214, 46, -70, 13, '#7E9067') + leaf(240, 206, 46, -110, 13, '#7E9067') +
        '<circle cx="172" cy="168" r="9" fill="#C47A4E"/><circle cx="306" cy="158" r="9" fill="#C47A4E"/><circle cx="196" cy="132" r="7.5" fill="#D08A5C"/><circle cx="288" cy="128" r="7.5" fill="#D08A5C"/><circle cx="240" cy="146" r="7" fill="#C47A4E"/>' +
        '<path d="M166 162l-6-6M312 152l6-6M190 126l-5-5M294 122l5-5" stroke="#8C6F45" stroke-width="1.4"/>';
    } else if (id === 'turmeric') {
      body += '<g fill="none" stroke="#2E5B45" stroke-width="3" stroke-linecap="round"><path d="M240 310V120"/><path d="M240 310C 214 250, 200 200, 196 130"/><path d="M240 310C 266 250, 280 200, 284 130"/></g>' +
        leaf(196, 130, 96, -108, 24, '#4E7C5C') + leaf(284, 130, 96, -72, 24, '#4E7C5C') + leaf(240, 120, 108, -90, 26, '#3F6E52') +
        leaf(214, 220, 80, -128, 20, '#5C8A67') + leaf(266, 220, 80, -52, 20, '#5C8A67') +
        '<g transform="translate(160 296)"><ellipse cx="0" cy="0" rx="46" ry="20" fill="#D08A3E"/><path d="M-46 0c8 8 18 12 30 12M-10-8c10 4 20 4 30 0M20 6c8-2 14-6 18-12" stroke="#9A5A1E" stroke-width="2" fill="none"/>' +
        '<circle cx="88" cy="-4" r="22" fill="#E8A13F"/><circle cx="88" cy="-4" r="14" fill="#F2C15E"/><path d="M88-16v24M76-4h24" stroke="#C67E24" stroke-width="1.6"/></g>';
    } else if (id === 'aloe') {
      var al = '';
      [[-62, 92, 30, '#5F9276'], [-38, 118, 32, '#6FA184'], [-14, 136, 34, '#7BAF90'], [14, 136, 34, '#7BAF90'], [38, 118, 32, '#6FA184'], [62, 92, 30, '#5F9276']].forEach(function (p) {
        al += '<path d="M240 300 C ' + (240 + p[0] * .35) + ' ' + (300 - p[1] * .6) + ', ' + (240 + p[0] * .8) + ' ' + (300 - p[1]) + ', ' + (240 + p[0]) + ' ' + (300 - p[1]) + ' C ' + (240 + p[0] * .9) + ' ' + (300 - p[1] * .5) + ', ' + (240 + p[0] * .5) + ' ' + (300 - p[1] * .2) + ', 240 300 Z" fill="' + p[3] + '" stroke="#183D35" stroke-width="1.2"/>';
      });
      al += '<g fill="#C9DCC9" opacity=".85">' + [[-40, 220, -55], [-22, 190, -70], [0, 168, -90], [22, 190, -110], [40, 220, -125]].map(function (t) { return '<circle cx="' + (240 + t[0] * .7) + '" cy="' + t[1] + '" r="3"/>'; }).join('') + '</g>';
      body += al + '<g transform="translate(332 270)"><circle r="30" fill="#DDEBDD" stroke="#183D35" stroke-width="1.4"/><circle r="21" fill="#BFDCC6"/><path d="M-12-6c8 4 16 4 24 0M-8 6c6 3 12 3 18 0" stroke="#4E7C5C" stroke-width="1.4" fill="none"/></g>';
    } else if (id === 'neem') {
      body += '<path d="M236 310 C 232 250, 240 180, 236 100" stroke="#183D35" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
        '<path d="M236 270 C 200 250, 180 228, 168 196M236 236 C 272 216, 292 194, 304 162M236 196 C 206 180, 190 160, 184 132M236 168 C 262 154, 278 138, 286 112" stroke="#183D35" stroke-width="2" fill="none" stroke-linecap="round"/>';
      [[236, 270, 130, 96], [236, 236, 50, 96], [236, 196, 140, 80], [236, 168, 40, 80]].forEach(function (b) {
        var ang = b[2], len = b[3];
        body += '<path d="M' + b[0] + ' ' + b[1] + ' l ' + (Math.cos(ang * Math.PI / 180) * len).toFixed(0) + ' ' + (Math.sin(ang * Math.PI / 180) * len).toFixed(0) + '" stroke="#183D35" stroke-width="1.6"/>';
        for (var i = 1; i <= 5; i++) {
          var px = b[0] + Math.cos(ang * Math.PI / 180) * len * i / 5.5, py = b[1] + Math.sin(ang * Math.PI / 180) * len * i / 5.5;
          body += leaf(px, py, 34, ang - 62, 9, '#5E8A5F') + leaf(px, py, 34, ang + 62, 9, '#6F9A6D');
        }
      });
      body += '<circle cx="176" cy="190" r="8" fill="#B99A60"/><circle cx="300" cy="156" r="8" fill="#B99A60"/><circle cx="184" cy="126" r="7" fill="#B99A60"/><circle cx="288" cy="106" r="7" fill="#B99A60"/>';
    } else if (id === 'brahmi') {
      body += '<g fill="none" stroke="#2F6B52" stroke-width="2.4" stroke-linecap="round"><path d="M150 300 C 180 270, 220 264, 252 282 C 282 298, 312 280, 336 250"/><path d="M204 274 C 214 240, 232 216, 256 196"/><path d="M282 290 C 286 256, 272 230, 252 210"/></g>' +
        '<g fill="#6E9F7F" stroke="#183D35" stroke-width="1.1">' +
        [[176, 274, 13], [208, 266, 14], [240, 272, 13], [270, 290, 12], [300, 286, 12], [328, 260, 12], [222, 248, 12], [244, 222, 12], [262, 200, 11], [286, 250, 11], [264, 232, 11], [194, 286, 11], [314, 270, 10]].map(function (c) { return '<ellipse cx="' + c[0] + '" cy="' + c[1] + '" rx="' + c[2] + '" ry="' + (c[2] * .72).toFixed(1) + '" transform="rotate(' + ((c[0] * 7) % 50 - 25) + ' ' + c[0] + ' ' + c[1] + ')"/>'; }).join('') + '</g>' +
        '<g fill="#F3F6F0" stroke="#8C6F45" stroke-width="1.1"><circle cx="256" cy="190" r="7"/><circle cx="248" cy="178" r="5"/><circle cx="264" cy="176" r="5"/></g>' +
        '<g fill="#B9C9E0" stroke="#5B6E8A" stroke-width="1"><circle cx="336" cy="246" r="6"/><circle cx="344" cy="236" r="4"/></g>';
    } else if (id === 'ginger') {
      body += '<g fill="none" stroke="#3F7352" stroke-width="3" stroke-linecap="round"><path d="M240 310V110"/><path d="M240 310C 216 240, 206 180, 208 120"/><path d="M240 310C 266 240, 276 180, 274 120"/></g>' +
        leaf(208, 120, 96, -104, 17, '#4F7F5D') + leaf(274, 120, 96, -76, 17, '#4F7F5D') + leaf(240, 110, 104, -90, 18, '#3F6E52') +
        leaf(224, 210, 70, -122, 13, '#5C8A67') + leaf(258, 210, 70, -58, 13, '#5C8A67') +
        '<g transform="translate(150 294)"><path d="M0 0 C 10-18 34-22 50-10 C 66-22 90-18 102 0 C 92 16 68 20 52 10 C 36 20 10 16 0 0Z" fill="#D9B37C" stroke="#8C6F45" stroke-width="1.6"/><path d="M50-10c4 8 4 14 2 20M26-14c6 6 8 12 8 18M74-14c-6 6-8 12-8 18" stroke="#8C6F45" stroke-width="1.3" fill="none"/>' +
        '<circle cx="128" cy="-6" r="19" fill="#EAD3A4" stroke="#8C6F45" stroke-width="1.4"/><circle cx="128" cy="-6" r="11" fill="#F3E3BE"/></g>';
    } else if (id === 'garlic') {
      body += '<g transform="translate(240 250)">' +
        '<path d="M0-58 C 40-40 56 0 44 34 C 30 56 10 62 0 62 C-10 62-30 56-44 34 C-56 0-40-40 0-58Z" fill="#F4EFE2" stroke="#8C6F45" stroke-width="1.6"/>' +
        '<path d="M0-58 C 16-30 18 10 6 60M0-58 C-16-30-18 10-6 60M-26-38 C-38-6-34 30-20 52M26-38 C 38-6 34 30 20 52" fill="none" stroke="#B9A583" stroke-width="1.3"/>' +
        '<path d="M0-58 C 4-86-10-112-22-128M0-58 C 10-92 22-110 34-126" fill="none" stroke="#6F9A6D" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M-30-128 C-24-112-10-108 0-114 C 10-108 24-112 30-128 C 16-136 10-142 0-150 C-10-142-16-136-30-128Z" fill="#E9E4F0" stroke="#7C6E91" stroke-width="1.3"/></g>' +
        '<g transform="translate(150 292)"><ellipse rx="26" ry="17" fill="#F1E7D2" stroke="#8C6F45" stroke-width="1.4"/><path d="M-12-8c6 6 8 12 6 18M2-10c6 6 8 12 6 18M14-6c-4 6-6 10-4 14" stroke="#B9A583" stroke-width="1.2" fill="none"/></g>';
    } else if (id === 'lavender') {
      var st = [[-40, 0, 150, '#8B79B0'], [-16, -10, 176, '#7C6BA3'], [10, -8, 166, '#8B79B0'], [36, 4, 142, '#9A88BE'], [58, 18, 118, '#8B79B0']];
      st.forEach(function (s) {
        var bx = 240 + s[0] * .4, tx = 240 + s[0], ty = 310 - s[2];
        body += '<path d="M' + bx + ' 310 C ' + bx + ' ' + (310 - s[2] * .4) + ', ' + (tx - 6) + ' ' + (ty + 30) + ', ' + tx + ' ' + ty + '" fill="none" stroke="#6E8B6F" stroke-width="2.4" stroke-linecap="round"/>';
        for (var i = 0; i < 9; i++) {
          var yy = ty + i * 9, xx = tx + (i % 2 ? 4 : -4);
          body += '<ellipse cx="' + xx + '" cy="' + yy + '" rx="5.2" ry="6.4" fill="' + s[3] + '" transform="rotate(' + (i % 2 ? 24 : -24) + ' ' + xx + ' ' + yy + ')"/>';
        }
        body += leaf(bx + 2, 310 - s[2] * .3, 40, s[0] > 0 ? -30 : 210, 6, '#8FA98C') + leaf(bx + 2, 310 - s[2] * .45, 34, s[0] > 0 ? -150 : 30, 5.5, '#9DB39A');
      });
    } else if (id === 'peppermint') {
      body += '<path d="M240 310 C 238 250, 242 190, 240 128" stroke="#2F6B52" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '<path d="M240 250 C 216 240, 198 224, 186 204M240 220 C 264 210, 282 194, 294 174M240 188 C 220 178, 206 164, 196 148" stroke="#2F6B52" stroke-width="2" fill="none" stroke-linecap="round"/>';
      [[240, 278, -150, 58], [240, 278, -30, 58], [240, 246, -160, 54], [240, 246, -20, 54], [240, 214, -165, 50], [240, 214, -15, 50], [240, 184, -170, 44], [240, 184, -10, 44], [240, 154, -155, 38], [240, 154, -25, 38]].forEach(function (l, i) {
        body += leaf(l[0], l[1], l[3], l[2], 12 + (i % 2), i % 3 === 0 ? '#6FA184' : '#7FAF8E');
      });
      body += '<g fill="#B6A6D6" stroke="#7C6E91" stroke-width="1"><circle cx="240" cy="124" r="7"/><circle cx="228" cy="132" r="5"/><circle cx="252" cy="132" r="5"/><circle cx="234" cy="114" r="5"/><circle cx="248" cy="112" r="5"/><circle cx="240" cy="102" r="4.5"/></g>' +
        '<path d="M240 130v-36" stroke="#2F6B52" stroke-width="2"/>';
    }
    return '<svg viewBox="0 0 480 360" role="img" aria-label="Original botanical illustration of ' + id + ' (stylised, not to scale)" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="pbg' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBF8F0"/><stop offset="1" stop-color="' + bg + '"/></linearGradient></defs>' +
      '<rect width="480" height="360" fill="url(#pbg' + id + ')"/>' +
      '<circle cx="400" cy="66" r="52" fill="none" stroke="#B99A60" stroke-width="1.2" opacity=".55"/><circle cx="400" cy="66" r="38" fill="none" stroke="#B99A60" stroke-width="1" opacity=".4" stroke-dasharray="2 6"/>' +
      '<path d="M40 322h400" stroke="#8C6F45" stroke-width="1" opacity=".35"/>' + potBase() + body +
      '<g font-family="Inter, sans-serif" font-size="9" letter-spacing="2.4" fill="#8C6F45" opacity=".85"><text x="28" y="34">DIVINITY · BOTANICAL STUDY</text><text x="452" y="34" text-anchor="end">PLATE ' + String(hash(id) % 90 + 10) + '</text></g></svg>';
  };

  /* ---------- figure medallion (abstract emblem, not a portrait) ---------- */
  A.medallion = function (fig) {
    var r = rng('med-' + fig.id), initials = fig.name.replace(/[^A-Za-zÀ-žĀ-ž ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('');
    var tones = [['#E7EEE2', '#2F5B4A'], ['#EFE9DA', '#8C6F45'], ['#E9E3EF', '#5F5378'], ['#E6ECEF', '#3F5F6E'], ['#F1E3DB', '#9A5538']];
    var t = tones[Math.floor(r() * tones.length)], n = 8 + Math.floor(r() * 6), lines = '';
    for (var i = 0; i < n; i++) { var a = (360 / n) * i; lines += '<line x1="60" y1="30" x2="60" y2="18" stroke="' + t[1] + '" stroke-width="1.4" opacity=".55" transform="rotate(' + a + ' 60 60)"/>'; }
    return '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">' +
      '<rect width="120" height="120" fill="' + t[0] + '"/>' +
      '<circle cx="60" cy="60" r="42" fill="none" stroke="' + t[1] + '" stroke-width="1.6" opacity=".7"/>' +
      '<circle cx="60" cy="60" r="34" fill="none" stroke="' + t[1] + '" stroke-width="1" opacity=".45" stroke-dasharray="2 5"/>' + lines +
      '<text x="60" y="69" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-size="30" font-weight="600" fill="' + t[1] + '">' + initials + '</text></svg>';
  };

  /* ---------- decorative divider ---------- */
  A.divider = function () {
    return '<div class="ornament" aria-hidden="true"><span class="diamond"></span></div>';
  };
})();
