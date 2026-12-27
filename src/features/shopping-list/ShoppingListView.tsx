import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { useSessionStore } from '@/features/auth/sessionStore';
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
import { cn } from '@/shared/utils/cn';
import { formatCurrency } from '@/shared/utils/formatCurrency';
import { normalizeText } from '@/shared/utils/normalizeText';
import { FinishPurchaseModal } from './FinishPurchaseModal';
import { PriceInputSheet } from './PriceInputSheet';
import { useShoppingStore } from './shoppingStore';

function guessCategoryFromName(name: string): CategoryId {
  const n = normalizeText(name);
  if (/banana|maca|tomate|cebola|alho|batata|alface|fruta|legume|limao|laranja|mamao/.test(n))
    return 'hortifruti';
  if (/frango|carne|patinho|acem|bife|peixe|linguica|bacon|presunto|peito/.test(n))
    return 'acougue';
  if (/leite|queijo|iogurte|manteiga|requeijao|creme de leite|mussarela/.test(n))
    return 'laticinios';
  if (/agua|suco|refrigerante|cerveja|vinho|energetico/.test(n)) return 'bebidas';
  if (/detergente|sabao|amaciante|agua sanitaria|desinfetante|esponja|alcool/.test(n))
    return 'limpeza';
  if (/papel higienico|shampoo|sabonete|pasta de dente|desodorante|fio dental/.test(n))
    return 'higiene';
  return 'mercearia';
}

function getInitial(name?: string): string {
  return name?.trim().charAt(0).toUpperCase() || '?';
}

/**
 * Extrai quantidade/unidade opcional de strings como "2 un", "1.5 kg", "500 g", "3".
 */
function parseQtyUnit(raw: string): { quantity: number; unit: UnitType } {
  const cleaned = raw.trim().toLowerCase().replace(',', '.');
  if (!cleaned) return { quantity: 1, unit: 'un' };

  const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*([a-z]+)?$/i);
  if (!match) return { quantity: 1, unit: 'un' };

  const qty = Number.parseFloat(match[1] ?? '1');
  const rawUnit = match[2] ?? 'un';
  const unitMap: Record<string, UnitType> = {
    un: 'un',
    u: 'un',
    kg: 'kg',
    g: 'g',
    l: 'L',
    lt: 'L',
    ml: 'ml',
    pct: 'pct',
    cx: 'cx',
    dz: 'dz',
  };

  const resolvedUnit =
    unitMap[rawUnit] ??
    (UNIT_LIST.includes(rawUnit as UnitType) ? (rawUnit as UnitType) : 'un');

  return {
    quantity: Number.isFinite(qty) && qty > 0 ? qty : 1,
    unit: resolvedUnit,
  };
}

export function ShoppingListView() {
  const { userName, houseCode, mode } = useSessionStore();
  const showToast = useToastStore((s) => s.showToast);

  const {
    items,
    isLoading,
    addItem,
    updateItemPrice,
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
  const [selectedCat, setSelectedCat] = useState<CategoryId | 'auto'>('auto');
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);

  // Sheets / Modais
  const [priceTarget, setPriceTarget] = useState<ShoppingItem | null>(null);
  const [finishModalOpen, setFinishModalOpen] = useState(false);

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

    const category =
      selectedCat === 'auto' ? guessCategoryFromName(trimmed) : selectedCat;
    const { quantity, unit } = parseQtyUnit(qtyText);

    const res = await addItem({
      houseCode,
      mode,
      userName,
      input: {
        name: trimmed,
        category,
        quantity,
        unit,
        unitPrice: 0,
      },
    });

    setItemName('');
    setQtyText('');
    setShowCategoryPicker(false);

    showToast(
      res.merged
        ? `"${res.item.name}" atualizado para ${res.item.quantity} ${res.item.unit}`
        : `"${res.item.name}" adicionado em ${CATEGORIES[category].label}`,
      'success',
    );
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
                                onClick={() =>
                                  void toggleCheck({ houseCode, mode, item, userName })
                                }
                                aria-label={`Marcar ${item.name} no carrinho`}
                                className="h-12 w-12 -ml-1 flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <span className="h-6 w-6 rounded-lg border-2 border-[#b0b0b0] hover:border-[#10b981] transition-colors" />
                              </button>

                              {/* Nome, Qtd e Inicial */}
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold text-[#f5f5f5] truncate">
                                  {item.name}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5 text-xs text-[#b0b0b0]">
                                  <span className="font-semibold text-[#10b981]">
                                    {item.quantity} {item.unit}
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

                              {/* Botão R$ opcional (48px) */}
                              <button
                                type="button"
                                onClick={() => setPriceTarget(item)}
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

                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#b0b0b0] line-through truncate">
                            {item.name}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 text-xs text-[#b0b0b0]">
                            <span>
                              {item.quantity} {item.unit}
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
                          onClick={() => setPriceTarget(item)}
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
                onClick={() => setSelectedCat('auto')}
                className={cn(
                  'px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer',
                  selectedCat === 'auto'
                    ? 'bg-[#10b981] text-[#111815] border-[#10b981]'
                    : 'bg-[#3c3c3c] text-[#f5f5f5] border-[#4a4a4a]',
                )}
              >
                Auto
              </button>
              {CATEGORY_LIST.map((catId) => {
                const meta = CATEGORIES[catId];
                const active = selectedCat === catId;
                return (
                  <button
                    key={catId}
                    type="button"
                    onClick={() => setSelectedCat(catId)}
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

          <form onSubmit={handleQuickAdd} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCategoryPicker((v) => !v)}
              title="Escolher categoria"
              className="h-12 w-12 rounded-xl bg-[#3c3c3c] border border-[#4a4a4a] text-lg flex items-center justify-center shrink-0 cursor-pointer"
            >
              {selectedCat === 'auto' ? '🏷️' : CATEGORIES[selectedCat].emoji}
            </button>

            <input
              type="text"
              placeholder="Adicionar item..."
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="flex-1 min-w-0 h-12 px-3.5 rounded-xl bg-[#212121] border border-[#4a4a4a] text-sm font-medium text-[#f5f5f5] placeholder:text-[#b0b0b0] focus:border-[#10b981] outline-none"
            />

            <input
              type="text"
              placeholder="2 un"
              value={qtyText}
              onChange={(e) => setQtyText(e.target.value)}
              aria-label="Quantidade e unidade (opcional)"
              className="w-[74px] h-12 px-2.5 rounded-xl bg-[#212121] border border-[#4a4a4a] text-xs font-semibold text-center text-[#f5f5f5] placeholder:text-[#7c7c7c] focus:border-[#10b981] outline-none shrink-0"
            />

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
        onClose={() => setPriceTarget(null)}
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

      {/* Modal de Finalizar Compra */}
      <FinishPurchaseModal
        open={finishModalOpen}
        onClose={() => setFinishModalOpen(false)}
        checkedItems={checkedItems}
        pendingCount={pendingItems.length}
        onConfirm={handleFinishPurchase}
      />
    </div>
  );
}
