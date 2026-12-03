import { expect, it } from 'vite-plus/test';
import examples from '../../src/examples';
import original from '@chobantonov/jsonforms-extended-spec/examples/conditional-fields/uischema.json';

it('previews direct layout placement beside the published object-Control examples', () => {
  const example = examples.find(
    (entry) => entry.name === 'spec-conditional-fields',
  )!;
  const ui = example.uischema as any;
  expect(ui.options.conditionalFields).toBe(true);
  expect(ui.elements.slice(0, 2)).toEqual(original.elements);
  const direct = ui.elements[2];
  expect(direct.type).toBe('Category');
  expect(direct.elements[0]).toEqual(
    original.elements[1].elements[0].options.detail,
  );
  expect(example.i18n?.translate?.('Direct layout.label', 'fallback')).toBe(
    'Direct layout',
  );
  expect((example as any).translations.bg['Direct layout.label']).toBe(
    'Директно оформление',
  );
});
