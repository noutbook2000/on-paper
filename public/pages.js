// A plan that comes as a PDF: its pages as pictures. What opens it is a large library, so it is fetched only when somebody brings such a file.
let library = null;
function pdfjs() {
  library ??= import('./pdfjs/pdf.js').then(
    (lib) => {
      lib.GlobalWorkerOptions.workerSrc = new URL('./pdfjs/worker.js', import.meta.url).href;
      return lib;
    },
    (e) => {
      library = null; // the next try may have a connection
      throw Object.assign(e, { why: 'away' });
    },
  );
  return library;
}
/** Whether a file is a PDF, whatever it is called. */
export async function isPdf(file) {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  return String.fromCharCode(...head).includes('%PDF-');
}

/** Opens a PDF. Fails with `why`: 'locked' when it asks for a password, 'away' when the library cannot be fetched, 'broken' for anything else. */
export async function pages(file) {
  const lib = await pdfjs(),
    task = lib.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      wasmUrl: new URL('./pdfjs/', import.meta.url).href,
      verbosity: 0,
    });
  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    task.destroy();
    const why = e.name === 'PasswordException' ? 'locked' : /worker/i.test(e.message) ? 'away' : 'broken';
    throw Object.assign(e, { why });
  }
  /** Page `n`, counted from 1, with its longer side `long` points long. `part` is the piece of it that is wanted, in shares of the page. The canvas knows in `images` where photos and scans lie on it, in shares again. */
  async function picture(n, long, [l, t, r, b] = [0, 0, 1, 1]) {
    const page = await doc.getPage(n),
      { width: w, height: h } = page.getViewport({ scale: 1 }),
      scale = long / Math.max((r - l) * w, (b - t) * h),
      canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((r - l) * w * scale));
    canvas.height = Math.max(1, Math.round((b - t) * h * scale));
    const viewport = page.getViewport({ scale, offsetX: -l * w * scale, offsetY: -t * h * scale });
    await page.render({ canvas, viewport, background: '#fff', recordImages: true }).promise;
    const at = page.imageCoordinates ?? [];
    canvas.images = [];
    // three corners of each
    for (let i = 0; i + 5 < at.length; i += 6) {
      const x = [at[i], at[i + 2], at[i + 4], at[i + 2] + at[i + 4] - at[i]],
        y = [at[i + 1], at[i + 3], at[i + 5], at[i + 3] + at[i + 5] - at[i + 1]];
      canvas.images.push([Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]);
    }
    page.cleanup();
    return canvas;
  }
  return {
    count: doc.numPages,
    /** One page, the way the table takes it. `lines` says that it is drawn anew in every size. */
    page: (n) => ({ lines: true, picture: (long, part) => picture(n, long, part) }),
    close: () => task.destroy(),
  };
}
