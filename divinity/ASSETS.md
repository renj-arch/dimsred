# DIVINITY — Asset, licence and source log

Last updated: 2027-01-02. This file records the origin and licence status of every asset used by the DIVINITY experience (homepage at `/divinity`, pages under `/divinity/`, data at `/data/divinity-content.json`).

## 1. Original work created for DIVINITY

| Asset | Location | Licence / status |
|---|---|---|
| Layouts, components and page composition | `divinity/divinity.css`, `divinity/*.html`, `divinity/*.js` | Original work created for DIVINITY (vlymbooq). No third-party template, theme or site layout is copied. |
| Hero illustration (manuscript, botanical branch, celestial sun, arch, orbital diagram, horizon) | `divinity/art.js` → `DV.art.hero()` | Original SVG illustration. |
| Category motifs (14) | `divinity/art.js` → `DV.art.category()` | Original SVG line art. |
| Botanical illustrations (10 plants) | `divinity/art.js` → `DV.art.plant()` | Original stylised SVG illustrations; not to scale and not a field identification guide. |
| Figure medallions | `divinity/art.js` → `DV.art.medallion()` | Original abstract emblem illustrations with initials. **Not historical portraits.** |
| Geometric emblems (traditions, scriptures, medicine, articles, topics) | `divinity/art.js` → `DV.art.emblem()` | Original seeded SVG artwork. |
| Interface icons | `divinity/art.js` → `ICONS` | Original simple line icons drawn for DIVINITY. |
| Ornaments, textures, patterns | `divinity/divinity.css` | Original CSS. |

No copyrighted photographs, manuscript scans, maps, paintings or third-party illustration sets are reproduced. Historical portraits are not used; figure pages display an original emblem and say so.

## 2. Fonts (open licence)

Loaded from Google Fonts (CSS2 API) with `display=swap`:

- **Cormorant Garamond** — SIL Open Font License 1.1 (headings, quotations).
- **Inter** — SIL Open Font License 1.1 (body, interface).
- **Noto Sans Malayalam**, **Noto Serif Devanagari**, **Noto Naskh Arabic**, **Noto Sans Hebrew**, **Noto Sans Gurmukhi**, **Noto Serif SC** — SIL Open Font License 1.1 (script fallbacks for Malayalam, Sanskrit/Hindi, Arabic, Hebrew, Gurmukhi and Chinese).

System serif/sans fallbacks are used if fonts fail to load.

## 3. Original-language texts and translations

- **Ancient original-language texts** (Sanskrit, Pāli transliteration, Gurmukhi, Hebrew, Arabic, Avestan transliteration, Classical Chinese, Hebrew Bible) are public-domain ancient compositions. Unicode text is transcribed for study; readers are advised to compare critical editions and recensions.
- **Working glosses** labelled “Working gloss (DIVINITY)” are original editorial aids written for this project. They are not scholarly editions and are marked as such.
- **Ralph T. H. Griffith, *Hymns of the Rigveda* (1889)** — public domain. Quoted for Ṛg Veda 1.1.1.
- **King James Version of the Bible (1611)** — public domain. Quoted for Genesis 1:1, Psalm 23:1 and Deuteronomy 6:4.
- **James Legge, *The Texts of Taoism* (1891)** — public domain. Quoted for Tao Te Ching chapter 1.
- **Translations of the Quran** in any language are interpretations; the working gloss is labelled accordingly and the page advises study with a qualified teacher and reputable edition.
- Scripture names, chapter/passage references and historical context are drawn from the reference works listed in section 5.

## 4. Content data

- Structured content: `data/divinity-content.json` (version 1.0, updated 2027-01-02), separated from the interface.
- Every biography, plant, scripture, medical tradition, disease page, article, timeline event, wisdom comparison and Then & Now entry lists at least one reference source.
- Every edge in the knowledge connection graph carries one or more cited sources.
- The legacy single-page study hub is preserved at `divinity/classic.html` (original vlymbooq content).

## 5. Reference sources

Reference links point to publicly accessible reference works and official information pages:

- **Wikipedia** — encyclopedic overviews used as starting points for history, biography, religious studies, philosophy and science topics. Wikipedia text is CC BY-SA; DIVINITY does not copy article text — entries are original summaries with links for verification.
- **NCCIH (National Center for Complementary and Integrative Health, NIH)** — official consumer/health information for plants and complementary approaches (Aloe Vera, Ashwagandha, Turmeric, Ginger, Garlic, Lavender, Peppermint Oil, Ayurvedic Medicine, Traditional Chinese Medicine, Meditation and Mindfulness, Herbs at a Glance).
- **World Health Organization** — Traditional, complementary and integrative medicine topic page.
- **Ministry of Ayush, Government of India** — official information on Ayurveda, Siddha, Unani and Yoga.
- **UNESCO** — Traditional Vedic chanting (Intangible Cultural Heritage); Memory of the World Programme.
- **Stanford Encyclopedia of Philosophy** — peer-reviewed entries: Consciousness, Self-Consciousness, Stoicism, Confucius, Ibn Sina, Mind in Indian Buddhist Philosophy, Ethics in Indian and Tibetan Buddhism, Religious Experience, Attention.

Reference URLs were checked for availability on 2027-01-02. Encyclopedic summaries are educational starting points; for academic work, follow citations to primary texts, critical editions and peer-reviewed literature.

## 6. Privacy & data handling

- Bookmarks, notes, collections, reading history, citations, reading progress, theme and interface language are stored only in the visitor's browser via `localStorage` (`divinity:v1`). Nothing is uploaded.
- Library export/import uses a locally generated JSON file.
- No third-party analytics, trackers, advertising or embedded content are loaded on DIVINITY pages. Fonts are requested from Google Fonts.

## 7. Accessibility & originality statement

- DIVINITY targets WCAG 2.2 AA: semantic landmarks, skip link, visible focus, keyboard-operable controls, ARIA labels/live regions, reduced-motion support, responsive layouts, text alternatives for meaningful art, and contrast-checked palette tokens in light and dark themes.
- The visual identity (warm ivory / deep forest / antique gold / sage palette, editorial serif/sans pairing, emblem system and layout language) was created specifically for DIVINITY and does not reproduce another website's layout, branding or illustrations.
