---
'@chobantonov/jsonforms-react-antd-extended-renderers': patch
---

Declare React DOM as a peer dependency for retained split-pane portals. Keep the
host runtime external instead of bundling CommonJS React DOM into the browser ESM
package, which prevented packed Web Components from registering.
