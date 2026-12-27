import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { isGeminiConfigured } from '@/config/env';
import { useSessionStore } from '@/features/auth/sessionStore';
import { useFavoritesStore } from '@/features/favorites/favoritesStore';
import { ReceiptAuditSheet } from '@/features/receipt-audit/ReceiptAuditSheet';
import type {
  AuditTargetItem,
  ReceiptAuditResult,
} from '@/features/receipt-audit/services/receiptAuditService';
import { Button } from '@/shared/components/Button';
import { useToastStore } from '@/shared/components/Toast';
import {
  CATEGORIES,
  CATEGORY_LIST,
  UNIT_LIST,
  type CategoryId,
  type ShoppingItem,
  type UnitType,
} from '@/shared/types/domain';
import {
  classifyItemCategory,
  getDefaultUnitForCategory,
} from '@/shared/utils/classifyCategory';
import { cn } from '@/shared/utils/cn';
import { formatCurrency } from '@/shared/utils/formatCurrency';
import { compressImageToBase64 } from '@/shared/utils/imageCompress';
import { EditItemSheet } from './EditItemSheet';
import { FinishPurchaseModal } from './FinishPurchaseModal';
import { LabelScanConfirmSheet } from './LabelScanConfirmSheet';
import { PriceInputSheet } from './PriceInputSheet';
import {
  createDemoScanSimulation,
  scanSupermarketLabel,
  type LabelScanResult,
} from './services/labelScannerService';
import { useShoppingStore } from './shoppingStore';

function getInitial(name?: string | null): string {
  return name?.trim().charAt(0).toUpperCase() || '?';
}

