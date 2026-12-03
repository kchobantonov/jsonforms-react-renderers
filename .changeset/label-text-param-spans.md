---
'@chobantonov/jsonforms-react-extended-renderers': minor
'@chobantonov/jsonforms-react-antd-extended-renderers': minor
'@chobantonov/jsonforms-react-shadcn-extended-renderers': minor
---

Support the spec 0.3.0 Label textParamSpans option in both React renderer sets.
Wrap nonempty named substitutions with data-text-param spans, honoring local
boolean overrides of the host default without enabling interpolation or data
access. Preserve Markdown structure and URL decisions, using unmarked output
when marker tracking cannot preserve the original rendered structure.
