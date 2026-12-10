import {
  useFileOperation,
  fileSizeIssues,
  fileSizeMessage,
  resolveFileAccept,
  useFileCancel,
} from '@chobantonov/jsonforms-react-renderer-common/controls/fileOperations';
import { FileFeedback } from './FileFeedback';
import { AntdClearableInput } from './AntdClearableInput';
import {
  FileArrayInput,
  encodeFile,
  fileItemSchema,
  attachmentName,
} from '@chobantonov/jsonforms-react-renderer-common/controls/FileArrayInput';
import { Input, Tooltip, theme, Button, Upload } from 'antd';
import FileOutlined from '@ant-design/icons/FileOutlined';
import { useCellMode } from '../util/cellMode';
import React, { useState } from 'react';
import {
  CellProps,
  JsonSchema,
  WithClassname,
  getI18nKey,
} from '@jsonforms/core';
import toNumber from 'lodash/toNumber';
import { TranslateProps } from '@jsonforms/react';
import {
  useI18n,
  useI18nDefault,
} from '@chobantonov/jsonforms-react-renderer-common/locale/translate';

const FileActionButton = ({
  type: _type,
  color: _color,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <Button {...props} htmlType='button' type='text' size='small' />
);
const FilePill = ({
  style,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) => {
  const { token } = theme.useToken();
  return (
    <span
      {...props}
      style={{
        ...style,
        background: token.colorFillSecondary,
        color: token.colorText,
        fontSize: token.fontSizeSM,
      }}
    />
  );
};

const formatBytes = (bytes: number, byteUnit: string, decimals = 2) => {
  if (bytes === 0) return `0 ${byteUnit}`;

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = [byteUnit, 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

const toNonNegativeNumber = (param: any): number | undefined => {
  const result = param !== undefined ? toNumber(param) : undefined;
  return result !== undefined && Number.isFinite(result) && result >= 0
    ? result
    : undefined;
};

const getFileSize = (
  schema: JsonSchema & {
    formatMinimum: any;
    formatMaximum: any;
    formatExclusiveMinimum: any;
    formatExclusiveMaximum: any;
  },
  uioptions:
    | {
        formatMinimum: any;
        formatMaximum: any;
        formatExclusiveMinimum: any;
        formatExclusiveMaximum: any;
      }
    | undefined,
  variant: 'min' | 'max',
): [number | undefined, boolean] => {
  let exclusive = false;
  let fileSize: number | undefined = undefined;

  if (variant === 'min') {
    fileSize = toNonNegativeNumber(schema?.formatMinimum);
    if (fileSize === undefined && schema?.formatExclusiveMinimum) {
      fileSize = toNonNegativeNumber(schema?.formatExclusiveMinimum);
      exclusive = true;
    }

    if (fileSize === undefined && uioptions) {
      if (
        typeof uioptions.formatMinimum === 'number' ||
        typeof uioptions.formatMinimum === 'string'
      ) {
        fileSize = toNonNegativeNumber(uioptions.formatMinimum);
      } else if (
        typeof uioptions.formatExclusiveMinimum === 'number' ||
        typeof uioptions.formatExclusiveMinimum === 'string'
      ) {
        fileSize = toNonNegativeNumber(uioptions.formatExclusiveMinimum);
        exclusive = true;
      }
    }
  } else {
    fileSize = toNonNegativeNumber(schema?.formatMaximum);
    if (fileSize === undefined && schema?.formatExclusiveMaximum) {
      fileSize = toNonNegativeNumber(schema?.formatExclusiveMaximum);
      exclusive = true;
    }

    if (fileSize === undefined && uioptions) {
      if (
        typeof uioptions.formatMaximum === 'number' ||
        typeof uioptions.formatMaximum === 'string'
      ) {
        fileSize = toNonNegativeNumber(uioptions.formatMaximum);
      } else if (
        typeof uioptions.formatExclusiveMaximum === 'number' ||
        typeof uioptions.formatExclusiveMaximum === 'string'
      ) {
        fileSize = toNonNegativeNumber(uioptions.formatExclusiveMaximum);
        exclusive = true;
      }
    }
  }

  return [fileSize, exclusive];
};

export const AntdFile = React.memo(function AntdFile(
  props: CellProps &
    WithClassname &
    TranslateProps & {
      inputProps?: React.ComponentProps<typeof Upload>;
    },
) {
  const { schema, uischema, path, handleChange, enabled, t, inputProps } =
    props;
  /*
    The default message carries the locale bundle (§6.5), so it must not be
    read straight out of the English table.
  */
  const d = useI18nDefault();
  const text = useI18n();
  const cell = useCellMode();
  const [attachment, setAttachment] = useState<{
    value: unknown;
    name: string;
  }>();
  const [severity, setSeverity] = useState<'warning' | 'error'>('warning');

  const [rejection, setRejection] = useState<string | undefined>(undefined);
  const [previousData, setPreviousData] = React.useState(props.data);
  if (!Object.is(previousData, props.data)) {
    setPreviousData(() => props.data);
    setRejection(undefined);
  }

  /** Why a selection breaks its size bounds, or undefined if it passes. */
  const sizeRejection = (file: { size: number }): string | undefined => {
    const [minFileSize, minFileSizeExclusive] = getFileSize(
      schema as any,
      uischema.options as any,
      'min',
    );
    const [maxFileSize, maxFileSizeExclusive] = getFileSize(
      schema as any,
      uischema.options as any,
      'max',
    );

    if (maxFileSize) {
      const valid = maxFileSizeExclusive
        ? file.size < maxFileSize
        : file.size <= maxFileSize;
      if (!valid) {
        const key = getI18nKey(
          schema,
          uischema,
          path,
          maxFileSizeExclusive
            ? 'error.formatExclusiveMaximum'
            : 'error.formatMaximum',
        );
        const formatSize = formatBytes(maxFileSize, text('file.bytes'));
        return t(key, text('file.maximumSize', { limitText: formatSize }), {
          limitText: `${formatSize}`,
          limit: `${maxFileSize}`,
        });
      }
    }

    if (minFileSize) {
      const valid = minFileSizeExclusive
        ? file.size > minFileSize
        : file.size >= minFileSize;
      if (!valid) {
        const key = getI18nKey(
          schema,
          uischema,
          path,
          minFileSizeExclusive
            ? 'error.formatExclusiveMinimum'
            : 'error.formatMinimum',
        );
        const formatSize = formatBytes(minFileSize, text('file.bytes'));
        return t(key, text('file.minimumSize', { limitText: formatSize }), {
          limitText: `${formatSize}`,
          limit: `${minFileSize}`,
        });
      }
    }
    return undefined;
  };

  /**
   * The message shown when a selection is refused.
   *
   * It names the file. The previously committed attachment is still listed
   * above this message, so a bare "size should be less than 1 MB" reads as an
   * error about *that* file; naming the one that was turned away removes the
   * ambiguity. Falls back to the bare reason when the platform gives no name.
   */
  const rejectionMessage = (file: {
    size: number;
    name?: string;
  }): string | undefined => {
    const reason = sizeRejection(file);
    if (!reason || !file.name) {
      return reason;
    }
    return t('file.rejected', d('file.rejected'), {
      name: file.name,
      reason,
    })
      .replace('{name}', file.name)
      .replace('{reason}', reason);
  };

  /**
   * Size is checked here, before anything else happens to the selection.
   *
   * `Upload.LIST_IGNORE` drops the rejected file without adding it to the
   * list, so `customRequest` never runs: nothing is read, nothing is
   * converted, and - the point of doing it here - **the value already
   * committed is left alone**. Rejecting inside `customRequest` meant writing
   * `undefined` to the form first, so choosing an oversized file destroyed a
   * perfectly good attachment.
   */
  const operation = useFileOperation(props);
  const options = { ...props.config, ...props.uischema.options };
  const clearFile = () => {
    if (!enabled || (props as CellProps & { readonly?: boolean }).readonly)
      return;
    operation.invalidate();
    setRejection(undefined);
    setAttachment(undefined);
    handleChange(path, undefined);
  };
  const cancelRef = useFileCancel(clearFile);
  const beforeUpload = (file: { size: number; name?: string }) => {
    if (!enabled || (props as CellProps & { readonly?: boolean }).readonly)
      return Upload.LIST_IGNORE;
    setSeverity('warning');
    const issues = fileSizeIssues(file, schema, options);
    const message = issues.length
      ? (rejectionMessage(file) ?? fileSizeMessage(file, issues[0], text))
      : undefined;
    setRejection(message);
    return message && options.restrict !== false ? Upload.LIST_IGNORE : true;
  };

  const uploadImage = async (requestOptions: any) => {
    const { onSuccess, onError, file, onProgress } = requestOptions;
    const valid = operation.begin();
    try {
      const base64 = await encodeFile(file, schema, valid.signal);
      if (!valid()) return;
      const issues = operation.issue(
        file,
        schema,
        options,
        () => rejectionMessage(file) ?? '',
      );
      operation.publish(base64, issues);
      setRejection(undefined);
      setAttachment({ value: base64, name: file.name });
      handleChange(path, base64);
      onProgress?.({ percent: 100 });
      onSuccess?.('Ok');
    } catch {
      if (!valid()) return;
      // A failed read of a *new* file is not a reason to discard the value
      // that is already committed, for the same reason a size rejection is
      // not. Report it and leave the form data untouched.
      setSeverity('error');
      const message = t('file.readFailed', d('file.readFailed'));
      setRejection(message);
      onError({ message });
    } finally {
      valid.finish();
    }
  };

  if (fileItemSchema(props.schema, props.rootSchema, props.uischema.options)) {
    return (
      <FileArrayInput
        {...props}
        cell={cell}
        FeedbackComponent={FileFeedback}
        ButtonComponent={FileActionButton}
        PillComponent={FilePill}
      />
    );
  }
  const name = fileDisplayName(
    props.data,
    attachment,
    t('file.attached', d('file.attached')),
  );
  return (
    <div style={{ minWidth: 0, width: '100%' }} ref={cancelRef}>
      <AntdClearableInput
        data={props.data}
        enabled={enabled}
        clearable={props.uischema.options?.clearable !== false}
        onClear={clearFile}
      >
        {(clear) => (
          <Input
            readOnly
            disabled={!enabled}
            value={name}
            title={name}
            id={props.id}
            aria-label={props.path}
            aria-invalid={Boolean(props.errors)}
            prefix={
              <Upload
                disabled={!enabled}
                accept={resolveFileAccept(
                  options.accept,
                  (props.schema as any).contentMediaType,
                )}
                beforeUpload={beforeUpload}
                customRequest={uploadImage}
                listType='text'
                showUploadList={false}
                maxCount={1}
                onRemove={clearFile}
                {...inputProps}
              >
                <Tooltip title={t('file.select', d('file.select'))}>
                  <Button
                    type='text'
                    size='small'
                    disabled={!enabled}
                    aria-label={t('file.select', d('file.select'))}
                    icon={<FileOutlined />}
                  />
                </Tooltip>
              </Upload>
            }
            suffix={
              <>
                {cell && rejection && (
                  <FileFeedback message={rejection} cell severity={severity} />
                )}
                {clear}
              </>
            }
          />
        )}
      </AntdClearableInput>
      {operation.busy && (
        <span role='status'>{t('file.reading', d('file.reading'))}</span>
      )}
      {rejection && !cell && (
        <FileFeedback message={rejection} severity={severity} />
      )}
    </div>
  );
});

function fileDisplayName(
  data: unknown,
  attachment: { value: unknown; name: string } | undefined,
  fallback: string,
) {
  if (!data) return '';
  return (
    attachmentName(data) ??
    (attachment?.value === data ? attachment.name : fallback)
  );
}
