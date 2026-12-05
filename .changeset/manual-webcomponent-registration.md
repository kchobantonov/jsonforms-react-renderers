---
'@chobantonov/jsonforms-react-renderer-common': minor
'@chobantonov/jsonforms-react-antd-webcomponent': minor
'@chobantonov/jsonforms-react-shadcn-webcomponent': minor
---

Add side-effect-free `/define` and standalone `define.js` entries for explicit custom tag registration. Registration accepts per-tag property defaults, preserves instance overrides and pre-upgrade properties, and gives every alias its own constructor. Removing an attribute or assigning `undefined` restores the registered default; mutable defaults are isolated across instances. Existing automatic registration entries remain available.
