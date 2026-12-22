'use strict';
// Shared claim guard: used by scripts/audit-lesson-claims.js (deploy ratchet)
// and scripts/expand-course.js (rejects model-generated sections that invent
// institutions, policies, projects or figures).

const QUALIFY = /\b(propos(?:ed|al|als)|draft|recommend(?:ed|ation|ations)?|not\s+enacted|does\s+not\s+exist|do\s+not\s+exist|no\s+(?:comprehensive|statutory|enacted|notified)|earlier\s+version|fabricated|correction|corrected|removed|unverified|not\s+been|has\s+not|have\s+not|wrong|false|avoid|must\s+not|cannot\s+be\s+presented|not\s+law|not\s+a\s+statute|not\s+established|not\s+operational|does\s+not\s+(?:create|impose|mandate|replace)|do\s+not\s+use|known\s+error)\b/i;

const KNOWN_FALSE = [
  { id: 'fake-ai-authority', re: /\bNational Artificial Intelligence Authority\b|\bNAIA\b/g, why: 'Invented institution: no National AI Authority has been established by statute.' },
  { id: 'fake-ai-ethics-council', re: /\bAI Ethics Council\b/g, why: 'No statutory AI Ethics Council chaired by the PSA exists.' },
  { id: 'fake-ai-registry', re: /\bNational AI Registry\b/g, why: 'Invented registry: no notified National AI Registry exists.' },
  { id: 'fake-model-card-spec', re: /\bAI Model Card Specification\b/g, why: 'No MeitY-notified mandatory AI Model Card Specification exists.' },
  { id: 'fake-tata-consortium', re: /Tata[\u2011\u2013-]Power[\u2011\u2013-]Siemens/g, why: 'Wrong: the Dholera fab is Tata Electronics with PSMC (Powerchip), not Power-Siemens.' },
  { id: 'fake-vedanta-foxconn', re: /Vedanta[\u2011\u2013-]Foxconn/g, why: 'Wrong: Vedanta-Foxconn did not announce a 40 nm fab in Dholera.' },
  { id: 'wrong-nqm-figures', re: /National Quantum Mission[^.]{0,160}(?:8,000\s*crore|2020[\u2011\u2013-]21)|(?:8,000\s*crore|Union Budget 2020[\u2011\u2013-]21)[^.]{0,160}National Quantum Mission/g, why: 'Wrong NQM facts: approved 19 April 2023, Rs 6,003.65 crore, 2023-24 to 2030-31.' },
  { id: 'fake-isro-qkd', re: /1\s*kbps\s*over\s*1,?200\s*km|300\s*metres?\s+in\s+2022[^.]{0,80}1\s*kbps/gi, why: 'Unverified ISRO QKD claim (1 kbps over 1,200 km / 300 m in 2022).' },
  { id: 'fake-qkd-link', re: /300\s*km[^.]{0,90}Delhi[^.]{0,40}Chandigarh/gi, why: 'Unverified 300 km Delhi-Chandigarh QKD fibre link claim.' },
  { id: 'fake-27-qubit', re: /27[\u2011\u2013-]qubit/gi, why: 'Unverified 27-qubit superconducting testbed claim.' },
  { id: 'fake-sbrf', re: /\bSynthetic Biology Regulatory Framework\b|\bSBRF\b/g, why: 'Invented framework: no DBT SBRF 2022/2023 exists.' },
  { id: 'fake-containment-ladder', re: /\bPrecautionary Containment Ladder\b/gi, why: 'Invented regulatory instrument.' },
  { id: 'fake-personnel-reliability', re: /\bPersonnel Reliability Programme\b/gi, why: 'Unverified biosecurity programme presented as operational.' },
  { id: 'fake-consent-schema', re: /\bUnified Consent Schema\b/gi, why: 'Unverified JSON-LD consent schema presented as established.' },
  { id: 'fake-dpia-mandate', re: /(?:Act\s+also\s+)?mandates?\s+(?:a\s+)?(?:Data Protection Impact Assessment|DPIA)[^.]{0,120}|(?:Data Protection Impact Assessment|DPIA)[^.]{0,80}mandat/gi, why: 'The DPDP Act 2023 does not impose a universal mandatory DPIA in the terms claimed; verify against the Act and DPDP Rules 2025.' },
  { id: 'fake-dpb-suspension', re: /Data Protection Board[^.]{0,120}empowered\s+to\s+order\s+suspension\s+of\s+processing/gi, why: 'Unverified statutory power attributed to the Data Protection Board.' },
  { id: 'fake-isedp', re: /\bIndigenous Semiconductor Equipment Development Programme\b/gi, why: 'Invented programme.' },
  { id: 'fake-genomic-surveillance', re: /\bEffluent Genomic Surveillance System\b/gi, why: 'Invented requirement.' },
  { id: 'fake-qsc-migration', re: /Quantum[\u2011\u2013-]Safe\s+Cryptography\s+Migration\s+Profile/gi, why: 'Invented policy document.' },
  { id: 'fake-biosecurity-policy', re: /National Biosecurity Policy[^.]{0,140}(?:mandates?|establishes|requires|must)/gi, why: 'No enacted National Biosecurity Policy; label as proposal or remove.' },
  { id: 'fake-cerp', re: /\bControlled Environmental Release Permit\b/gi, why: 'Invented permit name.' }
];

