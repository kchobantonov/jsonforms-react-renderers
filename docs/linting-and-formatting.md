# Development checks

The workspace uses Vite+ for builds, tests, linting and formatting. Use the
Node and pnpm versions in the root `package.json` and `.node-version`.

| Command                        | Purpose                                                               |
| ------------------------------ | --------------------------------------------------------------------- |
| `vp install --frozen-lockfile` | Install the pinned workspace.                                         |
| `pnpm run lint`                | Lint packages, apps and scripts with Oxlint.                          |
| `pnpm run check-format`        | Check repository formatting with Oxfmt.                               |
| `pnpm run format`              | Apply formatting.                                                     |
| `pnpm run check`               | Run the combined Vite+ check.                                         |
| `pnpm run test-cov`            | Run public-package coverage and packed/standalone browser coverage.   |
| `pnpm run merge-report`        | Merge package and integration LCOV reports into `coverage/lcov.info`. |
| `pnpm run test`                | Run workspace test projects.                                          |
| `pnpm run build`               | Build packages and demos.                                             |
| `pnpm run build:libs`          | Build public libraries and Web Components.                            |
| `pnpm run test:release`        | Check release configuration and version planning.                     |
| `pnpm run test:packed`         | Test packed Web Components in Chromium.                               |
| `pnpm run fallow`              | Show full code health findings in the terminal.                       |
| `pnpm exec fallow dead-code`   | Inspect unused files, exports, types, and dependencies.               |
| `pnpm exec fallow dupes`       | Inspect duplicate code groups.                                        |
| `pnpm run fallow:report`       | Write a full JSON report to `.fallow/report.json`.                    |
| `pnpm run fallow:audit`        | Check findings introduced since the Git base.                         |

To run one file, pass its repository-relative path from the workspace root.
For example, this runs the Ant Design editor theme hook tests:

```sh
pnpm exec vp test run packages/jsonforms-react-antd-extended-renderers/test/hooks/editorTheme.test.tsx
```

Coverage reports are written to each package's `coverage/` folder. Open
`packages/<package>/coverage/index.html` for the HTML report, or use
`packages/<package>/coverage/lcov.info` with coverage services. Run
`pnpm run merge-report` after coverage completes to combine the LCOV reports.

To collect coverage for one package, use
`pnpm --filter @chobantonov/jsonforms-react-renderer-common run test-cov`.
All source TypeScript and TSX files are included, including files without tests.
The shadcn web component's copied `src/components/ui/` files are excluded.
Coverage includes the eight public packages. Each public-package run also collects
coverage for all public workspace source and resolves public root
imports to original source, so consumer tests credit shared behavior. Unexecuted
source remains in the denominator. Private demo support and demo apps are excluded.
Each package HTML report shows all public source, including unexecuted siblings.
This also captures registry fixtures that import sibling source directly without
a dependency in the package manifest. Renderer-common's existing 85% thresholds
remain scoped to its own source.
Use the merged report for the repository-wide percentage.

Before a full coverage run, build with
`pnpm build:coverage` and validate tarballs with
`node scripts/pack-release.mjs`. `pnpm test-cov` then runs public-package coverage
and the existing packed and standalone browser checks. Those checks collect V8
ranges from Chromium; `scripts/report-integration-coverage.mjs` combines ranges
per bundle and maps them to original public source. Coverage builds explicitly
load the published JavaScript's source maps so the final bundles retain mappings
to TS/TSX rather than compiled `lib` files. Packed tests continue importing the
installed tarballs. No workspace source aliases are used in that consumer build.
Copied UI source is excluded from browser reports too.

CI captures browser coverage in its existing integration steps, then runs
`pnpm test-cov --packages-only` to avoid repeating those checks. The browser
report is written to `scripts/coverage/`; merging normalizes package and browser
paths into one record per original file. Coverage builds run without the task cache so cached declaration outputs cannot
restore older bundle maps. Regular builds keep their existing
package resolution and source-map behavior.
Vite+ is installed once at the workspace root so package runners and
`vite-plus/test` imports share the same Vitest runtime.

CI runs these coverage suites on pushes and pull requests targeting `master`,
then merges package and browser integration LCOV reports and uploads `coverage/lcov.info` to
[Coveralls](https://coveralls.io/github/kchobantonov/jsonforms-react-renderers?branch=master).
The README badge displays coverage for `master`; the Coveralls report provides
file-level coverage and comparisons between builds. This is aggregate coverage
for the public packages, not the renderer-common package's individual percentage.
The private demo support tests also run in CI, separately from public-package coverage.

The upload uses the automatically supplied `GITHUB_TOKEN`; no manually created
repository secret is required. The first successful upload creates the Coveralls
repository entry. Sign in to Coveralls with GitHub to manage its settings and PR
notifications. Coverage reports are also available as the `coverage-reports`
artifact on the GitHub Actions run for 14 days. The badge needs a successful
coverage upload from `master` before it can show that branch's percentage.

To typecheck a package’s tests independently, run
`pnpm exec tsc --noEmit -p packages/<package>/test/tsconfig.json`.

Build scripts generate declarations for public packages. Generated
builds, dependencies, coverage, and synchronized shadcn UI copies are excluded
from formatting and lint. Run `pnpm run shadcn:check` for the copied components.
See [the release guide](../.changeset/README.md) for package rehearsal.

Fallow uses the project-local version in the lockfile. Its config excludes only
the copied UI trees in the shadcn demo and web component and the pinned
snapshot under `scripts/shadcn-upstream/`. Other packages’ `components/ui`
folders are analyzed. Workspace-specific dependency exceptions cover the two
demo builds consumed by the examples app and dependencies used by the copied
shadcn components. See the [Fallow configuration](../.fallowrc.json). For a local change,
run `pnpm run fallow:audit --base origin/master` to get the same changed-code
gate used on pull requests. The CI audit writes a summary to the GitHub Actions
job and fails on introduced error-severity findings. The full JSON report is a
local, ignored artifact; generate it with `pnpm run fallow:report` when you want
to inspect or share the complete inventory. The full terminal command can exit
nonzero on existing findings.

## Canonical coverage maps

Each public source file's own package coverage report defines its executable
lines, branches and functions in the merged report. All public-package coverage
suites must run on the same source revision before merging. Consumer package
reports add line hits and add branch/function hits only when the full respective
map agrees with the owner's map. Missing owner maps fail the merge.

Production bundle integration maps have different branch/function identities.
They supplement hits on the canonical executable lines; they do not introduce
new lines, branches or functions into the main denominator. The complete raw
browser LCOV/JSON report remains in `scripts/coverage/` and CI artifacts for
separate inspection. Unmapped generated lines and incompatible consumer maps are
counted in merge output. Existing uncovered package branches stay uncovered;
this policy does not remove them or lower coverage thresholds.

This avoids a source-mapped bundle's synthetic branch IDs being counted again
as new uncovered source branches. Coveralls' combined line/branch percentage
must be compared using the same map policy on both revisions.
