import katex from 'katex';
import { defineMdastPlugin } from 'satteri';

const render = (value, displayMode) =>
  katex.renderToString(value, { displayMode, throwOnError: true, strict: 'error', output: 'htmlAndMathml' });

/** Renders $inline$ and $$display$$ math at build time, so no math script ships to the browser. */
export const katexPlugin = defineMdastPlugin({
  name: 'katex',
  math(node, ctx) {
    ctx.replaceNode(node, {
      type: 'html',
      value: `<div class="math-block" role="group" aria-label="Equation" tabindex="0">${render(node.value, true)}</div>`,
    });
  },
  inlineMath(node, ctx) {
    ctx.replaceNode(node, { type: 'html', value: render(node.value, false) });
  },
});
