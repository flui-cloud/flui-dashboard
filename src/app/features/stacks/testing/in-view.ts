/** What somebody reads without opening anything: closed details and what only a screen reader says aside. */
export function inView(root: Element): string {
  const shown = root.cloneNode(true) as Element;
  shown
    .querySelectorAll('details:not([open]) > :not(summary), .fl-sr, .hidden')
    .forEach((hidden) => hidden.remove());
  return textOf(shown);
}

/** Elements next to each other are apart on the screen, whatever the markup has between them. */
function textOf(root: Element): string {
  const texts: string[] = [];
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (nodes.nextNode()) texts.push(nodes.currentNode.textContent ?? '');
  return texts
    .join(' ')
    .replaceAll(/\s+/g, ' ')
    .replaceAll(/ (?=[.,:;)])/g, '')
    .replaceAll('( ', '(')
    .trim();
}
