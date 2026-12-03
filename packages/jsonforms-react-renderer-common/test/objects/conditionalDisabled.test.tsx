import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms, withJsonFormsLayoutProps } from '@jsonforms/react';
import { createAjv } from '@jsonforms/core';
import { expect, it } from 'vite-plus/test';
import { conditionalLayoutRendererEntry } from '../../src/objects/ConditionalLayout';

it('does not evaluate predicates or rerank the native delegate on disabled data changes', async () => {
  let evaluations = 0;
  let rankings = 0;
  const ajv = createAjv();
  ajv.addKeyword({
    keyword: 'presentationProbe',
    validate: () => {
      evaluations++;
      return true;
    },
  });
  const schema: any = {
    type: 'object',
    properties: { value: { type: 'string' } },
    if: { presentationProbe: true },
    then: { required: ['value'] },
  };
  const ui: any = { type: 'VerticalLayout', elements: [] };
  const Native = withJsonFormsLayoutProps(() => <span>Native</span>);
  const renderers = [
    conditionalLayoutRendererEntry,
    {
      tester: () => {
        rankings++;
        return 1;
      },
      renderer: Native,
    },
  ];
  const host = document.createElement('div');
  const root = createRoot(host);
  const config = { jsonformsExtended: { conditionalFields: false } };
  const render = async (value: string, configuration = config) => {
    await act(async () =>
      root.render(
        <JsonForms
          schema={schema}
          uischema={ui}
          data={{ value }}
          ajv={ajv}
          validationMode='NoValidation'
          renderers={renderers}
          config={configuration}
        />,
      ),
    );
  };
  try {
    await render('A');
    const initialRankings = rankings;
    await render('B');
    await render('C');
    expect(evaluations).toBe(0);
    expect(rankings).toBe(initialRankings);
    await render('D', { jsonformsExtended: { conditionalFields: true } });
    expect(evaluations).toBeGreaterThan(0);
    await render('E');
    const disabledEvaluations = evaluations;
    await render('F');
    expect(evaluations).toBe(disabledEvaluations);
    expect(host.textContent).toBe('Native');
  } finally {
    act(() => root.unmount());
  }
});
