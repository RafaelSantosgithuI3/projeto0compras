import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, History, Receipt, ShoppingBag } from 'lucide-react';
import { useForecastStore } from '@/features/forecast/historyStore';
import { CATEGORIES, type PurchaseHistoryEntry } from '@/shared/types/domain';
import { formatCurrency } from '@/shared/utils/formatCurrency';

interface TripGroup {
  tripKey: string;
  purchasedAt: string;
  items: PurchaseHistoryEntry[];
  totalSpent: number;
  pricedCount: number;
}

function resolveItemPrice(entry: PurchaseHistoryEntry): number | null {
  if (typeof entry.price === 'number' && Number.isFinite(entry.price) && entry.price > 0) {
    return entry.price;
  }
  if (entry.unitPrice > 0) {
    return Number((entry.quantity * entry.unitPrice).toFixed(2));
  }
  return null;
}

function formatTripDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
  const timePart = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
  return `${datePart} • ${timePart}`;
}

function formatQty(qty: number): string {
  return String(qty).replace('.', ',');
}

export function HistoryView() {
  const history = useForecastStore((s) => s.history);
  const isLoading = useForecastStore((s) => s.isLoading);
  const [expandedTrips, setExpandedTrips] = useState<Record<string, boolean>>({});

  const trips = useMemo<TripGroup[]>(() => {
    const map = new Map<string, PurchaseHistoryEntry[]>();

    for (const entry of history) {
      // Compatibilidade: agrupa por tripId; registros antigos sem tripId agrupam pela data YYYY-MM-DD
      const key =
        entry.tripId && entry.tripId.trim().length > 0
          ? entry.tripId
          : `day_${entry.purchasedAt.slice(0, 10)}`;
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }

    const grouped: TripGroup[] = [];

    for (const [tripKey, items] of map.entries()) {
      const sortedItems = [...items].sort((a, b) =>
        a.rawName.localeCompare(b.rawName, 'pt-BR'),
      );
      const latestAt = items.reduce((latest, cur) =>
        new Date(cur.purchasedAt).getTime() > new Date(latest).getTime()
          ? cur.purchasedAt
          : latest,
      items[0]?.purchasedAt ?? '');

      let totalSpent = 0;
      let pricedCount = 0;
      for (const item of items) {
        const p = resolveItemPrice(item);
        if (p !== null) {
          totalSpent += p;
          pricedCount += 1;
        }
      }

      grouped.push({
        tripKey,
        purchasedAt: latestAt,
        items: sortedItems,
        totalSpent: Number(totalSpent.toFixed(2)),
        pricedCount,
      });
    }

    return grouped.sort(
      (a, b) =>
        new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime(),
    );
  }, [history]);

  const toggleTrip = (tripKey: string) => {
    setExpandedTrips((prev) => ({ ...prev, [tripKey]: !prev[tripKey] }));
  };

  return (
    <div className="pb-28 space-y-4">
      <div>
        <h2 className="text-lg font-extrabold text-[#f5f5f5]">
          Histórico de Compras
        </h2>
        <p className="text-xs text-[#b0b0b0]">
          Toque em uma compra para conferir todos os itens e valores gastos
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-20 rounded-2xl bg-[#3c3c3c] animate-pulse" />
          ))}
        </div>
      ) : trips.length === 0 ? (
        <div className="bg-[#3c3c3c] border border-[#4a4a4a] rounded-2xl p-8 text-center space-y-2">
          <History className="h-8 w-8 text-[#10b981] mx-auto" />
          <p className="text-sm font-bold text-[#f5f5f5]">
            Nenhuma compra finalizada ainda
          </p>
          <p className="text-xs text-[#b0b0b0] max-w-xs mx-auto">
            Ao clicar em &ldquo;Finalizar&rdquo; no carrinho da aba Lista, o recibo
            completo aparecerá aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {trips.map((trip) => {
            const isExpanded = Boolean(expandedTrips[trip.tripKey]);
            return (
              <section
                key={trip.tripKey}
                className="bg-[#3c3c3c] border border-[#4a4a4a] rounded-2xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleTrip(trip.tripKey)}
                  className="w-full min-h-[72px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#444444] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-xl bg-[#2c2c2c] border border-[#4a4a4a] text-[#10b981] flex items-center justify-center shrink-0">
                      <Receipt className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#f5f5f5] truncate">
                        {formatTripDateTime(trip.purchasedAt)}
                      </p>
                      <p className="text-xs text-[#b0b0b0] mt-0.5 flex items-center gap-1.5">
                        <ShoppingBag className="h-3.5 w-3.5 text-[#10b981]" />
                        <span>
                          {trip.items.length}{' '}
                          {trip.items.length === 1 ? 'item' : 'itens'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <p className="text-sm font-extrabold text-[#10b981]">
                        {trip.pricedCount > 0
                          ? formatCurrency(trip.totalSpent)
                          : 'Sem preço'}
                      </p>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="h-5 w-5 text-[#b0b0b0]" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-[#b0b0b0]" />
                    )}
                  </div>
                </button>

                {isExpanded ? (
                  <div className="border-t border-[#4a4a4a] bg-[#2c2c2c] divide-y divide-[#3c3c3c]">
                    {trip.items.map((item) => {
                      const cat = CATEGORIES[item.category];
                      const itemPrice = resolveItemPrice(item);
                      const pickedBy = item.purchasedBy || item.checkedBy || '—';
                      const addedBy = item.addedBy || null;
                      const isDifferentPerson =
                        Boolean(addedBy) &&
                        addedBy!.trim().toLowerCase() !==
                          pickedBy.trim().toLowerCase();

                      return (
                        <div
                          key={item.id}
                          className="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#f5f5f5] truncate">
                              {cat.emoji} {item.rawName}
                            </p>
                            <p className="text-xs text-[#b0b0b0] mt-0.5">
                              {formatQty(item.quantity)} {item.unit} • {cat.label} •{' '}
                              <span className="text-[#d4d4d4]">
                                {isDifferentPerson
                                  ? `pego por ${pickedBy} • add por ${addedBy}`
                                  : `por ${pickedBy}`}
                              </span>
                            </p>
                          </div>

                          <span
                            className={
                              itemPrice !== null
                                ? 'text-xs font-extrabold text-[#10b981] shrink-0'
                                : 'text-xs font-medium text-[#8a8a8a] shrink-0'
                            }
                          >
                            {itemPrice !== null
                              ? formatCurrency(itemPrice)
                              : 'Sem preço'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
