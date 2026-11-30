import { escapeHtml, encodeBase64Utf8 } from './utils.js';

const greek = {
  alpha:'α', beta:'β', gamma:'γ', delta:'δ', epsilon:'ϵ', varepsilon:'ε', zeta:'ζ', eta:'η', theta:'θ', vartheta:'ϑ', iota:'ι', kappa:'κ', lambda:'λ', mu:'μ', nu:'ν', xi:'ξ', pi:'π', varpi:'ϖ', rho:'ρ', varrho:'ϱ', sigma:'σ', varsigma:'ς', tau:'τ', upsilon:'υ', phi:'ϕ', varphi:'φ', chi:'χ', psi:'ψ', omega:'ω', Gamma:'Γ', Delta:'Δ', Theta:'Θ', Lambda:'Λ', Xi:'Ξ', Pi:'Π', Sigma:'Σ', Upsilon:'Υ', Phi:'Φ', Psi:'Ψ', Omega:'Ω'
};
const symbols = {
  infty:'∞', partial:'∂', nabla:'∇', forall:'∀', exists:'∃', emptyset:'∅', in:'∈', notin:'∉', subset:'⊂', subseteq:'⊆', supset:'⊃', supseteq:'⊇', cup:'∪', cap:'∩', setminus:'∖', land:'∧', lor:'∨', lnot:'¬', times:'×', cdot:'·', div:'÷', pm:'±', mp:'∓', le:'≤', leq:'≤', ge:'≥', geq:'≥', neq:'≠', ne:'≠', approx:'≈', equiv:'≡', sim:'∼', cong:'≅', to:'→', rightarrow:'→', leftarrow:'←', leftrightarrow:'↔', Rightarrow:'⇒', Leftarrow:'⇐', mapsto:'↦', ell:'ℓ', hbar:'ℏ', Re:'ℜ', Im:'ℑ', angle:'∠', degree:'°', prime:'′', ldots:'…', cdots:'⋯', vdots:'⋮', ddots:'⋱', sum:'∑', prod:'∏', int:'∫', oint:'∮', sqrt:'√', langle:'⟨', rangle:'⟩', lfloor:'⌊', rfloor:'⌋', lceil:'⌈', rceil:'⌉', quad:'  ', qquad:'    ', ',':' ', ';':' ', '!':''
};
const operators = new Set(['+', '-', '=', '<', '>', '≤', '≥', '≠', '×', '÷', '·', '±', '∓', '→', '⇒', '∈', '∉', '∪', '∩', '∧', '∨', ',', ';', ':', '|', '(', ')', '[', ']', '{', '}']);

function tokenize(tex) {
  return String(tex).match(/\\[A-Za-z]+|\\.|[{}_^]|[0-9]+(?:\.[0-9]+)?|[A-Za-z]+|\s+|./gs) || [];
}

function mtag(tag, body, attrs = '') { return `<${tag}${attrs}>${body}</${tag}>`; }
function group(tag, children, attrs = '') { return mtag(tag, children.join(''), attrs); }

