import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pandocPackage = path.join(root, 'node_modules', 'pandoc-wasm');
const shimPackage = path.join(root, 'node_modules', '@bjorn3', 'browser_wasi_shim');
const output = path.join(root, 'vendor', 'pandoc');

async function assertFile(file, label) {
  try {
    await access(file);
  } catch {
    throw new Error(`Missing ${label}: ${file}. Run npm ci to install the Pandoc WASM runtime.`);
  }
}

export async function preparePandocWasmAssets() {
  const coreSource = path.join(pandocPackage, 'src', 'core.js');
  const wasmSource = path.join(pandocPackage, 'src', 'pandoc.wasm');
  const shimSource = path.join(shimPackage, 'dist');
  await Promise.all([
    assertFile(coreSource, 'Pandoc WASM JavaScript runtime'),
    assertFile(wasmSource, 'Pandoc WASM binary'),
    assertFile(path.join(shimSource, 'index.js'), 'WASI browser shim')
  ]);

  await rm(output, { recursive: true, force: true });
  await mkdir(path.join(output, 'wasi-shim'), { recursive: true });
  await cp(shimSource, path.join(output, 'wasi-shim'), { recursive: true });
  await cp(wasmSource, path.join(output, 'pandoc.wasm'));

  // The published Pandoc core imports the shim as a bare npm specifier.
  // Rewrite only that import to a relative sibling path for static hosting.
  let core = await readFile(coreSource, 'utf8');
  const importPattern = /(from\s*)(['"])@bjorn3\/browser_wasi_shim\2/;
  if (!importPattern.test(core)) {
    throw new Error('The pandoc-wasm core import layout changed; review the runtime preparation script.');
  }
  core = core.replace(importPattern, '$1"./wasi-shim/index.js"');
  await writeFile(path.join(output, 'core.js'), core, 'utf8');

  const pandocLicense = path.join(pandocPackage, 'LICENSE');
  const shimLicense = path.join(shimPackage, 'LICENSE-MIT');
  const shimApacheLicense = path.join(shimPackage, 'LICENSE-APACHE');
  for (const [source, destination] of [
    [pandocLicense, path.join(output, 'PANDOC-LICENSE')],
    [shimLicense, path.join(output, 'WASI-SHIM-LICENSE-MIT')],
    [shimApacheLicense, path.join(output, 'WASI-SHIM-LICENSE-APACHE')]
  ]) {
    try { await cp(source, destination); } catch { /* Notices remain in THIRD_PARTY_NOTICES.md. */ }
  }

  const versionFile = path.join(pandocPackage, 'pandoc-version.txt');
  try { await cp(versionFile, path.join(output, 'pandoc-version.txt')); } catch { /* Optional metadata. */ }
  return output;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const outputPath = await preparePandocWasmAssets();
    console.log(`Prepared local Pandoc WASM runtime at ${outputPath}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
