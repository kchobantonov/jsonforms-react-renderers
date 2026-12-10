export { fileControlTester } from '@chobantonov/jsonforms-react-renderer-common/controls/FileArrayInput';
import React from 'react';
import { ControlProps } from '@jsonforms/core';
import { InputControl } from './InputControl';
import {
  TranslateProps,
  withJsonFormsControlProps,
  withTranslateProps,
} from '@jsonforms/react';
import { AntdFile } from '../antd-controls';

export const FileControl = (props: ControlProps & TranslateProps) => {
  return <InputControl {...props} input={AntdFile} />;
};

export default withJsonFormsControlProps(
  withTranslateProps(React.memo(FileControl)),
);
