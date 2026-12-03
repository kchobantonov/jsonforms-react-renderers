import { textParamSpanTests } from '../../../jsonforms-react-extended-renderers/test/support/textParamSpans';
import { antdRenderers } from '@chobantonov/jsonforms-react-antd-renderers';
import { antdExtendedRenderers } from '../../src';

textParamSpanTests([...antdRenderers, ...antdExtendedRenderers]);
