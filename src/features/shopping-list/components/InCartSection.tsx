import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ShoppingCart,
} from 'lucide-react';
import { Button } from '@/shared/components/Button';
import type { ShoppingItem } from '@/shared/types/domain';
import { ShoppingItemRow } from './ShoppingItemRow';

interface InCartSectionProps {
  items: ShoppingItem[];
  isExpanded: boolean;
  onToggleExpand: () => void;
  onOpenFinishModal: () => void;
  onToggleCheck: (item: ShoppingItem) => void;
  onEdit: (itemId: string) => void;
  onEditPrice: (itemId: string) => void;
}

export function InCartSection({
  items,
  isExpanded,
  onToggleExpand,
  onOpenFinishModal,
  onToggleCheck,
  onEdit,
  onEditPrice,
}: InCartSectionProps) {
  if (items.length === 0) return null;

  return (
    <section className="bg-[#2b2b2b] border border-[#10b981]/30 rounded-2xl overflow-hidden transition-all">
      <div className="flex items-center justify-between gap-2 px-4 min-h-12 bg-[#10b981]/10">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex-1 min-h-12 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#34d399] cursor-pointer text-left"
        >
          <ShoppingCart className="h-4 w-4" />
          <span>No Carrinho ({items.length})</span>
          {isExpanded ? (
            <ChevronUp className="h-4 w-4 ml-1" />
          ) : (
            <ChevronDown className="h-4 w-4 ml-1" />
          )}
        </button>

        <Button size="sm" onClick={onOpenFinishModal} className="shrink-0">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Finalizar
        </Button>
      </div>

      {isExpanded ? (
        <div className="divide-y divide-[#3c3c3c]">
          {items.map((item) => (
            <ShoppingItemRow
              key={item.id}
              item={item}
              onToggleCheck={onToggleCheck}
              onEdit={onEdit}
              onEditPrice={onEditPrice}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
