import { useMemo, useState } from 'react';
import {
  ShoppingCart,
  Star,
  Sparkles,
  History,
  Wifi,
  WifiOff,
  Sun,
  Settings,
  RefreshCw,
} from 'lucide-react';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { useSessionStore } from '@/features/auth/sessionStore';
import { SettingsSheet } from '@/features/calendar/SettingsSheet';
import { FavoritesView } from '@/features/favorites/FavoritesView';
import { ForecastView } from '@/features/forecast/ForecastView';
import { useForecastStore } from '@/features/forecast/historyStore';
import { HistoryView } from '@/features/history/HistoryView';
import { ShoppingListView } from '@/features/shopping-list/ShoppingListView';
import { useShoppingStore } from '@/features/shopping-list/shoppingStore';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { ToastContainer, useToastStore } from '@/shared/components/Toast';
import { useOnlineStatus } from '@/shared/hooks/useOnlineStatus';
import { useWakeLock } from '@/shared/hooks/useWakeLock';
import { cn } from '@/shared/utils/cn';
import { daysBetween } from '@/shared/utils/dateUtils';
import { formatCurrency } from '@/shared/utils/formatCurrency';
import { HouseholdSyncProvider } from './HouseholdSyncProvider';
import { useSyncStore } from './syncStore';

type TabId = 'list' | 'favorites' | 'forecast' | 'history';

