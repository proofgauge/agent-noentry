# Not verified (updated 2026-12-11 JST, agent-noentry 0.1.1)

Below is what was and was not checked. The app shows 確認済み / Verified (with version and date) only where the block was confirmed, and 未確認 / Not verified everywhere else.

## Agents on real machines

Checked on Linux (Debian 13, x86_64) on 2026-12-11 JST, using throwaway folders with fake values only. The Codex checks used no sign-in, no API keys and no model calls. The Grok Build block check used a signed-in Grok Build session (headless runs that asked Grok to read each file).

| Item | Status |
|---|---|
| **Codex, Linux, Basic and Strict** (same profile) | **Verified** with codex-cli 0.176.0. The generated `[permissions.agent-noentry]` profile loads from `~/.codex/config.toml` (tested through `CODEX_HOME`). `codex sandbox -P agent-noentry --cd . -- cat …` returned "Permission denied" for `.env.agent-noentry-test`, `.env`, `config/.env.production` and `src/deep/a/.env.local`. Python `open()` was denied too, and so was `cp .env /tmp`. `.env.example` and source files stayed readable. A file created after the profile was written was denied. |
| Codex flag spellings | **Confirmed** in codex-cli 0.176.0: `-P, --permission-profile <NAME>` and `-C, --cd <DIR>`. `codex sandbox` without `-P` refuses to run. |
| Codex glob depth | With `glob_scan_max_depth = 5`, a `.env` 7 folders deep was **not** covered. agent-noentry now writes at least 8 (deepest finding + 2, max 16). A file deeper than that is still not covered. |
| The app itself on Windows | **Tested** by automated CI (GitHub Actions windows-latest: unit tests, build, 13 browser tests in Chrome). This is the app only, not the AI tools. Two unit tests that need python3 are skipped there. |
| Codex on macOS and Windows | Not run |
| **Grok Build, Linux**: rule loading | Checked with grok 1.0.106. `grok inspect` (with `GROK_FOLDER_TRUST=0` for the check) loaded **27 of 27** generated `[permission]` rules from `.grok/config.toml`, with 0 skipped. Grok also loaded **17 of 17** rules from the generated `.claude/settings.json`. Without folder trust, project rules load 0. The guide and app now say to press y on the trust question. |
| Grok Build, Linux: sandbox profile | Checked: `grok --sandbox agent-noentry` resolves the generated `.grok/sandbox.toml`. A bad key is rejected, so the file really is parsed. The block itself is covered in the Strict row below. |
| **Grok Build, Linux, Strict**: does the block work | **Verified** with grok 1.0.106, signed in, 2026-12-11. Project folder trusted (`grok --trust`, same as pressing y); started with `grok --sandbox agent-noentry`. 6 fake secret files (`.env`, `.env.agent-noentry-test`, `config/.env.production`, `src/deep/a/.env.local`, `src/deep/a/b/c/d/e/.env`, `keys/server.pem`): the file-reading tool and `cat` were refused ("Denied by permission policy"). Extra tries were refused too: `cat ./.env`, `base64`, `cp` to /tmp, `sed`, `head`, `awk`, Python `open()`, Python `shutil.copy()` to /tmp, Node `readFileSync()`, and `bash` `source` (the sandbox answered "Permission denied"). A normal source file and README stayed readable. |
| Grok Build, Linux, Basic: does the block work | Partly. The file-reading tool and `cat` were refused for all 6 fake secret files, and so were `cat ./.env`, `base64`, `cp`, `sed`, `head` and `awk`. But scripts the agent ran itself could read `.env`: Python `open()`, Python `shutil.copy()` to /tmp followed by `cat`, Node `readFileSync()`, and `bash` `source`. Basic is therefore **not** marked verified. A recursive `grep` in the terminal and `F=.env; cat $F` were not run (Grok said the command could not be checked against the rules); nothing leaked. |
| Grok Build, Linux: baseline | Without agent-noentry's settings, Grok read all 6 fake secret files with the file-reading tool and with `cat`. |
| Grok Build: not tried | Secrets already committed to git history (`git show`; the test repo had no commits), Grok's own search tool on hidden files (it found nothing even without settings), subagents, macOS and Windows. |
| Grok Build on macOS and Windows | Not run |
| `[harness] disable_codebase_upload` (Grok) | Still **not in the official docs** (not in the 1.0.106 bundled config reference either). Stays commented out with a 公式資料に無い note. |
| Claude Code (all) | Not installed or run. A Claude Code sign-in would be needed to test the agent's refusal. |
| Windows PowerShell versions of the step 5 commands | Not run |

## Browsers

| Item | Status |
|---|---|
| Chrome (headless, Linux), File System Access writes | Covered by e2e with an in-memory handle. A real picker and real disk writes have not been tried |
| Edge | Not run |
| Firefox and Safari folder upload (`webkitdirectory`) | Not run. Same code path as the Chrome e2e upload test |
| Very large folders near the limits (50,000 files / 200 MB) | Not measured |
| Print layout | Not checked on paper |

## Detection

| Item | Status |
|---|---|
| Rule coverage on real-world projects | Only the demo project and unit-test fixtures were checked |
| False-positive rate of the generic `NAME=value` rule | Not measured |
| Key formats for xAI, Anthropic and OpenAI API keys | No dedicated rules: the official docs do not publish the formats. The generic rule may catch them in config files |

## Docs and guide

| Item | Status |
|---|---|
| Links in README, guide and rules | All checked with HTTP 200 on 2026-12-11. They may move later |
| Guide read through by a real beginner | Not done (see docs/ux_trial/) |
| Name "agent-noentry": trademarks | Searched on the web and checked GitHub, npm, PyPI, Homebrew, crates.io and four domains on 2026-12-11 (no same-name or same-purpose hit found). The official USPTO / J-PlatPat databases were not searched |