function texToMathML(source, display = false) {
  const tokens = tokenize(source);
  let i = 0;
  const readGroup = () => {
    if (tokens[i] === '{') { i++; const value = readSequence(true); if (tokens[i] === '}') i++; return value; }
    return [readAtom()];
  };
  const applyScripts = base => {
    let sup = null; let sub = null;
    while (tokens[i] === '^' || tokens[i] === '_') {
      const kind = tokens[i++];
      const value = readGroup().join('');
      if (kind === '^') sup = value; else sub = value;
    }
    if (sup !== null && sub !== null) return `<msubsup><mrow>${base}</mrow><mrow>${sub}</mrow><mrow>${sup}</mrow></msubsup>`;
    if (sup !== null) return `<msup><mrow>${base}</mrow><mrow>${sup}</mrow></msup>`;
    if (sub !== null) return `<msub><mrow>${base}</mrow><mrow>${sub}</mrow></msub>`;
    return base;
  };
  const readAtom = () => {
    const token = tokens[i++];
    if (token === undefined) return '';
    if (token === '{') { i--; return group('mrow', readGroup()); }
    if (token === '\\left' || token === '\\right' || token === '\\displaystyle' || token === '\\textstyle') return '';
    if (token === '\\,') return '<mspace width="0.167em"/>';
    if (token === '\\:') return '<mspace width="0.222em"/>';
    if (token === '\\;') return '<mspace width="0.278em"/>';
    if (token === '\\!') return '<mspace width="-0.167em"/>';
    if (token === '\\quad') return '<mspace width="1em"/>';
    if (token === '\\qquad') return '<mspace width="2em"/>';
    if (token === '\\frac' || token === '\\dfrac' || token === '\\tfrac') {
      const numerator = readGroup().join(''); const denominator = readGroup().join('');
      return `<mfrac><mrow>${numerator}</mrow><mrow>${denominator}</mrow></mfrac>`;
    }
    if (token === '\\sqrt') {
      let index = null;
      if (tokens[i] === '[') { i++; const value = []; while (i < tokens.length && tokens[i] !== ']') value.push(readAtom()); if (tokens[i] === ']') i++; index = value.join(''); }
      const radicand = readGroup().join('');
      return index ? `<mroot><mrow>${radicand}</mrow><mrow>${index}</mrow></mroot>` : `<msqrt><mrow>${radicand}</mrow></msqrt>`;
    }
    if (/^\\(?:text|mathrm|mathbf|mathit|mathsf|mathtt|operatorname)$/.test(token)) {
      const value = readGroup().join('').replace(/<\/?(?:mi|mn|mo|mrow)>/g, '');
      const variant = token === '\\mathbf' ? 'bold' : token === '\\mathit' ? 'italic' : token === '\\mathsf' ? 'sans-serif' : token === '\\mathtt' ? 'monospace' : 'normal';
      return `<mtext mathvariant="${variant}">${value}</mtext>`;
    }
    if (token === '\\overline' || token === '\\bar') return `<mover accent="true"><mrow>${readGroup().join('')}</mrow><mo>¯</mo></mover>`;
    if (token === '\\underline') return `<munder accentunder="true"><mrow>${readGroup().join('')}</mrow><mo>¯</mo></munder>`;
    if (token === '\\vec' || token === '\\hat' || token === '\\widehat' || token === '\\tilde' || token === '\\widetilde') {
      const accent = token.includes('hat') ? '^' : token.includes('tilde') ? '~' : token === '\\vec' ? '→' : 'ˆ';
      return `<mover accent="true"><mrow>${readGroup().join('')}</mrow><mo>${accent}</mo></mover>`;
    }
    if (token === '\\begin') {
      const env = readGroup().join('').replace(/<[^>]+>/g, '');
      return `<mtext>\\begin{${escapeHtml(env)}} …</mtext>`;
    }
    if (token.startsWith('\\')) {
      const command = token.slice(1);
      if (greek[command]) return `<mi>${greek[command]}</mi>`;
      if (symbols[command] !== undefined) {
        const symbol = symbols[command];
        if (!symbol) return '';
        return `<mo>${escapeHtml(symbol)}</mo>`;
      }
      if (command === 'limits' || command === 'nolimits' || command === 'displaystyle') return '';
      return `<mi mathvariant="normal">${escapeHtml(token)}</mi>`;
    }
    if (/^\s+$/.test(token)) return '<mspace width="0.25em"/>';
    if (/^\d/.test(token)) return `<mn>${escapeHtml(token)}</mn>`;
    if (/^[A-Za-z]+$/.test(token)) return `<mi>${escapeHtml(token)}</mi>`;
    if (operators.has(token)) return `<mo>${escapeHtml(token)}</mo>`;
    return `<mtext>${escapeHtml(token)}</mtext>`;
  };
  const readSequence = stopAtBrace => {
    const nodes = [];
    while (i < tokens.length && (!stopAtBrace || tokens[i] !== '}')) {
      const token = tokens[i];
      if (token === '^' || token === '_') break;
      const base = readAtom();
      if (base) nodes.push(applyScripts(base));
    }
    return nodes;
  };
  try { return `<math xmlns="http://www.w3.org/1998/Math/MathML" display="${display ? 'block' : 'inline'}"><mrow>${readSequence(false).join('')}</mrow></math>`; }
  catch { return null; }
}

export function mathNodeHtml(latex, display = false, delimiter = display ? '$$' : '$') {
  const math = texToMathML(latex, display);
  const source = encodeBase64Utf8(latex);
  const cls = display ? 'pme-math pme-math-display' : 'pme-math';
  const rendered = math || `<span class="math-fallback">${escapeHtml(latex)}</span>`;
  return display
    ? `<div class="${cls}" contenteditable="false" data-latex="${source}" data-math-delimiter="${delimiter}">${rendered}</div>`
    : `<span class="${cls}" contenteditable="false" data-latex="${source}" data-math-delimiter="${delimiter}">${rendered}</span>`;
}

export function mathBlockToHtml(latex, delimiter = '$$') {
  return mathNodeHtml(latex, true, delimiter);
}
