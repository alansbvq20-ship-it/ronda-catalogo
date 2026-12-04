// Achica y comprime una foto en el navegador antes de guardarla.
// Como usamos el plan gratis de Firebase (sin Cloud Storage), la foto se guarda
// dentro de un documento de Firestore, que tiene un límite de 1 MB.

type Options = {
  width: number; // tamaño final (recorta al centro para respetar la proporción)
  height: number;
  maxBytes: number;
  background?: string; // fondo para PNG con transparencia (null = conservar transparencia)
};

/**
 * Foto de producto: cuadrada, hasta 900 px, menos de 150 KB. Un producto puede tener hasta 5 fotos y las
 * 4 extra van juntas en un solo documento de Firestore (límite 1 MB), por eso cada una es liviana.
 */
export const PRODUCT_IMAGE: Options = { width: 900, height: 900, maxBytes: 150 * 1024, background: "#ffffff" };
/** Portada de la tienda: apaisada 16:9, hasta 1600 px, menos de 400 KB. */
export const HERO_IMAGE: Options = { width: 1600, height: 900, maxBytes: 400 * 1024, background: "#000000" };
/** Logo: cuadrado chico, conserva transparencia (PNG/WebP). */
export const LOGO_IMAGE: Options = { width: 256, height: 256, maxBytes: 80 * 1024 };

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => reject(new Error("No se pudo leer la imagen."));
    img.src = url;
  });
}

export async function compressImage(file: File, options: Options = PRODUCT_IMAGE): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("El archivo tiene que ser una imagen.");
  const img = await loadImage(file);

  // Recorte centrado con la proporción pedida
  const ratio = options.width / options.height;
  let sw = img.naturalWidth;
  let sh = sw / ratio;
  if (sh > img.naturalHeight) {
    sh = img.naturalHeight;
    sw = sh * ratio;
  }
  const sx = (img.naturalWidth - sw) / 2;
  const sy = (img.naturalHeight - sh) / 2;

  let scale = Math.min(1, options.width / sw);
  for (let attempt = 0; attempt < 6; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(sw * scale);
    canvas.height = Math.round(sh * scale);
    const ctx = canvas.getContext("2d")!;
    if (options.background) {
      ctx.fillStyle = options.background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.82, 0.7, 0.58]) {
      let data = canvas.toDataURL("image/webp", quality);
      // Safari viejo no genera WebP: devuelve PNG. Si no hace falta transparencia, usamos JPEG.
      if (!data.startsWith("data:image/webp") && options.background) data = canvas.toDataURL("image/jpeg", quality);
      if (data.length * 0.75 <= options.maxBytes) return data;
    }
    scale *= 0.8;
  }
  throw new Error("No pudimos achicar la imagen lo suficiente. Probá con otra.");
}
