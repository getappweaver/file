import type { FileCommandAdapterParams } from '../../types/adapter-params';

import { resolveFileWorkspaceRoot } from '../shared/workspace-root';

import { handleExportCommand } from './handler';

export function adaptExportCommand(params: FileCommandAdapterParams): string {
  if (params.source !== 'web') {
    return 'Browser file download is only available in the web UI.';
  }

  const pathRaw = params.parsed.arguments.path;
  const relativePath = typeof pathRaw === 'string' ? pathRaw.trim() : '';

  if (relativePath.length === 0) {
    return 'Missing required file path argument.';
  }

  let workspaceRoot: string;

  try {
    workspaceRoot = resolveFileWorkspaceRoot();
  } catch (err) {
    return String(err instanceof Error ? err.message : err);
  }

  const result = handleExportCommand({ workspaceRoot, relativePath });

  if (result.type === 'error') {
    return result.text;
  }

  return JSON.stringify(result.handle);
}
