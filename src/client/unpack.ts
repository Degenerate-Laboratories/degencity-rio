/**
 * The bytes of a packed game asset (.rioped, .riomo, .rio). They are baked gzip-compressed; the OpenGame build ships
 * them already unpacked, because OpenGame refuses archives inside a game (make build-opengame). Either loads here.
 */
export async function unpack(response: Response): Promise<ArrayBuffer> {
  return unpackBytes(await response.arrayBuffer());
}

export async function unpackBytes(bytes: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  if (head[0] !== 0x1f || head[1] !== 0x8b) return bytes;
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