function MainShell() {
  const { userName, houseCode, mode } = useSessionStore();
  const { isSyncing, triggerResync } = useSyncStore();
  const isOnline = useOnlineStatus();
  const wakeLock = useWakeLock();
  const showToast = useToastStore((s) => s.showToast);

  const shoppingItems = useShoppingStore((s) => s.items);
  const forecasts = useForecastStore((s) => s.forecasts);

  const [activeTab, setActiveTab] = useState<TabId>('list');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const cartSummary = useMemo(() => {
    const checked = shoppingItems.filter((i) => i.checked);
    const totalSum = checked.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0,
    );
    return {
      checkedCount: checked.length,
      totalCount: shoppingItems.length,
      totalSum,
    };
  }, [shoppingItems]);

  const urgentForecastCount = useMemo(() => {
    const nowIso = new Date().toISOString();
    return forecasts.filter((f) => daysBetween(nowIso, f.nextPredictedDate) <= 3)
      .length;
  }, [forecasts]);

  const handleToggleWakeLock = async () => {
    const active = await wakeLock.toggle();
    showToast(
      active
        ? 'Tela mantida ligada para o supermercado!'
        : 'Bloqueio de tela voltou ao normal.',
      'info',
    );
  };

  return (
    <div className="min-h-dvh bg-[#212121] text-[#f5f5f5] flex flex-col">
      {/* Cabeçalho Fixo com Calculadora Parcial (X/Y pegos + R$ 0,00), Rede, WakeLock e Configurações */}
      <header
        className="sticky top-0 z-30 bg-[#212121]/95 backdrop-blur-md border-b border-[#4a4a4a]"
        style={{ paddingTop: 'var(--safe-top)' }}
      >
        <div className="max-w-lg mx-auto px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-extrabold text-[#f5f5f5] truncate">
                  {houseCode}
                </h1>
                {mode === 'demo' ? (
                  <StatusBadge variant="amber" className="px-1.5 py-0.5 text-[10px]">
                    DEMO
                  </StatusBadge>
                ) : null}
              </div>
              <div className="text-[11px] text-[#b0b0b0] flex items-center gap-1.5 mt-0.5 flex-wrap">
                <span className="truncate max-w-[90px]">{userName}</span>
                <span>•</span>
                {isOnline ? (
                  <span className="inline-flex items-center gap-1 text-[#10b981] font-semibold">
                    <Wifi className="h-3 w-3" />
                    Online
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#f59e0b] font-semibold">
                    <WifiOff className="h-3 w-3" />
                    Offline
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    triggerResync();
                    showToast('Sincronizando lista...', 'info');
                  }}
                  title="Forçar sincronização agora"
                  aria-label="Sincronizar"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#3c3c3c] border border-[#4a4a4a] text-[10px] font-semibold text-[#f5f5f5] hover:border-[#10b981] transition-colors cursor-pointer"
                >
                  <RefreshCw
                    className={cn(
                      'h-3 w-3 text-[#10b981]',
                      isSyncing && 'animate-spin',
                    )}
                  />
                  <span>Sincronizar</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {wakeLock.isSupported ? (
                <button
                  type="button"
                  onClick={() => void handleToggleWakeLock()}
                  title="Manter tela ligada no supermercado"
                  aria-label="Manter tela ligada"
                  className={cn(
                    'h-12 w-12 rounded-xl inline-flex items-center justify-center border transition-colors cursor-pointer',
                    wakeLock.isActive
                      ? 'bg-[#f59e0b]/20 text-[#fbbf24] border-[#f59e0b]/50'
                      : 'bg-[#3c3c3c] text-[#b0b0b0] border-[#4a4a4a] hover:text-[#f5f5f5]',
                  )}
                >
                  <Sun className="h-5 w-5" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Configurações"
                className="h-12 w-12 rounded-xl bg-[#3c3c3c] border border-[#4a4a4a] text-[#b0b0b0] hover:text-[#f5f5f5] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Settings className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Barra compacta do cabeçalho: X/Y pegos e Soma Total R$ 0,00 */}
          <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-[#3c3c3c] border border-[#4a4a4a] text-xs">
            <span className="text-[#b0b0b0] font-semibold">
              <strong className="text-[#f5f5f5]">
                {cartSummary.checkedCount}/{cartSummary.totalCount}
              </strong>{' '}
              pegos
            </span>
            <span className="font-extrabold text-[#10b981] text-sm">
              {formatCurrency(cartSummary.totalSum)}
            </span>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1 w-full max-w-lg mx-auto px-3.5 pt-3.5">
        {activeTab === 'list' && <ShoppingListView />}
        {activeTab === 'favorites' && <FavoritesView />}
        {activeTab === 'forecast' && <ForecastView />}
        {activeTab === 'history' && <HistoryView />}
      </main>

      {/* Navegação Inferior Fixa: Lista, Frequentes, Previsões e Histórico */}
      <nav
        className="fixed bottom-0 inset-x-0 z-40 bg-[#212121]/95 backdrop-blur-md border-t border-[#4a4a4a]"
        style={{ paddingBottom: 'var(--safe-bottom)' }}
        aria-label="Navegação principal"
      >
        <div className="max-w-lg mx-auto grid grid-cols-4 h-16 px-1">
          {(
            [
              {
                id: 'list',
                label: 'Lista',
                icon: ShoppingCart,
                badge: cartSummary.totalCount - cartSummary.checkedCount,
                badgeColor: 'bg-[#10b981] text-[#111815]',
              },
              {
                id: 'favorites',
                label: 'Frequentes',
                icon: Star,
                badge: 0,
                badgeColor: '',
              },
              {
                id: 'forecast',
                label: 'Previsões',
                icon: Sparkles,
                badge: urgentForecastCount,
                badgeColor: 'bg-[#ef4444] text-white',
              },
              {
                id: 'history',
                label: 'Histórico',
                icon: History,
                badge: 0,
                badgeColor: '',
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'min-h-12 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer',
                  active ? 'text-[#10b981]' : 'text-[#b0b0b0] hover:text-[#f5f5f5]',
                )}
              >
                <div className="relative">
                  <Icon className={cn('h-5 w-5', active && 'stroke-[2.5]')} />
                  {tab.badge > 0 ? (
                    <span
                      className={cn(
                        'absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold flex items-center justify-center',
                        tab.badgeColor,
                      )}
                    >
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  ) : null}
                </div>
                <span className={cn('text-[11px]', active ? 'font-bold' : 'font-medium')}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* BottomSheet de Configurações */}
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

export function App() {
  const isAuthenticated = useSessionStore((s) => s.isAuthenticated);

  return (
    <>
      <ToastContainer />
      {isAuthenticated ? (
        <HouseholdSyncProvider>
          <MainShell />
        </HouseholdSyncProvider>
      ) : (
        <AuthScreen />
      )}
    </>
  );
}

export default App;
