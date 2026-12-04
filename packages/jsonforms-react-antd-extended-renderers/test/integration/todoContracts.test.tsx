import { antdRenderers } from '@chobantonov/jsonforms-react-antd-renderers';
import { todoExtendedContracts } from '../../../jsonforms-react-extended-renderers/test/support/todoExtendedContracts';
import { antdExtendedRenderers } from '../../src';
todoExtendedContracts([...antdRenderers, ...antdExtendedRenderers]);
