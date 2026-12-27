import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { ShoppingBag } from 'lucide-react';
import { useSessionStore } from '@/features/auth/sessionStore';
import { useFavoritesStore } from '@/features/favorites/favoritesStore';
import { ReceiptAuditSheet } from '@/features/receipt-audit/ReceiptAuditSheet';
import type {
  AuditTargetItem,
  ReceiptAuditResult,
} from '@/features/receipt-audit/services/receiptAuditService';
import { useToastStore } from '@/shared/components/Toast';
import {
  CATEGORIES,
  type CategoryId,
  type ShoppingItem,
  type UnitType,
} from '@/shared/types/domain';
import {
  classifyItemCategory,
  getDefaultUnitForCategory,
} from '@/shared/utils/classifyCategory';
import { compressImageToBase64 } from '@/shared/utils/imageCompress';
import { CategoryGroupSection } from './components/CategoryGroupSection';
import { InCartSection } from './components/InCartSection';
import { QuickAddBar } from './components/QuickAddBar';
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

  const [collapsedCategories, setCollapsedCategories] = useState<
    Record<string, boolean>
  >({});
  const [showCartSection, setShowCartSection] = useState(true);

  const [itemName, setItemName] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [category, setCategory] = useState<CategoryId>('outros');
  const [isCategoryManual, setIsCategoryManual] = useState(false);
  const [unit, setUnit] = useState<UnitType>('un');
  const [isUnitManual, setIsUnitManual] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [priceTargetId, setPriceTargetId] = useState<string | null>(null);
  const [priceOpenedFromCheck, setPriceOpenedFromCheck] = useState(false);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [receiptAuditOpen, setReceiptAuditOpen] = useState(false);
  const [isScanningLabel, setIsScanningLabel] = useState(false);
  const [scanSheetOpen, setScanSheetOpen] = useState(false);
  const [scanResult, setScanResult] = useState<LabelScanResult | null>(null);

  useEffect(() => {
    if (isCategoryManual) return;
    setCategory(classifyItemCategory(itemName, favorites));
  }, [itemName, favorites, isCategoryManual]);

  useEffect(() => {
    if (isUnitManual) return;
    setUnit(getDefaultUnitForCategory(category));
  }, [category, isUnitManual]);

  const pendingItems = useMemo(() => items.filter((i) => !i.checked), [items]);
  const checkedItems = useMemo(() => items.filter((i) => i.checked), [items]);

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
    if (mode === 'demo') {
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

  const handleApplyCartReceiptAudit = async (audit: ReceiptAuditResult) => {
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
      showToast(`Compra salva (${res.itemCount} itens) no histórico!`, 'success');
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
          {groupedPending.length > 0 ? (
            <div className="space-y-3">
              {groupedPending.map(([catId, groupItems]) => (
                <CategoryGroupSection
                  key={catId}
                  categoryId={catId}
                  items={groupItems}
                  isCollapsed={Boolean(collapsedCategories[catId])}
                  onToggleCollapse={(id) =>
                    setCollapsedCategories((prev) => ({ ...prev, [id]: !prev[id] }))
                  }
                  onToggleCheck={(item) => {
                    void toggleCheck({ houseCode, mode, item, userName });
                    setPriceOpenedFromCheck(true);
                    setPriceTargetId(item.id);
                  }}
                  onEdit={setEditTargetId}
                  onEditPrice={(id) => {
                    setPriceOpenedFromCheck(false);
                    setPriceTargetId(id);
                  }}
                  onDelete={(item) => {
                    void deleteItem({ houseCode, mode, itemId: item.id });
                    showToast(`"${item.name}" removido`, 'info');
                  }}
                />
              ))}
            </div>
          ) : null}

          <InCartSection
            items={checkedItems}
            isExpanded={showCartSection}
            onToggleExpand={() => setShowCartSection((v) => !v)}
            onOpenFinishModal={() => setFinishModalOpen(true)}
            onToggleCheck={(item) =>
              void toggleCheck({ houseCode, mode, item, userName })
            }
            onEdit={setEditTargetId}
            onEditPrice={(id) => {
              setPriceOpenedFromCheck(false);
              setPriceTargetId(id);
            }}
          />
        </>
      )}

      <QuickAddBar
        cameraInputRef={cameraInputRef}
        isScanningLabel={isScanningLabel}
        itemName={itemName}
        qtyText={qtyText}
        category={category}
        isCategoryManual={isCategoryManual}
        unit={unit}
        showCategoryPicker={showCategoryPicker}
        onItemNameChange={setItemName}
        onQtyTextChange={setQtyText}
        onSelectAutoCategory={() => {
          setIsCategoryManual(false);
          setCategory(classifyItemCategory(itemName, favorites));
        }}
        onSelectManualCategory={(catId) => {
          setCategory(catId);
          setIsCategoryManual(true);
        }}
        onUnitChange={(u) => {
          setUnit(u);
          setIsUnitManual(true);
        }}
        onToggleCategoryPicker={() => setShowCategoryPicker((v) => !v)}
        onCameraClick={handleCameraButtonClick}
        onCameraFileChange={(e) => void handleCameraFileChange(e)}
        onSubmit={handleQuickAdd}
      />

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

      <EditItemSheet
        item={editTarget}
        onClose={() => setEditTargetId(null)}
        onSave={async (itemId, values) => {
          await updateItemDetails({ houseCode, mode, itemId, ...values });
          showToast(`"${values.name}" atualizado!`, 'success');
        }}
      />

      <LabelScanConfirmSheet
        open={scanSheetOpen}
        scanResult={scanResult}
        matchedItem={scannedMatchedItem}
        showDemoPicker={mode === 'demo'}
        onSelectDemoExample={(kind) => {
          setScanResult(createDemoScanSimulation(kind, pendingItems, favorites));
        }}
        onTriggerRealCamera={
          mode === 'demo'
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

      <FinishPurchaseModal
        open={finishModalOpen}
        onClose={() => setFinishModalOpen(false)}
        checkedItems={checkedItems}
        pendingCount={pendingItems.length}
        onOpenReceiptAudit={() => setReceiptAuditOpen(true)}
        onConfirm={handleFinishPurchase}
      />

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
