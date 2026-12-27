import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import {
  Calendar,
  LogOut,
  RotateCcw,
  Save,
  Users,
  CheckCircle2,
  Unlink,
} from 'lucide-react';
import { isGoogleCalendarConfigured } from '@/config/env';
import { demoRepository } from '@/demo/demoRepository';
import { useSessionStore } from '@/features/auth/sessionStore';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { useToastStore } from '@/shared/components/Toast';
import { normalizeHouseCode } from '@/shared/utils/normalizeText';
import { useCalendarStore } from './calendarStore';
import {
  listWritableGoogleCalendars,
  requestGoogleCalendarToken,
} from './services/googleCalendarService';

const ProfileSchema = z.object({
  userName: z.string().trim().min(2, 'Mínimo 2 caracteres.').max(30),
  houseCode: z
    .string()
    .trim()
    .transform((v) => normalizeHouseCode(v))
    .pipe(z.string().min(4, 'Código mínimo 4 caracteres.').max(20)),
});

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsSheet({ open, onClose }: SettingsSheetProps) {
  const { userName, houseCode, mode, updateProfile, logout } = useSessionStore();
  const {
    accessToken,
    calendars,
    selectedCalendarId,
    autoScheduleEnabled,
    setAuthSession,
    selectCalendar,
    setAutoScheduleEnabled,
    disconnectGoogle,
  } = useCalendarStore();
  const showToast = useToastStore((s) => s.showToast);

  const [nameInput, setNameInput] = useState(userName);
  const [codeInput, setCodeInput] = useState(houseCode);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNameInput(userName);
    setCodeInput(houseCode);
    setProfileError(null);
  }, [open, userName, houseCode]);

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    const parsed = ProfileSchema.safeParse({
      userName: nameInput,
      houseCode: codeInput,
    });
    if (!parsed.success) {
      setProfileError(parsed.error.issues[0]?.message ?? 'Verifique os campos.');
      return;
    }
    updateProfile(parsed.data);
    setProfileError(null);
    showToast('Perfil e Código da Casa atualizados!', 'success');
  };

  const handleConnectGoogle = async () => {
    setConnecting(true);
    try {
      const token = await requestGoogleCalendarToken();
      const list = await listWritableGoogleCalendars(token);
      setAuthSession(token, list);
      showToast('Google Calendar conectado! Selecione o calendário Família.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Falha ao conectar Google Calendar.',
        'error',
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleResetDemo = async () => {
    await demoRepository.resetDemo(houseCode);
    showToast('Dados do Modo Demo restaurados!', 'success');
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Configurações"
      subtitle="Casa, sincronização e integração com Google Calendar"
    >
      <div className="space-y-6">
        {/* Seção 1: Nome e Código da Casa */}
        <form onSubmit={handleSaveProfile} className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#b0b0b0]">
              Identificação & Casa
            </h3>
            <StatusBadge variant={mode === 'firebase' ? 'emerald' : 'amber'}>
              {mode === 'firebase' ? 'Firestore Live' : 'Modo Demo'}
            </StatusBadge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#b0b0b0] mb-1">
                Seu Nome
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full h-12 px-3.5 rounded-xl bg-[#212121] border border-[#4a4a4a] text-[#f5f5f5] text-sm font-medium focus:border-[#10b981] outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#b0b0b0] mb-1">
                Código da Casa
              </label>
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                className="w-full h-12 px-3.5 rounded-xl bg-[#212121] border border-[#4a4a4a] text-[#f5f5f5] font-mono text-sm font-semibold focus:border-[#10b981] outline-none"
              />
            </div>
          </div>

          {profileError ? (
            <p className="text-xs text-[#f87171]">{profileError}</p>
          ) : null}

          <Button type="submit" variant="secondary" fullWidth>
            <Save className="h-4 w-4 text-[#10b981]" />
            Salvar Nome e Código
          </Button>
        </form>

        <div className="border-t border-[#4a4a4a]" />

        {/* Seção 2: Google Calendar (Família) + Agendamento Automático */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#10b981]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#b0b0b0]">
              Google Calendar (Família / Samsung)
            </h3>
          </div>

          {!isGoogleCalendarConfigured ? (
            <div className="rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] p-3.5 text-xs text-[#b0b0b0] leading-relaxed">
              Adicione{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#212121] text-[#f5f5f5] font-mono text-[11px]">
                VITE_GOOGLE_CLIENT_ID
              </code>{' '}
              no <code className="font-mono text-[#f5f5f5]">.env</code> para ativar o
              agendamento automático OAuth. O modo rápido sem login (link Google +{' '}
              <code>.ics</code> Samsung) já funciona na aba <strong>Previsões</strong>.
            </div>
          ) : !accessToken ? (
            <Button
              variant="primary"
              fullWidth
              onClick={() => void handleConnectGoogle()}
              isLoading={connecting}
            >
              <Users className="h-4 w-4" />
              Conectar Google Calendar
            </Button>
          ) : (
            <div className="space-y-3 rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#34d399]">
                  <CheckCircle2 className="h-4 w-4" />
                  Conta conectada
                </span>
                <button
                  type="button"
                  onClick={disconnectGoogle}
                  className="inline-flex items-center gap-1 text-xs text-[#b0b0b0] hover:text-[#f87171] cursor-pointer"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  Desconectar
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#b0b0b0] mb-1">
                  Calendário de destino (ex.: Família)
                </label>
                <select
                  value={selectedCalendarId}
                  onChange={(e) => {
                    const cal = calendars.find((c) => c.id === e.target.value);
                    selectCalendar(e.target.value, cal?.summary ?? '');
                  }}
                  className="w-full h-12 px-3 rounded-xl bg-[#212121] border border-[#4a4a4a] text-[#f5f5f5] text-sm font-medium focus:border-[#10b981] outline-none"
                >
                  {calendars.map((cal) => (
                    <option key={cal.id} value={cal.id}>
                      {cal.summary}
                      {cal.primary ? ' (Principal)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer min-h-12">
                <div>
                  <p className="text-xs font-bold text-[#f5f5f5]">
                    Agendamento Automático
                  </p>
                  <p className="text-[11px] text-[#b0b0b0]">
                    Cria/atualiza &ldquo;🛒 Repor: [Item]&rdquo; 2 dias antes de acabar
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={autoScheduleEnabled}
                  onChange={(e) => setAutoScheduleEnabled(e.target.checked)}
                  className="h-5 w-5 accent-[#10b981] rounded shrink-0"
                />
              </label>
            </div>
          )}
        </div>

        <div className="border-t border-[#4a4a4a]" />

        {/* Ações de sessão / demo */}
        <div className="space-y-2.5">
          {mode === 'demo' ? (
            <Button variant="outline" fullWidth onClick={() => void handleResetDemo()}>
              <RotateCcw className="h-4 w-4" />
              Restaurar Dados do Modo Demo
            </Button>
          ) : null}

          <Button
            variant="danger"
            fullWidth
            onClick={() => {
              onClose();
              logout();
            }}
          >
            <LogOut className="h-4 w-4" />
            Sair da Casa
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
