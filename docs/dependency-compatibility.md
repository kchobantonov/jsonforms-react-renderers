# Dependency refresh compatibility

Dependency updates are selected from `pnpm -r outdated --long`. Check registry
`dependencies`, `peerDependencies`, optional peers, and `engines` before changing
the manifests or catalog. An install without peer warnings is not sufficient:
the workspace allows any Vite/Vitest peer version, and ordinary dependencies
can otherwise install a second, incompatible copy of a shared library.

The current refresh keeps these constraints:

| Dependency                         | Retained version | Compatibility reason                                                                                                                                                |
| ---------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                         | 6.0.3            | Keep TypeScript 6 as requested; TypeDoc 0.28.20 also supports this compiler line.                                                                                   |
| React / React DOM                  | 18.3.1           | The Enzyme React 18 adapter uses react-shallow-renderer 16.15.0, whose React peer range ends at 18.                                                                 |
| React / React DOM types            | 18.3.32 / 18.3.7 | Match the installed React 18 runtime rather than installing React 19 types.                                                                                         |
| Node types                         | 22.20.7          | Match the supported Node 22 runtime rather than exposing Node 26 APIs.                                                                                              |
| Vitest / coverage-v8               | 5.1.1            | Vite+ 1.8.0 pins Vitest and its runtime packages to 5.1.1; coverage-v8 requires an exact matching Vitest version. Do not force 5.1.2 through the existing override. |
| Ant Design                         | 6.6.5            | Candidate 6.7.2 failed all four pending-time popup interaction cases in PickerInteraction.test.tsx; retaining 6.6.5 restored all six cases.                         |
| @ant-design/cssinjs                | 2.1.2            | Ant Design 6.6.5 requires `~2.1.2`. Version 2.2.0 would create a separate styling runtime from the web component's StyleProvider.                                   |
| jsdom                              | 22.1.0           | Latest 31.0.1 requires at least Node 22.22.2 on the Node 22 line, excluding part of this repository's `^22.18.0` support range.                                     |
| Valtio                             | 1.11.2           | Version 2.3.2 requires React and React types >=18; the extended-renderers package still advertises React 16/17 support.                                             |
| Extended spec                      | 0.4.0            | Preserve the installed renderer contract, including its JSON Forms compatibility.                                                                                   |
| JSON Forms core / React / examples | 3.9.0-alpha.4    | Keep the coordinated versions used by extended-spec 0.4.0. These are not outdated in this refresh.                                                                  |

AG Grid community and React are updated together to 36.3.0 because ag-grid-react
requires that exact community version. Tailwind CSS and its PostCSS plugin are
updated together to 4.3.5. The individual Radix components match the versions
required by radix-ui 1.8.1. Icons are updated to 6.3.4 within the retained Ant Design peer range.
The Day.js override and catalog agree on 1.11.23 so all date controls share one
runtime. Existing Ant Design/icons peer ranges continue to accept the selected
versions.

The Vite React plugin 6.3.1 supports Vite 8, including the installed Vite+ core
alias. Its compiler/Babel peers are optional and the demos use the default
`react()` configuration. The coverage merger 6.0.0 retains the positional input,
output, and `--prepend-source-files` CLI used by `merge-report`; its Node >=20
requirement fits the supported runtime.

Renderer behavior remains governed by the installed extended-spec implementation
guide and pitfalls. Dependency compatibility does not by itself certify browser
presentation: executable integration tests and builds cover their exercised
cases, while visual acceptance across every browser and theme remains separate.
