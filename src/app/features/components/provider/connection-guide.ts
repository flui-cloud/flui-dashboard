import type { FormGroup } from '@angular/forms';
import type { CredentialFieldDefinition } from './provider-presentation';

export interface GuideLink {
  label: string;
  url: string;
}

export interface GuideRow {
  name: string;
  value?: string;
  mark?: 'copy' | 'not';
}

export interface GuideDrawing {
  where: string;
  rows: GuideRow[];
}

export interface GuideStep {
  title: string;
  why: string;
  do: { text: string; paste?: string; link?: GuideLink }[];
  shows?: GuideDrawing;
  fields?: string[];
  optional?: boolean;
}

export interface GuideCheck {
  pattern?: string;
  example?: string;
  mistakes?: { pattern: string; says: string }[];
}

export interface GuideCommand {
  open?: GuideLink;
  does: string;
  run: string;
  finds: Record<string, string>;
}

/** How to get what a provider asks for, one page of its console at a time. */
export interface ConnectionGuide {
  needs?: string;
  steps: GuideStep[];
  checks?: Record<string, GuideCheck>;
  command?: GuideCommand;
  remove?: string;
}

/** What looks wrong in a value, or nothing. Only the provider can be sure. */
export function doubtAbout(value: string, check?: GuideCheck): string {
  if (!check || !value) return '';
  if (check.pattern && new RegExp(check.pattern).test(value)) return '';
  const mistake = check.mistakes?.find(({ pattern }) => new RegExp(pattern).test(value));
  if (mistake) return mistake.says;
  if (!check.pattern) return '';
  return check.example
    ? `This does not look right. It should look like ${check.example}`
    : 'This does not look right.';
}

/** The values a command printed, taken out of everything it printed. */
export function foundIn(output: string, command: GuideCommand): Record<string, string> {
  const values: Record<string, string> = {};
  const joined = output.replaceAll(/\r?\n/g, '');
  for (const [key, pattern] of Object.entries(command.finds)) {
    const find = new RegExp(pattern);
    const value = (find.exec(output) ?? find.exec(joined))?.[1];
    if (value) values[key] = mended(value);
  }
  return values;
}

/** A terminal can break a long line where it ends, even inside a key in JSON. */
function mended(value: string): string {
  if (!value.startsWith('{')) return value;
  const whole = value.replaceAll(/\r?\n/g, '');
  return parses(value) || !parses(whole) ? value : whole;
}

function parses(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export interface TextPart {
  text: string;
  bold: boolean;
}

/** A sentence in pieces, the labels to look for on the page apart. */
export function partsOf(text: string): TextPart[] {
  return text
    .split('**')
    .map((part, at) => ({ text: part, bold: at % 2 === 1 }))
    .filter((part) => part.text);
}

export function describes(drawing: GuideDrawing): string {
  const named = (mark: GuideRow['mark']) =>
    drawing.rows.filter((row) => row.mark === mark).map((row) => row.name);
  const copy = named('copy').join(' and ');
  const not = named('not').join(' or ');
  const except = not && `, not ${not}`;
  return `${drawing.where}. Look for ${copy || 'the page'}${except}.`;
}

export function fieldsOf(
  step: GuideStep,
  fields: CredentialFieldDefinition[],
): CredentialFieldDefinition[] {
  return (step.fields ?? []).flatMap((key) => fields.find((field) => field.key === key) ?? []);
}

/** Whether every value a step cannot do without is there. */
export function filled(form: FormGroup, step: GuideStep): boolean {
  return (step.fields ?? []).every((key) => form.get(key)?.valid ?? true);
}
