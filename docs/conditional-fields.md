# Conditional fields in layouts

Both React renderer sets support `conditionalFields` on the first layout at an
object boundary, as well as on object Controls. VerticalLayout, HorizontalLayout,
Group, Categorization, TemplateLayout, Template and Slot use the same presentation
projection. Categories inherit it, including tab, stepper and accordion variants. Category is structural content
of Categorization; it has no standalone React renderer. Extended vertical and
horizontal splitter layouts retain their native renderer.

```json
{
  "type": "VerticalLayout",
  "options": { "conditionalFields": true },
  "elements": [
    { "type": "Control", "scope": "#/properties/customerType" },
    { "type": "Control", "scope": "#/properties/name" },
    { "type": "Control", "scope": "#/properties/vatNumber" },
    { "type": "Control", "scope": "#/properties/nickname" }
  ]
}
```

Given a schema that requires `name` in its business `then` branch, Name stays
visible while its required star follows the condition. Base `required` entries
remain required. Fields declared only in an inactive branch are omitted without
deleting their values. Explicit layouts do not insert unplaced schema fields.
Existing UI rules and `hideRequiredAsterisk` still apply. Validation uses the
original schema, even with `additionalProperties: false`; conditional display also
works in `NoValidation` mode.

The entry's local boolean overrides `config.jsonformsExtended.conditionalFields`.
It owns the setting for its descendant layouts; a nested layout cannot reverse
that projection. Nested object Controls and array items resolve independently
against their own schema and data. Embedded independent forms also retain their
own ownership, even when their root paths are identical. Same-object Controls can reuse the projection
and reserved inactive-property names, or explicitly opt out for their own detail.
A layout does not establish a new binding or infer nested object boundaries from
its visual groups. Keep an object Control when entering another object.

The portable contract, authoring schemas, example and acceptance vectors are in
`@chobantonov/jsonforms-extended-spec@0.3.0`, pinned in the package manifests and
lockfile. The React demos load its canonical Direct layout tab at
`#spec-conditional-fields` directly from the installed package. Renderer support
on other platforms must be established by their own acceptance tests.

Executed coverage lives in `complex/conditionalFields.test.tsx` in each renderer
package, backed by the shared `test/support/conditionalLayouts.tsx` suite. It
checks direct layouts, category variants, required stars, retained data, option
precedence, nested objects and array items, readonly state, UI rules and original
validation. Extended renderer tests also exercise vertical and horizontal
splitters. Common projection tests also check group regions and detail-boundary
filtering. These are DOM integration tests; they do not certify browser visual
layout or arbitrary remote references, nested `$id` rebasing, or field discovery
from `anyOf`/`oneOf` alternatives. Template/Slot ownership has separate coverage
described below.

Discovery follows supported references in the original document context and
recognizes properties/required contributed by ordinary allOf branches, even
without if. Completed searches are cached by schema and reference-root identity.
Object-context layout entry also accepts type arrays containing object, including
["object", "null"]. Nullable data remains null until explicitly changed; conditional
presentation does not initialize an object. Native conditional-layout tests in
both renderer families cover these cases and local opt-out.

## Template child continuity

TemplateLayout and named Template/Slot composition can own a projection at the
current object boundary. Registered layouts inherit it. Template child names and
ordered positions remain those of the authored list, including inactive fields.
A known inactive child is an empty renderable slot: no field renderer is mounted,
no fallback is selected, and no unknown-slot diagnostic is emitted. This applies
to JSX expressions and component references, TSX Slot components and Ractive
partials. Explicit numeric names cannot alias a later array member. Unknown names
retain their normal error/fallback behavior.

Native family tests cover root and object-Control detail entry, both branch
directions, required stars, retained input identity/focus, explicit numeric names,
registered composition, unknown names and local opt-out. Template-specific
normative clarifications and the portable conditional-template-slots example are
in the sibling spec source for its next release; the dependency remains 0.3.0.
