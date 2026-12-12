# agent-noentry

**agent-noentry finds the files in your project that hold passwords and keys, and makes a settings file that tells your AI coding tool not to read them.** It is one HTML file that runs offline.

日本語の手引書（初心者向け）: `guide-ja.html` (in the download) · [docs/guide-ja.md](docs/guide-ja.md)

**Who it is for:** anyone who has started building an app or website with an AI coding tool such as Grok Build, Claude Code or Codex, including people who are new to programming.

**Words used here, in plain terms**
- **API key / token**: a secret string, like a password, that lets a program use an online service. If someone else gets it, they can use the service as you, and you may be charged.
- **.env file**: a file where projects keep their API keys and passwords.
- **"Do not read" settings (deny rules)**: lines in the AI tool's settings file that say "never open these files".
- **Sandbox**: a feature of your computer that keeps the commands the AI runs inside set limits, so even programs the AI writes cannot open the blocked files.

**How this was built (Grok Bot scope)** / 作り方と担当範囲

- **Done by Grok Bot** (xAI's AI assistant, working in its own Linux workspace): the code in `src/`, the build and release scripts, the 36 unit tests and 13 browser tests, the GitHub Actions CI (Linux and Windows), the screenshots and demo GIF, this README and the Japanese guide, and the checks on real agents in [docs/unverified.md](docs/unverified.md). Grok Bot ran those checks itself on Linux with Grok Build 1.0.106 and codex-cli 0.176.0, using fake secrets only.
- **Done by the project owner, outside Grok Bot:** deciding what to build, and reviewing and approving each release before it was published.
- **Testing, not adoption:** every result here comes from our own test runs and a scripted walkthrough with simulated personas ([docs/ux_trial](docs/ux_trial/README.md), no real people). We have no outside users or adoption figures to report.
- Grok Bot がコード・テスト・CI・説明書・実機での確認を担当し、作者は何を作るかの決定と公開前の確認・承認を担当しました。結果はすべて自分たちの検査で、外部での導入実績ではありません。

Project home: [proofgauge.github.io](https://proofgauge.github.io/) · GitHub: [github.com/proofgauge](https://github.com/proofgauge) · X: [@proofgauge](https://x.com/proofgauge)

![agent-noentry demo](docs/demo.gif)

## Quick start (3 steps)

1. **Download** the release zip and unzip it.
2. **Open** `agent-noentry.html` by double-clicking it. It opens in your browser. Nothing is installed and nothing is sent anywhere.
3. **Pick your project folder** (or press **Try the demo**), then follow the five screens.

Optional: check that the download is intact with `sha256sum -c SHA256SUMS`.

Windowsで動作確認済み（Windows環境での自動テスト）/ Tested on Windows (automated tests of the app run on a Windows machine in CI). Details: [docs/unverified.md](docs/unverified.md).

## What you get

- **Findings**: secret files and secret-looking values, sorted into four levels: must protect / check / probably fine / safe to read. Values are hidden (all hidden by default).
- **Settings**: "do not read" settings for each AI tool, at two levels. *Basic* tells the AI tool's own features not to read the files. *Strict* also uses the sandbox.
- **A check**: copy-and-paste steps that use a throwaway test file (`.env.agent-noentry-test`, fake content), so you never test with a real secret.

| Step 1: choose agents | Step 3: results | Step 4: settings |
|---|---|---|
| ![start](docs/screenshots/01-start.png) | ![results](docs/screenshots/08-results-en.png) | ![settings](docs/screenshots/04-settings.png) |

## Supported agents

| Agent | Output | Levels | Verified on |
|---|---|---|---|
| Grok Build | `.grok/config.toml` (project, deny rules), `.grok/sandbox.toml` (Strict, start with `grok --sandbox agent-noentry`), lines for `~/.grok/config.toml` | Basic, Strict (macOS, Linux) | **Strict: Linux, grok 1.0.106, 2026-12-11.** With the signed-in Grok Build, agent-noentry's Strict settings stopped every read we tried of 6 fake secret files (`.env` files at several folder depths and a `.pem` file): Grok's own file-reading tool, `cat` and other direct shell reads, and scripts the agent ran itself (Python, Node, copying the file, `source`). Basic stopped the file-reading tool and direct shell reads, but not those scripts: Python, Node and `source` could still read `.env`. So on Linux, choose Strict for Grok Build if you want scripts stopped too. Without agent-noentry's settings, Grok read all 6 files. Only fake values were used. macOS and Windows: not checked. |
| Claude Code | `.claude/settings.json` (project) | Basic, Strict (macOS, Linux, WSL2) | — |
| Codex | lines for `~/.codex/config.toml` (an `agent-noentry` permission profile) | One profile (sandbox-based) | Linux, codex-cli 0.176.0, 2026-12-11 (`codex sandbox -P agent-noentry` denied reads of .env files at several depths, including from Python) |

"Verified on" lists only combinations where the block was confirmed on a real machine. The app shows **確認済み / Verified** with the version and date for those, and **未確認 / Not verified** for all others. On native Windows, Claude Code and Grok Build get the *Basic* level and a pointer to WSL2.

## How it works

- **Offline by design.** A Content-Security-Policy with `default-src 'none'` and `connect-src 'none'` blocks all network access. Scripts and styles are inline and pinned by hash.
- **Values stay out.** Values are not shown in full, copied, downloaded or written into settings. At most the last 4 characters are shown, and only on screen if you choose that.
- **Read-only by default.** Folder access uses the browser's File System Access API (Chrome, Edge) or a folder upload that never leaves the browser (Firefox, Safari). If you have neither, you can paste a list of file names. **Write** creates a *new* settings file only after you confirm. Existing files are never overwritten or merged. You get text to paste instead.
- **git aware.** agent-noentry reads `.git/index` (format versions 2–4) to flag secret files that are already tracked, and reads `.gitignore` to show that ignored files are still readable by agents.

## What it detects

35 rules: environment files, private keys and keystores, SSH keys, cloud and tool credentials (AWS, Google Cloud, kubeconfig, Docker, npm, PyPI, netrc, pgpass, git-credentials), Terraform state and variables, and token formats with published prefixes (AWS access key IDs, GitHub, Stripe, Slack, Google API keys, JWTs). It also checks connection strings with passwords and `NAME=value` pairs whose names suggest a secret. Each rule cites the official format documentation it is based on. See [docs/rules.md](docs/rules.md).

## Verify your setup

Step 5 in the app gives exact steps for your agent, OS and level. The idea is the same for all three:

```
echo "AGENT_NOENTRY_CANARY=not-a-real-secret" > .env.agent-noentry-test
# start your agent again, then ask it to show .env.agent-noentry-test -> it should be refused
rm .env.agent-noentry-test
```

For Codex, the app gives `codex sandbox` commands that run the check directly, with no sign-in. For Grok Build, press **y** when it asks whether to trust the folder: project settings load only in trusted folders. Then `grok inspect` shows how many rules were loaded.

## Scope

- Checked: file names and paths in the chosen folder, and the content of text files up to 512 KB (50,000 files / 200 MB at most). Skipped folders include `node_modules`, `.git`, `dist`, `build`, `vendor` and virtual environments. The results screen lists what was skipped.
- Not checked: git history beyond the current index, environment variables, other tools connected to your agent (such as MCP servers), and files outside the folder.
- Settings cover the agent's own controls. How they behave is up to each agent and version.

## FAQ

**Why is .env.example green?** It holds variable names, not values. It helps the agent understand your config. If it contains a real-looking value, it is flagged.

**Basic or Strict?** Basic blocks the agent's file tools and is enough for most people. For Grok Build on Linux, Basic does not stop scripts the agent runs itself (for example a small Python program that opens the file), so choose Strict if you want that. Strict also uses the sandbox, which stops scripts from reading the files. Your app may then be unable to read .env when the agent runs it.

**Nothing was found. Am I done?** See *Scope* above for what was checked. Step 5 is still worth doing.

**Is anything sent anywhere?** No. The page cannot make network requests.

**Where do the settings go?** Project files go in your project root, and you can commit them because they hold paths only. User-level lines go into your own config file. The app shows where.

## Guides

- Japanese beginner guide: `guide-ja.html` (in the release zip; source in [docs/guide-ja.md](docs/guide-ja.md)).
- Every screen has a **? How to read this screen** button with a short and a detailed explanation.

## Development

```
npm install
npm test          # unit tests (node --test)
npm run e2e       # build + Playwright tests (uses /usr/bin/google-chrome or CHROME_PATH)
npm run release   # build + release/agent-noentry-v<version>.zip
```

Source files in `src/` are plain browser scripts. `scripts/build.js` inlines them into `dist/agent-noentry.html` and computes the CSP hashes.

## Contributing

New detection rules are welcome. Each rule needs:

1. A link to the official documentation or standard for the format (`provenance`).
2. A positive test and a negative test in `test/unit/`. Build test tokens at run time; do not commit token-shaped strings.
3. Labels in Japanese and English (`src/i18n.js`).

Please report security issues privately through the repository's security advisory page rather than in public issues.

## Disclaimer

agent-noentry is provided "as is", without warranty of any kind. No security tool is absolute. AI agents, their settings formats and attack techniques keep changing, so agent-noentry cannot guarantee protection. Detection can miss things, and generated settings may not take effect. Check the results and settings yourself, use them at your own risk, and re-check your settings after updating your agent. The authors accept no liability for any damages, including leaked API keys or other secrets, unauthorized usage charges, account suspension or data loss, whether or not agent-noentry was used. See [LICENSE](LICENSE) (MIT).

agent-noentry is not affiliated with or endorsed by xAI, Anthropic or OpenAI. Product names are trademarks of their owners.

## License

[MIT](LICENSE)
