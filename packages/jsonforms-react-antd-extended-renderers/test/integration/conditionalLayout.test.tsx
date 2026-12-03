import { conditionalSplitterTests } from '../../../jsonforms-react-renderer-common/test/support/conditionalLayouts';
import { antdRenderers } from '@chobantonov/jsonforms-react-antd-renderers';
import { antdExtendedRenderers } from '../../src';

conditionalSplitterTests(
  [...antdRenderers, ...antdExtendedRenderers],
  '.ant-splitter',
);
