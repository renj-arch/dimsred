var fs = require('fs');
var path = require('path');

var root = __dirname;
var BASE = 'https://vlymbooq.qzz.io';
var EXAMS = ['cgl', 'rbi', 'jee', 'neet', 'gate', 'agniveer', 'upsc', 'ibps-po', 'sbi-clerk', 'ssc-gd', 'ctet', 'nda', 'cds', 'clat'];

function today() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

var urls = [];

// Static pages
var staticPages = [
  { loc: '/', priority: '1.0' },
  { loc: '/divinity', priority: '0.9' },
  { loc: '/divinity/discover.html', priority: '0.8' },
  { loc: '/divinity/religions.html', priority: '0.8' },
  { loc: '/divinity/saints.html', priority: '0.8' },
  { loc: '/divinity/scriptures.html', priority: '0.8' },
  { loc: '/divinity/medicine.html', priority: '0.8' },
  { loc: '/divinity/healing.html', priority: '0.8' },
  { loc: '/divinity/plants.html', priority: '0.8' },
  { loc: '/divinity/philosophy.html', priority: '0.8' },
  { loc: '/divinity/history.html', priority: '0.8' },
  { loc: '/divinity/timeline.html', priority: '0.7' },
  { loc: '/divinity/science.html', priority: '0.8' },
  { loc: '/divinity/graph.html', priority: '0.7' },
  { loc: '/divinity/search.html', priority: '0.6' },
  { loc: '/divinity/library.html', priority: '0.5' },
  { loc: '/divinity/about.html', priority: '0.6' },
  { loc: '/divinity/sources.html', priority: '0.6' },
  { loc: '/divinity/classic.html', priority: '0.6' },
  { loc: '/privacy.html', priority: '0.6' },
  { loc: '/dashboard.html', priority: '0.8' },
  { loc: '/community.html', priority: '0.8' },
  { loc: '/leaderboard.html', priority: '0.5' },
  { loc: '/mistakes.html', priority: '0.5' },
  { loc: '/recall.html', priority: '0.8' },
  { loc: '/premium.html', priority: '0.7' },
  { loc: '/badges.html', priority: '0.5' },
  { loc: '/knowledge-graph.html', priority: '0.8' },
  { loc: '/adaptive.html', priority: '0.8' },
  { loc: '/progress.html', priority: '0.7' },
  { loc: '/ask.html', priority: '0.8' },
  { loc: '/map.html', priority: '0.7' },
  { loc: '/flowchart.html', priority: '0.7' },
  { loc: '/news.html', priority: '0.9' },
  { loc: '/magazine.html', priority: '0.9' },
  { loc: '/current-affairs.html', priority: '0.8' },
  { loc: '/archive.html', priority: '0.8' },
  { loc: '/mains.html', priority: '0.9' },
  { loc: '/figures.html', priority: '0.8' },
  { loc: '/subject-figures-index.html', priority: '0.7' },
  { loc: '/revision.html', priority: '0.8' },
];

staticPages.forEach(function(p) {
  urls.push({ loc: BASE + p.loc, priority: p.priority });
});

// Exam index pages + all practice sets
EXAMS.forEach(function(e) {
  // Index page
  urls.push({ loc: BASE + '/' + e + '/', priority: '0.9' });

  var papersDir = path.join(root, '..', e, 'papers');
  if (!fs.existsSync(papersDir)) return;

  var files = fs.readdirSync(papersDir).filter(function(f) { return f.endsWith('.html'); }).sort();
  files.forEach(function(f) {
    urls.push({ loc: BASE + '/' + e + '/papers/' + f, priority: '0.8' });
  });

  // Chapter-wise pages
  var chaptersDir = path.join(root, '..', e, 'chapters');
  if (fs.existsSync(chaptersDir)) {
    var chFiles = fs.readdirSync(chaptersDir).filter(function(f) { return f.endsWith('.html'); }).sort();
    chFiles.forEach(function(f) {
      urls.push({ loc: BASE + '/' + e + '/chapters/' + f, priority: '0.8' });
    });
  }
});

// PDF listing pages or latest.json reference
// (PDFs themselves are behind premium, skip them)

var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
urls.forEach(function(u) {
  xml += '  <url>\n    <loc>' + u.loc + '</loc>\n    <lastmod>' + today() + '</lastmod>\n    <priority>' + u.priority + '</priority>\n  </url>\n';
});
xml += '</urlset>\n';

fs.writeFileSync(path.join(root, '..', 'sitemap.xml'), xml, 'utf-8');
console.log('Sitemap generated: ' + urls.length + ' URLs');
