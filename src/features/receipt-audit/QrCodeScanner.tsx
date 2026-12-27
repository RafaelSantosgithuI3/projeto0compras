import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { CameraOff, Loader2 } from 'lucide-react';
import { Button } from '@/shared/components/Button';

interface QrCodeScannerProps {
  onDetected: (decodedText: string) => void;
  onCancel: () => void;
}

export function QrCodeScanner({ onDetected, onCancel }: QrCodeScannerProps) {
  const reactId = useId().replace(/:/g, '');
  const elementId = `nfce-qr-reader-${reactId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const [starting, setStarting] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const scanner = new Html5Qrcode(elementId);
    scannerRef.current = scanner;

    const stopSafely = async () => {
      try {
        if (scanner.isScanning) {
          await scanner.stop();
        }
      } catch {
        // Ignora erro se já estiver parado
      }
      try {
        scanner.clear();
      } catch {
        // Ignora erro de limpeza de DOM
      }
    };

    scanner
      .start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1,
        },
        (decodedText) => {
          if (handledRef.current || !active) return;
          handledRef.current = true;
          void stopSafely().finally(() => {
            onDetected(decodedText.trim());
          });
        },
        () => {
          // Frames sem QR Code são esperados — ignorar silenciosamente
        },
      )
      .then(() => {
        if (active) setStarting(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setStarting(false);
        const msg =
          err instanceof Error
            ? err.message
            : 'Não foi possível acessar a câmera traseira.';
        setError(
          /permission|notallowed/i.test(msg)
            ? 'Permissão de câmera negada. Libere a câmera no navegador ou cole o link da nota abaixo.'
            : 'Câmera indisponível neste aparelho. Cole o link da nota ou use a aba "Foto da Nota".',
        );
      });

    return () => {
      active = false;
      void stopSafely();
    };
  }, [elementId, onDetected]);

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden bg-[#181818] border border-[#4a4a4a] min-h-[260px] flex items-center justify-center">
        <div id={elementId} className="w-full" />

        {starting && !error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#181818]/90 text-xs text-[#b0b0b0]">
            <Loader2 className="h-6 w-6 animate-spin text-[#10b981]" />
            <span>Abrindo câmera traseira...</span>
          </div>
        ) : null}

        {!starting && !error ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-52 w-52 rounded-2xl border-2 border-[#10b981] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
          </div>
        ) : null}

        {error ? (
          <div className="p-5 text-center space-y-2">
            <CameraOff className="h-7 w-7 text-[#f59e0b] mx-auto" />
            <p className="text-xs text-[#f5f5f5] leading-relaxed">{error}</p>
          </div>
        ) : null}
      </div>

      <p className="text-center text-[11px] text-[#b0b0b0]">
        Aponte a câmera para o QR Code impresso no rodapé da NFC-e
      </p>

      <Button variant="secondary" fullWidth onClick={onCancel}>
        Fechar Câmera
      </Button>
    </div>
  );
}
