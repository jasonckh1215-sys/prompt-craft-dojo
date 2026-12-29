# VibeCode Lab

**A mobile-first, zero-dependency interactive engineering trainer for mastering 100 primary-authority Vibe Coding terms across AI Agent Control, Software Architecture & Debugging, and Frontend UI Craft — featuring Spaced Repetition (SRS), multi-term Prompt Builder missions, 3D swipe flashcards, Light/Dark themes, Engineering Career Levels (`L1 Junior` → `L7 Principal`), and live 4-language switching (`English` · `粵語 80/20` · `繁體中文` · `简体中文`).**

**[Launch Live Web App → https://jasonckh1215-sys.github.io/prompt-craft-dojo/](https://jasonckh1215-sys.github.io/prompt-craft-dojo/)**

---

## Screenshots

### Desktop (`1440×900`) — Dark Mode Prompt Surgery (`English`)
![VibeCode Lab Desktop Dark Mode](assets/desktop-dark.png)

### Mobile-First (`390×844` Thumb-Zone UI) — `粵語 80/20` Light Mode & `简体中文` Dark Career Progress
<p align="center">
  <img src="assets/mobile-light.png" alt="Mobile Light Mode Cantonese 80/20" width="310" />
  &nbsp;&nbsp;
  <img src="assets/mobile-dark-builder.png" alt="Mobile Dark Mode Engineering Progress" width="310" />
</p>

---

## Why I Built This

Vibe coding fails when prompts stay vague (`"clean up this file"`, `"make sure it doesn't break"`, `"make it look modern"`). Dropping a single canonical term—such as `Idempotency`, `Behavior-Preserving Refactor`, `XML Delimiters`, `Fail-Fast`, `tabular-nums`, or `Safe Area Insets`—compresses an entire industry specification into two words and stops AI coding agents from producing brittle slop.

**VibeCode Lab** turns **100 primary-authority Vibe Coding terms** into a calm, distraction-free daily trainer built for one-handed mobile sessions in 4 languages.

---

## Core Features

- **Global 4-Language Switcher (`EN` · `粵語 80/20` · `繁體中文` · `简体中文`)**: Switch the entire interface and all 100 term explanations instantaneously from the header—with idiomatic Hong Kong 80/20 Cantonese, standard written Traditional Chinese, standard Simplified Chinese, and pure English.
- **Prompt Surgery (10-Card SRS Rounds)**: Diagnose and replace struck-out vague prompts across all 100 authoritative terms, comparing realistic **Before (Vague)** vs. **After (Canonical Term)** AI outputs with copyable prompt templates.
- **Prompt Builder (12 Multi-Term Missions)**: Snap 3 authoritative terms into real production blueprints (webhook idempotency, zero-band-aid debugging, behavior-preserving refactors, AI security hardening, mobile hero & dark-mode tokens), track the live Prompt Strength Meter (`0–100%`), and evaluate `S / A / B` combo results.
- **Swipe Flashcards (Touch Physics + 3D Flip)**: Pointer-tracked drag-to-swipe cards (`Known` right / `Review` left) with smooth CSS 3D flip (`rotateY(180deg)`) and keyboard controls (`←` / `→` / `Space`).
- **100-Term Multilingual Glossary**: Instant client-side search across English canonical terms, primary authorities (`Anthropic`, `Ousterhout`, `Fowler`, `W3C`, `OWASP`, `NN/g`), and Traditional/Simplified/Cantonese keywords.
- **Spaced Repetition (SRS) & Engineering Career Ladder (`L1 Junior` → `L7 Principal`)**: SM-2-inspired Leitner box scheduling (`Box 0–5`), 7 engineering career levels, 3-domain mastery & accuracy breakdown, 7-day practice log, weakest-terms targeted drill, and a one-tap shareable progress summary.
- **Professional Craft & Accessibility**: Custom monochrome inline SVG icon system (zero emojis), Light Warm Paper & OLED-friendly Deep Charcoal Dark Mode (WCAG 2.2 `>= 4.5:1` contrast), docked 4-tab mobile Thumb-Zone bar with `env(safe-area-inset-bottom)`, `50px+` touch targets, `:focus-visible`, and `prefers-reduced-motion`.

---

## Primary Authority Sources (100 Canonical Terms)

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
├── index.html          # Semantic HTML5 shell, SVG favicon & iOS PWA tags
├── styles.css          # Light/Dark semantic Design Tokens + mobile thumb-zone CSS
├── i18n.js             # 4-language UI dictionary (EN/粵語/繁中/简中) + inline SVG icons
├── srs.js              # Pure domain module (SM-2 SRS, L1–L7 levels, analytics — zero DOM)
├── app.js              # UI controller, pointer swipe physics, theme & Web Audio synth
├── data.js             # Aggregator + 24 handcrafted Before/After surgeries
├── data-ai.js          # 34 AI & Agent Control authoritative terms
├── data-code.js        # 33 Code, Architecture & Debug authoritative terms
├── data-ui.js          # 33 Frontend UI & Craft authoritative terms
├── data-zh-ai.js       # Written zh-Hant & zh-Hans translations (AI domain)
├── data-zh-code.js     # Written zh-Hant & zh-Hans translations (Code domain)
├── data-zh-ui.js       # Written zh-Hant & zh-Hans translations (UI domain)
├── data-builder.js     # 12 multi-term Prompt Builder missions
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
