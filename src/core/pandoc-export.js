/** Browser-only, lazy Pandoc WebAssembly loader. The engine is initialized
 * once per page and reused for subsequent document conversions. */
let pandocInstancePromise = null;

async function loadPandocInstance() {
  if (!pandocInstancePromise) {
    pandocInstancePromise = (async () => {
      const wasmUrl = new URL('../../vendor/pandoc/pandoc.wasm', import.meta.url);
      const response = await fetch(wasmUrl);
      if (!response.ok) {
        throw new Error(`Could not load the Pandoc WebAssembly engine (${response.status}).`);
      }
      const wasmBinary = await response.arrayBuffer();
      const { createPandocInstance } = await import('../../vendor/pandoc/core.js');
      return createPandocInstance(wasmBinary);
    })().catch(error => {
      // Permit a retry after a transient network or initialization failure.
      pandocInstancePromise = null;
      throw error;
    });
  }
  return pandocInstancePromise;
}

export async function convertPandocMarkdown(markdown, options, files = {}) {
  const pandoc = await loadPandocInstance();
  return pandoc.convert(options, String(markdown ?? ''), files);
}

/** Test helper: reset the page-local engine cache without touching the DOM. */
export function resetPandocInstanceForTests() {
  pandocInstancePromise = null;
}
