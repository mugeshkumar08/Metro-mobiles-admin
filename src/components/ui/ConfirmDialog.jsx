import { Modal } from './Modal'

export function ConfirmDialog({
  open,
  title,
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger,
  onConfirm,
  onClose,
  busy,
}) {
  return (
    <Modal
      open={open}
      title={title}
      description={description}
      onClose={busy ? undefined : onClose}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="app-btn-secondary w-full sm:w-auto" onClick={onClose} disabled={busy}>
            {cancelText}
          </button>
          <button
            type="button"
            className={`${danger ? 'app-btn-danger' : 'app-btn-primary'} w-full sm:w-auto`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Please wait…' : confirmText}
          </button>
        </div>
      }
    >
      <div className="text-sm text-muted">
        This action cannot be undone from the UI. Please confirm you want to continue.
      </div>
    </Modal>
  )
}