const ALLOWED_INSTITUTIONS = new Set([
  'National Security Council',
  'National Development Council',
  'National Highways Authority',
  'National Legal Services Authority',
  'National Dairy Development Board',
  'National Ganga Council',
  'National Accreditation Board',
  'National Integration Council',
  'National Security Advisory Board',
  'National Social Security Board',
  'National Pharmaceutical Pricing Authority',
  'National Highway Authority',
  'National Coastal Zone Management Authority',
  'National Monuments Authority',
  'National Dam Safety Authority',
  'National Financial Reporting Authority',
  'National Innovation Council',
  'National Agricultural Education Accreditation Board',
  'National Fisheries Development Board',
  'National Medicinal Plants Board',
  'National Research Council',
  'National Afforestation and Eco-Development Board',
  'National Council for Promotion of Urdu Language',
  'National Payments Corporation of India', 'National Health Authority', 'National Quantum Mission',
  'National AI Mission', 'National AI Portal', 'National Data Governance Framework',
  'National Statistical Office', 'National Statistical Commission', 'National Green Tribunal',
  'National Human Rights Commission', 'National Commission for Women', 'National Commission for Minorities',
  'National Commission for Scheduled Castes', 'National Commission for Scheduled Tribes',
  'National Commission for Backward Classes', 'National Medical Commission', 'National Testing Agency',
  'National Council of Educational Research and Training', 'National Informatics Centre',
  'National Critical Information Infrastructure Protection Centre', 'National Cyber Security Coordinator',
  'National Biodiversity Authority', 'National Tiger Conservation Authority', 'National Disaster Management Authority',
  'National Investigation Agency', 'National Security Guard', 'National Technical Research Organisation',
  'National Skill Development Corporation', 'National Bank for Agriculture and Rural Development',
  'National Housing Bank', 'National Highways Authority of India', 'National Remote Sensing Centre',
  'National Institute of Electronics and Information Technology', 'National Institute of Open Schooling',
  'National Law University', 'National Defence Academy', 'National Board of Examinations',
  'National Biodiversity Board', 'National Data & Analytics Platform', 'National e-Governance Services',
  'National Research Foundation', 'National Science Foundation', 'National Knowledge Network',
  'National Academic Depository', 'National Digital Library', 'National Career Service',
  'National Scholarship Portal', 'National Agriculture Market', 'National Health Mission',
  'National Rural Health Mission', 'National Urban Health Mission', 'National AYUSH Mission',
  'National Education Mission', 'National Livelihoods Mission', 'National Rural Livelihoods Mission',
  'National Urban Livelihoods Mission', 'National Solar Mission', 'National Water Mission',
  'National Mission for Sustainable Agriculture', 'National Mission on Himalayan Studies',
  'National Mission on Interdisciplinary Cyber Physical Systems', 'National Supercomputing Mission',
  'National Semiconductor Mission', 'National Broadband Mission', 'National Digital Communications Policy',
  'National Logistics Policy', 'National Retail Policy', 'National Electricity Plan',
  'National Tariff Policy', 'National Wildlife Action Plan', 'National Action Plan on Climate Change',
  'National Clean Air Programme', 'National Afforestation Programme', 'National River Conservation Plan',
  'National Mission for Clean Ganga', 'National Perspective Plan', 'National Manufacturing Policy',
  'National Policy on Electronics', 'National Policy on Software Products', 'National Startup Advisory Council',
  'National Startup Awards', 'National Single Window System', 'National IPR Policy',
  'National Data Sharing and Accessibility Policy', 'National Geospatial Policy',
  'National Space Policy', 'National Quantum Strategy', 'National Deep Tech Startup Policy',
  'National Biofuel Policy', 'National Biotechnology Development Strategy', 'National Biopharma Mission',
  'National Health Stack', 'National Digital Health Mission', 'National Health Digital Mission',
  'National Health Claims Exchange', 'National Telemedicine Service',
  'National Green Hydrogen Mission', 'National Hydrogen Mission', 'National Energy Storage Mission',
  'National Electric Mobility Mission', 'National Automotive Innovation', 'National Research Development Corporation'
]);

function htmlToText(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<div[^>]*class="[^"]*q-opt[^"]*"[^>]*>[\s\S]*?<\/div>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&mdash;/g, '-').replace(/&ndash;/g, '-')
    .replace(/&rsquo;/g, "'").replace(/&lsquo;/g, "'").replace(/&quot;/g, '"').replace(/&#8377;/g, 'Rs ')
    .replace(/[\u2011\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ');
}

function checkHtml(html) {
  const text = htmlToText(html);
  const errors = [];
  const warnings = [];
  for (const rule of KNOWN_FALSE) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(text)) !== null) {
      const start = Math.max(0, m.index - 500);
      const end = Math.min(text.length, m.index + m[0].length + 500);
      if (QUALIFY.test(text.slice(start, end))) continue;
      errors.push({ id: rule.id, term: m[0].slice(0, 80), why: rule.why, snippet: text.slice(Math.max(0, m.index - 90), m.index + m[0].length + 90) });
      if (errors.length > 40) break;
    }
  }
  const instRe = /\bNational\s+[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,4}\s+(?:Authority|Registry|Council|Board)\b/g;
  let im;
  while ((im = instRe.exec(text)) !== null) {
    const name = im[0].replace(/\s+/g, ' ').trim();
    if (ALLOWED_INSTITUTIONS.has(name)) continue;
    const window = text.slice(Math.max(0, im.index - 400), im.index + name.length + 400);
    if (QUALIFY.test(window)) continue;
    warnings.push({ id: 'unverified-institution', term: name, why: 'Institution name not in the verified allowlist and not marked as proposed.' });
    if (warnings.length > 40) break;
  }
  return { errors, warnings };
}

module.exports = { KNOWN_FALSE, ALLOWED_INSTITUTIONS, QUALIFY, htmlToText, checkHtml };
