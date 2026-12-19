// Prepara a logo enviada pelo usuário: aceita só PNG, JPG ou WebP (nunca SVG, que pode carregar código),
// limita o tamanho do arquivo e reduz para no máximo 256 px, mantendo a transparência.
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const LOGO_MAX_BYTES = 5 * 1024 * 1024;

export async function readLogo(file, maxSide = 256) {
  if (!file) throw new Error('Nenhum arquivo escolhido.');
  if (!LOGO_TYPES.includes(file.type)) throw new Error('Use uma imagem PNG, JPG ou WebP.');
  if (file.size > LOGO_MAX_BYTES) throw new Error('A imagem é grande demais. Use um arquivo de até 5 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('Não consegui abrir essa imagem. Tente outro arquivo.')); i.src = url; });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale)); const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}
