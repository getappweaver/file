import { existsSync, realpathSync, renameSync, rmSync, statSync } from 'fs';
import { randomBytes } from 'node:crypto';
import { isAbsolute, join, relative, resolve } from 'path';

import {
  WEB_TRANSFER_DEFAULT_MAX_UPLOAD_BYTES,
  WEB_TRANSFER_DEFAULT_MAX_UPLOAD_FILES,
  type WebTransferUploadedFile,
  type WebTransferUploadHandle,
} from '@src/web/transfer-protocol';
import { registerWebUpload } from '@src/web/transfers';

export type FileImportResult =
  | {
      type: 'ok';
      handle: WebTransferUploadHandle;
    }
  | {
      type: 'error';
      text: string;
    };

type HandleImportCommandProps = {
  workspaceRoot: string;
  relativeDir: string;
  namingMode: 'preserve' | 'mention-safe';
};

type ResolveContainedDirProps = {
  workspaceRoot: string;
  relativeDir: string;
};

const MAX_FILENAME_LENGTH = 200;
const MAX_RENAME_ATTEMPTS = 9999;

function isUnderRoot(root: string, target: string): boolean {
  const under = relative(root, target);

  return !(under === '..' || under.startsWith('..') || isAbsolute(under));
}

function splitNameAndExtension(filename: string): {
  stem: string;
  ext: string;
} {
  const lastDot = filename.lastIndexOf('.');

  if (lastDot <= 0) {
    return { stem: filename, ext: '' };
  }

  return {
    stem: filename.slice(0, lastDot),
    ext: filename.slice(lastDot),
  };
}

export function sanitizeUploadFilename(rawName: string): string {
  const segment = rawName.split(/[/\\]/).pop() ?? '';

  const cleaned = [...segment]
    .filter((ch) => {
      const code = ch.charCodeAt(0);

      return code >= 32 && code !== 127;
    })
    .join('')
    .trim();

  if (cleaned.length === 0 || cleaned === '.' || cleaned === '..') {
    return 'upload.bin';
  }

  if (cleaned.length <= MAX_FILENAME_LENGTH) {
    return cleaned;
  }

  const { stem, ext } = splitNameAndExtension(cleaned);
  const safeExt = ext.length < MAX_FILENAME_LENGTH ? ext : '';
  const maxStem = Math.max(1, MAX_FILENAME_LENGTH - safeExt.length);

  return `${stem.slice(0, maxStem)}${safeExt}`;
}

export function sanitizeMentionSafeFilename(rawName: string): string {
  const base = sanitizeUploadFilename(rawName);
  const { stem, ext } = splitNameAndExtension(base);

  const safeStem = stem
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');

  const safeExt = ext.replace(/[^A-Za-z0-9.]+/g, '');
  const normalizedStem = safeStem.length > 0 ? safeStem : 'upload';
  const combined = `${normalizedStem}${safeExt}`;

  if (combined.length <= MAX_FILENAME_LENGTH) {
    return combined;
  }

  const maxStem = Math.max(1, MAX_FILENAME_LENGTH - safeExt.length);

  return `${normalizedStem.slice(0, maxStem)}${safeExt}`;
}

type PickAvailableTargetProps = {
  dirAbs: string;
  filename: string;
  namingMode: 'preserve' | 'mention-safe';
};

function pickAvailableTarget({
  dirAbs,
  filename,
  namingMode,
}: PickAvailableTargetProps): {
  finalName: string;
  finalAbs: string;
  renamed: boolean;
} {
  const directAbs = join(dirAbs, filename);

  if (!existsSync(directAbs)) {
    return { finalName: filename, finalAbs: directAbs, renamed: false };
  }

  const { stem, ext } = splitNameAndExtension(filename);

  for (let counter = 1; counter <= MAX_RENAME_ATTEMPTS; counter++) {
    const candidateName =
      namingMode === 'mention-safe'
        ? `${stem}-${counter}${ext}`
        : `${stem} (${counter})${ext}`;

    const candidateAbs = join(dirAbs, candidateName);

    if (!existsSync(candidateAbs)) {
      return {
        finalName: candidateName,
        finalAbs: candidateAbs,
        renamed: true,
      };
    }
  }

  const suffix = randomBytes(4).toString('hex');

  const fallbackName =
    namingMode === 'mention-safe'
      ? `${stem}-${suffix}${ext}`
      : `${stem} (${suffix})${ext}`;

  return {
    finalName: fallbackName,
    finalAbs: join(dirAbs, fallbackName),
    renamed: true,
  };
}

