import { expect, it } from 'vite-plus/test';
import uischema from '@chobantonov/jsonforms-extended-spec/examples/kitchen-sink/uischema.json';
import translations from '@chobantonov/jsonforms-extended-spec/examples/kitchen-sink/translations.json';

it('keeps all kitchen-sink sections in four localized steps including the demo guide', () => {
  const navigation = uischema.elements[1] as any;
  expect(navigation.options).toMatchObject({
    variant: 'stepper',
    showNavButtons: true,
  });
  expect(navigation.elements).toHaveLength(4);
  for (const step of navigation.elements) {
    expect(step.options.showValidationIndicator).toBe(true);
    for (const locale of ['en', 'bg'] as const) {
      expect(
        (translations[locale] as Record<string, string>)[`${step.i18n}.label`],
      ).toBeTruthy();
    }
    const tabs = step.elements[0];
    expect(tabs.type).toBe('Categorization');
  }
  expect(
    navigation.elements.map((step: any) => ({
      step: step.i18n,
      tabs: step.elements[0].elements.map((tab: any) => tab.i18n),
    })),
  ).toEqual([
    { step: 'profileStep', tabs: ['identity', 'contactTab'] },
    { step: 'jobStep', tabs: ['preferences', 'schedule', 'collections'] },
    { step: 'referencesStep', tabs: ['teamTab', 'gridTeamTab'] },
    {
      step: 'finishStep',
      tabs: [
        'documents',
        'workSample',
        'integration',
        'agreements',
        'demoGuide',
      ],
    },
  ]);
});
