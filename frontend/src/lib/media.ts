export interface CompressedImage {
  dataUrl: string;
  nome: string;
  sizeBytes: number;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(",");
  if (idx < 0) return dataUrl.length;
  const b64 = dataUrl.slice(idx + 1);
  return Math.floor((b64.length * 3) / 4);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Não foi possível ler o arquivo."));
    };
    reader.onerror = () => reject(new Error("Falha ao ler o arquivo."));
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível abrir a imagem."));
    img.src = src;
  });
}

/**
 * Redimensiona e comprime uma imagem para caber com folga no limite de 3 MB do backend.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDim = 1280,
  quality = 0.82
): Promise<CompressedImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Escolha um arquivo de imagem válido.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || 1) * scale));
    const height = Math.max(1, Math.round((img.height || 1) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponível");
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    let sizeBytes = estimateDataUrlBytes(dataUrl);
    if (sizeBytes > 2.5 * 1024 * 1024) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.68);
      sizeBytes = estimateDataUrlBytes(dataUrl);
    }

    const baseName = file.name ? file.name.replace(/\.[^.]+$/, "") : "foto";
    return { dataUrl, nome: `${baseName}.jpg`, sizeBytes };
  } catch {
    const raw = await blobToDataUrl(file);
    const sizeBytes = estimateDataUrlBytes(raw);
    if (sizeBytes > 3 * 1024 * 1024) {
      throw new Error("A imagem é muito grande (máximo 3 MB).");
    }
    return { dataUrl: raw, nome: file.name || "imagem", sizeBytes };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function pickAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? "";
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
