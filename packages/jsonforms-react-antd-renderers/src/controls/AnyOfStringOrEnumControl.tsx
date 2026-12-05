import { useTextInput } from '@chobantonov/jsonforms-react-renderer-common/controls/useTextInput';
import { mergeRendererOptions } from '@chobantonov/jsonforms-react-renderer-common/core/rendererOptions';
import {
  and,
  ControlProps,
  ControlState,
  EnumCellProps,
  JsonSchema,
  RankedTester,
  rankWith,
  schemaMatches,
  uiTypeIs,
  WithClassname,
} from '@jsonforms/core';
import { Control, withJsonFormsControlProps } from '@jsonforms/react';
import React, { useMemo, useState } from 'react';
import { InputControl } from './InputControl';
import { AutoComplete, Input } from 'antd';

interface AutoCompleteOption {
  value: string;
}

const findEnumSchema = (schemas: JsonSchema[]) =>
  schemas.find(
    (s) =>
      s.enum !== undefined && (s.type === 'string' || s.type === undefined),
  );
const findTextSchema = (schemas: JsonSchema[]) =>
  schemas.find((s) => s.type === 'string' && s.enum === undefined);

const AntdAutocompleteInputText = (props: EnumCellProps & WithClassname) => {
  const { config, className, id, enabled, uischema, schema } = props;
  const enumSchema = findEnumSchema(schema.anyOf ?? []);
  const stringSchema = findTextSchema(schema.anyOf ?? []);
  const appliedUiSchemaOptions = useMemo(
    () => mergeRendererOptions(config, uischema.options),
    [config, uischema.options],
  );
  const options: AutoCompleteOption[] = (enumSchema?.enum ?? []).map(
    (value) => ({
      value,
    }),
  );
  const [filteredOptions, setFilteredOptions] =
    useState<AutoCompleteOption[]>(options);
  const text = useTextInput({ ...props, schema: stringSchema ?? schema }, 300);
  const onSearch = (searchText: string) => {
    setFilteredOptions(
      !searchText
        ? options
        : options.filter((option) =>
            option.value.toLowerCase().includes(searchText),
          ),
    );
  };
  const inputStyle = { width: '100%' };
  return (
    <AutoComplete
      value={text.value}
      onSearch={onSearch}
      onChange={text.change}
      onSelect={text.change}
      options={filteredOptions}
      className={className}
      id={id}
      disabled={!enabled || props.readonly}
      autoFocus={appliedUiSchemaOptions.focus}
      style={inputStyle}
      allowClear={enabled && !props.readonly}
      onBlur={text.blur}
    >
      <Input
        onCompositionStart={text.compositionStart}
        onCompositionEnd={(event) =>
          text.compositionEnd(event.currentTarget.value)
        }
      />
    </AutoComplete>
  );
};

export class AnyOfStringOrEnumControl extends Control<
  ControlProps,
  ControlState
> {
  render() {
    return <InputControl {...this.props} input={AntdAutocompleteInputText} />;
  }
}
const hasEnumAndText = (schemas: JsonSchema[]) => {
  // idea: map to type,enum and check that all types are string and at least one item is of type enum,
  const enumSchema = findEnumSchema(schemas);
  const stringSchema = findTextSchema(schemas);
  const remainingSchemas = schemas.filter(
    (s) => s !== enumSchema || s !== stringSchema,
  );
  const wrongType = remainingSchemas.find((s) => s.type && s.type !== 'string');
  return !!enumSchema && !!stringSchema && !wrongType;
};
const simpleAnyOf = and(
  uiTypeIs('Control'),
  schemaMatches(
    (schema) =>
      Object.prototype.hasOwnProperty.call(schema, 'anyOf') &&
      hasEnumAndText(schema.anyOf ?? []),
  ),
);
export const anyOfStringOrEnumControlTester: RankedTester = rankWith(
  5,
  simpleAnyOf,
);
export default withJsonFormsControlProps(AnyOfStringOrEnumControl);
