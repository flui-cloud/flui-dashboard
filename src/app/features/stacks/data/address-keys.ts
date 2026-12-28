const quoted = (text: string): string => `'${text.replaceAll("'", String.raw`'\''`)}'`;

/** One line for a shell, with the key where the browser would send it. */
export const curlOf = (url: string, cookie: string): string =>
  `curl -H ${quoted(`Cookie: ${cookie}`)} ${quoted(url)}`;
