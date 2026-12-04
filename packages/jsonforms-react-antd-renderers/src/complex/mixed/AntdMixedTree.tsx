import DeleteOutlined from '@ant-design/icons/DeleteOutlined';
import EditOutlined from '@ant-design/icons/EditOutlined';
import EyeInvisibleOutlined from '@ant-design/icons/EyeInvisibleOutlined';
import EyeOutlined from '@ant-design/icons/EyeOutlined';
import { Button, Flex, Input, Tooltip, Tree, Typography } from 'antd';
import type { DataNode } from 'antd/es/tree';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import React, { useMemo, useState } from 'react';
import { AntdAdditionalPropertyRenameDialog } from '../additionalProperties/AntdAdditionalPropertyRenameDialog';
import { AntdJsonTypeIcon } from './AntdJsonTypeIcon';
import {
  mixedPathKey,
  MixedTreeNode,
  MixedTreePath,
  mixedTreeLabel,
} from '@chobantonov/jsonforms-react-renderer-common/mixed/mixedTree';

export interface AntdMixedTreeProps {
  domainTree?: boolean;
  renderIndicator?: (node: MixedTreeNode) => React.ReactNode;
  canDelete: (node: MixedTreeNode) => boolean;
  canRename: (node: MixedTreeNode) => boolean;
  onDelete: (node: MixedTreeNode) => void;
  onRename: (node: MixedTreeNode, nextName: string) => void;
  onSelect: (node: MixedTreeNode) => void;
  root: MixedTreeNode;
  selectedPath: MixedTreePath;
  validateRename: (node: MixedTreeNode, nextName: string) => string | undefined;
}

const containsSearch = (node: MixedTreeNode, search: string): boolean =>
  mixedTreeLabel(node).toLowerCase().includes(search) ||
  node.children.some((child) => containsSearch(child, search));

