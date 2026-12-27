import { useEffect, useState, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  Scale,
  Sparkles,
  Tag,
  ArrowRight,
  Plus,
} from 'lucide-react';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { StatusBadge } from '@/shared/components/StatusBadge';
import {
  CATEGORIES,
  CATEGORY_LIST,
  UNIT_LIST,
  type CategoryId,
  type ShoppingItem,
  type UnitType,
} from '@/shared/types/domain';
import { cn } from '@/shared/utils/cn';
import { formatCurrency, parseCurrencyInput } from '@/shared/utils/formatCurrency';
import type { LabelScanResult } from './services/labelScannerService';

interface LabelScanConfirmSheetProps {
  open: boolean;
  scanResult: LabelScanResult | null;
  matchedItem: ShoppingItem | null;
  showDemoPicker: boolean;
  onSelectDemoExample: (kind: 'shelf' | 'weighed') => void;
  onTriggerRealCamera?: () => void;
  onClose: () => void;
  onConfirmMatch: (params: {
    itemId: string;
    quantity: number;
    unit: UnitType;
    unitPrice: number;
  }) => Promise<void>;
  onConfirmNewItem: (params: {
    name: string;
    category: CategoryId;
    quantity: number;
    unit: UnitType;
    unitPrice: number;
  }) => Promise<void>;
}

function fmtQty(n: number): string {
  return String(n).replace('.', ',');
}

