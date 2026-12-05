import React from 'react';
import { Tooltip, Typography, theme } from 'antd';
import ExclamationCircleOutlined from '@ant-design/icons/ExclamationCircleOutlined';
import { useCellMode } from '../util/cellMode';

export function TemporalDraftFeedback({
  message,
  id,
}: {
  message: string;
  id: string;
}) {
  const cell = useCellMode();
  const { token } = theme.useToken();
  if (!message) return null;
  return cell ? (
    <Tooltip title={message}>
      <ExclamationCircleOutlined
        id={id}
        role='img'
        tabIndex={0}
        aria-label={message}
        style={{ color: token.colorError }}
      />
    </Tooltip>
  ) : (
    <Typography.Text id={id} type='danger' role='alert'>
      {message}
    </Typography.Text>
  );
}
