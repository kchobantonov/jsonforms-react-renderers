import { expect, it } from 'vite-plus/test';
import examples from '../../src/examples';
import original from '@chobantonov/jsonforms-extended-spec/examples/conditional-fields/uischema.json';

it('uses the published conditional layout example without duplicating tabs', () => {
  const example = examples.find(
    (entry) => entry.name === 'spec-conditional-fields',
  )!;
  const ui = example.uischema as any;
  expect(ui.options.conditionalFields).toBe(true);
  expect(ui).toEqual(original);
  expect(
    ui.elements.filter((element: any) => element.label === 'Direct layout'),
  ).toHaveLength(1);
  const direct = ui.elements[2];
  expect(direct.type).toBe('Category');
  expect(direct.elements[0].type).toBe('VerticalLayout');
  expect(example.i18n?.translate?.('Direct layout.label', 'fallback')).toBe(
    'Direct layout',
  );
  expect((example as any).translations.bg['Direct layout.label']).toBe(
    'Директно оформление',
  );
});
