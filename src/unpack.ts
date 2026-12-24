// Opens a .tsk or .zip archive in memory. Both are ZIP files, and only text entries matter here.
import { strFromU8, unzipSync } from "fflate";

const TEXT = /\.(json|tsx?|jsx?|mjs|css|md|html|svg|txt)$/;
const MAX_BYTES = 60_000_000;

export function unpack(bytes: Uint8Array): Map<string, string> {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error("this file is not a ZIP archive");
  let total = 0;
  const entries = unzipSync(bytes, {
    filter: (file) => {
      if (!TEXT.test(file.name) || /(^|\/)(node_modules|__MACOSX|media)\//.test(file.name)) return false;
      total += file.originalSize;
      if (total > MAX_BYTES) throw new Error("this archive holds more than 60 MB of text");
      return true;
    },
  });
  return new Map(Object.entries(entries).map(([path, data]) => [path, strFromU8(data)]));
}
