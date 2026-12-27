import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Link2,
  Loader2,
  PlusCircle,
  QrCode,
  Receipt,
  Sparkles,
  X,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { isGeminiConfigured } from '@/config/env';
import { useSessionStore } from '@/features/auth/sessionStore';
import { useFavoritesStore } from '@/features/favorites/favoritesStore';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { useToastStore } from '@/shared/components/Toast';
import { CATEGORIES } from '@/shared/types/domain';
import { cn } from '@/shared/utils/cn';
import { formatCurrency } from '@/shared/utils/formatCurrency';
import { compressImageToBase64 } from '@/shared/utils/imageCompress';
import { QrCodeScanner } from './QrCodeScanner';
import {
  auditReceiptFromText,
  auditReceiptWithGemini,
  createDemoQrNfceText,
  createDemoReceiptAudit,
  fetchNfceText,
  type AuditTargetItem,
  type ReceiptAuditResult,
} from './services/receiptAuditService';

type AuditModeTab = 'qr' | 'photo';

interface AttachedPhoto {
  id: string;
  previewUrl: string;
  base64: string;
  mimeType: 'image/jpeg';
}

interface ReceiptAuditSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  items: AuditTargetItem[];
  onApplyAudit: (result: ReceiptAuditResult) => Promise<void>;
}

