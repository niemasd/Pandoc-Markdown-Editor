# Third-party notices

## MathJax

The application bundles the MathJax 3.2.1 browser component `tex-chtml-full.js`, the TeX Physics extension, and its CommonHTML font assets. MathJax is distributed under the Apache License 2.0. The license is included at `public/vendor/mathjax/LICENSE`.

- Project: https://www.mathjax.org/
- Source: https://github.com/mathjax/MathJax
- Version bundled: 3.2.1
- License: Apache-2.0

## Citation Style Language styles and locales

The application bundles a curated collection of 15 CSL style files and 56 CSL locale files. These data files are from the official Citation Style Language project distribution and are licensed under the Creative Commons Attribution-ShareAlike 3.0 Unported license (CC BY-SA 3.0). Upstream style metadata, including author/contributor attribution, is retained in each CSL style file.

- Project: https://citationstyles.org/
- Styles: https://github.com/citation-style-language/styles
- Locales: https://github.com/citation-style-language/locales
- License: https://creativecommons.org/licenses/by-sa/3.0/

The included CSL files are style and locale data, not a CSL processing engine. The editor's current in-canvas citation formatting remains a simplified preview until a compatible citeproc runtime is added.

## Pandoc WebAssembly runtime

The application installs `pandoc-wasm` version 1.1.0 as a pinned npm dependency. It packages the official Pandoc 3.9 WebAssembly runtime and browser wrapper for local client-side Markdown conversion. Pandoc is licensed under GNU GPL version 2 or (at the user's option) any later version (`GPL-2.0-or-later`). The app's root `LICENSE` remains GPL-3.0; the dependency's own license text is copied into `vendor/pandoc/PANDOC-LICENSE` during installation/build when present.

- Project: https://github.com/pandoc/pandoc-wasm
- Package: https://www.npmjs.com/package/pandoc-wasm
- Package version: 1.1.0
- Pandoc version: 3.9
- License: GPL-2.0-or-later

## Browser WASI shim

`pandoc-wasm` depends on `@bjorn3/browser_wasi_shim` version 0.4.2. The shim provides the WASI interfaces needed by Pandoc in a browser environment. It is dual-licensed under the MIT License or Apache License 2.0. The dependency's license texts are copied into `vendor/pandoc/WASI-SHIM-LICENSE-MIT` and `vendor/pandoc/WASI-SHIM-LICENSE-APACHE` during installation/build when present.

- Project: https://github.com/bjorn3/browser_wasi_shim
- Package: https://www.npmjs.com/package/@bjorn3/browser_wasi_shim
- Package version: 0.4.2
- License: MIT OR Apache-2.0
