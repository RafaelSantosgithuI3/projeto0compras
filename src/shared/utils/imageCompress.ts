export interface CompressedImageResult {
  base64: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
}

/**
 * Redimensiona uma imagem capturada pela câmera para largura máxima de 1024px
 * em JPEG (qualidade 0.78) e retorna o Base64 puro para envio rápido no 5G.
 */
export async function compressImageToBase64(
  file: File,
  maxWidth = 1024,
  quality = 0.78,
): Promise<CompressedImageResult> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error('Não foi possível ler a imagem capturada.'));
      image.src = objectUrl;
    });

    const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto gráfico indisponível para comprimir imagem.');
    }

    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

    return {
      base64,
      mimeType: 'image/jpeg',
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
