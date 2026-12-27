import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../utils/cn';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  className,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
      onClick={onClose}
    >
      <div
        className={cn(
          'w-full max-w-lg rounded-t-3xl bg-[#2b2b2b] text-[#f5f5f5] shadow-2xl border-t border-[#4a4a4a] animate-sheet-up max-h-[90dvh] flex flex-col',
          className,
        )}
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 0.75rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="h-1.5 w-12 rounded-full bg-[#4a4a4a]" />
        </div>

        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-1 border-b border-[#4a4a4a]">
          <div>
            <h2 id="sheet-title" className="text-lg font-bold text-[#f5f5f5]">
              {title}
            </h2>
            {subtitle ? (
              <p className="text-xs text-[#b0b0b0] mt-0.5">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="h-12 w-12 -mr-2 -mt-1 inline-flex items-center justify-center rounded-xl text-[#b0b0b0] hover:text-[#f5f5f5] hover:bg-[#3c3c3c] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}
