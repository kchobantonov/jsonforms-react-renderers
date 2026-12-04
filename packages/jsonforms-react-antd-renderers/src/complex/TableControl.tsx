import { mergeRendererOptions } from '@chobantonov/jsonforms-react-renderer-common/core/rendererOptions';
import { ValidationIcon } from './ValidationIcon';
import {
  CollectionErrorNavigation,
  RowErrorCount,
} from '@chobantonov/jsonforms-react-renderer-common/collections/CollectionErrorNavigation';
import { ItemProvider } from '@chobantonov/jsonforms-react-renderer-common/cells/CellSummary';
import {
  ColumnResizeHandle,
  useColumnWidths,
} from '@chobantonov/jsonforms-react-renderer-common/collections/columnResize';
import {
  tableColumnFields,
  tableColumnStyle,
  TableColumnDefinition,
} from '@chobantonov/jsonforms-react-renderer-common/collections/tableColumns';
import { useTableSelection } from '@chobantonov/jsonforms-react-renderer-common/collections/useTableSelection';
import { PendingChangesProvider } from '@chobantonov/jsonforms-react-renderer-common/interaction/pendingChanges';
import { useCollectionPagination } from '@chobantonov/jsonforms-react-renderer-common/collections/collectionPagination';
import { useRowDetail } from '@chobantonov/jsonforms-react-renderer-common/collections/rowDetail';
import { RowDetailFrame, RowDetailToggle } from './RowDetailFrame';
import { CollectionPager } from './CollectionPager';
import ArrowDownOutlined from '@ant-design/icons/ArrowDownOutlined';
import ArrowUpOutlined from '@ant-design/icons/ArrowUpOutlined';
import DeleteFilled from '@ant-design/icons/DeleteFilled';
import EditOutlined from '@ant-design/icons/EditOutlined';
import {
  ArrayLayoutProps,
  ArrayTranslations,
  ControlElement,
  errorsAt,
  formatErrorMessage,
  JsonFormsCellRendererRegistryEntry,
  JsonFormsRendererRegistryEntry,
  JsonSchema,
  getI18nKey,
  Translator,
  Paths,
} from '@jsonforms/core';
import {
  JsonFormsStateContext,
  JsonFormsContext,
  useJsonForms,
  DispatchCell,
} from '@jsonforms/react';
import { Button, Table, TableColumnProps, Tooltip, theme } from 'antd';
import range from 'lodash/range';
import startCase from 'lodash/startCase';
import union from 'lodash/union';
import React, { useMemo } from 'react';

import { DeleteDialog, WithDeleteDialogSupport } from './DeleteDialog';
import DataCell, { DataCellProps } from './DataCell';
import TableToolbar from './TableToolbar';

type TableRow = { index: number; key: number };

interface TableColumn extends TableColumnProps<TableRow> {
  dataIndex?: string;
  title?: string;
  width?: number;
  render: (value: unknown, row: TableRow, index: number) => React.ReactNode;
}