export function LabelScanConfirmSheet({
  open,
  scanResult,
  matchedItem,
  showDemoPicker,
  onSelectDemoExample,
  onTriggerRealCamera,
  onClose,
  onConfirmMatch,
  onConfirmNewItem,
}: LabelScanConfirmSheetProps) {
  const [ignoreMatch, setIgnoreMatch] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CategoryId>('mercearia');
  const [qtyText, setQtyText] = useState('1');
  const [unit, setUnit] = useState<UnitType>('un');
  const [priceText, setPriceText] = useState('');
  const [selectedTier, setSelectedTier] = useState<'retail' | 'wholesale'>('retail');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!scanResult) return;
    setIgnoreMatch(false);
    setName(scanResult.productName);
    setCategory(scanResult.category);
    setQtyText(fmtQty(scanResult.quantity));
    setUnit(scanResult.labelType === 'weighed' ? 'kg' : scanResult.unit);
    setPriceText(
      scanResult.price > 0 ? scanResult.price.toFixed(2).replace('.', ',') : '',
    );
    setSelectedTier('retail');
  }, [scanResult]);

  if (!open) return null;

  // Tela de simulação no Modo Demo / sem chave Gemini
  if (showDemoPicker && !scanResult) {
    return (
      <BottomSheet
        open={open}
        onClose={onClose}
        title="Scanner de Etiquetas (Demo)"
        subtitle="Simule a leitura de etiquetas ou use a câmera real se a Gemini API estiver ativa"
      >
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => onSelectDemoExample('shelf')}
            className="w-full min-h-[72px] p-4 rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] hover:border-[#10b981] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
          >
            <div className="h-12 w-12 rounded-xl bg-[#10b981]/15 text-[#10b981] flex items-center justify-center shrink-0">
              <Tag className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#f5f5f5]">
                Simular Etiqueta de Gôndola
              </p>
              <p className="text-xs text-[#b0b0b0] mt-0.5">
                Dá match na lista ativa com opção de preço Varejo / Atacado
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectDemoExample('weighed')}
            className="w-full min-h-[72px] p-4 rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] hover:border-[#10b981] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
          >
            <div className="h-12 w-12 rounded-xl bg-[#f59e0b]/15 text-[#fbbf24] flex items-center justify-center shrink-0">
              <Scale className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#f5f5f5]">
                Simular Etiqueta de Balança (Açougue)
              </p>
              <p className="text-xs text-[#b0b0b0] mt-0.5">
                Lê peso exato (1,345 kg) e valor total da etiqueta automaticamente
              </p>
            </div>
          </button>

          {onTriggerRealCamera ? (
            <Button variant="secondary" fullWidth onClick={onTriggerRealCamera}>
              <Camera className="h-4 w-4 text-[#10b981]" />
              Usar Câmera Real (Gemini 3.5)
            </Button>
          ) : null}
        </div>
      </BottomSheet>
    );
  }

  if (!scanResult) return null;

  const isWeighed = scanResult.labelType === 'weighed';
  const effectiveMatch = !ignoreMatch ? matchedItem : null;
  const parsedQty = (() => {
    const n = Number.parseFloat(qtyText.trim().replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 1;
  })();
  const parsedPrice = parseCurrencyInput(priceText);

  // Para etiqueta de balança (weighed), o preço lido é o VALOR TOTAL da etiqueta.
  // Para gôndola (shelf), o preço lido é o PREÇO UNITÁRIO.
  const computedUnitPrice = isWeighed
    ? parsedQty > 0
      ? Number((parsedPrice / parsedQty).toFixed(4))
      : parsedPrice
    : parsedPrice;

  const computedCartSubtotal = isWeighed
    ? parsedPrice
    : Number((parsedQty * parsedPrice).toFixed(2));

  const weightChanged =
    isWeighed &&
    effectiveMatch !== null &&
    Math.abs(effectiveMatch.quantity - scanResult.quantity) > 0.001;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!effectiveMatch && !name.trim()) return;

    setSubmitting(true);
    try {
      if (effectiveMatch) {
        await onConfirmMatch({
          itemId: effectiveMatch.id,
          quantity: parsedQty,
          unit,
          unitPrice: computedUnitPrice,
        });
      } else {
        await onConfirmNewItem({
          name: name.trim(),
          category,
          quantity: parsedQty,
          unit,
          unitPrice: computedUnitPrice,
        });
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={isWeighed ? 'Etiqueta de Balança' : 'Etiqueta de Gôndola'}
      subtitle="Confira os dados lidos e confirme com 1 toque"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Badge de Match ou Novo Item */}
        {effectiveMatch ? (
          <div className="rounded-2xl bg-[#10b981]/12 border border-[#10b981]/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <StatusBadge
                variant="emerald"
                icon={<CheckCircle2 className="h-3.5 w-3.5" />}
              >
                Encontrado na lista: {effectiveMatch.name}
              </StatusBadge>
              <button
                type="button"
                onClick={() => setIgnoreMatch(true)}
                className="text-[11px] font-semibold text-[#b0b0b0] hover:text-[#f5f5f5] underline cursor-pointer"
              >
                Não é esse item (criar novo)
              </button>
            </div>

            {scanResult.rawLabelText ? (
              <p className="text-[11px] text-[#b0b0b0] font-mono leading-snug">
                Etiqueta: {scanResult.rawLabelText}
              </p>
            ) : null}

            {weightChanged ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f59e0b]/15 border border-[#f59e0b]/40 text-xs font-bold text-[#fbbf24]">
                <Scale className="h-3.5 w-3.5" />
                <span>
                  {fmtQty(effectiveMatch.quantity)} {effectiveMatch.unit}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
                <span>{fmtQty(scanResult.quantity)} kg</span>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] p-3.5 space-y-1.5">
            <StatusBadge variant="sky" icon={<Sparkles className="h-3.5 w-3.5" />}>
              Novo item detectado
            </StatusBadge>
            {scanResult.rawLabelText ? (
              <p className="text-[11px] text-[#b0b0b0] font-mono leading-snug">
                {scanResult.rawLabelText}
              </p>
            ) : null}
          </div>
        )}

        {/* Campos de Nome e Categoria apenas para Novo Item */}
        {!effectiveMatch ? (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#b0b0b0] mb-1.5">
                Nome do Produto
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-12 px-3.5 rounded-xl bg-[#212121] border border-[#4a4a4a] text-sm font-semibold text-[#f5f5f5] focus:border-[#10b981] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#b0b0b0] mb-1.5">
                Categoria
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryId)}
                className="w-full h-12 px-3 rounded-xl bg-[#212121] border border-[#4a4a4a] text-sm font-semibold text-[#f5f5f5] focus:border-[#10b981] outline-none cursor-pointer"
              >
                {CATEGORY_LIST.map((catId) => (
                  <option
                    key={catId}
                    value={catId}
                    className="bg-[#212121] text-[#f5f5f5]"
                  >
                    {CATEGORIES[catId].emoji} {CATEGORIES[catId].label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}

        {/* Chips Varejo vs Atacado (quando detectado na etiqueta) */}
        {!isWeighed &&
        scanResult.wholesalePrice &&
        scanResult.wholesalePrice > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedTier('retail');
                setPriceText(scanResult.price.toFixed(2).replace('.', ','));
              }}
              className={cn(
                'min-h-12 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer',
                selectedTier === 'retail'
                  ? 'bg-[#10b981]/20 border-[#10b981] text-[#34d399]'
                  : 'bg-[#3c3c3c] border-[#4a4a4a] text-[#b0b0b0]',
              )}
            >
              Varejo: {formatCurrency(scanResult.price)}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedTier('wholesale');
                setPriceText(
                  scanResult.wholesalePrice!.toFixed(2).replace('.', ','),
                );
              }}
              className={cn(
                'min-h-12 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer',
                selectedTier === 'wholesale'
                  ? 'bg-[#10b981]/20 border-[#10b981] text-[#34d399]'
                  : 'bg-[#3c3c3c] border-[#4a4a4a] text-[#b0b0b0]',
              )}
            >
              Atacado: {formatCurrency(scanResult.wholesalePrice)}
            </button>
          </div>
        ) : null}

        {/* Quantidade, Unidade e Preço */}
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#b0b0b0] mb-1.5">
              {isWeighed ? 'Peso' : 'Qtd.'}
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={qtyText}
              onChange={(e) => setQtyText(e.target.value.replace(/[^0-9.,]/g, ''))}
              className="w-full h-12 px-3 rounded-xl bg-[#212121] border border-[#4a4a4a] text-sm font-bold text-[#f5f5f5] focus:border-[#10b981] outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#b0b0b0] mb-1.5">
              Unidade
            </label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as UnitType)}
              className="w-full h-12 px-2 rounded-xl bg-[#212121] border border-[#4a4a4a] text-sm font-bold text-[#10b981] focus:border-[#10b981] outline-none cursor-pointer"
            >
              {UNIT_LIST.map((u) => (
                <option key={u} value={u} className="bg-[#212121] text-[#f5f5f5]">
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#b0b0b0] mb-1.5">
              {isWeighed ? 'Total (R$)' : 'Preço (R$)'}
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={priceText}
              onChange={(e) =>
                setPriceText(e.target.value.replace(/[^0-9.,]/g, ''))
              }
              placeholder="0,00"
              className="w-full h-12 px-3 rounded-xl bg-[#212121] border border-[#4a4a4a] text-sm font-extrabold text-[#10b981] focus:border-[#10b981] outline-none"
            />
          </div>
        </div>

        {/* Resumo do subtotal + preço/kg informativo */}
        <div className="rounded-xl bg-[#3c3c3c] border border-[#4a4a4a] px-4 py-3 flex items-center justify-between text-xs">
          <div>
            <span className="text-[#b0b0b0]">Total no carrinho</span>
            {isWeighed && scanResult.pricePerKg ? (
              <p className="text-[11px] text-[#b0b0b0] mt-0.5">
                Preço/kg na etiqueta: {formatCurrency(scanResult.pricePerKg)}/kg
              </p>
            ) : null}
          </div>
          <span className="text-base font-extrabold text-[#10b981]">
            {formatCurrency(computedCartSubtotal)}
          </span>
        </div>

        <Button type="submit" size="lg" fullWidth isLoading={submitting}>
          {effectiveMatch ? (
            <>
              <CheckCircle2 className="h-5 w-5" />
              Confirmar e pôr no carrinho
            </>
          ) : (
            <>
              <Plus className="h-5 w-5" />
              Adicionar e pôr no carrinho
            </>
          )}
        </Button>
      </form>
    </BottomSheet>
  );
}
