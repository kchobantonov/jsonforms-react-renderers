# Known defects and open work

Reviewed against current source and regression-test coverage on 2026-10-02.
The cross-implementation follow-up below was recorded on 2026-12-03.
This is a backlog review, not a new full-suite or cross-platform certification.
Historical investigations and completed work remain in Git history.
Reproduce older claims against current code before acting.

## Current implementation gaps and verification work

- [ ] **Default inline object errors.** The [Ant Design object layout and error tests](../packages/jsonforms-react-antd-renderers/test/complex/objectLayoutAndErrors.test.tsx) show that `minProperties` and forbidden-key message text is absent
      in the fixture. Shared container indicators exist, so this is a specific
      inline/discoverability gap, not universal absence of object feedback. Verify
      default and configured presentations before closing it.
- [ ] **Required-state accessibility when hiding the asterisk.** The old claim
      that ordinary controls ignore hideRequiredAsterisk is obsolete: Antd
      ControlFormItem consumes it, and requiredAsterisk.test.tsx covers local/global
      precedence and retained validation. However, it passes showRequired to
      Form.Item.required. Verify that accessible required state survives hiding the
      marker across controls and cells; the existing test does not prove that.
      Shadcn InputShell separates the visual marker, but its ordinary text and
      number inputs lack independent required/aria-required attributes. Cover both
      adapters with the marker visible and hidden, including table cells.
- [ ] **Pre-touch container summaries.** Audit array, tuple, object and descendant
      indicators against touch filtering. Ordinary control filtering and container
      validation indicators exist; their presence is not proof of touch-aware
      summaries. Follow spec §15.7: inline Control text is touch-filtered, while
      Group/Category indicators summarize structured errors independently. Treat
      broader touch-aware container summaries as design/verification work, not a
      requirement to suppress every untouched descendant indicator.
- [ ] **Read-only versus disabled.** Verify separateReadonlyFromDisabled across
      controls and cells, including mutation guards. The core option being typed
      does not establish consistent adapter presentation.
- [ ] **Config precedence and compound defaults.** Audit remaining namespace,
      restrict and option-bag merging differences. Base lodash merging can merge
      arrays by index; Monaco/grid option bags have different replacement semantics.
      Use the spec's config-consumption inventory to target individual settings.
- [ ] **Interpolation/markup beyond Label.** Label interpolation is implemented
      with CEL. Other text-bearing elements and control descriptions still need an
      explicit contract, integration and translation-order coverage. Do not restart
      the obsolete ICU implementation proposal.
- [ ] **Pending analysis and submit policy.** Complete stale-result handling and
      host submit integration without replacing the existing owner-based
      additional-error store.
- [ ] **File size errors and pending reads.** Accepted, size-invalid files under
      restrict:false must publish owned size errors through combined validity,
      preserving host errors and cleaning up on replacement/clear/cancel. Pending
      reads participate in command validity. Rejected selections and failed reads
      that preserve the previous value remain local operation feedback; do not
      publish those failures as additionalErrors (spec §18.18.4).
- [ ] **Structured diagnostics.** Make stable codes and reporting consistent.
      Template/Slot name lookup and examples exist, but missing-name/duplicate-name
      diagnostics and cyclic named-template expansion guards remain open.
- [ ] **Collection parity.** Pagination and row-detail implementations and tests
      exist in Antd and shadcn. Verify remaining native interaction, keyboard and
      narrow-layout cases and other renderer families; do not list them as wholly
      unimplemented.

Evidence: shared errorSummary.tsx, validationIndicator.ts, rowDetail.tsx and
collectionPagination.ts; Antd util/cellMode.tsx; both ObjectRenderer and
MixedRenderer implementations; tests requiredAsterisk.test.tsx,
containerValidationRender.test.tsx, containerValidationIndicator.test.tsx,
collectionExamples.test.tsx, arrayDetailModes.test.tsx and editorDetailModes.test.tsx.
Paths are under the corresponding packages in this repository.

## Cross-implementation audit follow-up — 2026-12-03

The sibling `rb-spec/TODO.md` supplied investigation prompts, not requirements.
These findings use our consumed `@chobantonov/jsonforms-extended-spec@0.3.0`
contract. Extend the entries above where they already track the same concern.
Source findings and proposed acceptance checks below are not new executed tests.

- [ ] **Priority: shadcn integer truncation.**
      `packages/jsonforms-react-shadcn-renderers/src/controls/InputControl.tsx`
      uses Math.trunc(Number(value)). Its `test/controls/controlContract.test.tsx`
      explicitly expects 1.9 to commit as 1. Replace this data-loss behavior and
      its expectation with the spec's no-truncation contract (§18, numeric parsing).
      Check fractional entry, exponent notation, incomplete input, external
      fractional data, overflow and unsafe integers through the native registry.