const generateDataColumns = (
  props: ArrayLayoutProps & { translate?: Translator },
): TableColumn[] => {
  const { path, schema, enabled, cells, translate } = props;
  const cellOptions = (props.uischema as ControlElement)?.options?.cells as
    | Record<string, Record<string, unknown>>
    | undefined;

  if (schema.type === 'object') {
    const definitions = props.uischema.options?.columnDefs as
      | TableColumnDefinition[]
      | undefined;
    return tableColumnFields(
      schema.properties ?? {},
      definitions,
      getValidColumnProps(schema, cellOptions),
    ).map<TableColumn>((prop) => {
      const style = tableColumnStyle(
        definitions?.find((column) => column.field === prop),
      );
      const props = {
        propName: prop,
        schema,
        title:
          definitions?.find((c) => c.field === prop)?.headerName ??
          translate?.(
            getI18nKey(
              schema.properties?.[prop],
              undefined,
              Paths.compose(path, prop),
              'label',
            ),
            schema.properties?.[prop]?.title ?? startCase(prop),
          ) ??
          schema.properties?.[prop]?.title ??
          startCase(prop),
        enabled,
        cells,
        cellOptions: cellOptions?.[prop],
      };
      return {
        dataIndex: props.propName,
        width: style.width,
        onHeaderCell: () => ({ style }),
        onCell: () => ({ style }),
        title: props.title,
        render: (_field, row) => {
          const rowPath = Paths.compose(path, `${row.index}`);
          if (definitions?.some((c) => c.field === prop && c.scope === '#'))
            return (
              <ItemProvider path={rowPath}>
                <DispatchCell
                  schema={schema}
                  path={rowPath}
                  uischema={{
                    type: 'Control',
                    scope: '#',
                    options: { ...cellOptions?.[prop], summaryOnly: true },
                  }}
                  enabled={enabled}
                  cells={cells}
                />
              </ItemProvider>
            );

          return (
            <ItemProvider path={rowPath}>
              <div
                style={{
                  ...style,
                  width: style.width ? '100%' : undefined,
                  overflow: 'hidden',
                }}
              >
                <RowDataCell {...props} rowPath={rowPath} />
              </div>
            </ItemProvider>
          );
        },
      };
    });
  } else {
    // primitives
    const props = {
      schema,
      enabled,
    };
    return [
      {
        render: (_field, row) => {
          const rowPath = Paths.compose(path, `${row.index}`);

          return <RowDataCell {...props} rowPath={rowPath} />;
        },
      },
    ];
  }
};

const getValidColumnProps = (
  scopedSchema: JsonSchema,
  cellOptions?: Record<string, unknown>,
) => {
  const properties = scopedSchema.properties;
  if (scopedSchema.type === 'object' && typeof properties === 'object') {
    return Object.keys(properties).filter(
      (prop) =>
        // Array columns are skipped by default because a plain cell cannot show
        // them, but a `cells` entry says how to summarise one, so keep it.
        properties[prop].type !== 'array' || Boolean(cellOptions?.[prop]),
    );
  }
  // primitives
  return [''];
};

interface RowDataCellProps {
  rowPath: string;
  propName?: string;
  schema: JsonSchema;
  enabled: boolean;
  renderers?: JsonFormsRendererRegistryEntry[];
  cells?: JsonFormsCellRendererRegistryEntry[];
  /** The array uischema's `cells` entry for this column. */
  cellOptions?: Record<string, unknown>;
}

const ctxToDataCellProps = (
  ctx: JsonFormsStateContext,
  ownProps: RowDataCellProps,
): DataCellProps => {
  const path =
    ownProps.rowPath +
    (ownProps.schema.type === 'object' ? '.' + ownProps.propName : '');
  const errors = formatErrorMessage(
    union(
      errorsAt(
        path,
        ownProps.schema,
        (p) => p === path,
      )(ctx.core?.errors ?? []).flatMap((error) => error.message ?? []),
    ),
  );
  return {
    propName: ownProps.propName,
    schema: ownProps.schema,
    rootSchema: ctx.core?.schema ?? ownProps.schema,
    errors,
    path,
    enabled: ownProps.enabled,
    cells: ownProps.cells || ctx.cells,
    renderers: ownProps.renderers || ctx.renderers,
    cellOptions: ownProps.cellOptions,
  };
};

const RowDataCell = (ownProps: RowDataCellProps) => {
  const ctx = useJsonForms();
  const dataCellProps = ctxToDataCellProps(ctx, ownProps);

  return <DataCell {...dataCellProps} />;
};

interface ActionCellProps {
  childPath: string;
  rowIndex: number;
  moveUpCreator?: (path: string, position: number) => () => void;
  moveDownCreator?: (path: string, position: number) => () => void;
  enabled: boolean;
  enableUp: boolean;
  enableDown: boolean;
  showSortButtons: boolean;
  path: string;
  translations: ArrayTranslations;
  disableRemove?: boolean;
}