export function ReceiptAuditSheet({
  open,
  onClose,
  title = 'Conferir com Nota Fiscal',
  items,
  onApplyAudit,
}: ReceiptAuditSheetProps) {
  const mode = useSessionStore((s) => s.mode);
  const favorites = useFavoritesStore((s) => s.favorites);
  const showToast = useToastStore((s) => s.showToast);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const qrPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const qrFileDecoderId = `nfce-qr-file-decoder-${useId().replace(/:/g, '')}`;

  const [activeMode, setActiveMode] = useState<AuditModeTab>('qr');
  const [scannerActive, setScannerActive] = useState(false);
  const [decodingQrPhoto, setDecodingQrPhoto] = useState(false);
  const [manualUrl, setManualUrl] = useState('');
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);

  const [photos, setPhotos] = useState<AttachedPhoto[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<ReceiptAuditResult | null>(null);

  const appTotal = useMemo(
    () => Number(items.reduce((sum, i) => sum + i.price, 0).toFixed(2)),
    [items],
  );

  useEffect(() => {
    if (!open) {
      setPhotos((prev) => {
        prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
        return [];
      });
      setActiveMode('qr');
      setScannerActive(false);
      setManualUrl('');
      setQrLoading(false);
      setQrError(null);
      setResult(null);
      setCompressing(false);
      setAnalyzing(false);
      setApplying(false);
    }
  }, [open]);

  const processNfceUrl = async (url: string) => {
    const trimmed = url.trim();
    if (!trimmed) return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast('É necessário estar online para consultar a NFC-e na SEFAZ.', 'error');
      return;
    }

    setScannerActive(false);
    setQrError(null);
    setQrLoading(true);

    try {
      const nfce = await fetchNfceText(trimmed);

      if (!nfce.ok) {
        if (nfce.reason === 'local_dev_no_api') {
          setQrError(
            nfce.message ??
              'A função /api/fetch-nfce só está disponível na Vercel ou via `vercel dev`.',
          );
          return;
        }
        if (nfce.reason === 'invalid_domain' || nfce.reason === 'invalid_url') {
          setQrError(
            nfce.message ??
              'O QR Code lido não parece ser um link oficial de NFC-e da SEFAZ.',
          );
          return;
        }
        setQrError(
          'A SEFAZ bloqueou a leitura automática desta nota. Use a aba "Foto da Nota" para conferir agora.',
        );
        return;
      }

      const audit = await auditReceiptFromText({
        rawText: nfce.rawText,
        items,
        favorites,
      });
      setResult(audit);
    } catch (err) {
      console.error('[ReceiptAudit QR] Erro ao processar NFC-e:', err);
      setQrError(
        err instanceof Error
          ? err.message
          : 'A SEFAZ bloqueou a leitura automática desta nota. Use a aba "Foto da Nota" para conferir agora.',
      );
    } finally {
      setQrLoading(false);
    }
  };

  const handleManualUrlSubmit = (e: FormEvent) => {
    e.preventDefault();
    void processNfceUrl(manualUrl);
  };

  const handleQrPhotoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScannerActive(false);
    setQrError(null);
    setDecodingQrPhoto(true);

    const decoder = new Html5Qrcode(qrFileDecoderId, {
      verbose: false,
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true,
      },
    });

    try {
      const decodedText = await decoder.scanFile(file, false);
      setManualUrl(decodedText.trim());
      setDecodingQrPhoto(false);
      await processNfceUrl(decodedText.trim());
    } catch {
      setDecodingQrPhoto(false);
      setQrError(
        'Não encontramos um QR Code nítido nessa foto. Tente aproximar do QR Code ou use a aba "Foto da Nota".',
      );
    } finally {
      try {
        decoder.clear();
      } catch {
        // Ignora limpeza de DOM
      }
    }
  };

  const handleSimulateQrDemo = async () => {
    setQrError(null);
    setQrLoading(true);
    try {
      const demoText = createDemoQrNfceText(items);
      if (isGeminiConfigured && typeof navigator !== 'undefined' && navigator.onLine) {
        try {
          const audit = await auditReceiptFromText({
            rawText: demoText,
            items,
            favorites,
          });
          setResult(audit);
          showToast('QR Code NFC-e simulado e analisado via Gemini!', 'success');
          return;
        } catch {
          // fallback para simulação instantânea
        }
      }
      setResult(createDemoReceiptAudit(items, favorites));
      showToast('Leitura de QR Code NFC-e simulada carregada!', 'info');
    } finally {
      setQrLoading(false);
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setCompressing(true);
    try {
      const added: AttachedPhoto[] = [];
      for (const file of files) {
        const compressed = await compressImageToBase64(file, 1280, 0.8);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          previewUrl: URL.createObjectURL(file),
          base64: compressed.base64,
          mimeType: compressed.mimeType,
        });
      }
      setPhotos((prev) => [...prev, ...added]);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao processar foto da nota.',
        'error',
      );
    } finally {
      setCompressing(false);
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleAnalyzePhotos = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast('É necessário estar online para ler a nota fiscal.', 'error');
      return;
    }
    if (photos.length === 0) {
      showToast('Adicione pelo menos uma foto da nota fiscal.', 'info');
      return;
    }

    setAnalyzing(true);
    try {
      const audit = await auditReceiptWithGemini({
        images: photos.map((p) => ({ base64: p.base64, mimeType: p.mimeType })),
        items,
        favorites,
      });
      setResult(audit);
    } catch (err) {
      console.error('[ReceiptAudit] Erro ao auditar nota:', err);
      showToast(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler a nota fiscal. Tente novamente.',
        'error',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSimulatePhotoDemo = () => {
    setResult(createDemoReceiptAudit(items, favorites));
    showToast('Nota fiscal simulada carregada!', 'info');
  };

  const handleApply = async () => {
    if (!result) return;
    setApplying(true);
    try {
      await onApplyAudit(result);
      showToast('Valores e itens da nota aplicados com sucesso!', 'success');
      onClose();
    } catch (err) {
      console.error('[ReceiptAudit] Erro ao aplicar auditoria:', err);
      showToast('Erro ao aplicar alterações da nota.', 'error');
    } finally {
      setApplying(false);
    }
  };

  const hasChangesToApply = Boolean(
    result &&
      (result.priceDifferences.length > 0 ||
        result.oneToManyMatches.length > 0 ||
        result.missingFromList.length > 0 ||
        result.missingFromReceipt.length > 0),
  );

  const totalDiff =
    result && result.receiptTotal !== null
      ? Number((result.receiptTotal - appTotal).toFixed(2))
      : null;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle={
        result
          ? 'Confira as divergências encontradas antes de aplicar'
          : `Comparando com ${items.length} ${items.length === 1 ? 'item' : 'itens'} (${formatCurrency(appTotal)})`
      }
    >
      {!result ? (
        <div className="space-y-4">
          {/* Abas: Ler QR Code (padrão) | Foto da Nota */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#212121] border border-[#4a4a4a]">
            <button
              type="button"
              onClick={() => {
                setActiveMode('qr');
                setQrError(null);
              }}
              className={cn(
                'min-h-12 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                activeMode === 'qr'
                  ? 'bg-[#10b981] text-[#111815]'
                  : 'text-[#b0b0b0] hover:text-[#f5f5f5]',
              )}
            >
              <QrCode className="h-4 w-4" />
              Ler QR Code
            </button>
            <button
              type="button"
              onClick={() => {
                setScannerActive(false);
                setActiveMode('photo');
              }}
              className={cn(
                'min-h-12 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                activeMode === 'photo'
                  ? 'bg-[#10b981] text-[#111815]'
                  : 'text-[#b0b0b0] hover:text-[#f5f5f5]',
              )}
            >
              <Camera className="h-4 w-4" />
              Foto da Nota
            </button>
          </div>

          {activeMode === 'qr' ? (
            <div className="space-y-4">
              {/* Container oculto usado pelo Html5Qrcode.scanFile */}
              <div id={qrFileDecoderId} className="hidden" />
              <input
                ref={qrPhotoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handleQrPhotoSelected(e)}
                className="hidden"
              />

              {qrLoading || decodingQrPhoto ? (
                <div className="rounded-2xl bg-[#3c3c3c] border border-[#10b981]/40 p-6 text-center space-y-3">
                  <Loader2 className="h-8 w-8 animate-spin text-[#10b981] mx-auto" />
                  <p className="text-sm font-bold text-[#f5f5f5]">
                    {decodingQrPhoto
                      ? 'Lendo QR Code da foto...'
                      : 'Buscando dados na SEFAZ e comparando com sua lista...'}
                  </p>
                  <p className="text-xs text-[#b0b0b0]">
                    Isso costuma levar apenas alguns segundos.
                  </p>
                </div>
              ) : scannerActive ? (
                <div className="space-y-3">
                  <QrCodeScanner
                    onDetected={(text) => {
                      setManualUrl(text);
                      void processNfceUrl(text);
                    }}
                    onCancel={() => setScannerActive(false)}
                  />
                  <Button
                    variant="outline"
                    fullWidth
                    onClick={() => qrPhotoInputRef.current?.click()}
                    className="border-[#10b981]/40 text-[#34d399]"
                  >
                    <ImageIcon className="h-4 w-4 text-[#10b981]" />
                    Dificuldade de foco? Ler QR de uma foto
                  </Button>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] p-4 space-y-2.5">
                    <p className="text-xs text-[#b0b0b0] leading-relaxed">
                      Aponte a câmera para o <strong className="text-[#f5f5f5]">QR Code da NFC-e</strong>.
                      O app lê a nota direto da SEFAZ e compara todos os itens e valores automaticamente.
                    </p>

                    <Button
                      size="lg"
                      fullWidth
                      onClick={() => {
                        setQrError(null);
                        setScannerActive(true);
                      }}
                    >
                      <QrCode className="h-5 w-5" />
                      Abrir Câmera para QR Code
                    </Button>

                    <Button
                      variant="secondary"
                      fullWidth
                      onClick={() => {
                        setQrError(null);
                        qrPhotoInputRef.current?.click();
                      }}
                    >
                      <ImageIcon className="h-4 w-4 text-[#10b981]" />
                      Ler QR de uma foto (câmera nativa)
                    </Button>
                  </div>

                  {/* Campo discreto para colar link da NFC-e */}
                  <form onSubmit={handleManualUrlSubmit} className="space-y-2">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#b0b0b0]">
                      Ou colar link da nota
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 min-w-0">
                        <Link2 className="h-4 w-4 text-[#b0b0b0] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="url"
                          placeholder="https://sistemas.sefaz..."
                          value={manualUrl}
                          onChange={(e) => setManualUrl(e.target.value)}
                          className="w-full h-12 pl-9 pr-3 rounded-xl bg-[#212121] border border-[#4a4a4a] text-xs font-medium text-[#f5f5f5] placeholder:text-[#7c7c7c] focus:border-[#10b981] outline-none"
                        />
                      </div>
                      <Button
                        type="submit"
                        variant="secondary"
                        disabled={!manualUrl.trim()}
                        className="shrink-0"
                      >
                        Consultar
                      </Button>
                    </div>
                  </form>
                </>
              )}

              {/* Aviso amigável quando SEFAZ bloqueia ou dá erro */}
              {qrError ? (
                <div className="rounded-2xl bg-[#f59e0b]/12 border border-[#f59e0b]/45 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="h-5 w-5 text-[#f59e0b] shrink-0 mt-0.5" />
                    <p className="text-xs text-[#f5f5f5] leading-relaxed">{qrError}</p>
                  </div>
                  <Button
                    variant="secondary"
                    fullWidth
                    onClick={() => {
                      setQrError(null);
                      setActiveMode('photo');
                    }}
                    className="border-[#10b981]/50 text-[#34d399]"
                  >
                    <Camera className="h-4 w-4" />
                    Usar aba &ldquo;Foto da Nota&rdquo; agora
                  </Button>
                </div>
              ) : null}

              {/* Botão de simulação no Modo Demo */}
              {mode === 'demo' || !isGeminiConfigured ? (
                <Button
                  variant="outline"
                  size="md"
                  fullWidth
                  onClick={() => void handleSimulateQrDemo()}
                  className="border-[#10b981]/40 text-[#34d399]"
                >
                  <Sparkles className="h-4 w-4 text-[#10b981]" />
                  Simular leitura de QR Code
                </Button>
              ) : null}
            </div>
          ) : (
            /* Aba 2: Foto da Nota (fluxo 100% preservado) */
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                onChange={(e) => void handleFileSelected(e)}
                className="hidden"
              />

              <div className="rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] p-4 space-y-3">
                <p className="text-xs text-[#b0b0b0] leading-relaxed">
                  Se a nota fiscal for comprida, tire fotos por partes (topo, meio e fim).
                  A IA junta tudo automaticamente sem duplicar linhas repetidas.
                </p>

                <Button
                  variant="secondary"
                  fullWidth
                  isLoading={compressing}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-[#10b981]/50 text-[#f5f5f5]"
                >
                  <Camera className="h-5 w-5 text-[#10b981]" />
                  {photos.length > 0
                    ? 'Adicionar outra parte da nota'
                    : 'Tirar foto / Adicionar parte da nota'}
                </Button>

                {photos.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {photos.map((photo, idx) => (
                      <div
                        key={photo.id}
                        className="relative aspect-[3/4] rounded-xl overflow-hidden border border-[#4a4a4a] bg-[#212121]"
                      >
                        <img
                          src={photo.previewUrl}
                          alt={`Parte ${idx + 1} da nota`}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-[#f5f5f5]">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo.id)}
                          aria-label={`Remover foto ${idx + 1}`}
                          className="absolute top-1 right-1 h-7 w-7 rounded-full bg-black/80 text-white hover:bg-[#ef4444] inline-flex items-center justify-center cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              <Button
                size="lg"
                fullWidth
                disabled={photos.length === 0 || !isGeminiConfigured}
                isLoading={analyzing}
                onClick={() => void handleAnalyzePhotos()}
              >
                <Receipt className="h-5 w-5" />
                {analyzing ? 'Analisando nota...' : 'Analisar e Comparar Nota'}
              </Button>

              {mode === 'demo' || !isGeminiConfigured ? (
                <Button
                  variant="outline"
                  size="md"
                  fullWidth
                  onClick={handleSimulatePhotoDemo}
                  className="border-[#10b981]/40 text-[#34d399]"
                >
                  <Sparkles className="h-4 w-4 text-[#10b981]" />
                  Simular Nota Fiscal (Demo)
                </Button>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        /* Tela de Resultado da Conferência (reaproveitada para QR Code e Foto) */
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] p-4 space-y-2.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] font-semibold text-[#b0b0b0] uppercase">
                  Total no App
                </p>
                <p className="text-lg font-extrabold text-[#f5f5f5]">
                  {formatCurrency(appTotal)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold text-[#b0b0b0] uppercase">
                  Total na Nota
                </p>
                <p className="text-lg font-extrabold text-[#10b981]">
                  {result.receiptTotal !== null
                    ? formatCurrency(result.receiptTotal)
                    : 'Não lido'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#4a4a4a] text-xs flex-wrap gap-2">
              <StatusBadge
                variant="emerald"
                icon={<CheckCircle2 className="h-3.5 w-3.5" />}
              >
                {result.matchedOkCount}{' '}
                {result.matchedOkCount === 1 ? 'item conferido' : 'itens conferidos'}
              </StatusBadge>

              {totalDiff !== null ? (
                <span
                  className={cn(
                    'font-extrabold',
                    Math.abs(totalDiff) <= 0.05
                      ? 'text-[#10b981]'
                      : totalDiff > 0
                        ? 'text-[#ef4444]'
                        : 'text-[#10b981]',
                  )}
                >
                  Diferença: {totalDiff > 0 ? '+' : ''}
                  {formatCurrency(totalDiff)}
                </span>
              ) : null}
            </div>

            {result.receiptDiscounts > 0 ? (
              <div className="flex items-center justify-between text-xs pt-1 text-[#34d399]">
                <span>Descontos na nota</span>
                <span className="font-bold">
                  -{formatCurrency(result.receiptDiscounts)}
                </span>
              </div>
            ) : null}
          </div>

          {result.priceDifferences.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#fbbf24] flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-[#f59e0b]" />
                Divergência de Preço ({result.priceDifferences.length})
              </h3>
              <div className="rounded-2xl bg-[#f59e0b]/10 border border-[#f59e0b]/40 divide-y divide-[#f59e0b]/25 overflow-hidden">
                {result.priceDifferences.map((diff) => (
                  <div
                    key={diff.itemId}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#f5f5f5] truncate">
                        {diff.listName}
                      </p>
                      <p className="text-xs text-[#b0b0b0] mt-0.5 flex items-center gap-1 flex-wrap">
                        <span>App: {formatCurrency(diff.listPrice)}</span>
                        <ArrowRight className="h-3 w-3 text-[#f59e0b]" />
                        <span className="text-[#f5f5f5] font-semibold">
                          Nota: {formatCurrency(diff.receiptPrice)}
                        </span>
                      </p>
                    </div>
                    <span
                      className={cn(
                        'text-xs font-extrabold shrink-0 px-2 py-1 rounded-lg',
                        diff.difference > 0
                          ? 'bg-[#ef4444]/15 text-[#f87171]'
                          : 'bg-[#10b981]/15 text-[#34d399]',
                      )}
                    >
                      {diff.difference > 0 ? '+' : ''}
                      {formatCurrency(diff.difference)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {result.missingFromList.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                <PlusCircle className="h-4 w-4 text-sky-400" />
                Na Nota, mas fora da Lista ({result.missingFromList.length})
              </h3>
              <div className="rounded-2xl bg-sky-500/10 border border-sky-400/35 divide-y divide-sky-400/20 overflow-hidden">
                {result.missingFromList.map((extra, idx) => {
                  const cat = CATEGORIES[extra.category];
                  return (
                    <div
                      key={`${extra.receiptName}-${idx}`}
                      className="p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#f5f5f5] truncate">
                          {cat.emoji} {extra.receiptName}
                        </p>
                        <p className="text-xs text-[#b0b0b0] mt-0.5">
                          {String(extra.quantity).replace('.', ',')} {extra.unit} •{' '}
                          {cat.label}
                        </p>
                      </div>
                      <span className="text-xs font-extrabold text-[#34d399] shrink-0">
                        {formatCurrency(extra.receiptPrice)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {result.oneToManyMatches.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#34d399] flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#10b981]" />
                Itens desmembrados na Nota ({result.oneToManyMatches.length})
              </h3>
              <div className="rounded-2xl bg-[#10b981]/10 border border-[#10b981]/35 divide-y divide-[#10b981]/20 overflow-hidden">
                {result.oneToManyMatches.map((group) => (
                  <div key={group.listItemId} className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#f5f5f5] truncate">
                        {group.listName} → {group.receiptItems.length} itens reais
                      </p>
                      <span className="text-xs font-extrabold text-[#34d399] shrink-0">
                        {formatCurrency(group.combinedReceiptPrice)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#b0b0b0] leading-snug">
                      {group.receiptItems
                        .map(
                          (ri) =>
                            `${ri.receiptName} (${formatCurrency(ri.receiptTotalPrice)})`,
                        )
                        .join(' • ')}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {result.missingFromReceipt.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#f87171] flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-[#ef4444]" />
                Na Lista, mas fora da Nota ({result.missingFromReceipt.length})
              </h3>
              <p className="text-[11px] text-[#fca5a5] leading-snug">
                Ao aplicar, estes itens serão removidos desta compra e devolvidos para a
                Lista de Compras.
              </p>
              <div className="rounded-2xl bg-[#ef4444]/10 border border-[#ef4444]/40 divide-y divide-[#ef4444]/25 overflow-hidden">
                {result.missingFromReceipt.map((missing) => (
                  <div
                    key={missing.itemId}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#f5f5f5] truncate">
                        {missing.listName}
                      </p>
                      <p className="text-[11px] text-[#b0b0b0] mt-0.5">
                        {String(missing.quantity).replace('.', ',')} {missing.unit}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#b0b0b0] shrink-0">
                      {missing.listPrice > 0
                        ? formatCurrency(missing.listPrice)
                        : 'Sem preço'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {result.priceDifferences.length === 0 &&
          result.oneToManyMatches.length === 0 &&
          result.missingFromList.length === 0 &&
          result.missingFromReceipt.length === 0 ? (
            <div className="rounded-2xl bg-[#10b981]/15 border border-[#10b981]/40 p-4 text-center">
              <CheckCircle2 className="h-7 w-7 text-[#10b981] mx-auto mb-1.5" />
              <p className="text-sm font-bold text-[#f5f5f5]">
                Tudo conferido sem divergências!
              </p>
              <p className="text-xs text-[#b0b0b0] mt-0.5">
                Os itens e preços batem exatamente com a nota fiscal.
              </p>
            </div>
          ) : null}

          <div className="space-y-2 pt-1">
            {hasChangesToApply ? (
              <Button
                size="lg"
                fullWidth
                isLoading={applying}
                onClick={() => void handleApply()}
              >
                <CheckCircle2 className="h-5 w-5" />
                Aplicar Nota Fiscal
              </Button>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setResult(null)}>
                <RotateCcw className="h-4 w-4" />
                Nova leitura
              </Button>
              <Button variant="outline" onClick={onClose}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
