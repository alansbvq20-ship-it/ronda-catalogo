// Achica y comprime una foto en el navegador antes de guardarla.
// Como usamos el plan gratis de Firebase (sin Cloud Storage), la foto se guarda
// dentro del documento del producto en Firestore, que tiene un límite de 1 MB.
// Apuntamos a menos de 250 KB: carga rápido y entra de sobra.

const MAX_SIDE = 900; // px
const MAX_BYTES = 250 * 1024;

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

export async function compressImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("El archivo tiene que ser una imagen.");
  const img = await loadImage(file);

  // Recorte cuadrado centrado (las tarjetas del catálogo son cuadradas)
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 2;

  let size = Math.min(MAX_SIDE, side);
  for (let attempt = 0; attempt < 6; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff"; // fondo blanco para PNG con transparencia
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    for (const quality of [0.82, 0.7, 0.58]) {
      let data = canvas.toDataURL("image/webp", quality);
      // Safari viejo no genera WebP: devuelve PNG. En ese caso usamos JPEG.
      if (!data.startsWith("data:image/webp")) data = canvas.toDataURL("image/jpeg", quality);
      if (data.length * 0.75 <= MAX_BYTES) return data;
    }
    size = Math.round(size * 0.8);
  }
  throw new Error("No pudimos achicar la foto lo suficiente. Probá con otra.");
}
