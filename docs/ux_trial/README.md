# UX trial (persona walkthrough)

Date: 2026-12-11 (JST). Build: agent-noentry 0.1.0. Method: two personas were walked through the built `dist/agent-noentry.html` in headless Chrome by `scripts/ux-trial.js` (screenshots in `shots/`), and each screen's wording was reviewed from that persona's point of view. **No real people took part.** This is a scripted, simulated trial and does not replace a session with real users.

## Persona A: beginner (Japanese, Windows laptop, first AI project)

Setup: 420 px wide window, Windows user agent, 文字を大きく on, demo project.

| # | Screen | What happened | Finding | Fix |
|---|---|---|---|---|
| A1 | 1 使うAI | Windows was preselected from the browser. All three agents ticked. | OK. The hint "わからなければ、全部に印をつけたままで大丈夫です" removes the first decision. | — |
| A2 | 3 結果 | On a narrow screen the level badge sat beside the text and squeezed each row into a thin column. | Hard to read. Long Japanese lines wrapped every 6–8 characters. | Rows stack vertically under 640 px (`style.css`). |
| A3 | 3 結果 | The sticky header took about a third of the screen on a phone-sized window. | Less room for results. | The header is no longer sticky under 640 px. |
| A4 | 3 結果 | With 文字を大きく on, labels and line numbers stayed small. | The large-text option did not reach every element. | Root font size now grows in large-text mode, so rem-based text scales too. |
| A5 | 4 設定 | "フォルダに書き込む" showed as a greyed-out button in demo mode, with the reason only in a tooltip. | A beginner cannot tell why it is disabled, and touch screens show no tooltip. | The button appears only when writing is possible (Chrome/Edge with a picked folder). Otherwise Copy and Download are shown. |
| A6 | 4 設定 | The Windows note explains that しっかり is unavailable and points to WSL2 and chapter 5. Before the fix it appeared only after choosing しっかり. | The beginner never chose しっかり, so the downgrade was invisible. | The note now shows on Windows whenever Claude Code or Grok Build is selected. |
| A7 | 5 確かめる | The Windows steps used PowerShell (`Set-Content` / `Remove-Item`), but the script-read step said `python3`. | `python3` is usually not the command name on Windows. | Windows steps use `python`. |
| A8 | about | 免責 is in one section, short paragraphs, plain words. | OK. | — |

## Persona B: senior developer (English, keyboard only, wants to audit what is generated)

Setup: 1280 px window, English, keyboard only, demo project.

| # | Screen | What happened | Finding | Fix |
|---|---|---|---|---|
| B1 | header | Tab order: Skip link → Larger text → 日本語 → Help → About → agent checkboxes → OS radios (one stop) → Next → Try the demo. | Logical. The skip link works. | — |
| B2 | 3 Results | After a scan, focus moved to `main`, so screen readers start at the heading. Rows are focusable (`tabindex=0`). | OK. | — |
| B3 | 3 Results | Shift+F10 on a row opened the context menu with focus on its first item. Arrow keys moved through it. Esc closed it and returned focus to the row. | OK. | — |
| B4 | 3 Results | Clicking the "⋯" button opened the menu and immediately closed it, because the document click handler treated the click as outside. Found by the e2e test. | A broken control for mouse users. | The click handler ignores clicks on the button that opened the menu. Covered by e2e. |
| B5 | 4 Settings | The level fieldset's hidden legend repeated the page title, so screen readers announced "Get your settings" twice. | Redundant announcement. | The legend is now "Choose a protection level". |
| B6 | 4 Settings | Generated files show the exact text, scope (project / your computer) and file path. User-level files are paste-only. Undocumented Grok keys are commented and say 公式資料に無い / not in the official docs. | Auditable. Matches the design. | — |
| B7 | 5 Verify | Each card carries a "Not verified" badge with the exact combination. | Honest, and makes clear the check is the user's to do. | — |
| B8 | all | The page makes no network requests (asserted in e2e). CSP has no `unsafe-inline`. | OK. | — |

## Still open (needs real people)

- A session with a real beginner, ideally someone who has never opened a terminal, using only the guide.
- Screen reader pass with NVDA or VoiceOver. Only the structure (landmarks, focus, labels) was checked here.
- Firefox and Safari folder-upload flows were not run. Only Chrome was automated.
