# 道 Vibe Code Dojo

**A mobile-first, zero-dependency interactive web game for mastering 100 primary-authority Vibe Coding terms across AI Agent Control, Software Architecture & Debugging, and Frontend UI Craft — featuring Spaced Repetition (SRS), multi-term Prompt Builder missions, 3D swipe flashcards, Light/Dark themes, and a bilingual 80/20 Cantonese–English dictionary.**

**[Play Live on Mobile or Desktop → https://jasonckh1215-sys.github.io/prompt-craft-dojo/](https://jasonckh1215-sys.github.io/prompt-craft-dojo/)**

---

## Screenshots

### Desktop (`1440×900`) — Dark Mode Prompt Surgery
![Vibe Code Dojo Desktop Dark Mode](assets/desktop-dark.png)

### Mobile-First (`390×844` Thumb-Zone UI) — Warm Paper Light & OLED Dark Mode
<p align="center">
  <img src="assets/mobile-light.png" alt="Mobile Warm Paper Light Mode" width="310" />
  &nbsp;&nbsp;
  <img src="assets/mobile-dark-builder.png" alt="Mobile Dark Mode Prompt Builder Rank S" width="310" />
</p>

---

## Why I Built This

Vibe coding fails when prompts stay vague (`"clean up this file"`, `"make sure it doesn't break"`, `"make it look modern"`). A single canonical engineering term—like `Idempotency`, `Behavior-Preserving Refactor`, `XML Delimiters`, `Fail-Fast`, `tabular-nums`, or `Safe Area Insets`—compresses an entire industry specification into two words and stops AI coders from writing brittle slop.

**Vibe Code Dojo** turns those **100 primary-authority Vibe Coding terms** into a calm, thumb-friendly daily drill built for one-handed phone sessions, day or night.

---

## Core Features

- **⚡ Prompt Surgery (10-Card SRS Rounds)**: Diagnose and replace struck-out vague prompts across all 100 authoritative terms, comparing realistic **Before (Vague)** vs. **After (Authority Term)** AI outputs with one-tap copyable prompt templates.
- **🧩 Prompt Builder (12 Multi-Term Missions)**: Snap 3 authoritative terms into real Vibe Coding blueprints (webhook idempotency, zero-band-aid debugging, refactoring without regressions, AI security hardening, mobile hero & dark-mode tokens), watch the live Prompt Strength Meter hit `100%`, and simulate `S / A / B` combo results.
- **🃏 Swipe Flashcard Deck (Touch Physics + 3D Flip)**: Pointer-tracked drag-to-swipe cards (`Got It` right / `Again` left) with CSS 3D flip (`rotateY(180deg)`) and keyboard controls (`←` / `→` / `Space`).
- **📖 100-Word Vibe Coding Dictionary (`粵英 80/20` & `Pure EN`)**: Instant client-side search across English terms, authority organizations (`Anthropic`, `Ousterhout`, `Fowler`, `W3C`, `OWASP`, `NN/g`), and Cantonese keywords (`冪等`, `首屏`, `幻覺`).
- **🥋 Spaced Repetition (SRS) & Dojo Belt Progression**: SM-2-inspired Leitner box scheduling (`Box 0–5`), 7-tier belt ranks (`白帯 White Belt` → `黒帯 Black Belt`), 3-domain mastery & accuracy breakdown, 7-day activity tracker, weakest-terms drill launcher, and one-tap copyable Share Rank Card.
- **🌗 Calm Focused Hierarchy + Light & Dark Themes**: Tactile affordance reserved strictly for interactive controls while static containers recede cleanly; one-tap Warm Paper Light / OLED-Friendly Deep Charcoal Dark Mode (WCAG 2.2 `>= 4.5:1` contrast, `env(safe-area-inset-bottom)` iOS home-bar clearance, `50px+` touch targets, `prefers-reduced-motion`).

---

## Primary Authority Sources (100 Canonical Vibe Coding Terms)

Every term in the curriculum is grounded strictly in an established standard, lab publication, or software engineering classic:

| Domain | Count | Primary Authorities Cited |
| :--- | :---: | :--- |
| **AI & Agent Control** | 34 | Anthropic (*Building Effective Agents*, *Effective Context Engineering*, *XML Tags*, *MCP*), Google Gemini API Docs, OpenAI (*Instruction Hierarchy*, *Evals*), OWASP Top 10 for LLM (`LLM01`, `LLM02`, `LLM06`), NIST AI RMF |
| **Code, Architecture & Debug** | 33 | John Ousterhout (*A Philosophy of Software Design*), Martin Fowler (*Refactoring*), SOLID / Kent Beck (XP & TDD), Hunt & Thomas (*The Pragmatic Programmer*), OWASP Web/API Top 10 & ASVS, RFC 9110 / 6585, Google SRE, PostgreSQL (ACID), TypeScript, MDN, SemVer 2.0 |
| **Frontend UI & Craft** | 33 | Nielsen Norman Group (`NN/g`), Don Norman, Apple HIG (`44pt`, `Thumb Zone`, `Safe Area Insets`), W3C (`WCAG 2.2`, `DTCG Design Tokens`, `WAI-ARIA 1.2`, `CSS Fonts`), MDN, Google Material Design & `web.dev`, Baymard Institute |

---

## Architecture

Zero frameworks, zero npm dependencies, and zero build step—pure modular vanilla ES6 that runs identically on GitHub Pages or directly via local `file://`:

```text
prompt-craft-dojo/
├── index.html          # Semantic HTML5 shell + iOS PWA & dynamic theme-color tags
├── styles.css          # Semantic Light/Dark Design Tokens + mobile thumb-zone layout
├── srs.js              # Pure domain module (SM-2 SRS, belts, analytics — zero DOM)
├── app.js              # UI controller, pointer swipe physics, theme & Web Audio synth
├── data.js             # Aggregator + 24 handcrafted Vibe Coding Before/After surgeries
├── data-ai.js          # 34 AI & Agent Control authoritative terms
├── data-code.js        # 33 Code, Architecture & Debug authoritative terms
├── data-ui.js          # 33 Frontend UI & Craft authoritative terms
├── data-builder.js     # 12 multi-term Vibe Coding Prompt Builder missions
└── assets/             # Verified Light & Dark desktop/mobile screenshots
```

---

## Run Locally

Open `index.html` directly in any browser, or run a static server:

```bash
git clone https://github.com/jasonckh1215-sys/prompt-craft-dojo.git
cd prompt-craft-dojo
python3 -m http.server 8765
```

Then open `http://localhost:8765`.

## License

MIT © 2026 [jasonckh1215-sys](https://github.com/jasonckh1215-sys)
