// ---------------------------------------------------------------------------
// plugins/file/init.ts — FilePlugin (no SQLite)
// ---------------------------------------------------------------------------

import { basename } from 'path';

import { parsePluginPackageJson, type BotPlugin } from '@src/core/plugin';

import { handleFile } from './adapter';
import {
  getFileCommandDefinition,
  getFileHelpLines,
} from './commands/help/module';
import { fuzzyFileSearchProvider } from './fuzzy-file-search-provider';
import {
  fileResourceViewProvider,
  fileSearchProvider,
} from './search-provider';
import { fileStories } from './stories';
import { workspaceFileUploadProvider } from './workspace-file-upload-provider';
import { workspaceFileViewProvider } from './workspace-file-view-provider';

const pluginDir = import.meta.dir;
const alias = basename(pluginDir);

const filePkg = parsePluginPackageJson({ pluginDir });

if (!filePkg) {
  throw new Error(
    `File plugin: invalid or missing package.json. Required: name, version, dmBot.coreApiVersion, dmBot.description`,
  );
}

export const FilePlugin: BotPlugin = {
  identity: {
    name: filePkg.name,
    alias,
    version: filePkg.version,
    description: filePkg.description,
  },
  handler: async (args, context) =>
    handleFile({
      args,
      prefix: context.prefix,
      alias,
      source: context.source,
      jsonPayload: context.jsonPayload,
    }),
  onInit: () => {},
  helpText: (a: string, prefix: string) => [
    `Files: browse the workspace tree, inspect git history, view and edit files, upload files encrypted for another AppWeaver bot (NIP-17), and download/decrypt by naddr. Commands run immediately.`,
    '',
    `${prefix}${a} help [topic] — detailed help for a subcommand`,
    ...getFileHelpLines(prefix, a),
  ],
  commandDefinition: (prefix: string, pluginAlias: string) =>
    getFileCommandDefinition(prefix, pluginAlias),
  stories: fileStories,
  capabilityProviders: [
    fuzzyFileSearchProvider,
    workspaceFileViewProvider,
    workspaceFileUploadProvider,
    fileSearchProvider,
    fileResourceViewProvider,
  ],
};
