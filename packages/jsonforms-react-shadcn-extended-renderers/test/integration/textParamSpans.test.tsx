import { textParamSpanTests } from '../../../jsonforms-react-extended-renderers/test/support/textParamSpans';
import { shadcnRenderers } from '@chobantonov/jsonforms-react-shadcn-renderers';
import { shadcnExtendedRenderers } from '../../src';

textParamSpanTests([...shadcnRenderers, ...shadcnExtendedRenderers]);
