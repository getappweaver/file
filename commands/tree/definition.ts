import type { SubcommandDefinition } from '@src/system/command-definition';

export const treeDefinition = (
  prefix: string,
  alias: string,
): SubcommandDefinition => ({
  name: 'tree',
  webSessionRestore: true,
  summary:
    'Print a text tree of the workspace (depth, folder, extension filter). Web UI loads folders lazily.',
  aliases: [],
  arguments: [
    {
      name: 'rest',
      summary:
        'Optional max depth, target directory (relative), and other tree tokens.',
      kind: 'string',
      required: false,
      variadic: true,
    },
  ],
  options: [
    {
      name: 'ext',
      summary: 'Comma-separated extensions (e.g. ts,tsx or .ts,.tsx).',
      flag: '--ext',
      kind: 'string',
      required: false,
    },
    {
      name: 'expanded',
      summary: 'Web UI internal state for lazily expanded folders.',
      flag: '--expanded',
      kind: 'string',
      required: false,
    },
    {
      name: 'reveal',
      summary: 'Web UI internal path to scroll into view after refresh.',
      flag: '--reveal',
      kind: 'string',
      required: false,
    },
    {
      name: 'includeIgnored',
      summary: 'Include gitignored and build-ignored files recursively.',
      flag: '--include-ignored',
      kind: 'boolean',
      required: false,
    },
  ],
  examples: [
    `${prefix}${alias} tree`,
    `${prefix}${alias} tree 0`,
    `${prefix}${alias} tree 3 src`,
    `${prefix}${alias} tree plugins --ext ts`,
    `${prefix}${alias} tree --ext ts,tsx`,
  ],
  webWidget: {
    placement: 'header',
    surface: 'timeline_singleton',
    label: 'Tree',
    modalTitle: 'Workspace tree',
    icon: '/plugins/file/commands/tree/renderers/tree.svg',
  },
});