- [ ] **Numeric step, bounds and representation limits in both adapters.**
      Antd `src/antd-controls/AntdNumericInput.tsx` hard-codes number step 0.1
      and omits integer step; shadcn InputControl uses 1/any. Implement
      options.step → suitable schema.multipleOf → 0.1/1, diagnose invalid
      explicit steps, and enforce inclusive/exclusive bounds on step and completed
      typed/pasted edits under restrict. Detect precision loss before native
      conversion discards digits; shared numeric-parser tests do not prove the
      adapter preserves original text. Preserve invalid incoming values for repair.
- [ ] **Code-point-aware string length and restrict.** Antd
      `src/antd-controls/AntdInputText.tsx` passes maxLength unconditionally;
      shadcn InputControl/TextControl use native maxLength when restricted.
      Native UTF-16 limits can reject a valid emoji under maxLength:1. Apply
      stored-value code-point limits without breaking IME, honor restrict:false,
      and verify paste, multiline, autocomplete and masked representations.
- [ ] **File filter, restriction and cancellation parity.** Antd AntdFile uses
      schema.contentMediaType only; shadcn extended FileControlRenderer prefers
      schema metadata over options.accept. Resolve explicit UI accept first,
      including an empty string. Both scalar paths reject size-invalid selections
      unconditionally; honor restrict:false and connect the accepted-size-error
      ownership entry above. Verify chooser cancellation clears the scoped value,
      stale read cancellation, replacement, cells and file-array presentation.
- [ ] **Duration drafts and guided entry.** Shared extended
      `src/util/useDurationControl.ts` commits every nonempty text edit through
      changeText. Keep incomplete/invalid drafts local, preserve the last committed
      value, provide syntax-aware assistance, and block consuming commands while
      unresolved. Do not publish duration-validation additionalErrors: committed
      values use schema validation; drafts use pending-edit validity (§18.18.2).
      Preserve valid large components and unedited equivalent spellings.
- [ ] **Table/grid option and translation parity.** Antd TableControl only uses
      disableAdd/disableRemove, without restrict-based minItems/maxItems guards.
      TableToolbar and shared AgGridControlRenderer do not suppress descendant
      summaries for hideArraySummaryValidation; preserve direct/item errors.
      Generated table/grid column headers bypass translation. AG Grid already has
      array bound checks; do not list those as absent. Audit compound agGridOptions
      defaults/local precedence, including nested option bags, separately.
- [ ] **Temporal options across native adapters.** Antd useTemporalPicker uses
      allowClear:enabled, fixed display defaults and only explicit placeholder;
      showActions, action labels, mask and pickerIcon are not connected there.
      Shadcn supports clearable but needs separate staging/guided-entry verification.
      Verify each advertised option, translated display-format hints, mask:false,
      Cancel versus Apply, complete staged date-time bounds, range feedback and
      disabled/readonly behavior; do not infer this from serialization tests.
- [ ] **Flush committable debounced edits on blur.** Shared useDebouncedChange
      registers explicit flush/cancel callbacks, but ordinary useFocus blur only
      changes focus state. Spec §18.4 recommends flushing before blur-time feedback.
      Preserve cancellation on disposal, rebinding and external replacement; clear
      must supersede queued edits. Consuming actions must resolve pending edits
      even when keyboard activation leaves focus in the editor.
- [ ] **Adornment capability reporting and browser verification.** Shared
      controls/inputAdornments.tsx silently drops ineligible variants. Report the
      unsupported capability to authors. Walk the example in both locales, RTL,
      narrow hosts, dark themes, keyboard and pointer interactions; DOM tests do
      not establish native-icon geometry, overlap, tooltip layout or focus behavior.

### Requirements that must not be imported from the other implementation

- Monaco JSON storage follows our explicit language:json plus convertJson:true
  profile (§18.26); schema-based storage inference is not an outstanding requirement.
- File read failures preserving committed data stay local; duration validation
  must not be duplicated into additionalErrors. See the entries above.
- The other implementation's gridWidth option is not our portable requirement.
  Timezone selectors, remote providers, broad interpolation/description markup,
  and speculative options need their own settled contract before implementation.
- Structured diagnostic codes are recommended by §21. Track missing required
  reports and author-facing routing separately from adopting one universal API.

### Existing protections and evidence to retain

The 2026-12-03 audit ran 30 focused React test files: 508 tests passed. They
covered object fixtures, required markers, array options/panels, numeric helpers,
debounced clear/disposal, tuple dispatch, registry cycles, Monaco publication,
adornments, duration, grid row details, Label filtering, mixed-tree helpers,
buttons and file rejection. Passing includes tests that preserve known gaps,
notably integer truncation and missing inline object messages.

