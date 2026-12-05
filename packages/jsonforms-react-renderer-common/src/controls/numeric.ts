import { parseNumericInput } from './numericPolicy';

/** Legacy conversion helper; adapters retain invalid drafts rather than clearing them. */
export const toCommittableNumber = (value: unknown): number | undefined => {
  const parsed = parseNumericInput(value == null ? '' : String(value));
  return parsed.kind === 'value' ? parsed.value : undefined;
};
