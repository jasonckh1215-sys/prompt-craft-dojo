# 道 Prompt Craft Dojo

**A mobile-first, zero-dependency interactive web game for mastering 100 primary-authority AI prompting, UX design, and copy/art-direction terms — featuring Spaced Repetition (SRS), multi-term Prompt Builder missions, 3D swipe flashcards, and a bilingual 80/20 Cantonese–English dictionary.**

**[Play Live on Mobile or Desktop → https://jasonckh1215-sys.github.io/prompt-craft-dojo/](https://jasonckh1215-sys.github.io/prompt-craft-dojo/)**

---

## Screenshots

### Desktop (`1440×900`) — Prompt Builder
![Prompt Craft Dojo Desktop Builder](assets/desktop-builder.png)

### Mobile-First (`390×844` iPhone Thumb-Zone UI) — Builder & Dojo Rank
<p align="center">
  <img src="assets/mobile-builder.png" alt="Mobile Prompt Builder Rank S" width="310" />
  &nbsp;&nbsp;
  <img src="assets/mobile-rank.png" alt="Mobile Dojo Belt & SRS Dashboard" width="310" />
</p>

---

## Why I Built This

Most people struggle with AI outputs not because models lack capability, but because prompts rely on vague adjectives (`"make it modern"`, `"keep it simple"`, `"check if this looks okay"`). Dropping a single precise, industry-standard term—like `XML Delimiters`, `tabular-nums`, `Inverted Pyramid`, or `Diffused Key Light`—compresses decades of engineering and design specification into two words.

**Prompt Craft Dojo** turns those **100 canonical terms** into a fast, tactile daily practice loop designed specifically for one-handed phone sessions.

---

## Core Features

- **⚡ Prompt Surgery (10-Card SRS Rounds)**: Diagnose and replace struck-out vague phrases across all 100 authoritative terms, comparing realistic **Before (Vague)** vs. **After (Authority Term)** AI outputs with one-tap copyable prompt templates.
- **🧩 Prompt Builder (12 Multi-Term Missions)**: Snap 3 authoritative terms into real production blueprints (email triage security, zero-hallucination research, mobile hero redesign, 9:16 visual framing), watch the live Prompt Strength Meter hit `100%`, and simulate `S / A / B` combo results.
- **🃏 Swipe Flashcard Deck (Touch Physics + 3D Flip)**: Pointer-tracked drag-to-swipe cards (`Got It` right / `Again` left) with smooth CSS 3D flip (`rotateY(180deg)`) and keyboard shortcuts (`←` / `→` / `Space`).
- **📖 100-Word Authority Dictionary (`粵英 80/20` & `Pure EN`)**: Instant client-side search across English terms, authority organizations (`Anthropic`, `W3C`, `NN/g`, `OWASP`, `Baymard`), and Cantonese keywords (`首屏`, `拇指`, `幻覺`).
- **🥋 Spaced Repetition (SRS) & Dojo Belt Progression**: SM-2-inspired Leitner box scheduling (`Box 0–5`), 7-tier belt ranks (`白帯 White Belt` → `黒帯 Black Belt`), 3-domain mastery & accuracy breakdown, 7-day activity tracker, weakest-terms drill launcher, and one-tap copyable Share Rank Card.
- **📱 True Mobile-First Ergonomics**: Docked 4-tab bottom Thumb-Zone navigation bar, `env(safe-area-inset-bottom)` iOS home-indicator support, `48px–54px` touch targets, sticky bottom `Next →` bar on answer reveal, WCAG 2.2 `4.5:1` contrast & `:focus-visible`, `prefers-reduced-motion`, and synthesized Web Audio chimes.

---

## Primary Authority Sources (100 Canonical Terms)

Every term in the curriculum is strictly grounded in an established technical standard, lab publication, or canonical reference:

| Domain | Count | Primary Authorities Cited |
| :--- | :---: | :--- |
| **AI & Agent Ops** | 34 | Anthropic (*Building Effective Agents*, *Effective Context Engineering*, *XML Tags*, *MCP*), Google Gemini API Docs, OpenAI (*Instruction Hierarchy*, *Evals*), OWASP Top 10 for LLM (`LLM01`, `LLM02`, `LLM06`), NIST AI RMF |
| **UI & Storefront Design** | 33 | Nielsen Norman Group (`NN/g`), Don Norman, Apple HIG (`44pt`, `Thumb Zone`, `Safe Area Insets`), W3C (`WCAG 2.2`, `DTCG Design Tokens`, `WAI-ARIA 1.2`, `CSS Fonts`), MDN, Google Material Design & `web.dev`, Baymard Institute |
| **Copywriting & Art Direction** | 33 | Nielsen Norman Group (`Inverted Pyramid`, `Information Scent`), William Zinsser (*On Writing Well*), Strunk & White (*The Elements of Style*), PlainLanguage.gov, Cialdini, Kahneman & Tversky, Google Imagen, ASC (*American Cinematographer Manual*), Johannes Itten |

---

## Architecture

Built with **zero frameworks, zero npm dependencies, and zero build step** so the codebase stays fast, inspectable, and runs identically on GitHub Pages or directly via local `file://`:

```text
prompt-craft-dojo/
├── index.html          # Semantic HTML5 shell + iOS PWA meta tags
├── styles.css          # Mobile-first tactile Japanese card-game design system
├── srs.js              # Pure domain module (SM-2 SRS, belts, analytics — zero DOM)
├── app.js              # UI controller, pointer swipe physics, Web Audio synth
├── data.js             # Data aggregator + 24 handcrafted Before/After surgeries
├── data-ai.js          # 34 AI & Agent Ops authoritative terms
├── data-ui.js          # 33 UI & Storefront authoritative terms
├── data-copy.js        # 33 Copywriting & Art Direction authoritative terms
├── data-builder.js     # 12 multi-term Prompt Builder missions
└── assets/             # Verified desktop & mobile screenshots
```

---

## Run Locally

No install or build required—open `index.html` directly in your browser, or run any static server:

```bash
git clone https://github.com/jasonckh1215-sys/prompt-craft-dojo.git
cd prompt-craft-dojo
python3 -m http.server 8765
```

Then open `http://localhost:8765`.

## License

MIT © 2026 [jasonckh1215-sys](https://github.com/jasonckh1215-sys)
