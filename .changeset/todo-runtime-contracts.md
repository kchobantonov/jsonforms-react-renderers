---
'@chobantonov/jsonforms-react-renderer-common': minor
'@chobantonov/jsonforms-react-extended-renderers': minor
'@chobantonov/jsonforms-react-antd-renderers': patch
'@chobantonov/jsonforms-react-shadcn-renderers': patch
'@chobantonov/jsonforms-react-antd-extended-renderers': patch
'@chobantonov/jsonforms-react-shadcn-extended-renderers': patch
---

Align spec-defined TODO behavior across native controls, cells and collections: preserve numeric and Unicode input, flush completed edits, retain invalid temporal/duration drafts, enforce option precedence and bounds, expose requiredness independently of stars and surface object errors. Preserve file size-error ownership and cancel stale reads. Add template/adornment diagnostics and form-scoped cycle guards.

Expose ExtendedJsonForms.onValidityChange for combined schema/additional errors and pending-editor state; consuming actions resolve committable edits before reading current data and stop on unresolved edits.
