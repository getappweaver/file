import type { FileCommandAdapterParams } from '../../types/adapter-params';

import { resolveFileWorkspaceRoot } from '../shared/workspace-root';

import { handleImportCommand } from './handler';

export function adaptImportCommand(params: FileCommandAdapterParams): string {
  if (params.source !== 'web') {
    return 'Browser file upload is only available in the web UI.';
  }

  const dirRaw = params.parsed.arguments.dir;
  const relativeDir = typeof dirRaw === 'string' ? dirRaw.trim() : '.';

  let workspaceRoot: string;

  try {
    workspaceRoot = resolveFileWorkspaceRoot();
  } catch (err) {
    return String(err instanceof Error ? err.message : err);
  }

  const result = handleImportCommand({
    workspaceRoot,
    relativeDir,
    namingMode: 'preserve',
  });

  if (result.type === 'error') {
    return result.text;
  }

  return JSON.stringify(result.handle);
}
