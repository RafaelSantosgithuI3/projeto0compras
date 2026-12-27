import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../utils/cn';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div
        className={cn(
          'w-full max-w-md rounded-2xl bg-[#2b2b2b] text-[#f5f5f5] shadow-2xl border border-[#4a4a4a] overflow-hidden',
          className,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-[#4a4a4a]">
          <div>
            <h2 id="modal-title" className="text-lg font-bold text-[#f5f5f5]">
              {title}
            </h2>
            {description ? (
              <p className="mt-0.5 text-sm text-[#b0b0b0]">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="h-12 w-12 -mr-2 -mt-2 inline-flex items-center justify-center rounded-xl text-[#b0b0b0] hover:text-[#f5f5f5] hover:bg-[#3c3c3c] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 py-4 max-h-[70dvh] overflow-y-auto">{children}</div>

        {footer ? (
          <div className="px-5 py-3.5 bg-[#262626] border-t border-[#4a4a4a] flex items-center justify-end gap-2">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
