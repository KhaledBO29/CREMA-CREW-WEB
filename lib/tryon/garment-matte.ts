/** Clear light background pixels that touch the outside of a clipped garment. */
export function clearGarmentBackdrop(data: Uint8ClampedArray | Uint8Array, width: number, height: number) {
  const count = width * height;
  const queue = new Int32Array(count);
  let end = 0;

  for (let index = 0; index < count; index++) {
    if (data[index * 4 + 3] === 0) queue[end++] = index;
  }

  function clearNeighbor(index: number) {
    const offset = index * 4;
    if (!data[offset + 3]) return;
    const min = Math.min(data[offset], data[offset + 1], data[offset + 2]);
    const max = Math.max(data[offset], data[offset + 1], data[offset + 2]);
    if (min < 198 || max - min > 19) return;
    data[offset + 3] = 0;
    queue[end++] = index;
  }

  for (let cursor = 0; cursor < end; cursor++) {
    const index = queue[cursor];
    const column = index % width;
    if (column > 0) clearNeighbor(index - 1);
    if (column < width - 1) clearNeighbor(index + 1);
    if (index >= width) clearNeighbor(index - width);
    if (index + width < count) clearNeighbor(index + width);
  }
}
