import { shadcnRenderers } from '@chobantonov/jsonforms-react-shadcn-renderers';
import { todoExtendedContracts } from '../../../jsonforms-react-extended-renderers/test/support/todoExtendedContracts';
import { shadcnExtendedRenderers } from '../../src';
todoExtendedContracts([...shadcnRenderers, ...shadcnExtendedRenderers]);
