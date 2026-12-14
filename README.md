# JSON Forms React renderers

[![Coverage Status](https://coveralls.io/repos/github/kchobantonov/jsonforms-react-renderers/badge.svg?branch=master)](https://coveralls.io/github/kchobantonov/jsonforms-react-renderers?branch=master)

A pnpm monorepo for JSON Forms React renderer sets built with Ant Design and
shadcn/ui. Each family has base and extended renderers, a demo application, and
a Web Component. Shared packages supply extended behavior and renderer utilities.

The [JSON Forms Extended Specification](https://github.com/kchobantonov/jsonforms-extended-spec)
defines portable behavior and UI Schema options. This workspace consumes
`@chobantonov/jsonforms-extended-spec@1.3.0`; the manifests and lockfile record
the version used by the demos and tests.

## Packages

| Family     | Base renderers                                                                            | Extended renderers                                                                                          | Web Component                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Ant Design | [`jsonforms-react-antd-renderers`](packages/jsonforms-react-antd-renderers/README.md)     | [`jsonforms-react-antd-extended-renderers`](packages/jsonforms-react-antd-extended-renderers/README.md)     | [`jsonforms-react-antd-webcomponent`](packages/jsonforms-react-antd-webcomponent/README.md)     |
| shadcn/ui  | [`jsonforms-react-shadcn-renderers`](packages/jsonforms-react-shadcn-renderers/README.md) | [`jsonforms-react-shadcn-extended-renderers`](packages/jsonforms-react-shadcn-extended-renderers/README.md) | [`jsonforms-react-shadcn-webcomponent`](packages/jsonforms-react-shadcn-webcomponent/README.md) |

[`@chobantonov/jsonforms-react-extended-renderers`](packages/jsonforms-react-extended-renderers/README.md) contains the shared
`ExtendedJsonForms` component and extended controls;
[`@chobantonov/jsonforms-react-renderer-common`](packages/jsonforms-react-renderer-common/README.md) holds shared renderer utilities.
The demos are in `apps/`; `jsonforms-react-demo-common` is private demo support.
The examples app combines the two demos into one selector.

The shadcn renderer follows the consuming application's component ownership
model. Its [setup guide](packages/jsonforms-react-shadcn-renderers/README.md)
lists the required components, aliases, and styles.

## Get started

Use Node 22.18+ within Node 22 and the pinned pnpm version. Install
[Vite+](https://viteplus.dev/guide/) and run:

```sh
vp install --frozen-lockfile
vp run build:libs
vp run example:antd:dev
# Or: vp run example:shadcn:dev
```

For a combined example selector, run `pnpm pages:preview`. Use `pnpm build:pages`
to build the static site in `apps/jsonforms-react-pages-shell/dist/`. The default
catalog loads portable spec examples and original JSON Forms examples. See the
[demo example guide](docs/demo-examples.md) to add a host example.

For a plain HTML host, start with the [Ant Design Web Component guide](packages/jsonforms-react-antd-webcomponent/README.md)
or the [shadcn Web Component guide](packages/jsonforms-react-shadcn-webcomponent/README.md).

## Documentation

- [Documentation guide](docs/README.md): React implementation, verification, and open work.
- [React renderer features](docs/renderer-features.md): layouts, extended controls, and React-specific limits.
- [Dynamic UI overlays](docs/dynamic-ui.md): the `ExtendedJsonForms` props and experimental `$dynamic` setup.
- [Shared renderer architecture](docs/renderer-common.md): package boundaries and UI ownership.
- [Development checks](docs/linting-and-formatting.md): build, test, lint, and format commands.
- [Release guide](.changeset/README.md): Changesets and package validation.
- [Renderer and demo contract](https://github.com/kchobantonov/jsonforms-extended-spec/blob/v1.3.0/docs/renderer-and-demo.md): acceptance requirements in the installed spec release.

## Development and releases

Run `pnpm run lint` and `pnpm run check-format` before reporting renderer work
complete. Run `pnpm run test` for the workspace tests and `vp run build` for
all packages and demos. See [development checks](docs/linting-and-formatting.md)
for focused commands. To investigate unused code or duplication, run
`pnpm exec fallow dead-code` or `pnpm exec fallow dupes`.

Package tests follow the source feature folders under `test/`. Cross-feature
scenarios live under `test/integration/`. The [shared renderer architecture](docs/renderer-common.md)
explains where to place behavior, UI components, and their tests.

Public packages form one fixed Changesets group. Add a changeset for a
publishable package change with `pnpm changeset`; private demos do not need
one. Merge to `master` to open or update the release pull request, then merge
that pull request to publish. The [release guide](.changeset/README.md)
explains the version policy and validation commands.

## Coverage

Build with `pnpm build:coverage`, validate tarballs with
`node scripts/pack-release.mjs`, then run `pnpm test-cov` and `pnpm merge-report`.
The aggregate credits public source exercised by package tests and packed/standalone
browser checks, including shared dependencies. Demo apps, private `demo-common`
and copied UI source are excluded. See [development checks](docs/linting-and-formatting.md)
for package-only commands and report locations.
