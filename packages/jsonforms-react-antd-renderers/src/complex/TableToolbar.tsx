import { usePathErrorIndicator } from '@chobantonov/jsonforms-react-renderer-common/validation/errorSummary';
import { ArrayPanel } from '../layouts/ArrayPanel';
import React from 'react';
import {
  ControlElement,
  createDefaultValue,
  JsonSchema,
  ArrayTranslations,
} from '@jsonforms/core';
import { Button, Tooltip } from 'antd';
import PlusOutlined from '@ant-design/icons/PlusOutlined';
import { renderArrayTitle } from '../layouts/arrayTitle';

export interface TableToolbarProps {
  errors: string;
  options?: Record<string, any>;
  config?: any;
  label: string;
  description: string | undefined;
  path: string;
  uischema: ControlElement;
  schema: JsonSchema;
  rootSchema: JsonSchema;
  enabled: boolean;
  translations: ArrayTranslations;
  addItem(path: string, value: any): () => void;
  disableAdd?: boolean;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}

const TableToolbar = React.memo(function TableToolbar({
  label,
  description,
  path,
  addItem,
  schema,
  enabled,
  translations,
  rootSchema,
  disableAdd,
  children,
  actions,
  options,
  uischema,
  config,
}: TableToolbarProps) {
  const applied = { ...config, ...(options ?? uischema.options) };
  const arrayErrors = usePathErrorIndicator(
    path,
    applied,
    !applied.hideArraySummaryValidation,
  );
  return (
    <ArrayPanel
      options={options ?? uischema.options}
      config={config}
      panelLabel={label}
      style={{ width: '100%' }}
      size='small'
      type='inner'
      title={renderArrayTitle(label, arrayErrors, description)}
      extra={[
        actions,
        <Tooltip
          key='tooltip-add'
          title={translations.addTooltip}
          placement='bottom'
        >
          <Button
            disabled={!enabled || disableAdd}
            aria-label={translations.addAriaLabel}
            onClick={addItem(path, createDefaultValue(schema, rootSchema))}
            shape='circle'
            icon={<PlusOutlined rev={undefined} />}
          />
        </Tooltip>,
      ]}
    >
      {children}
    </ArrayPanel>
  );
});

export default TableToolbar;
