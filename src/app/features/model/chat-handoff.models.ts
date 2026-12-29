const TURNS = 3;
const ASKED_MAX = 600;
const ANSWERED_MAX = 1_500;

const cut = (text: string, most: number): string => {
  const plain = text.trim();
  return plain.length > most ? `${plain.slice(0, most).trimEnd()}…` : plain;
};

/**
 * The end of a conversation, as the person would tell it. What was answered is
 * marked as such: it can quote a log, which is not the person speaking.
 */
export function handoffOfChat(
  messages: readonly { role: string; content?: string | null }[],
): { title: string; text: string } | null {
  const said = messages.filter((m) => m.content?.trim());
  const asked = said.filter((m) => m.role === 'user');
  if (!asked.length) return null;
  const from = said.indexOf(asked[Math.max(0, asked.length - TURNS)]);
  const told = said
    .slice(from)
    .map((m) =>
      m.role === 'user'
        ? `I asked: ${cut(m.content!, ASKED_MAX)}`
        : `Flui answered: "${cut(m.content!, ANSWERED_MAX)}"`,
    );
  return {
    title: cut(asked[asked.length - 1].content!.replace(/\s+/g, ' '), 80),
    text: [
      'I was talking with the assistant of Flui, where my apps run.',
      ...told,
      'Go on from here. Use the flui tools to look at how things are now, and ask me before you change anything.',
    ].join('\n'),
  };
}
