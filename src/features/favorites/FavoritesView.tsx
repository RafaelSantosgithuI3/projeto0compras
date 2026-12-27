import { useMemo, useState } from 'react';
import { Check, Plus, Search, Star, Trash2 } from 'lucide-react';
import { useSessionStore } from '@/features/auth/sessionStore';
import { useShoppingStore } from '@/features/shopping-list/shoppingStore';
import { Button } from '@/shared/components/Button';
import { useToastStore } from '@/shared/components/Toast';
import { CATEGORIES, type FavoriteItem } from '@/shared/types/domain';
import { cn } from '@/shared/utils/cn';
import { formatCurrency } from '@/shared/utils/formatCurrency';
import { normalizeText } from '@/shared/utils/normalizeText';
import { useFavoritesStore } from './favoritesStore';

export function FavoritesView() {
  const { userName, houseCode, mode } = useSessionStore();
  const { favorites, deleteFavorite } = useFavoritesStore();
  const { items: shoppingItems, addItem } = useShoppingStore();
  const showToast = useToastStore((s) => s.showToast);

  const [search, setSearch] = useState('');

  const activeNames = useMemo(
    () => new Set(shoppingItems.filter((i) => !i.checked).map((i) => i.normalizedName)),
    [shoppingItems],
  );

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return favorites
      .filter((f) => !q || f.normalizedName.includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [favorites, search]);

  const handleAddToList = async (fav: FavoriteItem) => {
    const res = await addItem({
      houseCode,
      mode,
      userName,
      input: {
        name: fav.name,
        category: fav.category,
        quantity: fav.defaultQuantity,
        unit: fav.unit,
        unitPrice: fav.lastPrice,
      },
    });
    showToast(
      res.merged
        ? `Quantidade de "${fav.name}" somada na lista`
        : `"${fav.name}" adicionado à lista`,
      'success',
    );
  };

  return (
    <div className="pb-28 space-y-4">
      <div>
        <h2 className="text-lg font-extrabold text-[#f5f5f5]">Itens Frequentes</h2>
        <p className="text-xs text-[#b0b0b0]">
          Todo item novo da lista é salvo aqui automaticamente — adicione com 1 toque
        </p>
      </div>

      {/* Busca rápida */}
      <div className="relative">
        <Search className="h-4 w-4 text-[#b0b0b0] absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          placeholder="Buscar item frequente..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full h-12 pl-11 pr-4 rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] text-sm font-medium text-[#f5f5f5] placeholder:text-[#b0b0b0] focus:border-[#10b981] outline-none"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#3c3c3c] border border-[#4a4a4a] rounded-2xl p-8 text-center">
          <Star className="h-8 w-8 text-[#f59e0b] mx-auto mb-2" />
          <p className="text-sm font-bold text-[#f5f5f5]">Nenhum item encontrado</p>
          <p className="text-xs text-[#b0b0b0] mt-1">
            Adicione itens na aba Lista e eles serão lembrados automaticamente aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((fav) => {
            const cat = CATEGORIES[fav.category];
            const inList = activeNames.has(fav.normalizedName);
            return (
              <div
                key={fav.id}
                className="bg-[#3c3c3c] border border-[#4a4a4a] rounded-2xl p-3 flex items-center gap-3 min-h-[64px]"
              >
                <div className="h-11 w-11 rounded-xl bg-[#2c2c2c] border border-[#4a4a4a] flex items-center justify-center text-lg shrink-0">
                  {cat.emoji}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#f5f5f5] truncate">{fav.name}</p>
                  <p className="text-xs text-[#b0b0b0] mt-0.5">
                    {cat.label} • {fav.defaultQuantity} {fav.unit}
                    {fav.lastPrice > 0 ? ` • ${formatCurrency(fav.lastPrice)}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    await deleteFavorite({ houseCode, mode, favoriteId: fav.id });
                    showToast(`"${fav.name}" removido dos frequentes`, 'info');
                  }}
                  aria-label={`Remover ${fav.name}`}
                  className="h-12 w-10 rounded-xl text-[#b0b0b0] hover:text-[#ef4444] hover:bg-[#2c2c2c] inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>

                <Button
                  variant={inList ? 'secondary' : 'primary'}
                  onClick={() => void handleAddToList(fav)}
                  className={cn(
                    'min-h-12 px-3.5 text-xs shrink-0',
                    inList && 'border-[#10b981]/50 text-[#34d399]',
                  )}
                >
                  {inList ? (
                    <>
                      <Check className="h-4 w-4" />
                      Na lista
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Lista
                    </>
                  )}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
