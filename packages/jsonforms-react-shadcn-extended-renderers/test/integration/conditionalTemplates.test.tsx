import { shadcnRenderers } from '@chobantonov/jsonforms-react-shadcn-renderers';
import { shadcnExtendedRenderers } from '../../src';
import { conditionalTemplateTests } from '../../../jsonforms-react-extended-renderers/test/support/conditionalTemplates';
conditionalTemplateTests([...shadcnRenderers, ...shadcnExtendedRenderers]);