const ActionCell = ({
  rowIndex,
  moveUpCreator,
  moveDownCreator,
  enabled,
  enableUp,
  enableDown,
  showSortButtons,
  path,
  translations,
}: ActionCellProps & WithDeleteDialogSupport) => {
  const moveUp = useMemo(
    () => moveUpCreator?.(path, rowIndex),
    [moveUpCreator, path, rowIndex],
  );
  const moveDown = useMemo(
    () => moveDownCreator?.(path, rowIndex),
    [moveDownCreator, path, rowIndex],
  );

  return (
    <div>
      {showSortButtons ? (
        <>
          <Tooltip title={translations.up}>
            <Button
              shape='circle'
              aria-label={translations.upAriaLabel}
              icon={<ArrowUpOutlined rev={undefined} />}
              onClick={moveUp}
              disabled={!enabled || !enableUp || !moveUp}
            />
          </Tooltip>
          <Tooltip title={translations.down}>
            <Button
              shape='circle'
              aria-label={translations.downAriaLabel}
              icon={<ArrowDownOutlined rev={undefined} />}
              onClick={moveDown}
              disabled={!enabled || !enableDown || !moveDown}
            />
          </Tooltip>
        </>
      ) : null}
    </div>
  );
};

interface GenerateColumns extends ArrayLayoutProps, WithDeleteDialogSupport {
  translate?: Translator;
  moveUpCreator?: (path: string, position: number) => () => void;
  moveDownCreator?: (path: string, position: number) => () => void;
  showSortButtons: boolean;
  path: string;
  translations: ArrayTranslations;
  disableRemove?: boolean;
}

const generateColumns = (props: GenerateColumns) => {
  const path = props.path;
  const width = props.showSortButtons ? 150 : 50;

  return generateDataColumns(props).concat(
    props.enabled && props.showSortButtons
      ? [
          {
            key: 'actions',
            dataIndex: '',
            title: '',
            width: width,
            render: (_field, row) => {
              const rowIndex = row.index;
              const childPath = Paths.compose(path, `${rowIndex}`);

              const enableUp = rowIndex !== 0;
              const enableDown = rowIndex !== props.data - 1;

              return (
                <ActionCell
                  {...props}
                  enableUp={enableUp}
                  enableDown={enableDown}
                  rowIndex={rowIndex}
                  childPath={childPath}
                />
              );
            },
          },
        ]
      : [],
  );
};

