import { useEffect, useState, type FormEvent } from 'react';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import type { ShoppingItem } from '@/shared/types/domain';
import { formatCurrency, parseCurrencyInput } from '@/shared/utils/formatCurrency';

interface PriceInputSheetProps {
  item: ShoppingItem | null;
  onClose: () => void;
  onSavePrice: (item: ShoppingItem, unitPrice: number) => Promise<void>;
}

export function PriceInputSheet({
  item,
  onClose,
  onSavePrice,
}: PriceInputSheetProps) {
  const [mode, setMode] = useState<'unit' | 'total'>('unit');
  const [rawPrice, setRawPrice] = useState('');

  useEffect(() => {
    if (!item) return;
    setMode('unit');
    setRawPrice(
      item.unitPrice > 0 ? item.unitPrice.toFixed(2).replace('.', ',') : '',
    );
  }, [item]);

  if (!item) return null;

  const numericValue = parseCurrencyInput(rawPrice);
  const computedUnitPrice =
    mode === 'unit'
      ? numericValue
      : item.quantity > 0
        ? numericValue / item.quantity
        : numericValue;
  const computedTotal = computedUnitPrice * item.quantity;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSavePrice(item, Number(computedUnitPrice.toFixed(2)));
    onClose();
  };

  return (
    <BottomSheet
      open={Boolean(item)}
      onClose={onClose}
      title={`Preço — ${item.name}`}
      subtitle={`Quantidade na lista: ${item.quantity} ${item.unit}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#212121] border border-[#4a4a4a]">
          <button
            type="button"
            onClick={() => setMode('unit')}
            className={`min-h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mode === 'unit'
                ? 'bg-[#10b981] text-[#111815]'
                : 'text-[#b0b0b0] hover:text-[#f5f5f5]'
            }`}
          >
            Preço Unitário (/{item.unit})
          </button>
          <button
            type="button"
            onClick={() => setMode('total')}
            className={`min-h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mode === 'total'
                ? 'bg-[#10b981] text-[#111815]'
                : 'text-[#b0b0b0] hover:text-[#f5f5f5]'
            }`}
          >
            Preço Total do Item
          </button>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#b0b0b0] mb-1.5">
            {mode === 'unit' ? 'Valor por unidade (R$)' : 'Valor total (R$)'}
          </label>
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            placeholder="0,00"
            value={rawPrice}
            onChange={(e) => setRawPrice(e.target.value)}
            className="w-full h-14 px-4 rounded-2xl bg-[#212121] border border-[#4a4a4a] text-2xl font-extrabold text-[#f5f5f5] placeholder:text-[#6b6b6b] focus:border-[#10b981] outline-none"
          />
        </div>

        <div className="rounded-xl bg-[#3c3c3c] border border-[#4a4a4a] px-4 py-3 flex items-center justify-between text-xs">
          <span className="text-[#b0b0b0]">Subtotal no carrinho</span>
          <span className="text-base font-extrabold text-[#10b981]">
            {formatCurrency(computedTotal)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={async () => {
              await onSavePrice(item, 0);
              onClose();
            }}
          >
            Limpar preço
          </Button>
          <Button type="submit">Salvar R$</Button>
        </div>
      </form>
    </BottomSheet>
  );
}
