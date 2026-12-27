import { Check, Pencil, Trash2 } from 'lucide-react';
import type { ShoppingItem } from '@/shared/types/domain';
import { cn } from '@/shared/utils/cn';
import { formatCurrency } from '@/shared/utils/formatCurrency';

interface ShoppingItemRowProps {
  item: ShoppingItem;
  onToggleCheck: (item: ShoppingItem) => void;
  onEdit: (itemId: string) => void;
  onEditPrice: (itemId: string) => void;
  onDelete?: (item: ShoppingItem) => void;
}

function getInitial(name?: string | null): string {
  return name?.trim().charAt(0).toUpperCase() || '?';
}

export function ShoppingItemRow({
  item,
  onToggleCheck,
  onEdit,
  onEditPrice,
  onDelete,
}: ShoppingItemRowProps) {
  const subtotal = item.quantity * item.unitPrice;
  const formattedQty = String(item.quantity).replace('.', ',');

  if (item.checked) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 min-h-[58px] opacity-85 transition-all duration-200">
        <button
          type="button"
          onClick={() => onToggleCheck(item)}
          aria-label={`Desmarcar ${item.name}`}
          className="h-12 w-12 -ml-1 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <span className="h-6 w-6 rounded-lg bg-[#10b981] text-[#111815] flex items-center justify-center">
            <Check className="h-4 w-4 stroke-[3]" />
          </span>
        </button>

        <div
          className="flex-1 min-w-0 cursor-pointer py-1"
          onClick={() => onEdit(item.id)}
        >
          <p className="text-sm font-semibold text-[#b0b0b0] line-through truncate">
            {item.name}
          </p>
          <div className="flex items-center gap-2 mt-0.5 text-xs text-[#b0b0b0]">
            <span>
              {formattedQty} {item.unit}
            </span>
            {subtotal > 0 ? (
              <span className="text-[#34d399] font-semibold">
                • {formatCurrency(subtotal)}
              </span>
            ) : null}
            {item.checkedBy ? (
              <span
                title={`Pego por ${item.checkedBy}`}
                className="inline-flex h-5 w-5 rounded-full bg-[#10b981]/20 border border-[#10b981]/40 text-[10px] font-bold text-[#34d399] items-center justify-center"
              >
                {getInitial(item.checkedBy)}
              </span>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onEdit(item.id)}
          aria-label={`Editar ${item.name}`}
          className="h-12 w-10 rounded-xl text-[#b0b0b0] hover:text-[#f5f5f5] inline-flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Pencil className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onEditPrice(item.id)}
          aria-label={`Editar preço de ${item.name}`}
          className={cn(
            'h-12 min-w-12 px-2.5 rounded-xl text-xs font-extrabold border transition-colors shrink-0 cursor-pointer',
            item.unitPrice > 0
              ? 'bg-[#10b981]/15 border-[#10b981]/40 text-[#34d399]'
              : 'bg-[#3c3c3c] border-[#4a4a4a] text-[#b0b0b0]',
          )}
        >
          R$
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 min-h-[60px] transition-all duration-200">
      <button
        type="button"
        onClick={() => onToggleCheck(item)}
        aria-label={`Marcar ${item.name} no carrinho`}
        className="h-12 w-12 -ml-1 flex items-center justify-center shrink-0 cursor-pointer"
      >
        <span className="h-6 w-6 rounded-lg border-2 border-[#b0b0b0] hover:border-[#10b981] transition-colors" />
      </button>

      <div
        className="flex-1 min-w-0 cursor-pointer py-1"
        onClick={() => onEdit(item.id)}
      >
        <p className="text-sm font-bold text-[#f5f5f5] truncate">{item.name}</p>
        <div className="flex items-center gap-2 mt-0.5 text-xs text-[#b0b0b0]">
          <span className="font-semibold text-[#10b981]">
            {formattedQty} {item.unit}
          </span>
          {subtotal > 0 ? (
            <span className="text-[#f5f5f5] font-semibold">
              • {formatCurrency(subtotal)}
            </span>
          ) : null}
          <span
            title={`Adicionado por ${item.addedBy}`}
            className="inline-flex h-5 w-5 rounded-full bg-[#212121] border border-[#4a4a4a] text-[10px] font-bold text-[#b0b0b0] items-center justify-center"
          >
            {getInitial(item.addedBy)}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onEdit(item.id)}
        aria-label={`Editar ${item.name}`}
        className="h-12 w-10 rounded-xl text-[#b0b0b0] hover:text-[#f5f5f5] inline-flex items-center justify-center shrink-0 cursor-pointer"
      >
        <Pencil className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={() => onEditPrice(item.id)}
        aria-label={`Informar preço de ${item.name}`}
        className={cn(
          'h-12 min-w-12 px-2.5 rounded-xl text-xs font-extrabold border transition-colors shrink-0 cursor-pointer',
          item.unitPrice > 0
            ? 'bg-[#10b981]/15 border-[#10b981]/40 text-[#34d399]'
            : 'bg-[#2c2c2c] border-[#4a4a4a] text-[#b0b0b0] hover:text-[#f5f5f5]',
        )}
      >
        R$
      </button>

      {onDelete ? (
        <button
          type="button"
          onClick={() => onDelete(item)}
          aria-label={`Remover ${item.name}`}
          className="h-12 w-10 rounded-xl text-[#b0b0b0] hover:text-[#ef4444] inline-flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
