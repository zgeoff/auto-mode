// These tools open and close tabs of a browser on this machine.
const BROWSER_TOOLS: ReadonlySet<string> = new Set([
  'browser_close',
  'close_page',
  'tabs_close_mcp',
  'tabs_create_mcp',
]);

const READ_VERBS: ReadonlySet<string> = new Set(['fetch', 'get', 'list', 'read', 'search']);

// A name can join a write to the read it starts with, as in `get_or_create_label`,
// or start with a noun, as in `list_delete`. In `get_merge_request` and
// `list_push_events` the second word is a noun.
export function isReadTool(name: string): boolean {
  const words = name
    .replaceAll(/(?<=[a-z\d])(?=[A-Z])/gu, '_')
    .toLowerCase()
    .split(/[_-]/u);

  const isWrite =
    words.some((word) => /^(?:and|or|then|create|update|delete|close)$/u.test(word)) ||
    /^(?:merge|push)$/u.test(words.at(-1) ?? '');

  return BROWSER_TOOLS.has(name) || (READ_VERBS.has(words[0] ?? '') && !isWrite);
}
