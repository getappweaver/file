import type { SubcommandDefinition } from '@src/system/command-definition';

export const exportDefinition = (
  prefix: string,
  alias: string,
): SubcommandDefinition => ({
  name: 'export',
  summary: 'Prepare a workspace file for local browser download.',
  textHidden: true,
  aliases: [],
  arguments: [
    {
      name: 'path',
      summary: 'File path relative to workspace root.',
      kind: 'string',
      required: true,
      variadic: false,
    },
  ],
  options: [],
  examples: [`${prefix}${alias} export README.md`],
});