Tuple dispatch has an upstream workaround; registry-cycle guards, interpolated
Markdown Label filter values, pagination, row details, renderer-owned array
expansion tracking and Monaco error ownership already have implementations and
focused coverage. Preserve them rather than reopening blanket missing-feature
claims. Mixed-tree helpers use segment-array paths; verify full native editing
for dotted/empty keys before claiming end-to-end support. Browser geometry,
screen-reader output, full-suite stability and performance were not verified.

## Upstream-dependent workarounds

- [ ] **Tuple tester scope resolution.** The sibling core source still restricts
      schemaMatches/schemaSubPathMatches scope resolution to object schemas.
      Antd TupleControlRenderer retains the documented re-rooting workaround.
      Remove it only after the installed core version contains the fix and tuple
      scoped-control regressions pass. Old full-suite counts are not current evidence.

## Open designs

- [ ] **Remote choices.** Define loading, cancellation, and error handling before
      publishing option shapes. The existing experimental `$dynamic` overlays
      are separate from this proposal.
- [ ] **Composite-dialog Remove footer action.** Decide whether to implement
      showRemoveButton/removeLabel with ownership and confirmation guards or retire
      the proposal. Existing cell removal is separate; removed schema options should
      not be reintroduced until implemented.
- [ ] **Separate showClearButton option.** Decide whether it adds anything to
      clearable; no new option should be published without a consumer.
- [ ] **Graphical editor.** Implement the authoring workflow described in the
      spec, including drag/drop, branch preview and lossless round trips. Current
      conditionalFields support is runtime field discovery, not a graphical editor.

See the [spec backlog](https://github.com/kchobantonov/jsonforms-extended-spec/blob/v0.3.0/docs/todo.md)
for portable design decisions and promotion criteria.

## Test infrastructure and housekeeping

- [ ] Confirm sustained full-suite stability before closing the historical
      heavy-component watch item. Earlier fixes added shared ResizeObserver/act
      setup, asserted intended promise rejection, and used wall-clock flush budgets.
      These are implemented mitigations, not three outstanding fixes. On recurrence,
      inspect exit status and unhandled Errors as well as test assertions. Cold
      Antd native-dialog and extended-grid fixtures exceeded the five-second test
      deadline; their suites now allow twenty seconds so flush diagnostics complete before the
      runner aborts an active `act` scope. Sustained stability remains unverified.

## Draft-07 visual support follow-up

These are remaining visual behavior and coverage tasks, not claims that the
validator lacks the keywords. Conditional object discovery is already available
through `conditionalFields`; extend it rather than introduce another switch.

- [ ] Strengthen conditional/composition coverage: conditions within anyOf/oneOf,
      referenced branches, named Template/Slot placement, nested identifier scopes,
      and recursive combinations. Preserve authored positions and inactive data.
- [ ] Add contains feedback identifying matching array items and explaining
      missing matches. Existing collection-action checks are only partial coverage.
- [ ] Explain not failures as forbidden combinations. Do not generate positive
      fields from the negated schema. A graphical condition builder is future work.
- [ ] Handle boolean schema false according to the agreed presentation policy:
  - Absent optional forbidden property: show no editor and exclude it from Add
    property choices. Do not show a warning merely because the schema forbids it.
  - Existing forbidden value: expose the validation problem and a removal path,
    respecting read-only state and collection/tuple removal semantics. Do not
    silently hide invalid data or delete it automatically.
  - Root false schema, or a required property with a false schema: explain that
    no valid document is possible; removal is not a solution to requiredness.
  - Graphical schema editor: keep the prohibition inspectable and editable even
    when the runtime form hides the absent field.
  - Test explicit and generated controls, existing/absent values, root values,
    required properties, array positions and read-only forms in both renderers.
- [ ] Define consistent explicit Use default / Use example actions; retain
      existing creation defaults without implying universal initialization.
- [ ] Define writeOnly presentation for summaries, tree labels and previews.
      Password widgets alone do not define this policy or secure stored data.
- [ ] Audit external registered references and nested $id resolution before
      claiming general reference coverage; remote fetching remains a host concern.
- [ ] Assess additional format/content editors where they improve editing;
      ordinary validation does not require a dedicated widget for every keyword.

For graphical authoring, plan constraint panels, reference selection and lossless
preservation of unsupported keywords. Keep editor-only preview/selection state
separate from runtime data. See the spec's
[conditional authoring guidance](https://github.com/kchobantonov/jsonforms-extended-spec/blob/v0.3.0/docs/conditional-fields.md)
and [Draft-07 audit](https://github.com/kchobantonov/jsonforms-extended-spec/blob/v0.3.0/docs/draft-07-visual-support.md).
