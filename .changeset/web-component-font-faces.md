---
'@chobantonov/jsonforms-react-renderer-common': patch
'@chobantonov/jsonforms-react-antd-webcomponent': patch
'@chobantonov/jsonforms-react-shadcn-webcomponent': patch
---

Load fonts supplied by Web Component styles in the owning document. Identical font faces share a registration, and each component can update or remove its own fonts without dropping faces still used by other components.

Use the browser CSS parser to discover direct faces and supported stylesheet imports while keeping form selectors inside the shadow root.

Resolve nested font stylesheet imports with cycle protection and preserve custom font precedence when bundled fonts finish loading later.
