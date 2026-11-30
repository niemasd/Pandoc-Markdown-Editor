import { escapeHtml, encodeBase64Utf8, decodeBase64Utf8 } from './utils.js';

/** Strip a single surrounding Pandoc/LaTeX math wrapper before reapplying the
 * requested output mode. This avoids nested delimiters from pasted source. */
export function normalizeMathSource(input) {
  let source = String(input ?? '').trim();
  const wrappers = [
    /^\\\[([\s\S]*?)\\\]$/,
    /^\\\(([\s\S]*?)\\\)$/,
    /^\$\$([\s\S]*?)\$\$$/,
    /^(?<!\$)\$(?!\$)([^\n]*?)\$(?!\$)$/
  ];
  for (const wrapper of wrappers) {
    const match = source.match(wrapper);
    if (match) { source = match[1].trim(); break; }
  }
  return source;
}

/**
 * Produces a stable, serializable math node. The LaTeX itself remains in a
 * data attribute and is the only value serialized back into Markdown.
 */
export function mathNodeHtml(latex, display = false, delimiter = display ? '$$' : '$') {
  const tag = display ? 'div' : 'span';
  const cls = display ? 'pme-math pme-math-display' : 'pme-math';
  const safeDelimiter = escapeHtml(delimiter);
  return `<${tag} class="${cls}" contenteditable="false" data-latex="${encodeBase64Utf8(latex)}" data-math-delimiter="${safeDelimiter}" data-math-rendered="false"><span class="math-fallback">${escapeHtml(latex)}</span></${tag}>`;
}

export function mathBlockToHtml(latex, delimiter = '$$') {
  return mathNodeHtml(latex, true, delimiter);
}

/**
 * Typesets the editor's math nodes with the locally bundled MathJax build.
 * It never scans or rewrites the Markdown source; the encoded LaTeX remains
 * the source of truth and is used again on every editor render.
 */
export async function renderMathNodes(root = document) {
  const nodes = [...root.querySelectorAll('[data-latex]:not([data-math-rendered="true"]):not([data-math-rendering="true"])')];
  if (!nodes.length) return { rendered: 0, errors: 0, unavailable: false };

  const runtimeScript = document.querySelector('#mathjax-runtime');
  if (typeof window.MathJax?.tex2chtmlPromise !== 'function' && runtimeScript && !runtimeScript.dataset.loaded && !runtimeScript.dataset.failed) {
    await new Promise(resolve => {
      runtimeScript.addEventListener('load', resolve, { once: true });
      runtimeScript.addEventListener('error', resolve, { once: true });
      if (runtimeScript.dataset.loaded || runtimeScript.dataset.failed) resolve();
    });
  }
  const mathJax = window.MathJax;
  if (!mathJax?.startup?.promise || typeof mathJax.tex2chtmlPromise !== 'function') {
    return { rendered: 0, errors: nodes.length, unavailable: true };
  }

  try {
    await mathJax.startup.promise;
  } catch (error) {
    console.error('MathJax failed to initialize:', error);
    return { rendered: 0, errors: nodes.length, unavailable: true };
  }

  let rendered = 0;
  let errors = 0;
  for (const node of nodes) {
    node.dataset.mathRendering = 'true';
    try {
      const latex = decodeBase64Utf8(node.dataset.latex || '');
      const display = node.classList.contains('pme-math-display');
      const output = await mathJax.tex2chtmlPromise(latex, { display });
      node.replaceChildren(output);
      node.dataset.mathRendered = 'true';
      node.removeAttribute('data-math-rendering');
      rendered++;
    } catch (error) {
      console.warn('MathJax could not render an expression:', error);
      node.dataset.mathRendered = 'true';
      node.removeAttribute('data-math-rendering');
      const fallback = document.createElement('span');
      fallback.className = 'math-fallback';
      fallback.textContent = decodeBase64Utf8(node.dataset.latex || '');
      node.replaceChildren(fallback);
      errors++;
    }
  }
  return { rendered, errors, unavailable: false };
}