function resolveContainedDir({
  workspaceRoot,
  relativeDir,
}: ResolveContainedDirProps):
  | {
      type: 'ok';
      realRoot: string;
      realDirAbs: string;
      displayDir: string;
    }
  | { type: 'error'; text: string } {
  const dir = relativeDir.trim() || '.';
  const candidateAbs = resolve(workspaceRoot, dir);

  if (!isUnderRoot(workspaceRoot, candidateAbs)) {
    return { type: 'error', text: 'Path escapes workspace.' };
  }

  if (!existsSync(candidateAbs)) {
    return { type: 'error', text: `Directory not found: ${dir}` };
  }

  let realRoot: string;
  let realDirAbs: string;

  try {
    realRoot = realpathSync(workspaceRoot);
    realDirAbs = realpathSync(candidateAbs);
  } catch {
    return { type: 'error', text: `Directory not found: ${dir}` };
  }

  if (!isUnderRoot(realRoot, realDirAbs)) {
    return { type: 'error', text: 'Path escapes workspace.' };
  }

  if (!statSync(realDirAbs).isDirectory()) {
    return { type: 'error', text: `Not a directory: ${dir}` };
  }

  const displayDir = relative(realRoot, realDirAbs).replace(/\\/g, '/') || '.';

  return { type: 'ok', realRoot, realDirAbs, displayDir };
}

export function handleImportCommand({
  workspaceRoot,
  relativeDir,
  namingMode,
}: HandleImportCommandProps): FileImportResult {
  const resolved = resolveContainedDir({ workspaceRoot, relativeDir });

  if (resolved.type === 'error') {
    return resolved;
  }

  const maxBytes = WEB_TRANSFER_DEFAULT_MAX_UPLOAD_BYTES;
  const maxFiles = WEB_TRANSFER_DEFAULT_MAX_UPLOAD_FILES;

  const transferId = registerWebUpload({
    maxBytes,
    maxFiles,
    write: async ({ files, signal }) => {
      const current = resolveContainedDir({ workspaceRoot, relativeDir });

      if (current.type === 'error') {
        throw new Error(current.text);
      }

      const written: WebTransferUploadedFile[] = [];

      for (const entry of files) {
        signal.throwIfAborted();

        const sanitized =
          namingMode === 'mention-safe'
            ? sanitizeMentionSafeFilename(entry.originalName)
            : sanitizeUploadFilename(entry.originalName);

        const tempName = `.appweaver-upload-${randomBytes(8).toString('hex')}.tmp`;
        const tempAbs = join(current.realDirAbs, tempName);

        try {
          await Bun.write(tempAbs, entry.file);
          signal.throwIfAborted();

          const target = pickAvailableTarget({
            dirAbs: current.realDirAbs,
            filename: sanitized,
            namingMode,
          });

          if (!isUnderRoot(current.realRoot, target.finalAbs)) {
            throw new Error('Path escapes workspace.');
          }

          renameSync(tempAbs, target.finalAbs);

          const relPosix = relative(current.realRoot, target.finalAbs).replace(
            /\\/g,
            '/',
          );

          written.push({
            name: target.finalName,
            relativePath: relPosix,
            bytes: entry.file.size,
            renamed: target.renamed,
          });
        } catch (err) {
          rmSync(tempAbs, { force: true });
          throw err;
        }
      }

      const targetLabel =
        current.displayDir === '.' ? '.' : `${current.displayDir}/`;

      const renamedCount = written.filter((item) => item.renamed).length;

      const summary =
        written.length === 1
          ? `Uploaded ${written[0]!.name} to ${targetLabel}`
          : `Uploaded ${written.length} files to ${targetLabel}`;

      const message =
        renamedCount > 0 ? `${summary} (${renamedCount} renamed)` : summary;

      return {
        ok: true,
        files: written,
        message,
        revealPath: written[0]?.relativePath ?? null,
      };
    },
  });

  return {
    type: 'ok',
    handle: {
      transferId,
      maxBytes,
      maxFiles,
      multiple: true,
      accept: null,
    },
  };
}
