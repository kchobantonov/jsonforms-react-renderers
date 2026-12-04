---
'@chobantonov/jsonforms-react-renderer-common': patch
---

Clear pending debounced edits when delivery already matches the current stored value, including timer and explicit flush delivery. Notify combined-validity listeners without waiting for a data change, and preserve newer drafts and writes still awaiting model feedback.