const CollectionTable = ({
  props,
  columns,
  dataSource,
  isObjectSchema,
  renderFrame,
}: {
  props: ArrayLayoutProps;
  columns: TableColumn[];
  dataSource: TableRow[];
  isObjectSchema: boolean;
  renderFrame: (
    table: React.ReactNode,
    actions: React.ReactNode,
  ) => React.ReactNode;
}) => {
  const { token } = theme.useToken();
  const page = useCollectionPagination(
    dataSource.map((row) => row.index),
    props.uischema.options?.pagination,
    props.config,
    'array',
    true,
  );
  const [columnWidths, setColumnWidths] = useColumnWidths();
  const detail = useRowDetail(props);
  const selection = useTableSelection(props);
  const actionColumn = columns.find((column) => column.key === 'actions');
  const displayColumns: TableColumn[] = detail.options
    ? [
        ...columns.filter((column) => column.key !== 'actions'),
        {
          key: 'actions',
          title: '',
          width: (actionColumn?.width ?? 0) + 40,
          render: (value, row, index) => (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                whiteSpace: 'nowrap',
              }}
            >
              <Tooltip title={detail.t('collection.editDetails')}>
                <Button
                  icon={<EditOutlined />}
                  aria-label={detail.t('collection.editDetails')}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (detail.options?.presentation === 'panel') {
                      detail.setPanelOpen(true);
                    }
                    detail.open(row.index);
                  }}
                />
              </Tooltip>
              <RowErrorCount
                path={props.path}
                index={row.index}
                renderIndicator={(message) => (
                  <ValidationIcon
                    errorMessages={message}
                    id={`${props.path}-${row.index}-row-errors`}
                  />
                )}
              />
              {actionColumn?.render(value, row, index)}
            </div>
          ),
        },
      ]
    : columns;
  return (
    <PendingChangesProvider changes={page.pending}>
      {renderFrame(
        <RowDetailFrame state={detail}>
          <div style={{ minWidth: 0, overflow: 'auto' }}>
            <Table<TableRow>
              style={
                columnWidths.__selection
                  ? {
                      width: Object.values(columnWidths).reduce(
                        (sum, value) => sum + value,
                        0,
                      ),
                      maxWidth: 'none',
                    }
                  : undefined
              }
              tableLayout={columnWidths.__selection ? 'fixed' : 'auto'}
              rowSelection={{
                columnWidth: columnWidths.__selection,
                selectedRowKeys: selection.selected,
                onChange: (keys) =>
                  selection.setSelected(
                    keys.filter(
                      (key): key is number => typeof key === 'number',
                    ),
                  ),
                getCheckboxProps: () => ({ disabled: !selection.selectable }),
              }}
              scroll={{
                x: columnWidths.__selection
                  ? Object.values(columnWidths).reduce(
                      (sum, value) => sum + value,
                      0,
                    )
                  : 'max-content',
              }}
              dataSource={page.indices.map((index) => dataSource[index])}
              showHeader={isObjectSchema}
              columns={displayColumns.map((column) => {
                if (!column.dataIndex)
                  return {
                    ...column,
                    width: columnWidths.__actions ?? column.width,
                  };
                const field = column.dataIndex;
                const definition = props.uischema.options?.columnDefs?.find(
                  (item: TableColumnDefinition) => item.field === field,
                );
                const width = columnWidths[field] ?? column.width;
                return {
                  ...column,
                  width,
                  onHeaderCell: () => ({
                    'data-column-key': field,
                    style: {
                      ...tableColumnStyle(definition),
                      width,
                      position: 'relative',
                      paddingInlineEnd: 16,
                    },
                  }),
                  onCell: () => ({
                    style: { ...tableColumnStyle(definition), width },
                  }),
                  title: (
                    <>
                      {column.title}
                      {props.schema.required?.includes(field) &&
                        !(
                          props.uischema.options?.cells?.[field]
                            ?.hideRequiredAsterisk ??
                          props.uischema.options?.hideRequiredAsterisk ??
                          props.config?.hideRequiredAsterisk
                        ) && (
                          <span
                            aria-hidden='true'
                            style={{ color: token.colorError }}
                          >
                            {' '}
                            *
                          </span>
                        )}
                      <ColumnResizeHandle
                        colors={{
                          border: token.colorSplit,
                          active: token.colorPrimary,
                          focus: token.colorPrimaryBorder,
                        }}
                        field={String(column.title ?? field)}
                        definition={definition}
                        width={width}
                        onResizeStart={(widths) => setColumnWidths(widths)}
                        onResize={(value) =>
                          setColumnWidths((current) => ({
                            ...current,
                            [field]: value,
                          }))
                        }
                      />
                    </>
                  ),
                };
              })}
              size='small'
              pagination={false}
              rowClassName={(row) =>
                detail.options?.presentation === 'panel' &&
                detail.panelOpen &&
                detail.selection?.index === row.index
                  ? 'ant-table-row-selected'
                  : ''
              }
              onRow={(row) => ({
                'aria-current':
                  detail.options?.presentation === 'panel' &&
                  detail.panelOpen &&
                  detail.selection?.index === row.index
                    ? true
                    : undefined,
                onClick: () => {
                  if (detail.options?.presentation === 'panel')
                    detail.open(row.index);
                },
              })}
            />
            <CollectionErrorNavigation
              options={props.uischema.options}
              renderAction={(label, onClick, icon) => (
                <Tooltip title={label}>
                  <Button
                    size='small'
                    icon={icon}
                    aria-label={label}
                    onClick={onClick}
                  />
                </Tooltip>
              )}
              path={props.path}
              reveal={(index) => {
                page.change(Math.floor(index / page.size) + 1);
                if (detail.options) {
                  detail.setPanelOpen(true);
                  detail.open(index);
                }
              }}
            />
            <CollectionPager page={page} />
          </div>
        </RowDetailFrame>,
        <React.Fragment key='table-actions'>
          <RowDetailToggle state={detail} />
          <Tooltip title={detail.t('collection.deleteSelected')}>
            <Button
              shape='circle'
              icon={<DeleteFilled />}
              danger
              aria-label={detail.t('collection.deleteSelected')}
              disabled={!selection.canDelete}
              onClick={selection.request}
            />
          </Tooltip>
        </React.Fragment>,
      )}
      <DeleteDialog
        open={selection.confirming}
        onConfirm={selection.confirm}
        onCancel={selection.cancel}
        title={detail.t('collection.deleteSelected')}
        message={detail.t('collection.deleteSelectedMessage')}
        acceptText={detail.t('collection.deleteSelected')}
        declineText={detail.t('composite.cancel')}
      />
    </PendingChangesProvider>
  );
};

