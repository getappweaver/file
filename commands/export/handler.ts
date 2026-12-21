import { existsSync, realpathSync, statSync } from 'fs';
import { basename, isAbsolute, relative, resolve } from 'path';

import type { WebTransferDownloadHandle } from '@src/web/transfer-protocol';
import { registerWebDownload } from '@src/web/transfers';

export type FileExportResult =
  | {
      type: 'ok';
      handle: WebTransferDownloadHandle;
    }
  | {
      type: 'error';
      text: string;
    };

type HandleExportCommandProps = {
  workspaceRoot: string;
  relativePath: string;
};

type ResolveContainedFileProps = {
  workspaceRoot: string;
  relativePath: string;
};

function isUnderRoot(root: string, target: string): boolean {
  const under = relative(root, target);

  return !(under === '..' || under.startsWith('..') || isAbsolute(under));
}

function resolveContainedFile({
  workspaceRoot,
  relativePath,
}: ResolveContainedFileProps):
  | {
      type: 'ok';
      realPath: string;
      filename: string;
      byteLength: number;
      mimeType: string;
    }
  | { type: 'error'; text: string } {
  const rel = relativePath.trim();

  if (rel.length === 0) {
    return { type: 'error', text: 'Missing file path.' };
  }

  const candidateAbs = resolve(workspaceRoot, rel);

  if (!isUnderRoot(workspaceRoot, candidateAbs)) {
    return { type: 'error', text: 'Path escapes workspace.' };
  }

  if (!existsSync(candidateAbs)) {
    return { type: 'error', text: `Not found: ${rel}` };
  }

  let realRoot: string;
  let realPath: string;

  try {
    realRoot = realpathSync(workspaceRoot);
    realPath = realpathSync(candidateAbs);
  } catch {
    return { type: 'error', text: `Not found: ${rel}` };
  }

  if (!isUnderRoot(realRoot, realPath)) {
    return { type: 'error', text: 'Path escapes workspace.' };
  }

  let st: ReturnType<typeof statSync>;

  try {
    st = statSync(realPath);
  } catch {
    return { type: 'error', text: `Not found: ${rel}` };
  }

  if (!st.isFile()) {
    return { type: 'error', text: `Not a file: ${rel}` };
  }

  const filename = basename(candidateAbs);
  const bunFile = Bun.file(realPath);
  const mimeType = bunFile.type || 'application/octet-stream';

  return {
    type: 'ok',
    realPath,
    filename,
    byteLength: st.size,
    mimeType,
  };
}

export function handleExportCommand({
  workspaceRoot,
  relativePath,
}: HandleExportCommandProps): FileExportResult {
  const resolved = resolveContainedFile({ workspaceRoot, relativePath });

  if (resolved.type === 'error') {
    return resolved;
  }

  const transferId = registerWebDownload((signal) => {
    signal.throwIfAborted();

    const current = resolveContainedFile({ workspaceRoot, relativePath });

    if (current.type === 'error') {
      throw new Error(current.text);
    }

    return {
      filename: current.filename,
      mimeType: current.mimeType,
      body: Bun.file(current.realPath),
      byteLength: current.byteLength,
    };
  });

  return {
    type: 'ok',
    handle: {
      transferId,
      filename: resolved.filename,
      mimeType: resolved.mimeType,
      byteLength: resolved.byteLength,
    },
  };
}
