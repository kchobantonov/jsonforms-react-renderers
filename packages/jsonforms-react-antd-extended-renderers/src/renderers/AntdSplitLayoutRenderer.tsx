import { useRetainedSplitPanes } from './retainedSplitPanes';
import { layoutChildKey } from '@chobantonov/jsonforms-react-renderer-common/layout/layoutIdentity';
import { useEffectiveElements } from '@chobantonov/jsonforms-react-renderer-common/layout/layoutContext';
import {
  initialSplitSizes,
  splitCssSize,
} from '@chobantonov/jsonforms-react-extended-renderers';
import {
  and,
  Layout,
  LayoutProps,
  or,
  RankedTester,
  rankWith,
  UISchemaElement,
  uiTypeIs,
} from '@jsonforms/core';
import { withJsonFormsLayoutProps } from '@jsonforms/react';
import { Splitter } from 'antd';
import React from 'react';

export const hasAntdSplitLayoutVariant = (uischema: UISchemaElement) =>
  String(uischema.options?.variant ?? '').toLowerCase() === 'splitter';

export const antdSplitLayoutTester: RankedTester = rankWith(
  5,
  and(
    or(uiTypeIs('HorizontalLayout'), uiTypeIs('VerticalLayout')),
    hasAntdSplitLayoutVariant,
  ),
);

export const AntdSplitLayout = (props: LayoutProps) => {
  const layout = props.uischema as Layout;
  const vertical = layout.type === 'VerticalLayout';
  const options = { ...props.config, ...layout.options };
  /*
    "Only effective visible UI-schema children participate. Hidden children
    leave layout." A hidden pane used to keep its share and its separator.
  */
  const elements = useEffectiveElements(
    layout.elements,
    props.path,
    props.config,
  );
  const panes = useRetainedSplitPanes(elements, props);
  /* "Initial sizes use normal sizing", not equal shares. */
  const shares = initialSplitSizes(elements);
  const signature = elements
    .map((_, index) => layoutChildKey(elements, index))
    .join(',');
  const [resized, setResized] = React.useState<{
    signature: string;
    sizes: number[];
  }>();
  /* "`resizable` defaults true." */
  const resizable = (options as any).resizable !== false;
  if (!props.visible) return null;
  return (
    <>
      <Splitter
        onResize={(sizes) => setResized({ signature, sizes })}
        orientation={vertical ? 'vertical' : 'horizontal'}
        {...((options as any)?.wrap === true
          ? {
              'data-layout-diagnostic':
                '`wrap` is not supported together with the splitter variant; ignored.',
            }
          : {})}
        style={{
          height: vertical
            ? (splitCssSize(options.height) ?? '20rem')
            : undefined,
          minHeight: vertical ? splitCssSize(options.minHeight) : undefined,
        }}
      >
        {elements.map((_, index) => (
          <Splitter.Panel
            size={
              resized?.signature === signature
                ? resized.sizes[index]
                : `${shares[index]}%`
            }
            key={layoutChildKey(elements, index)}
            min='10%'
            resizable={resizable}
          >
            {panes.slots[index]}
          </Splitter.Panel>
        ))}
      </Splitter>
      {panes.content}
    </>
  );
};

export const AntdSplitLayoutRenderer =
  withJsonFormsLayoutProps(AntdSplitLayout);
