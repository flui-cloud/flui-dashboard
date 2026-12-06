/** The fields of `GET /applications/:id` an export reads. */
export interface ExportedApp {
  id: string;
  name: string;
  slug: string;
  sourceType: string;
  sourceConfig?: Record<string, unknown> | null;
  imageRef?: string | null;
  catalogSlug?: string | null;
}

/** `GET /variables/applications/:id`: plain values, and the names of the secret ones. */
export interface ExportedVariables {
  data: Record<string, string>;
  sensitiveKeys: string[];
  pendingKeys?: string[];
}

export type ExportOrigin =
  | { kind: 'catalog'; slug: string }
  | { kind: 'repository'; url: string | null; branch: string | null; path: string | null }
  | { kind: 'image'; image: string }
  | { kind: 'other' };

export interface ExportEntry {
  id: string;
  name: string;
  origin: ExportOrigin;
  /** Plain values, exported as they are. */
  variables: Array<[string, string]>;
  /** Secret names: their values never leave the space, they are set again. */
  secrets: string[];
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

export function originOf(app: ExportedApp): ExportOrigin {
  if (app.catalogSlug) return { kind: 'catalog', slug: app.catalogSlug };
  const source = app.sourceConfig ?? {};
  if (app.sourceType === 'git_build') {
    return {
      kind: 'repository',
      url: text(source['gitUrl']),
      branch: text(source['branch']),
      path: text(source['subPath']),
    };
  }
  const image = text(app.imageRef) ?? text(source['imageRef']);
  if (app.sourceType === 'docker_image' && image) return { kind: 'image', image };
  return { kind: 'other' };
}

export function exportEntry(app: ExportedApp, vars: ExportedVariables | null): ExportEntry {
  const secretNames = new Set([...(vars?.sensitiveKeys ?? []), ...(vars?.pendingKeys ?? [])]);
  return {
    id: app.id,
    name: app.name,
    origin: originOf(app),
    variables: Object.entries(vars?.data ?? {})
      .filter(([name]) => !secretNames.has(name))
      .sort(([a], [b]) => a.localeCompare(b)),
    secrets: [...secretNames].sort((a, b) => a.localeCompare(b)),
  };
}

/** How the application comes back on a Flui of one's own, in one line. */
export function howBack(origin: ExportOrigin): string {
  switch (origin.kind) {
    case 'catalog':
      return `Install "${origin.slug}" from the catalog.`;
    case 'repository':
      return `Deploy the repository${origin.url ? ` ${origin.url}` : ''}${
        origin.branch ? `, branch ${origin.branch}` : ''
      }${origin.path ? `, folder ${origin.path}` : ''}: its flui.yaml comes with it.`;
    case 'image':
      return `Deploy the image ${origin.image}.`;
    default:
      return 'Deploy it again the way you first did.';
  }
}

/** The notes a guest downloads: everything needed to bring the space back on their own Flui. */
export function exportNotes(entries: readonly ExportEntry[], at: Date): string {
  const lines = [
    '# Your Flui demo applications',
    '',
    `Exported ${at.toISOString().slice(0, 10)}. Install Flui: https://flui.cloud/#install`,
    'Secret values are not exported: set them again where you deploy.',
    'Database dumps are downloaded separately, one file per database.',
  ];
  for (const e of entries) {
    lines.push('', `## ${e.name}`, '', howBack(e.origin));
    if (e.variables.length) {
      lines.push('', 'Variables:', '', '```');
      for (const [name, value] of e.variables) lines.push(`${name}=${value}`);
      lines.push('```');
    }
    if (e.secrets.length) {
      lines.push('', `Secrets to set again: ${e.secrets.join(', ')}`);
    }
  }
  return lines.join('\n') + '\n';
}
