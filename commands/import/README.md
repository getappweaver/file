# commands/import

Prepares a workspace directory to receive local browser uploads via the core opaque HTTP transfer registry (`registerWebUpload`). Validates workspace containment and symlink realpaths, sanitizes filenames, auto-renames collisions (`name (1).ext`), and writes via temporary files with atomic rename.
