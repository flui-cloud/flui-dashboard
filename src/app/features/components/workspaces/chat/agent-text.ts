import { Component, computed, input } from '@angular/core';
import { Marked, Renderer, type Tokens } from 'marked';
import { codeBlock } from '../../../../core/utils/code-block';

const escaped = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const renderer = new Renderer();
renderer.code = codeBlock;
renderer.html = ({ text }: Tokens.HTML | Tokens.Tag) => escaped(text);
renderer.checkbox = ({ checked }: Tokens.Checkbox) => (checked ? '☑ ' : '☐ ');
/**
 * Loading a picture tells its server whatever its address says, and an agent can
 * be talked into writing one. The person sees where it leads and opens it.
 */
renderer.image = ({ href, text }: Tokens.Image) =>
  `<a href="${escaped(href)}">${escaped(text || href)}</a>`;

const reader = new Marked({ renderer, gfm: true, breaks: true, async: false });

export const agentHtml = (text: string): string => reader.parse(text) as string;

/** What an agent wrote. Angular cleans what this makes of it before it is shown. */
@Component({
  selector: 'app-agent-text',
  template: `<div class="md" [innerHTML]="html()"></div>`,
})
export class AgentText {
  readonly text = input.required<string>();
  protected readonly html = computed(() => agentHtml(this.text()));
}
