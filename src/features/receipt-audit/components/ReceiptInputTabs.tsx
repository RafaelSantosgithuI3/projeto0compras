import { type ChangeEvent, type FormEvent, type RefObject } from 'react';
import {
  AlertTriangle,
  Camera,
  Image as ImageIcon,
  Link2,
  Loader2,
  QrCode,
  Receipt,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/shared/components/Button';
import { cn } from '@/shared/utils/cn';
import { QrCodeScanner } from '../QrCodeScanner';

export type AuditModeTab = 'qr' | 'photo';

export interface AttachedPhoto {
  id: string;
  previewUrl: string;
  base64: string;
  mimeType: 'image/jpeg';
}

interface ReceiptInputTabsProps {
  activeMode: AuditModeTab;
  isDemoMode: boolean;
  scannerActive: boolean;
  qrLoading: boolean;
  decodingQrPhoto: boolean;
  qrError: string | null;
  manualUrl: string;
  qrFileDecoderId: string;
  qrPhotoInputRef: RefObject<HTMLInputElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  photos: AttachedPhoto[];
  compressing: boolean;
  analyzing: boolean;
  onChangeMode: (tab: AuditModeTab) => void;
  onStartScanner: () => void;
  onStopScanner: () => void;
  onQrDetected: (decoded: string) => void;
  onManualUrlChange: (url: string) => void;
  onManualUrlSubmit: (e: FormEvent) => void;
  onQrPhotoSelected: (e: ChangeEvent<HTMLInputElement>) => void;
  onSimulateQrDemo: () => void;
  onSwitchToPhotoFromError: () => void;
  onPhotoFilesSelected: (e: ChangeEvent<HTMLInputElement>) => void;
  onRemovePhoto: (id: string) => void;
  onAnalyzePhotos: () => void;
  onSimulatePhotoDemo: () => void;
}

export function ReceiptInputTabs({
  activeMode,
  isDemoMode,
  scannerActive,
  qrLoading,
  decodingQrPhoto,
  qrError,
  manualUrl,
  qrFileDecoderId,
  qrPhotoInputRef,
  fileInputRef,
  photos,
  compressing,
  analyzing,
  onChangeMode,
  onStartScanner,
  onStopScanner,
  onQrDetected,
  onManualUrlChange,
  onManualUrlSubmit,
  onQrPhotoSelected,
  onSimulateQrDemo,
  onSwitchToPhotoFromError,
  onPhotoFilesSelected,
  onRemovePhoto,
  onAnalyzePhotos,
  onSimulatePhotoDemo,
}: ReceiptInputTabsProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#212121] border border-[#4a4a4a]">
        <button
          type="button"
          onClick={() => onChangeMode('qr')}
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
          onClick={() => onChangeMode('photo')}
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
          <div id={qrFileDecoderId} className="hidden" />
          <input
            ref={qrPhotoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={onQrPhotoSelected}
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
              <QrCodeScanner onDetected={onQrDetected} onCancel={onStopScanner} />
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
                  Aponte a câmera para o{' '}
                  <strong className="text-[#f5f5f5]">QR Code da NFC-e</strong>. O app
                  lê a nota direto da SEFAZ e compara todos os itens e valores
                  automaticamente.
                </p>

                <Button size="lg" fullWidth onClick={onStartScanner}>
                  <QrCode className="h-5 w-5" />
                  Abrir Câmera para QR Code
                </Button>

                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => qrPhotoInputRef.current?.click()}
                >
                  <ImageIcon className="h-4 w-4 text-[#10b981]" />
                  Ler QR de uma foto (câmera nativa)
                </Button>
              </div>

              <form onSubmit={onManualUrlSubmit} className="space-y-2">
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
                      onChange={(e) => onManualUrlChange(e.target.value)}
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

          {qrError ? (
            <div className="rounded-2xl bg-[#f59e0b]/12 border border-[#f59e0b]/45 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 text-[#f59e0b] shrink-0 mt-0.5" />
                <p className="text-xs text-[#f5f5f5] leading-relaxed">{qrError}</p>
              </div>
              <Button
                variant="secondary"
                fullWidth
                onClick={onSwitchToPhotoFromError}
                className="border-[#10b981]/50 text-[#34d399]"
              >
                <Camera className="h-4 w-4" />
                Usar aba &ldquo;Foto da Nota&rdquo; agora
              </Button>
            </div>
          ) : null}

          {isDemoMode ? (
            <Button
              variant="outline"
              size="md"
              fullWidth
              onClick={onSimulateQrDemo}
              className="border-[#10b981]/40 text-[#34d399]"
            >
              <Sparkles className="h-4 w-4 text-[#10b981]" />
              Simular leitura de QR Code
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            onChange={onPhotoFilesSelected}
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
                      onClick={() => onRemovePhoto(photo.id)}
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
            disabled={photos.length === 0}
            isLoading={analyzing}
            onClick={onAnalyzePhotos}
          >
            <Receipt className="h-5 w-5" />
            {analyzing ? 'Analisando nota...' : 'Analisar e Comparar Nota'}
          </Button>

          {isDemoMode ? (
            <Button
              variant="outline"
              size="md"
              fullWidth
              onClick={onSimulatePhotoDemo}
              className="border-[#10b981]/40 text-[#34d399]"
            >
              <Sparkles className="h-4 w-4 text-[#10b981]" />
              Simular Nota Fiscal (Demo)
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
