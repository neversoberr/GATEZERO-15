'use client';

import { useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';

// ============================================================
// ConfirmModal — destructive/important confirmations with an
// explicit [ CONFIRM ] action. Used across all dashboards.
// ============================================================

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'CONFIRM',
  danger = false,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
}) {
  const [localBusy, setLocalBusy] = useState(false);
  const loading = busy ?? localBusy;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button size="sm" variant={danger ? 'danger' : 'primary'} disabled={loading} onClick={async () => {
            setLocalBusy(true);
            try {
              await onConfirm();
            } finally {
              setLocalBusy(false);
            }
          }}>
            {loading ? 'WORKING…' : confirmLabel}
          </Button>
          <Button size="sm" onClick={onClose} disabled={loading}>
            CANCEL
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-fgdim">
        <span className={danger ? 'text-red' : 'text-amber'}>[?] </span>
        {message}
      </p>
    </Modal>
  );
}
