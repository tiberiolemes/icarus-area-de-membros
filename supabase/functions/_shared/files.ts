export const formats: Record<string, { mime: string; max: number }> = {
  // Imagem até 500 KB e PDF até 5 MB, que o navegador otimiza antes do envio; o print do feedback tem teto próprio.
  pdf: { mime: "application/pdf", max: 5 * 1024 * 1024 }, zip: { mime: "application/zip", max: 500 * 1024 * 1024 },
  txt: { mime: "text/plain", max: 500 * 1024 * 1024 }, md: { mime: "text/plain", max: 500 * 1024 * 1024 }, skill: { mime: "text/plain", max: 500 * 1024 * 1024 },
  png: { mime: "image/png", max: 500 * 1024 }, jpg: { mime: "image/jpeg", max: 500 * 1024 }, jpeg: { mime: "image/jpeg", max: 500 * 1024 }, webp: { mime: "image/webp", max: 500 * 1024 },
  mp3: { mime: "audio/mpeg", max: 500 * 1024 * 1024 },
};
export function matchesSignature(mime: string, bytes: Uint8Array) {
  const ascii = (start: number, end: number) => new TextDecoder().decode(bytes.slice(start, end));
  if (mime === "application/pdf") return ascii(0, 5) === "%PDF-";
  if (mime === "image/png") return bytes[0] === 137 && ascii(1, 4) === "PNG" && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10;
  if (mime === "image/jpeg") return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === "image/webp") return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
  if (mime === "image/gif") return ["GIF87a", "GIF89a"].includes(ascii(0, 6));
  // Só confirma reserva de MP4 feita antes da 2.13.0; reservas novas de vídeo são recusadas.
  if (mime === "video/mp4") return ascii(4, 8) === "ftyp";
  if (mime === "application/zip") return ascii(0, 2) === "PK" && [[3, 4], [5, 6], [7, 8]].some(([a, b]) => bytes[2] === a && bytes[3] === b);
  if (mime === "audio/mpeg") return ascii(0, 3) === "ID3" || (bytes[0] === 255 && (bytes[1] & 224) === 224);
  if (mime === "text/plain") return bytes.length > 0 && bytes.every((b) => b >= 32 || [9, 10, 13].includes(b));
  return false;
}
/** Dimensões lidas do cabeçalho (PNG IHDR; WebP VP8, VP8L ou VP8X; JPEG SOF; GIF tela lógica e primeiro quadro), sem decodificar a
 * imagem. Precisa dos 30 primeiros bytes (31 no VP8X); no JPEG e no GIF, o arquivo até o SOF ou o primeiro quadro. */
export function imageSize(mime: string, bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 30) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), chunk = new TextDecoder().decode(bytes.slice(12, 16));
  if (mime === "image/jpeg") {
    // Segmento a segmento depois do SOI até o primeiro SOF (C0 a CF, menos DHT C4, JPG C8 e DAC CC).
    for (let i = 2; i + 9 <= bytes.length;) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1];
      if (marker === 0xff) { i++; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: view.getUint16(i + 7), height: view.getUint16(i + 5) };
      i += 2 + view.getUint16(i + 2);
    }
    return null;
  }
  if (mime === "image/png") return chunk === "IHDR" ? { width: view.getUint32(16), height: view.getUint32(20) } : null;
  if (mime === "image/gif") {
    // Depois da tabela de cores global, as extensões (rótulo e sub-blocos até o de tamanho 0) até o primeiro quadro (0x2C). O
    // quadro pode passar da tela lógica, e o navegador decodifica até onde ele alcança.
    let i = 13 + (bytes[10] & 0x80 ? 3 << ((bytes[10] & 7) + 1) : 0);
    while (bytes[i] === 0x21) {
      for (i += 2; i < bytes.length && bytes[i]; i += bytes[i] + 1);
      i++;
    }
    if (bytes[i] !== 0x2c || i + 9 >= bytes.length) return null;
    return { width: Math.max(view.getUint16(6, true), view.getUint16(i + 1, true) + view.getUint16(i + 5, true)),
      height: Math.max(view.getUint16(8, true), view.getUint16(i + 3, true) + view.getUint16(i + 7, true)) };
  }
  if (mime !== "image/webp") return null;
  if (chunk === "VP8 " && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  if (chunk === "VP8L" && bytes[20] === 0x2f) { const bits = view.getUint32(21, true); return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }; }
  // A altura do VP8X é lida com getUint32 a partir do byte 27, então precisa de 31 bytes.
  if (chunk === "VP8X") return bytes.length < 31 ? null : { width: (view.getUint32(24, true) & 0xffffff) + 1, height: (view.getUint32(27, true) & 0xffffff) + 1 };
  return null;
}
/** Quantos quadros (Image Descriptor, 0x2C) o GIF tem até o trailer (0x3B), bloco a bloco: pula a tabela de cores global, cada
 * extensão (rótulo e sub-blocos até o de tamanho 0) e, em cada quadro, a tabela local, o tamanho do código LZW e os sub-blocos de
 * dados. Para no fim dos bytes ou num byte fora do formato. */
export function gifFrames(bytes: Uint8Array) {
  const table = (packed: number) => packed & 0x80 ? 3 << ((packed & 7) + 1) : 0;
  const blocks = (i: number) => { while (i < bytes.length && bytes[i]) i += bytes[i] + 1; return i + 1; };
  let frames = 0;
  for (let i = 13 + table(bytes[10]); i < bytes.length && bytes[i] !== 0x3b;) {
    if (bytes[i] === 0x21) i = blocks(i + 2);
    else if (bytes[i] === 0x2c) { frames++; i = blocks(i + 11 + table(bytes[i + 9])); }
    else break;
  }
  return frames;
}
