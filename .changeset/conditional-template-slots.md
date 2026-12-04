---
'@chobantonov/jsonforms-react-renderer-common': minor
'@chobantonov/jsonforms-react-extended-renderers': patch
'@chobantonov/jsonforms-react-antd-extended-renderers': patch
'@chobantonov/jsonforms-react-shadcn-extended-renderers': patch
---

Preserve authored template child addresses during conditional projection. Known
inactive JSX, TSX and Ractive slots render empty content without mounting fields,
activating fallback or reporting unknown names. Avoid compacted numeric aliases.
Support TemplateLayout, Template and Slot object-boundary entry and retain the
owning projection through registered templates. Keep unknown-name diagnostics and
preserve surviving field identity and focus across branch changes.
