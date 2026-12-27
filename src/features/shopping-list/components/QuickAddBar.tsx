import { type ChangeEvent, type FormEvent, type RefObject } from 'react';
import { Camera, Loader2, Plus } from 'lucide-react';
import { Button } from '@/shared/components/Button';
import {
  CATEGORIES,
  CATEGORY_LIST,
  UNIT_LIST,
  type CategoryId,
  type UnitType,
} from '@/shared/types/domain';
import { cn } from '@/shared/utils/cn';

interface QuickAddBarProps {
  cameraInputRef: RefObject<HTMLInputElement | null>;
  isScanningLabel: boolean;
  itemName: string;
  qtyText: string;
  category: CategoryId;
  isCategoryManual: boolean;
  unit: UnitType;
  showCategoryPicker: boolean;
  onItemNameChange: (value: string) => void;
  onQtyTextChange: (value: string) => void;
  onSelectAutoCategory: () => void;
  onSelectManualCategory: (catId: CategoryId) => void;
  onUnitChange: (unit: UnitType) => void;
  onToggleCategoryPicker: () => void;
  onCameraClick: () => void;
  onCameraFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (e: FormEvent) => void;
}

export function QuickAddBar({
  cameraInputRef,
  isScanningLabel,
  itemName,
  qtyText,
  category,
  isCategoryManual,
  unit,
  showCategoryPicker,
  onItemNameChange,
  onQtyTextChange,
  onSelectAutoCategory,
  onSelectManualCategory,
  onUnitChange,
  onToggleCategoryPicker,
  onCameraClick,
  onCameraFileChange,
  onSubmit,
}: QuickAddBarProps) {
  return (
    <div
      className="fixed inset-x-0 z-30 bg-[#2a2a2a]/95 backdrop-blur-md border-t border-[#4a4a4a] px-3 py-2.5"
      style={{ bottom: 'calc(var(--safe-bottom) + 4rem)' }}
    >
      <div className="max-w-lg mx-auto space-y-2">
        {showCategoryPicker ? (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={onSelectAutoCategory}
              className={cn(
                'px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer',
                !isCategoryManual
                  ? 'bg-[#10b981] text-[#111815] border-[#10b981]'
                  : 'bg-[#3c3c3c] text-[#f5f5f5] border-[#4a4a4a]',
              )}
            >
              Auto
            </button>
            {CATEGORY_LIST.map((catId) => {
              const meta = CATEGORIES[catId];
              const active = isCategoryManual && category === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => onSelectManualCategory(catId)}
                  className={cn(
                    'inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer',
                    active
                      ? 'bg-[#10b981] text-[#111815] border-[#10b981]'
                      : 'bg-[#3c3c3c] text-[#f5f5f5] border-[#4a4a4a]',
                  )}
                >
                  <span>{meta.emoji}</span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <form onSubmit={onSubmit} className="flex items-center gap-1.5">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={onCameraFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={onCameraClick}
            disabled={isScanningLabel}
            title="Escanear etiqueta de gôndola ou balança"
            aria-label="Escanear etiqueta com câmera"
            className="h-12 w-12 rounded-xl bg-[#3c3c3c] border border-[#4a4a4a] hover:border-[#10b981] text-[#10b981] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
          >
            {isScanningLabel ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Camera className="h-5 w-5" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCategoryPicker}
            title={`Categoria: ${CATEGORIES[category].label}${isCategoryManual ? '' : ' (auto)'}`}
            aria-label={`Categoria: ${CATEGORIES[category].label}`}
            className={cn(
              'h-12 w-11 rounded-xl border text-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors',
              itemName.trim() || isCategoryManual
                ? 'bg-[#3c3c3c] border-[#10b981]/50'
                : 'bg-[#3c3c3c] border-[#4a4a4a]',
            )}
          >
            {itemName.trim() || isCategoryManual
              ? CATEGORIES[category].emoji
              : '🏷️'}
          </button>

          <input
            type="text"
            placeholder="Adicionar item..."
            value={itemName}
            onChange={(e) => onItemNameChange(e.target.value)}
            className="flex-1 min-w-0 h-12 px-2.5 rounded-xl bg-[#212121] border border-[#4a4a4a] text-sm font-medium text-[#f5f5f5] placeholder:text-[#b0b0b0] focus:border-[#10b981] outline-none"
          />

          <input
            type="text"
            inputMode="decimal"
            placeholder={unit === 'kg' ? '0,5' : '1'}
            value={qtyText}
            onChange={(e) =>
              onQtyTextChange(e.target.value.replace(/[^0-9.,]/g, ''))
            }
            aria-label="Quantidade"
            className="w-11 h-12 px-1 rounded-xl bg-[#212121] border border-[#4a4a4a] text-xs font-bold text-center text-[#f5f5f5] placeholder:text-[#7c7c7c] focus:border-[#10b981] outline-none shrink-0"
          />

          <select
            value={unit}
            onChange={(e) => onUnitChange(e.target.value as UnitType)}
            aria-label="Unidade"
            className="w-[50px] h-12 px-0.5 rounded-xl bg-[#212121] border border-[#4a4a4a] text-xs font-bold text-center text-[#10b981] focus:border-[#10b981] outline-none shrink-0 cursor-pointer"
          >
            {UNIT_LIST.map((u) => (
              <option key={u} value={u} className="bg-[#212121] text-[#f5f5f5]">
                {u}
              </option>
            ))}
          </select>

          <Button
            type="submit"
            size="icon"
            className="shrink-0"
            aria-label="Adicionar item à lista"
          >
            <Plus className="h-5 w-5 stroke-[2.5]" />
          </Button>
        </form>
      </div>
    </div>
  );
}