export const AntdMixedTree = ({
  domainTree,
  renderIndicator,
  canDelete,
  canRename,
  onDelete,
  onRename,
  onSelect,
  root,
  selectedPath,
  validateRename,
}: AntdMixedTreeProps) => {
  const t = useI18n();
  const [search, setSearch] = useState('');
  const [showPrimitives, setShowPrimitives] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([
    mixedPathKey([]),
  ]);
  const [renamingNode, setRenamingNode] = useState<MixedTreeNode | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const normalizedSearch = search.trim().toLowerCase();
  const nodeMap = new Map<string, MixedTreeNode>();
  const renameError = renamingNode
    ? validateRename(renamingNode, renameValue)
    : undefined;
  const searchExpandedKeys = useMemo(() => {
    if (!normalizedSearch) return [];
    const keys: React.Key[] = [];
    const collectMatchingBranches = (node: MixedTreeNode) => {
      if (!containsSearch(node, normalizedSearch)) return;
      if (node.type === 'object' || node.type === 'array') {
        keys.push(mixedPathKey(node.path));
      }
      node.children.forEach(collectMatchingBranches);
    };
    collectMatchingBranches(root);
    return keys;
  }, [normalizedSearch, root]);

  const selectedKey = JSON.stringify(selectedPath);
  const [previousSelectedKey, setPreviousSelectedKey] = useState<string>();
  if (previousSelectedKey !== selectedKey) {
    setPreviousSelectedKey(selectedKey);
    const ancestorKeys = selectedPath.map((_, index) =>
      mixedPathKey(selectedPath.slice(0, index)),
    );
    setExpandedKeys((current) => [
      ...new Set([...current, mixedPathKey([]), ...ancestorKeys]),
    ]);
  }

  const closeRename = () => {
    setRenamingNode(null);
    setRenameValue('');
  };

  const toDataNode = (node: MixedTreeNode): DataNode | null => {
    const structured = node.type === 'object' || node.type === 'array';
    if (
      node.path.length > 0 &&
      !structured &&
      !showPrimitives &&
      mixedPathKey(selectedPath) !== mixedPathKey(node.path) &&
      !normalizedSearch
    ) {
      return null;
    }
    if (normalizedSearch && !containsSearch(node, normalizedSearch))
      return null;
    const key = mixedPathKey(node.path);
    nodeMap.set(key, node);
    const rootNode = node.path.length === 0;
    const deletable = !rootNode && canDelete(node);
    const renameable = (!rootNode || domainTree) && canRename(node);
    return {
      icon: <AntdJsonTypeIcon type={node.type} />,
      key,
      title: (
        <Flex
          align='center'
          className='jsonforms-mixed-tree-row'
          gap={4}
          data-recursive-node={domainTree ? mixedPathKey(node.path) : undefined}
        >
          {rootNode && !domainTree ? null : (
            <Typography.Text
              className='jsonforms-mixed-tree-label'
              ellipsis={{ tooltip: mixedTreeLabel(node) }}
            >
              {mixedTreeLabel(node)}
            </Typography.Text>
          )}
          {renderIndicator?.(node)}
          <Flex
            className={`jsonforms-mixed-tree-actions${
              rootNode && !domainTree ? ' root-actions' : ''
            }`}
            gap={2}
          >
            {rootNode && !domainTree ? (
              <Tooltip
                title={t(
                  showPrimitives
                    ? 'mixed.hidePrimitives'
                    : 'mixed.showPrimitives',
                )}
              >
                <Button
                  aria-label={t(
                    showPrimitives
                      ? 'mixed.hidePrimitives'
                      : 'mixed.showPrimitives',
                  )}
                  icon={
                    showPrimitives ? <EyeOutlined /> : <EyeInvisibleOutlined />
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    setShowPrimitives((current) => !current);
                  }}
                  size='small'
                  type='text'
                />
              </Tooltip>
            ) : null}
            {renameable ? (
              <Tooltip title={t('mixed.rename')}>
                <Button
                  aria-label={t('mixed.renameNamed', {
                    name: mixedTreeLabel(node),
                  })}
                  icon={<EditOutlined />}
                  onClick={(event) => {
                    event.stopPropagation();
                    setRenamingNode(node);
                    setRenameValue(
                      domainTree
                        ? node.label
                        : String(node.path[node.path.length - 1]),
                    );
                  }}
                  size='small'
                  type='text'
                />
              </Tooltip>
            ) : null}
            {deletable ? (
              <Tooltip title={t('mixed.delete')}>
                <Button
                  aria-label={t('mixed.deleteNamed', {
                    name: mixedTreeLabel(node),
                  })}
                  danger
                  icon={<DeleteOutlined />}
                  onClick={(event) => {
                    event.stopPropagation();
                    /*
                      Every node goes through the host's `onDelete`, including a
                      structured one with children. This used to raise its own
                      modal for that case, which is now a second prompt on top
                      of the shared section 14 one - and an unconfigurable one,
                      so `confirmation: { delete: "never" }` could not silence
                      it.
                    */
                    onDelete(node);
                  }}
                  size='small'
                  type='text'
                />
              </Tooltip>
            ) : null}
          </Flex>
        </Flex>
      ),
      children: node.children
        .map(toDataNode)
        .filter((child): child is DataNode => Boolean(child)),
    };
  };

  const treeData = [toDataNode(root)].filter((node): node is DataNode =>
    Boolean(node),
  );

  return (
    <Flex className='jsonforms-mixed-tree' vertical gap='small'>
      <style>{`
        .jsonforms-mixed-tree .ant-tree-treenode { align-items: center; display: flex; width: 100%; }
        .jsonforms-mixed-tree .ant-tree-indent-unit { width: 20px; }
        .jsonforms-mixed-tree .ant-tree-node-content-wrapper { display: flex; flex: 1 1 auto; min-width: 0; }
        .jsonforms-mixed-tree .ant-tree-iconEle { flex: 0 0 24px; margin-inline-end: 0; text-align: center; }
        .jsonforms-mixed-tree .ant-tree-title { display: block; flex: 1 1 auto; min-width: 0; }
        .jsonforms-mixed-tree .ant-tree-list-holder-inner { min-width: max-content; }
        .jsonforms-mixed-tree-row { min-width: 0; width: 100%; }
        .jsonforms-mixed-tree-label { min-width: 0; flex: 1 1 auto; }
        .jsonforms-mixed-tree-actions { margin-inline-start: auto; flex: 0 0 auto; opacity: 0; visibility: hidden; }
        .jsonforms-mixed-tree-actions.root-actions,
        .ant-tree-node-content-wrapper:hover .jsonforms-mixed-tree-actions,
        .ant-tree-node-content-wrapper:focus-within .jsonforms-mixed-tree-actions { opacity: 1; visibility: visible; }
        .jsonforms-mixed-tree-actions .ant-btn { height: 24px; padding: 0; width: 24px; }
        .jsonforms-mixed-tree-type-icon { align-items: center; display: inline-flex; justify-content: center; width: 20px; }
      `}</style>
      <Input.Search
        allowClear
        aria-label={t('mixed.searchLabel')}
        onChange={(event) => setSearch(event.currentTarget.value)}
        placeholder={t('mixed.searchPlaceholder')}
        value={search}
      />
      <Tree
        aria-label={t('mixed.treeLabel')}
        autoExpandParent={Boolean(normalizedSearch)}
        blockNode
        expandedKeys={normalizedSearch ? searchExpandedKeys : expandedKeys}
        onExpand={(keys) => setExpandedKeys(keys)}
        onSelect={(keys) => {
          const node = keys[0] ? nodeMap.get(String(keys[0])) : undefined;
          if (node) onSelect(node);
        }}
        selectedKeys={[mixedPathKey(selectedPath)]}
        showIcon
        treeData={treeData}
      />
      <AntdAdditionalPropertyRenameDialog
        disabled={
          !renamingNode ||
          Boolean(renameError) ||
          !renameValue ||
          renameValue ===
            (domainTree
              ? renamingNode.label
              : String(renamingNode.path[renamingNode.path.length - 1]))
        }
        error={renameError}
        oldName={
          renamingNode
            ? domainTree
              ? renamingNode.label
              : String(renamingNode.path[renamingNode.path.length - 1])
            : null
        }
        onCancel={closeRename}
        onChange={setRenameValue}
        onRename={() => {
          if (!renamingNode || renameError) return;
          onRename(renamingNode, renameValue);
          closeRename();
        }}
        value={renameValue}
      />
    </Flex>
  );
};
