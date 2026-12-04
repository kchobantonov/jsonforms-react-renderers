export { encodeFile as readFile } from '@chobantonov/jsonforms-react-renderer-common/controls/FileArrayInput';
import {
  fileSizeMessage,
  useFileOperation,
  resolveFileAccept,
  useFileCancel,
} from '@chobantonov/jsonforms-react-renderer-common/controls/fileOperations';
import { FileFeedback } from '../components/FileFeedback';
import { File as FileIcon } from 'lucide-react';
import { Button } from '@jsonforms-react-shadcn-ui/button';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import {
  FileArrayInput,
  encodeFile,
  fileArrayTester,
  fileItemSchema,
  attachmentName,
} from '@chobantonov/jsonforms-react-renderer-common/controls/FileArrayInput';
import {
  ControlProps,
  JsonSchema,
  RankedTester,
  and,
  rankWith,
  schemaMatches,
  uiTypeIs,
} from '@jsonforms/core';
import { withJsonFormsControlProps } from '@jsonforms/react';
import {
  InputShell,
  ShadcnCellMode,
  ClearValueButton,
  makeId,
} from '@chobantonov/jsonforms-react-shadcn-renderers';
import { Input } from '@jsonforms-react-shadcn-ui/input';

import React from 'react';

const FileActionButton = (
  props: React.ButtonHTMLAttributes<HTMLButtonElement>,
) => <Button {...props} type='button' variant='ghost' size='sm' />;
const FilePill = (props: React.HTMLAttributes<HTMLSpanElement>) => (
  <span {...props} className='bg-secondary text-secondary-foreground text-sm' />
);

export type JsonSchemaWithContent = JsonSchema & {
  contentEncoding?: string;
  contentMediaType?: string;
  formatMinimum?: number;
  formatMaximum?: number;
  formatExclusiveMinimum?: number;
  formatExclusiveMaximum?: number;
};

export const isStringFileSchema = (schema: JsonSchema): boolean =>
  schema.type === 'string' &&
  ((schema as JsonSchemaWithContent).contentEncoding === 'base64' ||
    schema.format === 'binary' ||
    schema.format === 'byte');

const singleFileTester: RankedTester = rankWith(
  2,
  and(uiTypeIs('Control'), schemaMatches(isStringFileSchema)),
);

export const fileControlTester: RankedTester = (ui, schema, context) =>
  Math.max(
    singleFileTester(ui, schema, context),
    fileArrayTester(ui, schema, context),
  );

const ShadcnSingleFileControl = (props: ControlProps) => {
  const fileInput = React.useRef<HTMLInputElement>(null);
  const t = useI18n();
  const [attachment, setAttachment] = React.useState<{
    value: string;
    name: string;
  }>();
  const operation = useFileOperation(props);
  const busy = operation.busy;
  const cancelRef = useFileCancel(() => {
    if (props.enabled && !props.readonly) {
      operation.invalidate();
      props.handleChange(props.path, undefined);
    }
  });
  const cell = React.useContext(ShadcnCellMode);
  const [severity, setSeverity] = React.useState<'warning' | 'error'>(
    'warning',
  );

  const [localError, setLocalError] = React.useState('');
  const [previousData, setPreviousData] = React.useState(props.data);
  if (!Object.is(previousData, props.data)) {
    setPreviousData(() => props.data);
    setLocalError('');
  }

  if (!props.visible) return null;
  const schema = props.schema as JsonSchemaWithContent;
  const options = { ...props.config, ...props.uischema.options };
  const id = makeId(props.path, props.label);
  const displayName = props.data
    ? (attachmentName(props.data) ??
      (attachment && attachment.value === props.data
        ? attachment.name
        : t('file.attached')))
    : '';
  return (
    <InputShell
      {...props}
      id={id}
      label={props.label}
      required={props.required}
      description={props.description}
      errors={props.errors}
    >
      <div
        className='shadcn-jsonforms-file-control group relative flex items-center min-w-0 w-full'
        ref={cancelRef}
      >
        <Input
          ref={fileInput}
          style={{ display: 'none' }}
          id={id}
          type='file'
          accept={resolveFileAccept(options.accept, schema.contentMediaType)}
          required={props.required}
          disabled={!props.enabled || props.readonly || busy}
          onChange={async (event) => {
            const file = event.currentTarget.files?.[0];
            if (!props.enabled || props.readonly) return;
            if (!file) {
              operation.invalidate();
              props.handleChange(props.path, undefined);
              return;
            }
            setSeverity('warning');
            const issues = operation.issue(file, schema, options, (issue) =>
              fileSizeMessage(file, issue, t),
            );
            if (issues.length && options.restrict !== false) {
              setLocalError(
                t('file.rejected', {
                  name: file.name,
                  reason: issues[0].message,
                }),
              );
              event.currentTarget.value = '';
              return;
            }
            const valid = operation.begin();
            setLocalError('');
            try {
              const value = await encodeFile(file, schema, valid.signal);
              if (!valid()) return;
              operation.publish(value, issues);
              props.handleChange(props.path, value);
              setAttachment({ value, name: file.name });
            } catch {
              if (!valid()) return;
              setSeverity('error');
              setLocalError(t('file.readFailed'));
            } finally {
              valid.finish();
            }
          }}
        />
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='absolute left-1 z-10 h-7 w-7'
          disabled={!props.enabled || props.readonly || busy}
          onClick={() => fileInput.current?.click()}
          aria-label={
            props.label
              ? props.label + ': ' + t('file.select')
              : t('file.select')
          }
        >
          <FileIcon className='h-4 w-4' />
        </Button>
        <Input
          readOnly
          disabled={!props.enabled || props.readonly}
          className={cell && localError ? 'pl-10 pr-16' : 'pl-10 pr-10'}
          aria-label={props.label}
          aria-invalid={Boolean(props.errors)}
          value={displayName}
          title={displayName}
        />
        {cell && localError && (
          <div className='absolute right-10'>
            <FileFeedback message={localError} cell severity={severity} />
          </div>
        )}
        <ClearValueButton
          data={props.data}
          enabled={props.enabled && !busy}
          readonly={props.readonly}
          clearable={options.clearable !== false}
          onClear={() => {
            operation.invalidate();
            props.handleChange(props.path, undefined);
            setAttachment(undefined);
            setLocalError('');
            if (fileInput.current) fileInput.current.value = '';
          }}
        />
      </div>
      {localError && !cell && (
        <FileFeedback message={localError} severity={severity} />
      )}
      {busy ? <div role='status'>{t('file.reading')}</div> : null}
    </InputShell>
  );
};

export const ShadcnFileControl = (props: ControlProps) => {
  const cell = React.useContext(ShadcnCellMode);
  if (!fileItemSchema(props.schema, props.rootSchema))
    return <ShadcnSingleFileControl {...props} />;
  if (!props.visible) return null;
  const id = makeId(props.path, props.label);
  return (
    <InputShell {...props} id={id}>
      <FileArrayInput
        {...props}
        isValid={!props.errors}
        cell={cell}
        FeedbackComponent={FileFeedback}
        id={id}
        ButtonComponent={FileActionButton}
        PillComponent={FilePill}
      />
    </InputShell>
  );
};

export const FileControlRenderer = withJsonFormsControlProps(ShadcnFileControl);