function parseDecimalQuantity(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return 1;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function ShoppingListView() {
  const { userName, houseCode, mode } = useSessionStore();
  const favorites = useFavoritesStore((s) => s.favorites);
  const showToast = useToastStore((s) => s.showToast);

  const {
    items,
    isLoading,
    addItem,
    updateItemPrice,
    updateItemDetails,
    confirmScannedMatch,
    addScannedItemToCart,
    toggleCheck,
    deleteItem,
    finishPurchase,
  } = useShoppingStore();

  // Estados de recolhimento de categorias e seção "No Carrinho"
  const [collapsedCategories, setCollapsedCategories] = useState<
    Record<string, boolean>
  >({});
  const [showCartSection, setShowCartSection] = useState(true);

  // Barra de adição rápida na parte inferior (polegar)
  const [itemName, setItemName] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [category, setCategory] = useState<CategoryId>('outros');
  const [isCategoryManual, setIsCategoryManual] = useState(false);
  const [unit, setUnit] = useState<UnitType>('un');
  const [isUnitManual, setIsUnitManual] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);

  // Atualiza categoria sugerida enquanto o usuário digita (se não escolhida manualmente)
  useEffect(() => {
    if (isCategoryManual) return;
    setCategory(classifyItemCategory(itemName, favorites));
  }, [itemName, favorites, isCategoryManual]);

  // Atualiza unidade padrão automaticamente para 'kg' em Açougue e 'un' nas demais (se não editada manualmente)
  useEffect(() => {
    if (isUnitManual) return;
    setUnit(getDefaultUnitForCategory(category));
  }, [category, isUnitManual]);

  // Sheets / Modais / Scanner de Etiquetas
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [priceTargetId, setPriceTargetId] = useState<string | null>(null);
  const [priceOpenedFromCheck, setPriceOpenedFromCheck] = useState(false);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [receiptAuditOpen, setReceiptAuditOpen] = useState(false);
  const [isScanningLabel, setIsScanningLabel] = useState(false);
  const [scanSheetOpen, setScanSheetOpen] = useState(false);
  const [scanResult, setScanResult] = useState<LabelScanResult | null>(null);

  const priceTarget = useMemo(
    () => (priceTargetId ? (items.find((i) => i.id === priceTargetId) ?? null) : null),
    [items, priceTargetId],
  );
  const editTarget = useMemo(
    () => (editTargetId ? (items.find((i) => i.id === editTargetId) ?? null) : null),
    [items, editTargetId],
  );
  const scannedMatchedItem = useMemo(
    () =>
      scanResult?.matchedItemId
        ? (items.find((i) => i.id === scanResult.matchedItemId) ?? null)
        : null,
    [items, scanResult],
  );

  const pendingItems = useMemo(() => items.filter((i) => !i.checked), [items]);
  const checkedItems = useMemo(() => items.filter((i) => i.checked), [items]);

  const groupedPending = useMemo(() => {
    const map = new Map<CategoryId, ShoppingItem[]>();
    for (const item of pendingItems) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries()).sort(
      ([a], [b]) => CATEGORIES[a].order - CATEGORIES[b].order,
    );
  }, [pendingItems]);

  const toggleCategoryCollapse = (catId: CategoryId) => {
    setCollapsedCategories((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = itemName.trim();
    if (!trimmed) return;

    const finalCategory = isCategoryManual
      ? category
      : classifyItemCategory(trimmed, favorites);
    const finalUnit = isUnitManual
      ? unit
      : getDefaultUnitForCategory(finalCategory);
    const quantity = parseDecimalQuantity(qtyText);

    const res = await addItem({
      houseCode,
      mode,
      userName,
      input: {
        name: trimmed,
        category: finalCategory,
        quantity,
        unit: finalUnit,
        unitPrice: 0,
      },
    });

    setItemName('');
    setQtyText('');
    setIsCategoryManual(false);
    setIsUnitManual(false);
    setCategory('outros');
    setUnit('un');
    setShowCategoryPicker(false);

    showToast(
      res.merged
        ? `"${res.item.name}" atualizado para ${res.item.quantity} ${res.item.unit}`
        : `"${res.item.name}" adicionado em ${CATEGORIES[finalCategory].label}`,
      'success',
    );
  };

  const handleCameraButtonClick = () => {
    if (mode === 'demo' || !isGeminiConfigured) {
      setScanResult(null);
      setScanSheetOpen(true);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast(
        'Sem sinal para ler etiqueta. Adicione ou marque manualmente.',
        'error',
      );
      return;
    }

    cameraInputRef.current?.click();
  };

  const handleCameraFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reseta o input para permitir fotografar novamente em seguida
    e.target.value = '';
    if (!file) return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast(
        'Sem sinal para ler etiqueta. Adicione ou marque manualmente.',
        'error',
      );
      return;
    }

    setIsScanningLabel(true);
    try {
      const compressed = await compressImageToBase64(file, 1024, 0.78);
      const result = await scanSupermarketLabel({
        base64: compressed.base64,
        mimeType: compressed.mimeType,
        pendingItems,
        favorites,
      });
      setScanResult(result);
      setScanSheetOpen(true);
    } catch (err) {
      console.error('[LabelScanner] Erro ao ler etiqueta:', err);
      showToast(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler a etiqueta. Tente aproximar a câmera.',
        'error',
      );
    } finally {
      setIsScanningLabel(false);
    }
  };

  const cartAuditItems = useMemo<AuditTargetItem[]>(
    () =>
      checkedItems.map((i) => ({
        id: i.id,
        name: i.name,
        category: i.category,
        quantity: i.quantity,
        unit: i.unit,
        price: Number((i.quantity * i.unitPrice).toFixed(2)),
      })),
    [checkedItems],
  );

  const handleApplyCartReceiptAudit = async (audit: ReceiptAuditResult) => {
    // 1. Match 1-para-1: sobrescreve quantidade, unidade e preço exatos da nota
    for (const matched of audit.matchedItems) {
      const target = checkedItems.find((i) => i.id === matched.itemId);
      if (!target) continue;
      const nextQty =
        matched.receiptQuantity > 0 ? matched.receiptQuantity : target.quantity;
      const nextUnitPrice =
        nextQty > 0
          ? Number((matched.receiptTotalPrice / nextQty).toFixed(4))
          : matched.receiptTotalPrice;
      await confirmScannedMatch({
        houseCode,
        mode,
        itemId: target.id,
        quantity: nextQty,
        unit: matched.receiptUnit,
        unitPrice: nextUnitPrice,
        userName,
      });
    }

    // 2. Match 1-para-N: remove item genérico antigo e adiciona os itens reais da nota no carrinho
    for (const group of audit.oneToManyMatches) {
      await deleteItem({ houseCode, mode, itemId: group.listItemId });
      for (const ri of group.receiptItems) {
        const qty = ri.quantity > 0 ? ri.quantity : 1;
        const unitPrice = Number((ri.receiptTotalPrice / qty).toFixed(4));
        await addScannedItemToCart({
          houseCode,
          mode,
          userName,
          name: ri.receiptName,
          category: ri.category,
          quantity: qty,
          unit: ri.unit,
          unitPrice,
        });
      }
    }

    // 3. Itens extras da nota -> adiciona direto no carrinho + favoritos
    for (const extra of audit.missingFromList) {
      const qty = extra.quantity > 0 ? extra.quantity : 1;
      const unitPrice = Number((extra.receiptPrice / qty).toFixed(4));
      await addScannedItemToCart({
        houseCode,
        mode,
        userName,
        name: extra.receiptName,
        category: extra.category,
        quantity: qty,
        unit: extra.unit,
        unitPrice,
      });
    }

    // 4. Itens fora da nota -> desmarca do carrinho e zera preço (devolvidos como pendentes na lista)
    for (const missing of audit.missingFromReceipt) {
      const target = checkedItems.find((i) => i.id === missing.itemId);
      if (!target) continue;
      await toggleCheck({ houseCode, mode, item: target, userName });
      if (target.unitPrice > 0) {
        await updateItemPrice({
          houseCode,
          mode,
          item: { ...target, checked: false, checkedBy: null, checkedAt: null },
          unitPrice: 0,
        });
      }
    }
  };

  const handleFinishPurchase = async () => {
    const res = await finishPurchase({ houseCode, mode, userName });
    if (!res) return;

    if (res.forecastsUpdated > 0) {
      showToast(
        `Compra finalizada (${res.itemCount} itens)! ${res.forecastsUpdated} previsões atualizadas${res.usedAi ? ' via Gemini' : ''}.`,
        'success',
      );
    } else {
      showToast(
        `Compra salva (${res.itemCount} itens) no histórico!`,
        'success',
      );
    }
  };

  return (
    <div className="pb-48 space-y-4">
      {isLoading ? (
        <div className="space-y-3 pt-2">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-16 rounded-2xl bg-[#3c3c3c] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-[#3c3c3c] border border-[#4a4a4a] rounded-3xl p-8 text-center mt-4">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#10b981]/15 text-[#10b981] mb-3">
            <ShoppingBag className="h-7 w-7" />
          </div>
          <h3 className="text-base font-bold text-[#f5f5f5]">Lista vazia</h3>
          <p className="text-xs text-[#b0b0b0] mt-1 max-w-xs mx-auto">
            Use a barra rápida abaixo para adicionar itens com 1 mão ou puxe da aba
            Frequentes.
          </p>
        </div>
      ) : (
        <>
          {/* Itens Pendentes Agrupados por Categoria (Recolhíveis) */}
          {groupedPending.length > 0 ? (
            <div className="space-y-3">
              {groupedPending.map(([catId, groupItems]) => {
                const meta = CATEGORIES[catId];
                const isCollapsed = Boolean(collapsedCategories[catId]);

                return (
                  <section
                    key={catId}
                    className="bg-[#3c3c3c] border border-[#4a4a4a] rounded-2xl overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCategoryCollapse(catId)}
                      className="w-full min-h-12 px-4 flex items-center justify-between gap-2 bg-[#343434] hover:bg-[#3f3f3f] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#f5f5f5]">
                        <span className="text-base leading-none">{meta.emoji}</span>
                        <span>{meta.label}</span>
                        <span className="text-[#b0b0b0] font-semibold">
                          ({groupItems.length})
                        </span>
                      </span>
                      {isCollapsed ? (
                        <ChevronDown className="h-4 w-4 text-[#b0b0b0]" />
                      ) : (
                        <ChevronUp className="h-4 w-4 text-[#b0b0b0]" />
                      )}
                    </button>

                    {!isCollapsed ? (
                      <div className="divide-y divide-[#4a4a4a]">
                        {groupItems.map((item) => {
                          const subtotal = item.quantity * item.unitPrice;
                          return (
                            <div
                              key={item.id}
                              className="flex items-center gap-2 px-3 py-1.5 min-h-[60px] transition-all duration-200"
                            >
                              {/* Checkbox 48x48px */}
                              <button
                                type="button"
                                onClick={() => {
                                  void toggleCheck({ houseCode, mode, item, userName });
                                  setPriceOpenedFromCheck(true);
                                  setPriceTargetId(item.id);
                                }}
                                aria-label={`Marcar ${item.name} no carrinho`}
                                className="h-12 w-12 -ml-1 flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <span className="h-6 w-6 rounded-lg border-2 border-[#b0b0b0] hover:border-[#10b981] transition-colors" />
                              </button>

                              {/* Nome, Qtd e Inicial (toque abre edição) */}
                              <div
                                className="flex-1 min-w-0 cursor-pointer py-1"
                                onClick={() => setEditTargetId(item.id)}
                              >
                                <p className="text-sm font-bold text-[#f5f5f5] truncate">
                                  {item.name}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5 text-xs text-[#b0b0b0]">
                                  <span className="font-semibold text-[#10b981]">
                                    {String(item.quantity).replace('.', ',')} {item.unit}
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

                              {/* Botão Editar (Pencil) */}
                              <button
                                type="button"
                                onClick={() => setEditTargetId(item.id)}
                                aria-label={`Editar ${item.name}`}
                                className="h-12 w-10 rounded-xl text-[#b0b0b0] hover:text-[#f5f5f5] inline-flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>

                              {/* Botão R$ opcional (48px) */}
                              <button
                                type="button"
                                onClick={() => {
                                  setPriceOpenedFromCheck(false);
                                  setPriceTargetId(item.id);
                                }}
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

                              {/* Remover */}
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteItem({ houseCode, mode, itemId: item.id });
                                  showToast(`"${item.name}" removido`, 'info');
                                }}
                                aria-label={`Remover ${item.name}`}
                                className="h-12 w-10 rounded-xl text-[#b0b0b0] hover:text-[#ef4444] inline-flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </section>
                );
              })}
            </div>
          ) : null}

          {/* Seção Recolhível "No Carrinho" */}
          {checkedItems.length > 0 ? (
            <section className="bg-[#2b2b2b] border border-[#10b981]/30 rounded-2xl overflow-hidden transition-all">
              <div className="flex items-center justify-between gap-2 px-4 min-h-12 bg-[#10b981]/10">
                <button
                  type="button"
                  onClick={() => setShowCartSection((v) => !v)}
                  className="flex-1 min-h-12 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#34d399] cursor-pointer text-left"
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span>No Carrinho ({checkedItems.length})</span>
                  {showCartSection ? (
                    <ChevronUp className="h-4 w-4 ml-1" />
                  ) : (
                    <ChevronDown className="h-4 w-4 ml-1" />
                  )}
                </button>

                <Button
                  size="sm"
                  onClick={() => setFinishModalOpen(true)}
                  className="shrink-0"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Finalizar
                </Button>
              </div>

              {showCartSection ? (
                <div className="divide-y divide-[#3c3c3c]">
                  {checkedItems.map((item) => {
                    const subtotal = item.quantity * item.unitPrice;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-2 px-3 py-1.5 min-h-[58px] opacity-85 transition-all duration-200"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void toggleCheck({ houseCode, mode, item, userName })
                          }
                          aria-label={`Desmarcar ${item.name}`}
                          className="h-12 w-12 -ml-1 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <span className="h-6 w-6 rounded-lg bg-[#10b981] text-[#111815] flex items-center justify-center">
                            <Check className="h-4 w-4 stroke-[3]" />
                          </span>
                        </button>

                        <div
                          className="flex-1 min-w-0 cursor-pointer py-1"
                          onClick={() => setEditTargetId(item.id)}
                        >
                          <p className="text-sm font-semibold text-[#b0b0b0] line-through truncate">
                            {item.name}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 text-xs text-[#b0b0b0]">
                            <span>
                              {String(item.quantity).replace('.', ',')} {item.unit}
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
                          onClick={() => setEditTargetId(item.id)}
                          aria-label={`Editar ${item.name}`}
                          className="h-12 w-10 rounded-xl text-[#b0b0b0] hover:text-[#f5f5f5] inline-flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPriceOpenedFromCheck(false);
                            setPriceTargetId(item.id);
                          }}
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
                  })}
                </div>
              ) : null}
            </section>
          ) : null}
        </>
      )}

      {/* Barra Fixa de Adição Rápida no Rodapé (Acessível ao Polegar) */}
      <div
        className="fixed inset-x-0 z-30 bg-[#2a2a2a]/95 backdrop-blur-md border-t border-[#4a4a4a] px-3 py-2.5"
        style={{ bottom: 'calc(var(--safe-bottom) + 4rem)' }}
      >
        <div className="max-w-lg mx-auto space-y-2">
          {showCategoryPicker ? (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => {
                  setIsCategoryManual(false);
                  setCategory(classifyItemCategory(itemName, favorites));
                }}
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
                    onClick={() => {
                      setCategory(catId);
                      setIsCategoryManual(true);
                    }}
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

          <form onSubmit={handleQuickAdd} className="flex items-center gap-1.5">
            {/* Input oculto de câmera nativa Android */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleCameraFileChange(e)}
              className="hidden"
            />

            <button
              type="button"
              onClick={handleCameraButtonClick}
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
              onClick={() => setShowCategoryPicker((v) => !v)}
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
              onChange={(e) => setItemName(e.target.value)}
              className="flex-1 min-w-0 h-12 px-2.5 rounded-xl bg-[#212121] border border-[#4a4a4a] text-sm font-medium text-[#f5f5f5] placeholder:text-[#b0b0b0] focus:border-[#10b981] outline-none"
            />

            <input
              type="text"
              inputMode="decimal"
              placeholder={unit === 'kg' ? '0,5' : '1'}
              value={qtyText}
              onChange={(e) => {
                const sanitized = e.target.value.replace(/[^0-9.,]/g, '');
                setQtyText(sanitized);
              }}
              aria-label="Quantidade"
              className="w-11 h-12 px-1 rounded-xl bg-[#212121] border border-[#4a4a4a] text-xs font-bold text-center text-[#f5f5f5] placeholder:text-[#7c7c7c] focus:border-[#10b981] outline-none shrink-0"
            />

            <select
              value={unit}
              onChange={(e) => {
                setUnit(e.target.value as UnitType);
                setIsUnitManual(true);
              }}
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

      {/* BottomSheet de Preço R$ */}
      <PriceInputSheet
        item={priceTarget}
        openedFromCheck={priceOpenedFromCheck}
        onClose={() => {
          setPriceTargetId(null);
          setPriceOpenedFromCheck(false);
        }}
        onSavePrice={async (item, unitPrice) => {
          await updateItemPrice({ houseCode, mode, item, unitPrice });
          showToast(
            unitPrice > 0
              ? `Preço de "${item.name}" salvo!`
              : `Preço de "${item.name}" removido`,
            'success',
          );
        }}
      />

      {/* BottomSheet de Edição do Item */}
      <EditItemSheet
        item={editTarget}
        onClose={() => setEditTargetId(null)}
        onSave={async (itemId, values) => {
          await updateItemDetails({
            houseCode,
            mode,
            itemId,
            ...values,
          });
          showToast(`"${values.name}" atualizado!`, 'success');
        }}
      />

      {/* BottomSheet de Confirmação do Scanner de Etiquetas */}
      <LabelScanConfirmSheet
        open={scanSheetOpen}
        scanResult={scanResult}
        matchedItem={scannedMatchedItem}
        showDemoPicker={mode === 'demo' || !isGeminiConfigured}
        onSelectDemoExample={(kind) => {
          const simulated = createDemoScanSimulation(kind, pendingItems, favorites);
          setScanResult(simulated);
        }}
        onTriggerRealCamera={
          isGeminiConfigured
            ? () => {
                setScanSheetOpen(false);
                cameraInputRef.current?.click();
              }
            : undefined
        }
        onClose={() => {
          setScanSheetOpen(false);
          setScanResult(null);
        }}
        onConfirmMatch={async ({ itemId, quantity, unit: u, unitPrice }) => {
          await confirmScannedMatch({
            houseCode,
            mode,
            itemId,
            quantity,
            unit: u,
            unitPrice,
            userName,
          });
          showToast('Item atualizado e colocado no carrinho!', 'success');
        }}
        onConfirmNewItem={async ({
          name: n,
          category: c,
          quantity,
          unit: u,
          unitPrice,
        }) => {
          await addScannedItemToCart({
            houseCode,
            mode,
            userName,
            name: n,
            category: c,
            quantity,
            unit: u,
            unitPrice,
          });
          showToast(`"${n}" adicionado direto no carrinho!`, 'success');
        }}
      />

      {/* Modal de Finalizar Compra */}
      <FinishPurchaseModal
        open={finishModalOpen}
        onClose={() => setFinishModalOpen(false)}
        checkedItems={checkedItems}
        pendingCount={pendingItems.length}
        onOpenReceiptAudit={() => setReceiptAuditOpen(true)}
        onConfirm={handleFinishPurchase}
      />

      {/* BottomSheet de Conferência de Nota Fiscal (Carrinho) */}
      <ReceiptAuditSheet
        open={receiptAuditOpen}
        onClose={() => setReceiptAuditOpen(false)}
        title="Conferir Carrinho com Nota Fiscal"
        items={cartAuditItems}
        onApplyAudit={handleApplyCartReceiptAudit}
      />
    </div>
  );
}
