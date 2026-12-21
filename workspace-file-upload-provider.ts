import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

import { defineCapabilityProvider } from '@src/capabilities/types';
import { WorkspaceFileUploadV1 } from '@src/capabilities/workspace-file-upload.v1';

import { handleImportCommand } from './commands/import/handler';
import { resolveFileWorkspaceRoot } from './commands/shared/workspace-root';

function formatLocalDateFolder(now: Date): string {
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function ensureComposerUploadsDir(workspaceRoot: string): string {
  const uploadsRoot = join(workspaceRoot, '.appweaver', 'uploads');

  mkdirSync(uploadsRoot, { recursive: true });

  const gitignorePath = join(uploadsRoot, '.gitignore');

  if (!existsSync(gitignorePath)) {
    writeFileSync(gitignorePath, '*\n', 'utf8');
  }

  const dateFolder = formatLocalDateFolder(new Date());
  const dayDir = join(uploadsRoot, dateFolder);

  mkdirSync(dayDir, { recursive: true });

  return `.appweaver/uploads/${dateFolder}`;
}

export const workspaceFileUploadProvider = defineCapabilityProvider({
  contract: WorkspaceFileUploadV1,
  operations: {
    [WorkspaceFileUploadV1.operations.prepare.id]: async () => {
      const workspaceRoot = resolveFileWorkspaceRoot();
      const relativeDir = ensureComposerUploadsDir(workspaceRoot);

      const result = handleImportCommand({
        workspaceRoot,
        relativeDir,
        namingMode: 'mention-safe',
      });

      if (result.type === 'error') {
        throw new Error(result.text);
      }

      return result.handle;
    },
  },
});
