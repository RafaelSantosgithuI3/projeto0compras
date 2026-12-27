import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import {
  ShoppingCart,
  Sparkles,
  Users,
  Wand2,
  Cloud,
  Laptop,
  ArrowRight,
} from 'lucide-react';
import { isFirebaseConfigured } from '@/config/env';
import { Button } from '@/shared/components/Button';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { normalizeHouseCode } from '@/shared/utils/normalizeText';
import { useSessionStore } from './sessionStore';

const AuthFormSchema = z.object({
  userName: z
    .string()
    .trim()
    .min(2, 'Informe seu nome (mínimo 2 letras).')
    .max(30, 'Nome muito longo.'),
  houseCode: z
    .string()
    .trim()
    .transform((v) => normalizeHouseCode(v))
    .pipe(
      z
        .string()
        .min(4, 'O código da casa deve ter pelo menos 4 caracteres.')
        .max(20, 'Código muito longo.'),
    ),
});

function generateRandomHouseCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `CASA-${suffix}`;
}

export function AuthScreen() {
  const { userName: savedName, houseCode: savedCode, login, enterDemoQuick } =
    useSessionStore();

  const [userName, setUserName] = useState(savedName || '');
  const [houseCode, setHouseCode] = useState(savedCode || '');
  const [useDemo, setUseDemo] = useState(!isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = AuthFormSchema.safeParse({ userName, houseCode });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
      return;
    }
    setError(null);
    login({
      userName: parsed.data.userName,
      houseCode: parsed.data.houseCode,
      mode: useDemo ? 'demo' : 'firebase',
    });
  };

  return (
    <div className="min-h-dvh bg-[#212121] text-[#f5f5f5] flex flex-col justify-center px-5 py-10">
      <div className="w-full max-w-md mx-auto">
        <div className="text-center mb-7">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-3xl bg-[#10b981] text-[#111815] shadow-lg shadow-[#10b981]/20 mb-4">
            <ShoppingCart className="h-8 w-8 stroke-[2.2]" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#f5f5f5]">
            Mercado a Dois
          </h1>
          <p className="mt-1.5 text-sm text-[#b0b0b0] max-w-xs mx-auto">
            Lista compartilhada em tempo real no supermercado com IA de previsão de
            consumo e lembretes no calendário.
          </p>

          <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">
            {isFirebaseConfigured ? (
              <StatusBadge variant="emerald" dot icon={<Cloud className="h-3 w-3" />}>
                Firebase Conectado
              </StatusBadge>
            ) : (
              <StatusBadge variant="amber" dot icon={<Laptop className="h-3 w-3" />}>
                Modo Demo Automático
              </StatusBadge>
            )}
            <StatusBadge variant="slate" icon={<Sparkles className="h-3 w-3" />}>
              PWA Offline-First
            </StatusBadge>
          </div>
        </div>

        <div className="bg-[#3c3c3c] rounded-3xl border border-[#4a4a4a] p-6 shadow-2xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="userName"
                className="block text-xs font-bold uppercase tracking-wider text-[#b0b0b0] mb-1.5"
              >
                Seu Nome de Exibição
              </label>
              <input
                id="userName"
                type="text"
                autoComplete="given-name"
                placeholder="Ex.: Rafael ou Franciane"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                className="w-full h-12 px-4 rounded-xl border border-[#4a4a4a] bg-[#212121] text-[#f5f5f5] placeholder:text-[#7c7c7c] focus:border-[#10b981] focus:ring-2 focus:ring-[#10b981]/25 outline-none transition-all text-base"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="houseCode"
                  className="block text-xs font-bold uppercase tracking-wider text-[#b0b0b0]"
                >
                  Código da Casa (PIN / Palavra)
                </label>
                <button
                  type="button"
                  onClick={() => setHouseCode(generateRandomHouseCode())}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#10b981] hover:text-[#34d399] cursor-pointer py-1"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Gerar código
                </button>
              </div>
              <input
                id="houseCode"
                type="text"
                autoCapitalize="characters"
                placeholder="Ex.: CASA-2026"
                value={houseCode}
                onChange={(e) => setHouseCode(e.target.value.toUpperCase())}
                className="w-full h-12 px-4 rounded-xl border border-[#4a4a4a] bg-[#212121] text-[#f5f5f5] font-mono tracking-wider placeholder:font-sans placeholder:tracking-normal placeholder:text-[#7c7c7c] focus:border-[#10b981] focus:ring-2 focus:ring-[#10b981]/25 outline-none transition-all text-base"
              />
              <p className="mt-1.5 text-xs text-[#b0b0b0] flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 shrink-0 text-[#10b981]" />
                Usem o mesmo código nos dois celulares para sincronizar a lista.
              </p>
            </div>

            {isFirebaseConfigured ? (
              <label className="flex items-center justify-between p-3 rounded-xl bg-[#2c2c2c] border border-[#4a4a4a] cursor-pointer">
                <span className="text-xs font-medium text-[#f5f5f5]">
                  Usar Modo Demo local (sem gravar no Firebase)
                </span>
                <input
                  type="checkbox"
                  checked={useDemo}
                  onChange={(e) => setUseDemo(e.target.checked)}
                  className="h-5 w-5 accent-[#10b981] rounded"
                />
              </label>
            ) : null}

            {error ? (
              <div className="p-3 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-xs font-medium text-[#fca5a5]">
                {error}
              </div>
            ) : null}

            <Button type="submit" fullWidth size="lg">
              Entrar na Lista
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#4a4a4a]" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-[#3c3c3c] px-2.5 text-[#b0b0b0] font-semibold">
                ou
              </span>
            </div>
          </div>

          <Button
            variant="outline"
            fullWidth
            onClick={enterDemoQuick}
            className="border-[#10b981]/40 text-[#34d399] hover:bg-[#10b981]/10"
          >
            <Sparkles className="h-4 w-4 text-[#10b981]" />
            Explorar Modo Demo Instantâneo
          </Button>
        </div>

        <p className="mt-5 text-center text-xs text-[#b0b0b0]">
          100% Offline-First • Otimizado para uso com 1 mão no supermercado
        </p>
      </div>
    </div>
  );
}
