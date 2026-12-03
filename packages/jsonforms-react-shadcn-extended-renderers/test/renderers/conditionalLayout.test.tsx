import { conditionalSplitterTests } from '../../../jsonforms-react-renderer-common/test/support/conditionalLayouts';
import { shadcnRenderers } from '@chobantonov/jsonforms-react-shadcn-renderers';
import { shadcnExtendedRenderers } from '../../src';

conditionalSplitterTests(
  [...shadcnRenderers, ...shadcnExtendedRenderers],
  '[data-slot="resizable-panel-group"]',
);
