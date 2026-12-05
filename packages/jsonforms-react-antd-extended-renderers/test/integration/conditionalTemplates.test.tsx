import { antdRenderers } from '@chobantonov/jsonforms-react-antd-renderers';
import { antdExtendedRenderers } from '../../src';
import { conditionalTemplateTests } from '../../../jsonforms-react-extended-renderers/test/support/conditionalTemplates';
conditionalTemplateTests([...antdRenderers, ...antdExtendedRenderers]);