export class TableControl extends React.Component<
  ArrayLayoutProps &
    WithDeleteDialogSupport & { translations: ArrayTranslations },
  any
> {
  static contextType = JsonFormsContext;
  declare context: React.ContextType<typeof JsonFormsContext>;
  addItem = (path: string, value: any) => this.props.addItem(path, value);
  render() {
    const {
      label,
      description,
      path,
      schema,
      rootSchema,
      uischema,
      errors,
      moveUp,
      moveDown,
      visible,
      enabled,
      translations,
      disableAdd,
      disableRemove,
      config,
      data,
    } = this.props;

    const appliedUiSchemaOptions = mergeRendererOptions(
      config,
      uischema.options,
    );
    const arraySchema = this.props.arraySchema;
    const restrict = appliedUiSchemaOptions.restrict !== false;
    const doDisableAdd =
      disableAdd ||
      appliedUiSchemaOptions.disableAdd ||
      (restrict &&
        typeof arraySchema?.maxItems === 'number' &&
        data >= arraySchema.maxItems);
    const doDisableRemove =
      disableRemove ||
      appliedUiSchemaOptions.disableRemove ||
      (restrict &&
        typeof arraySchema?.minItems === 'number' &&
        data <= arraySchema.minItems);

    const controlElement = uischema as ControlElement;
    const isObjectSchema = schema.type === 'object';

    if (!visible) {
      return null;
    }

    const columns = generateColumns({
      ...this.props,
      translate: this.context?.i18n?.translate,
      disableRemove: doDisableRemove,
      showSortButtons: appliedUiSchemaOptions.showSortButtons,
      moveUpCreator: moveUp,
      moveDownCreator: moveDown,
    });

    const dataSource = range(data).map((index) => ({ index, key: index }));

    return (
      <CollectionTable
        props={this.props}
        columns={columns}
        dataSource={dataSource}
        isObjectSchema={isObjectSchema}
        renderFrame={(children: React.ReactNode, actions: React.ReactNode) => (
          <TableToolbar
            config={this.props.config}
            errors={errors}
            label={label}
            description={description}
            addItem={this.addItem}
            path={path}
            uischema={controlElement}
            schema={schema}
            rootSchema={rootSchema}
            enabled={enabled}
            translations={translations}
            disableAdd={doDisableAdd}
            actions={actions}
          >
            {children}
          </TableToolbar>
        )}
      />
    );
  }
}
