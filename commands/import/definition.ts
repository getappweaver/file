import type { SubcommandDefinition } from '@src/system/command-definition';

export const importDefinition = (
  prefix: string,
  alias: string,
): SubcommandDefinition => ({
  name: 'import',
  summary: 'Prepare a workspace folder to receive local browser uploads.',
  textHidden: true,
  aliases: [],
  arguments: [
    {
      name: 'dir',
      summary: 'Target directory path relative to workspace root.',
      kind: 'string',
      required: true,
      variadic: false,
    },
  ],
  options: [],
  examples: [`${prefix}${alias} import docs`],
});
