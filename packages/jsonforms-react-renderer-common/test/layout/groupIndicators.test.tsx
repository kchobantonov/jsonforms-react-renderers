import { expect, it } from 'vite-plus/test';
import { collectBoundPaths, groupHasData } from '../../src/layout/groupState';
import { useContainerValidation } from '../../src/validation/validationIndicator';
import { mountHook } from '../support/hooks';
const slots = ['header', 'footer', 'cover', 'body', 'unknown', undefined];
const fields = slots.map((slot, index) => ({
  type: 'Control',
  scope: `#/properties/field${index}`,
  ...(slot ? { slot } : {}),
}));
const ui = {
  type: 'Group',
  options: {
    showDataIndicator: true,
    showValidationIndicator: true,
    showValidationIndicatorCount: true,
  },
  elements: [
    ...fields,
    {
      type: 'Label',
      text: 'Presentation only',
      scope: '#/properties/decoration',
    },
    { type: 'ImageView', src: '/image.png', scope: '#/properties/decoration' },
  ],
};

it('collects bindings in all Group regions and ignores presentation-only scope metadata', () => {
  expect(collectBoundPaths(ui).map(({ relative }) => relative)).toEqual(
    fields.map((_, index) => `field${index}`),
  );
  expect(groupHasData(ui, { decoration: 'Not bound' })).toBe(false);
  fields.forEach((_, index) =>
    expect(groupHasData(ui, { [`field${index}`]: 0 })).toBe(true),
  );
});
it('counts each bound error once across regions and excludes unbound decoration errors', () => {
  const names = [...fields.map((_, index) => `field${index}`), 'decoration'];
  const view = mountHook(
    () =>
      useContainerValidation(
        { ...ui, elements: [...ui.elements, fields[0]] },
        '',
        undefined,
        false,
      ),
    {
      schema: {
        type: 'object',
        properties: Object.fromEntries(
          names.map((name) => [name, { type: 'string', minLength: 2 }]),
        ),
      },
      data: Object.fromEntries(names.map((name) => [name, 'x'])),
    },
  );
  try {
    expect(view.current).toEqual({ show: true, count: 6 });
  } finally {
    view.unmount();
  }
});
