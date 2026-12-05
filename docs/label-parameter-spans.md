# Named Label substitution spans

Both React extended renderer sets implement the spec 1.0.0
[Label parameter markers](https://github.com/kchobantonov/jsonforms-extended-spec/blob/v1.1.0/docs/spec.md#94a-styling-named-substitutions).
Enable them on an interpolated Label:

```json
{
  "type": "Label",
  "text": "{member} selected the {plan} membership.",
  "options": {
    "interpolate": true,
    "textParamSpans": true,
    "textParams": { "member": "Morgan", "plan": "Studio" }
  }
}
```

The result includes `<span data-text-param="member">Morgan</span>` and
`<span data-text-param="plan">Studio</span>`. The host can style those names,
for example `[data-text-param="plan"] { font-weight: 600; }`. No default styles,
roles, ARIA attributes or focus targets are added.

A Label's local boolean overrides `config.jsonformsExtended.markup.textParamSpans`,
then defaults to false. Local true works under a false host default; local false
works under a true host default. Removing an override restores inheritance.
Layout options do not cascade. The switch does not enable interpolation,
Markdown, namespace access or the dynamic-values gate.

Only bare declared parameter references receive markers. Repeated and translated
references retain their declared names. Empty, null, missing and failed values,
computed expressions and escaped braces remain unmarked; zero and false receive
spans. A declared parameter named `locale` is eligible. Undeclared `{locale}` is
an authoring error; show the host locale through an explicit parameter such as
`"textParams": { "language": "{locale}" }`. Existing evaluator diagnostics are
preserved.

Markdown values are escaped before parsing. An enabled Label uses a separate
tracking parse to locate named text, compares its rendered structure and
attributes with the original parse, and annotates the original tokens only when
they agree. Markers appear inside existing formatting, never in URL attributes.
The URL policy always receives the original parsed destination. If tracking
changes the rendered structure, the whole Label uses the unmarked result.
Original private-use characters and marker-like text remain content. Disabled
markers collect no boundaries and cause no additional Markdown parse.

The published `label-interpolation` example already enables these markers. Its
Both together tab marks `account`, `plan` and `amount`, while the account-holder
Label explicitly opts out. The same behavior is tested through the Ant Design
and shadcn registries, including English/Bulgarian catalogs, host/local override
updates, repeated names, data updates and existing interpolation gates. Shared
unit tests execute the published Markdown equivalence templates in both profiles
and check safe/refused URLs and disabled-path parsing.

Tests verify DOM content and structure; browser visual styling and assistive
technology output have not been separately audited. Host CSS must be installed
inside the relevant DOM or Shadow Root; document styles do not automatically
cross a Web Component's shadow boundary. This implements `textParamSpans` only;
the separate `options.part` layout-slot hook is not added by this change.
