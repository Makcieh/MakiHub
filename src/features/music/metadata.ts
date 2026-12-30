type Tags = { artist?: string; album?: string; title?: string };
const sync = (b: Uint8Array, i: number) =>
  b[i] * 2097152 + b[i + 1] * 16384 + b[i + 2] * 128 + b[i + 3];
function clean(value: string) {
  return value.split("\0")[0].trim().slice(0, 160);
}
export function parseTags(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const decoder = new TextDecoder();
  const text = (i: number, n: number) =>
    decoder.decode(bytes.subarray(i, i + n));
  const tags: Tags = {};
  if (bytes.length < 10) return tags;
  if (text(0, 3) === "ID3" && [3, 4].includes(bytes[3])) {
    const end = Math.min(bytes.length, sync(bytes, 6) + 10);
    for (let pos = 10; pos + 10 <= end;) {
      const id = text(pos, 4);
      const len =
        bytes[3] === 4 ? sync(bytes, pos + 4) : view.getUint32(pos + 4);
      pos += 10;
      if (!len || pos + len > end) break;
      const key =
        id === "TALB"
          ? "album"
          : id === "TPE1"
            ? "artist"
            : id === "TIT2"
              ? "title"
              : undefined;
      if (key && len < 4096) {
        let encoding = ["windows-1252", "utf-16le", "utf-16be", "utf-8"][
          bytes[pos]
        ];
        if (bytes[pos] === 1 && bytes[pos + 1] === 254) encoding = "utf-16be";
        if (encoding)
          tags[key] = clean(
            new TextDecoder(encoding).decode(
              bytes.subarray(pos + 1, pos + len),
            ),
          );
      }
      pos += len;
    }
  } else if (text(0, 4) === "fLaC") {
    for (let pos = 4; pos + 4 <= bytes.length;) {
      const flag = bytes[pos],
        end = pos + 4 + (view.getUint32(pos) & 0xffffff);
      if (end > bytes.length) break;
      if ((flag & 127) === 4 && end - pos >= 12) {
        let j = pos + 8 + view.getUint32(pos + 4, true);
        if (j + 4 > end) break;
        const count = view.getUint32(j, true);
        j += 4;
        for (let i = 0; i < count && j + 4 <= end; i++) {
          const len = view.getUint32(j, true);
          j += 4;
          if (j + len > end) break;
          if (len < 4096) {
            const field = text(j, len),
              sep = field.indexOf("=");
            const key = field.slice(0, sep).toLowerCase();
            if (
              sep > 0 &&
              (key === "album" || key === "artist" || key === "title")
            )
              tags[key] = clean(field.slice(sep + 1));
          }
          j += len;
        }
        break;
      }
      if (flag & 128) break;
      pos = end;
    }
  }
  return tags;
}
export async function localTags(file: File) {
  const name = file.name.replace(/\.[^.]+$/, "");
  const parts = name.split(" - ");
  const artist = parts.length > 1 ? parts.shift() : "Local audio";
  const album = parts.length > 1 ? parts.shift() : undefined;
  let tags: Tags = {};
  if (/\.(mp3|flac)$/i.test(file.name)) {
    try {
      tags = parseTags(await file.slice(0, 262144).arrayBuffer());
    } catch {
      /* A filename can stand in for unreadable tags. */
    }
  }
  return {
    title: tags.title || parts.join(" - ") || name || file.name,
    artist: tags.artist || artist || "Local audio",
    album: tags.album || album?.slice(0, 160),
  };
}
