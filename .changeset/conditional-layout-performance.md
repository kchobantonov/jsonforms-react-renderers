---
'@chobantonov/jsonforms-react-renderer-common': patch
'@chobantonov/jsonforms-react-antd-renderers': patch
'@chobantonov/jsonforms-react-shadcn-renderers': patch
'@chobantonov/jsonforms-react-extended-renderers': patch
'@chobantonov/jsonforms-react-antd-extended-renderers': patch
'@chobantonov/jsonforms-react-shadcn-extended-renderers': patch
---

Cache immutable conditional-schema detection and retain presentation identity while
branch decisions are unchanged. Filter layouts with structural sharing and preserve
authored child occurrence keys across conditional and rule filtering, including
Group regions and split layouts. Restore authored schemas before selecting
same-object whole-value editors; object field editors retain inherited projections.
Keep the lightweight ownership boundary when disabled so nested overrides and live
configuration changes cannot corrupt editor state. No traversal or condition
evaluation runs on its disabled path after schema detection has been cached.
