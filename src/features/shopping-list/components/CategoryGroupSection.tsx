import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  CATEGORIES,
  type CategoryId,
  type ShoppingItem,
} from '@/shared/types/domain';
import { ShoppingItemRow } from './ShoppingItemRow';

interface CategoryGroupSectionProps {
  categoryId: CategoryId;
  items: ShoppingItem[];
  isCollapsed: boolean;
  onToggleCollapse: (categoryId: CategoryId) => void;
  onToggleCheck: (item: ShoppingItem) => void;
  onEdit: (itemId: string) => void;
  onEditPrice: (itemId: string) => void;
  onDelete: (item: ShoppingItem) => void;
}

export function CategoryGroupSection({
  categoryId,
  items,
  isCollapsed,
  onToggleCollapse,
  onToggleCheck,
  onEdit,
  onEditPrice,
  onDelete,
}: CategoryGroupSectionProps) {
  const meta = CATEGORIES[categoryId];

  return (
    <section className="bg-[#3c3c3c] border border-[#4a4a4a] rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => onToggleCollapse(categoryId)}
        className="w-full min-h-12 px-4 flex items-center justify-between gap-2 bg-[#343434] hover:bg-[#3f3f3f] transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#f5f5f5]">
          <span className="text-base leading-none">{meta.emoji}</span>
          <span>{meta.label}</span>
          <span className="text-[#b0b0b0] font-semibold">({items.length})</span>
        </span>
        {isCollapsed ? (
          <ChevronDown className="h-4 w-4 text-[#b0b0b0]" />
        ) : (
          <ChevronUp className="h-4 w-4 text-[#b0b0b0]" />
        )}
      </button>

      {!isCollapsed ? (
        <div className="divide-y divide-[#4a4a4a]">
          {items.map((item) => (
            <ShoppingItemRow
              key={item.id}
              item={item}
              onToggleCheck={onToggleCheck}
              onEdit={onEdit}
              onEditPrice={onEditPrice}
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
