import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { CameraOff, Flashlight, FlashlightOff, Loader2 } from 'lucide-react';
import { Button } from '@/shared/components/Button';

interface QrCodeScannerProps {
  onDetected: (decodedText: string) => void;
  onCancel: () => void;
}

type ExtendedCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
};

type ExtendedConstraintSet = MediaTrackConstraintSet & {
  focusMode?: string;
  torch?: boolean;
};

export function QrCodeScanner({ onDetected, onCancel }: QrCodeScannerProps) {
  const reactId = useId().replace(/:/g, '');
  const elementId = `nfce-qr-reader-${reactId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const handledRef = useRef(false);

  const [starting, setStarting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  useEffect(() => {
    let active = true;
    const scanner = new Html5Qrcode(elementId, {
      verbose: false,
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true,
      },
    });
    scannerRef.current = scanner;

    const stopSafely = async () => {
      videoTrackRef.current = null;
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

    const configureCameraTrack = async () => {
      try {
        const container = document.getElementById(elementId);
        const video = container?.querySelector('video');
        const stream = video?.srcObject;
        if (!(stream instanceof MediaStream)) return;
        const track = stream.getVideoTracks()[0];
        if (!track) return;

        videoTrackRef.current = track;

        // Tenta habilitar foco contínuo para QR Codes densos de NFC-e
        try {
          const focusConstraint: ExtendedConstraintSet = {
            focusMode: 'continuous',
          };
          await track.applyConstraints({
            advanced: [focusConstraint],
          });
        } catch {
          // Alguns navegadores/aparelhos não expõem focusMode
        }

        // Verifica suporte à lanterna (torch)
        if (typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as ExtendedCapabilities;
          if (active && caps.torch) {
            setTorchSupported(true);
          }
        }
      } catch {
        // Não quebra o scanner se constraints avançadas não forem suportadas
      }
    };

    scanner
      .start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.max(180, Math.min(Math.floor(minEdge * 0.75), 320));
            return { width: size, height: size };
          },
          videoConstraints: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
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
        if (!active) return;
        setStarting(false);
        void configureCameraTrack();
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
            ? 'Permissão de câmera negada. Libere a câmera no navegador ou use "Ler QR de uma foto".'
            : 'Câmera ao vivo indisponível. Use "Ler QR de uma foto" ou a aba "Foto da Nota".',
        );
      });

    return () => {
      active = false;
      void stopSafely();
    };
  }, [elementId, onDetected]);

  const handleToggleTorch = async () => {
    const track = videoTrackRef.current;
    if (!track) return;
    const nextState = !torchOn;
    try {
      const torchConstraint: ExtendedConstraintSet = { torch: nextState };
      await track.applyConstraints({
        advanced: [torchConstraint],
      });
      setTorchOn(nextState);
    } catch {
      // Ignora caso o aparelho recuse alternar a lanterna
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden bg-[#181818] border border-[#4a4a4a] min-h-[260px] flex items-center justify-center">
        <div id={elementId} className="w-full" />

        {starting && !error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#181818]/90 text-xs text-[#b0b0b0]">
            <Loader2 className="h-6 w-6 animate-spin text-[#10b981]" />
            <span>Abrindo câmera traseira HD...</span>
          </div>
        ) : null}

        {!starting && !error && torchSupported ? (
          <button
            type="button"
            onClick={() => void handleToggleTorch()}
            aria-label={torchOn ? 'Desligar lanterna' : 'Ligar lanterna'}
            className="absolute top-3 right-3 z-10 h-11 px-3 rounded-xl bg-black/70 border border-[#4a4a4a] text-xs font-semibold text-[#f5f5f5] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {torchOn ? (
              <>
                <FlashlightOff className="h-4 w-4 text-[#fbbf24]" />
                <span>Desligar</span>
              </>
            ) : (
              <>
                <Flashlight className="h-4 w-4 text-[#10b981]" />
                <span>Lanterna</span>
              </>
            )}
          </button>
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
