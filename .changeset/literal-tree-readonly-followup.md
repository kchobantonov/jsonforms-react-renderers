---
'@chobantonov/jsonforms-react-renderer-common': patch
'@chobantonov/jsonforms-react-antd-renderers': patch
'@chobantonov/jsonforms-react-shadcn-renderers': patch
---

Preserve literal dotted and empty mixed-tree keys when selecting and editing a node, retain configuration in isolated editors, and preserve dotted/space-bearing names during tree rename. Use own schema properties when resolving tree nodes and label rename permissions. Cancel text writes when permissions change before delivery, hide readonly clear actions, and guard Ant Design non-text mutations under separate readonly state.
