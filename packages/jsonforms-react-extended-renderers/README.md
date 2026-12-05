# Shared React extended renderers

`@chobantonov/jsonforms-react-extended-renderers` provides the shared
`ExtendedJsonForms` component, presentation and template renderers, and
utilities used by the Ant Design and shadcn extended renderer sets. It is not
a complete themed renderer registry on its own. Combine it with a renderer
family's base and extended registries.

`ExtendedJsonForms` supplies the additional-error store and action context
needed by extended controls. It also accepts `external` for host-owned values
and `config.jsonformsExtended.dynamic.enabled` to enable experimental
`$dynamic` overlays. See the [dynamic UI guide](../../docs/dynamic-ui.md) for
the JSX example and the [shared renderer architecture](../../docs/renderer-common.md)
for package boundaries.

Choose the [Ant Design extended package](../jsonforms-react-antd-extended-renderers/README.md)
or [shadcn extended package](../jsonforms-react-shadcn-extended-renderers/README.md)
for UI-library controls, cells, and host setup.

`ExtendedJsonForms` also accepts `onValidityChange`. Its event contains
`errors`, `additionalErrors`, `pending`, `current` and `valid`. It fires when
renderer-owned errors or pending editors change, even if committed data stays
the same. `valid` requires current validation, no errors and no pending edit;
`current` is false under `NoValidation`. Each form owns its pending scope.
Consuming renderer actions flush completed edits before reading current data;
invalid drafts, staged dialogs/pickers and file reads require resolution first.
Host-managed asynchronous work and submit policy remain the host's responsibility.

## CEL text environment for host integrations

`buildEnvironment(locale, options)` creates a fresh environment with the same
numeric, temporal, and URI-component helpers as text interpolation:

```ts
import { buildEnvironment } from '@chobantonov/jsonforms-react-extended-renderers';

const environment = buildEnvironment('bg', { limits: { maxAstNodes: 256 } });
environment.registerVariable('amount', 'dyn');
environment.evaluate('number(amount, 2)', { amount: 1234.5 });
```

The factory accepts the CEL runtime's `EnvironmentOptions`, including structural
limits. It does not share caller-added variables or functions with other hosts or
cached form evaluators. Hosts declare their scope and translator bindings and own
any cache, keyed by locale and evaluator options. Results still require the usual
markup escaping and resolved-URL policy when rendered as markup.

Numeric formatters accept CEL integers and doubles, including `number(1234, 2)`
and `percent(1)`. Integer digits remain exact through formatting. `date`, `time`,
and `dateTime` accept native CEL timestamps and host `Date` values as well as their
existing string inputs. `dateTime(timestamp("2026-10-01T12:30:00Z"))` formats the
same instant as the corresponding timestamp string in the form locale and viewer
time zone. Numeric epoch units are not inferred. The URI helper remains
string-only; use `encodeUriComponent(string(id))` for numeric identifiers.

For list labels, use the existing string-list methods, such as
`roles.map(role, role.name).join(", ")`. Structured lists are not implicitly
serialized into display text. The constrained `$dynamic` evaluator remains a
separate profile; this factory does not change its limits or dependency tracking.
