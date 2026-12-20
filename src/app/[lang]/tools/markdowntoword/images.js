function localPath(url) {
  if (!url || /^(?:[a-z][a-z\d+.-]*:|[\\/])/i.test(url)) return "";
  try {
    const path = decodeURIComponent(url.split(/[?#]/)[0]).normalize("NFC");
    return path.split(/[\\/]/).filter(part => part && part !== ".").join("/");
  } catch {
    return "";
  }
}

export function localImage(url, files) {
  const key = localPath(url).split("/").pop();
  if (!key) return null;
  const candidates = files.filter((file) => file.name.normalize("NFC") === key);
  return candidates.length === 1 ? candidates[0] : null;
}

// A file picker supplies a basename, not the directory from the Markdown.
// Only reuse it if all requests for that name agree on the same local path.
export function unambiguousFiles(files, sources) {
  if (!files.length) return files;
  const paths = new Map();
  const conflicts = new Set();
  for (const source of sources) {
    for (const url of source?.imagePaths || []) {
      const path = localPath(url);
      if (!path) continue;
      const name = path.split("/").pop();
      if (paths.has(name) && paths.get(name) !== path) conflicts.add(name);
      paths.set(name, path);
    }
  }
  return files.filter(file => !conflicts.has(file.name.normalize("NFC")));
}

export async function readImages(files) {
  const images = new Map();
  for (const file of files) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const ext = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71
        ? "png" : bytes[0] === 255 && bytes[1] === 216 ? "jpg" : null;
      if (ext && image.naturalWidth && image.naturalHeight) {
        images.set(file, { bytes, ext, width: image.naturalWidth, height: image.naturalHeight });
      }
    } catch {
      // Leave unreadable references visible in the output and warn the user.
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return images;
}
