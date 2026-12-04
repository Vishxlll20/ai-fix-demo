# AI Fix

Run your project's Jest suite, review one suggested source change in your terminal, and verify it against the full suite. Requires Node.js 22 or later and Jest installed in the consumer project.

## Install and run

From this checkout, build the local distribution:

```sh
npm pack
```

From the root of the project you want to repair, install the resulting tarball (substitute its absolute path):

```sh
npm install --save-dev /absolute/path/to/ai-fix-1.0.0.tgz
npx ai-fix --help
npx ai-fix --dry-run
npx ai-fix
```

On Windows, open PowerShell in your project folder. If the package is in Downloads, run:

```powershell
npm.cmd install --save-dev "$env:USERPROFILE/Downloads/ai-fix-1.0.0.tgz"
npx.cmd ai-fix --dry-run
npx.cmd ai-fix
```

For this repository's score and profile demo, use `npm run repair`. A passing suite prints `All tests pass` and exits before the API key is needed.

## Setup and example

Set `GROQ_API_KEY` in your environment or in a regular, untracked `.env` file in the consumer project root. AI Fix reads only that variable from the file when it is absent from the environment. It uses Node's dotenv parser and does not export file values into the process environment. Keep the file in your project's Git ignore list.

For example, if a contract and test require a numeric score and the implementation returns a string, you might see:

```diff
--- a/score.js
+++ b/score.js
@@ -3,1 +3,1 @@
-  return "42";
+  return 42;
```

Enter `y` or `yes` at the prompt to apply the displayed edit. Press Enter to decline. Approval requires both interactive input and output. A dry run still requests a diagnosis for a failure. When intent is unclear the CLI prints Groq's clarification. Exit code 0 means Jest passed or help was displayed. A preview, decline, unresolved failure, or error exits with code 1.

## Project layout

AI Fix picks the first failed suite (sorted by path) with a usable assertion, then its first failed assertion. It recognizes colocated `name.test.js` and `name.spec.js` files, plus tests under a sibling `__tests__` directory. It looks for one matching implementation with a JS, JSX, TS, or TSX extension, including CommonJS and ESM variants. TypeScript projects must already configure Jest to run their TypeScript tests. Use an explicit mapping for a different layout or ambiguous match.

Both fields in the optional root `ai-fix.config.json` are optional:

```json
{
  "jestConfig": "config/jest.cjs",
  "mappings": {
    "checks/billing.test.js": "lib/billing/total.js"
  }
}
```

Use project-relative paths with forward slashes. Hidden files, dependencies, symlinked paths, tests, and configuration are ineligible repair targets. A response may replace one uniquely matching substring in the selected source. The CLI builds the diff locally. Before writing, it checks the original content again. If the full Jest rerun fails, it restores the original bytes after checking the file still contains the approved version. If restoration encounters another change, it reports the conflict.

## Data sent to Groq

On assertion failure, AI Fix sends the selected test and source paths and UTF-8 contents (up to 32 KiB per file), the assertion name (512 characters), its failure message before the stack (4,096 characters), and a Git diff restricted to those two files (8,192 characters). A working tree with a commit uses staged and unstaged changes relative to HEAD. Without Git the diff is empty. The API key goes in the HTTPS authorization header. AI Fix checks the selected evidence for recognizable credential patterns and sensitive environment values before sending. Pattern matching cannot identify every confidential literal. Use the CLI on code and test data you can share with Groq.

## Which failures can it repair?

One run considers one eligible implementation file and one proposed replacement. Success means the full Jest suite passed after approval. A passing suite cannot establish correctness beyond its assertions. Dependency outages, broken test environments, ambiguous expectations, and fixes requiring coordinated edits across files may require manual investigation. AI Fix does not weaken tests to obtain a passing result.

## Troubleshooting

- **Missing Jest** — install it locally with `npm install --save-dev jest` and run AI Fix from the project root.
- **Invalid configuration or no usable assertion** — check Jest's printed diagnostics and run the suite directly. Fix setup, import, or syntax failures first.
- **Source undetermined** — add the failing suite's path and its implementation to `mappings`.
- **Missing key or Groq error** — check the project root, environment, network, and account access. HTTP 401 indicates an authentication issue. HTTP 429 indicates a rate or quota limit.
- **Oversized evidence, possible credential, or invalid proposal** — the CLI stops before writing. Inspect the selected files locally.
- **File changed during review or verification** — inspect your current source and rerun. Each invocation considers at most one proposal.

## Verify this checkout

Run `npm test` and `npm run repair` for the demo. After installing the checkout's dev dependencies, run `python3 verification/install.py` on macOS or Linux for the offline package check. It packs the CLI, installs it in a disposable Jest project, and exercises the approval prompt in a pseudo-terminal with a deterministic Groq mock.
