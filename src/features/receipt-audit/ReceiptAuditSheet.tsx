import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { useSessionStore } from '@/features/auth/sessionStore';
import { useFavoritesStore } from '@/features/favorites/favoritesStore';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { useToastStore } from '@/shared/components/Toast';
import { formatCurrency } from '@/shared/utils/formatCurrency';
import { compressImageToBase64 } from '@/shared/utils/imageCompress';
import { AuditDivergenceLists } from './components/AuditDivergenceLists';
import { AuditSummaryHeader } from './components/AuditSummaryHeader';
import {
  ReceiptInputTabs,
  type AttachedPhoto,
  type AuditModeTab,
} from './components/ReceiptInputTabs';
import {
  auditReceiptFromText,
  auditReceiptWithGemini,
  createDemoQrNfceText,
  createDemoReceiptAudit,
  fetchNfceText,
  type AuditTargetItem,
  type ReceiptAuditResult,
} from './services/receiptAuditService';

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
      setDecodingQrPhoto(false);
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
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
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
      if (mode !== 'demo' && typeof navigator !== 'undefined' && navigator.onLine) {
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
        <ReceiptInputTabs
          activeMode={activeMode}
          isDemoMode={mode === 'demo'}
          scannerActive={scannerActive}
          qrLoading={qrLoading}
          decodingQrPhoto={decodingQrPhoto}
          qrError={qrError}
          manualUrl={manualUrl}
          qrFileDecoderId={qrFileDecoderId}
          qrPhotoInputRef={qrPhotoInputRef}
          fileInputRef={fileInputRef}
          photos={photos}
          compressing={compressing}
          analyzing={analyzing}
          onChangeMode={(tab) => {
            if (tab === 'photo') setScannerActive(false);
            if (tab === 'qr') setQrError(null);
            setActiveMode(tab);
          }}
          onStartScanner={() => {
            setQrError(null);
            setScannerActive(true);
          }}
          onStopScanner={() => setScannerActive(false)}
          onQrDetected={(text) => {
            setManualUrl(text);
            void processNfceUrl(text);
          }}
          onManualUrlChange={setManualUrl}
          onManualUrlSubmit={handleManualUrlSubmit}
          onQrPhotoSelected={(e) => void handleQrPhotoSelected(e)}
          onSimulateQrDemo={() => void handleSimulateQrDemo()}
          onSwitchToPhotoFromError={() => {
            setQrError(null);
            setActiveMode('photo');
          }}
          onPhotoFilesSelected={(e) => void handleFileSelected(e)}
          onRemovePhoto={handleRemovePhoto}
          onAnalyzePhotos={() => void handleAnalyzePhotos()}
          onSimulatePhotoDemo={() => {
            setResult(createDemoReceiptAudit(items, favorites));
            showToast('Nota fiscal simulada carregada!', 'info');
          }}
        />
      ) : (
        <div className="space-y-4">
          <AuditSummaryHeader
            appTotal={appTotal}
            receiptTotal={result.receiptTotal}
            receiptDiscounts={result.receiptDiscounts}
            matchedOkCount={result.matchedOkCount}
          />

          <AuditDivergenceLists result={result} />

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
