import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function Modal({ open, onClose, title, subtitle, children, maxWidthClass = 'max-w-lg' }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`qm-card w-full ${maxWidthClass} max-h-[90vh] flex flex-col overflow-hidden rounded-b-none sm:rounded-3xl`}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--qm-border-subtle)]">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold leading-tight text-[var(--qm-heading)]">{title}</h2>
            {subtitle && <p className="text-xs text-[var(--qm-secondary)] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[var(--qm-text)] hover:bg-[var(--qm-surface-alt)] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto text-[var(--qm-text)]">{children}</div>
      </div>
    </div>
  );
}
