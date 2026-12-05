---
'@chobantonov/jsonforms-react-renderer-common': major
'@chobantonov/jsonforms-react-antd-renderers': major
'@chobantonov/jsonforms-react-shadcn-renderers': major
---

Adopt extended spec 1.0.0 Group placement. Author cover, header and footer as direct `elements` children with `slot`; Group-level region fields are no longer rendered. Preserve first authored slot ownership through conditional and rule filtering, keep fallback children in the body, resolve visible nested heading labels, and aggregate Group indicators through bindings in all regions.
