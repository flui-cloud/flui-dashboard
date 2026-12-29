import type { Tokens } from 'marked';

const escaped = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Code in a text written by a model, with the button that `wireMarkdown` brings to life. */
export const codeBlock = ({ text, lang }: Tokens.Code): string =>
  `<div class="md-code-block"><div class="md-code-header"><span class="md-code-lang">${escaped(lang || 'text')}</span><span class="md-copy-btn" role="button" tabindex="0">Copy</span></div><pre><code>${escaped(text)}</code></pre></div>`;
