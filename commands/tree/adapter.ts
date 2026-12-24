import type { ParsedCliInvocation } from '@src/system/parser-cli';
import type { WebNodeRoot } from '@src/web/ui-schema';

import type { FileCommandAdapterParams } from '../../types/adapter-params';

import { resolveFileWorkspaceRoot } from '../shared/workspace-root';

import { collectWorkspaceGitStatusDecorations } from './git-status';
import { handleTreeCommand } from './handler';
import { renderFileTreeBrowserWeb } from './renderers/web';
import {
  listWorkspaceDirectoryEntries,
  parseTreeCliArgs,
  readWorkspaceDirectoryEntries,
} from './workspace-tree';

type RenderTreeForWebProps = {
  commandAlias: string;
  targetDirRelative: string | null;
  extOption: string | null;
  expandedOption: string | null;
  revealPath: string | null;
  includeIgnored: boolean;
};

export function renderTreeForWeb(props: RenderTreeForWebProps): WebNodeRoot {
  const merged = [
    ...(props.targetDirRelative === null ? [] : [props.targetDirRelative]),
    ...(props.extOption !== null ? ['--ext', props.extOption] : []),
    ...(props.expandedOption !== null
      ? ['--expanded', props.expandedOption]
      : []),
  ];

  const { targetDirRelative, extFilter, expandedPaths } =
    parseTreeCliArgs(merged);

  const workspaceRoot = resolveFileWorkspaceRoot();

  const source = {
    workspaceRoot,
    targetDirRelative,
    extFilter,
    revealPath: props.revealPath,
    gitDecorations: collectWorkspaceGitStatusDecorations(workspaceRoot),
    includeIgnored: props.includeIgnored,
  };

  return renderFileTreeBrowserWeb({
    commandAlias: props.commandAlias,
    workspaceRoot,
    list: listWorkspaceDirectoryEntries(source),
    extOption: props.extOption,
    expandedPaths,
    revealPath: props.revealPath,
    includeIgnored: props.includeIgnored,
    inlineRows: null,
    readDirectory: ({ dir, signal, includeIgnored }) => {
      if (resolveFileWorkspaceRoot() !== workspaceRoot) {
        throw new Error('Workspace changed; reopen the tree');
      }

      return readWorkspaceDirectoryEntries(
        { ...source, targetDirRelative: dir, includeIgnored },
        signal,
      );
    },
  });
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v));
  }

  return [];
}

export function parseTreeTokensFromParsed(parsed: ParsedCliInvocation): {
  restTokens: string[];
  extOption: string | null;
  expandedOption: string | null;
  revealOption: string | null;
  includeIgnored: boolean;
} {
  const rawRest = parsed.arguments.rest;
  const restTokens = toStringArray(rawRest);
  const extRaw = parsed.options.ext;
  const expandedRaw = parsed.options.expanded;
  const revealRaw = parsed.options.reveal;

  const extOption =
    typeof extRaw === 'string' && extRaw.trim().length > 0 ? extRaw : null;

  const expandedOption =
    typeof expandedRaw === 'string' && expandedRaw.trim().length > 0
      ? expandedRaw
      : null;

  const revealOption =
    typeof revealRaw === 'string' && revealRaw.trim().length > 0
      ? revealRaw.trim()
      : null;

  const includeIgnored = parsed.options.includeIgnored === true;

  return {
    restTokens,
    extOption,
    expandedOption,
    revealOption,
    includeIgnored,
  };
}

export function adaptTreeCommand(
  params: FileCommandAdapterParams,
): string | WebNodeRoot {
  const {
    restTokens,
    extOption,
    expandedOption,
    revealOption,
    includeIgnored,
  } = parseTreeTokensFromParsed(params.parsed);

  if (params.source === 'web') {
    return renderTreeForWeb({
      commandAlias: params.alias,
      targetDirRelative: parseTreeCliArgs(restTokens).targetDirRelative,
      extOption,
      expandedOption,
      revealPath: revealOption,
      includeIgnored,
    });
  }

  const result = handleTreeCommand({
    restTokens,
    extOption,
  });

  return result.text;
}
