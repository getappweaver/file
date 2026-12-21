// ---------------------------------------------------------------------------
// plugins/file/workspace-tree.ts — text tree of workspace (no DB)
// ---------------------------------------------------------------------------

import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  type Dirent,
  type Stats,
} from 'fs';
import { readdir } from 'fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'path';

import type { WorkspaceGitStatusDecoration } from './git-status';

export type { WorkspaceGitStatusDecoration } from './git-status';

const IGNORE = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.turbo',
  'bun.lock',
  '.DS_Store',
]);

const IGNORE_EXT = new Set(['.sqlite', '.sqlite-wal', '.sqlite-shm']);

function statIfExists(path: string): Stats | null {
  try {
    return statSync(path);
  } catch (err) {
    if (
      err instanceof Error &&
      'code' in err &&
      (err as { code: unknown }).code === 'ENOENT'
    ) {
      return null;
    }

    throw err;
  }
}

type IgnoreRule = {
  baseDirAbs: string;
  regex: RegExp;
  directoryOnly: boolean;
};

export type ParsedTreeCliArgs = {
  maxDepth: number;
  /** True when the user passed a numeric depth token (so `tree 0` stays flat on web). */
  maxDepthExplicit: boolean;
  targetDirRelative: string | null;
  extFilter: Set<string> | null;
  expandedPaths: Set<string>;
};

function parseExpandedPaths(raw: string): Set<string> {
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));

    if (!Array.isArray(parsed)) {
      return new Set();
    }

    return new Set(
      parsed
        .filter((value): value is string => typeof value === 'string')
        .filter((value) => value.length > 0),
    );
  } catch {
    return new Set();
  }
}

export function parseTreeCliArgs(args: string[]): ParsedTreeCliArgs {
  let maxDepth = 0;
  let maxDepthExplicit = false;
  let targetDirRelative: string | null = null;
  let extFilter: Set<string> | null = null;
  let expandedPaths = new Set<string>();

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--ext' && args[i + 1]) {
      extFilter = new Set(
        args[i + 1].split(',').map((e) => (e.startsWith('.') ? e : `.${e}`)),
      );

      i++;
    } else if (args[i] === '--expanded' && args[i + 1]) {
      expandedPaths = parseExpandedPaths(args[i + 1]);

      i++;
    } else if (!Number.isNaN(Number(args[i])) && args[i].trim() !== '') {
      maxDepth = parseInt(args[i], 10);
      maxDepthExplicit = true;
    } else {
      targetDirRelative = args[i];
    }
  }

  return {
    maxDepth,
    maxDepthExplicit,
    targetDirRelative,
    extFilter,
    expandedPaths,
  };
}

type AssertUnderWorkspaceRootProps = {
  workspaceRoot: string;
  targetDirRelative: string | null;
};

function resolveTreeTargetDir({
  workspaceRoot,
  targetDirRelative,
}: AssertUnderWorkspaceRootProps): string {
  const rootR = resolve(workspaceRoot);
  const targetR = resolve(workspaceRoot, targetDirRelative ?? '.');

  const rel = relative(rootR, targetR);

  if (rel.startsWith('..') || rel === '..') {
    throw new Error('Path escapes workspace');
  }

  if (!statSync(targetR).isDirectory()) {
    throw new Error(`Not a directory: ${targetDirRelative ?? '.'}`);
  }

  return targetR;
}

function shouldIgnore(name: string): boolean {
  if (IGNORE.has(name)) {
    return true;
  }

  const ext = name.slice(name.lastIndexOf('.'));

  return IGNORE_EXT.has(ext);
}

function escapeRegex(value: string): string {
  return value.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');
}

function compileGitignorePattern(pattern: string): RegExp {
  const normalized = pattern.startsWith('/') ? pattern.slice(1) : pattern;

  const escaped = normalized
    .replace(/\*\*/g, '::DOUBLE_STAR::')
    .replace(/\*/g, '::STAR::')
    .split('/')
    .map((part) => escapeRegex(part))
    .join('/')
    .replace(/::DOUBLE_STAR::/g, '.*')
    .replace(/::STAR::/g, '[^/]*');

  return pattern.includes('/')
    ? new RegExp(`^${escaped}(?:/.*)?$`)
    : new RegExp(`^(?:${escaped}|.*/${escaped})(?:/.*)?$`);
}

function gitignoreRulesForDir(props: {
  dirAbs: string;
  workspaceRoot: string;
}): IgnoreRule[] {
  const gitignorePath = join(props.dirAbs, '.gitignore');

  if (!existsSync(gitignorePath)) {
    return [];
  }

  const isWorkspaceRoot =
    resolve(props.dirAbs) === resolve(props.workspaceRoot);

  return readFileSync(gitignorePath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .filter((line) => !line.startsWith('!'))
    .filter((line) => !(isWorkspaceRoot && line === 'plugins/'))
    .map((line) => {
      const directoryOnly = line.endsWith('/');
      const pattern = directoryOnly ? line.slice(0, -1) : line;

      return {
        baseDirAbs: props.dirAbs,
        regex: compileGitignorePattern(pattern),
        directoryOnly,
      };
    });
}

function isIgnoredByGitignoreRules(props: {
  fullPath: string;
  isDirectory: boolean;
  rules: IgnoreRule[];
}): boolean {
  return props.rules.some((rule) => {
    if (rule.directoryOnly && !props.isDirectory) {
      return false;
    }

    const rel = relative(rule.baseDirAbs, props.fullPath).replace(/\\/g, '/');

    return rel.length > 0 && rule.regex.test(rel);
  });
}

function collectTreeLines(props: {
  workspaceRoot: string;
  dir: string;
  prefix: string;
  depth: number;
  maxDepth: number;
  extFilter: Set<string> | null;
  gitignoreRules: IgnoreRule[];
  lines: string[];
}): void {
  const { workspaceRoot, dir, prefix, depth, maxDepth, extFilter, lines } =
    props;

  if (depth > maxDepth) {
    return;
  }

  const gitignoreRules = [
    ...props.gitignoreRules,
    ...gitignoreRulesForDir({ dirAbs: dir, workspaceRoot }),
  ];

  const entries = readdirSync(dir)
    .filter((e) => {
      if (shouldIgnore(e)) {
        return false;
      }

      const fullPath = join(dir, e);
      const stat = statIfExists(fullPath);

      if (!stat) {
        return false;
      }

      const isDir = stat.isDirectory();

      if (
        isIgnoredByGitignoreRules({
          fullPath,
          isDirectory: isDir,
          rules: gitignoreRules,
        })
      ) {
        return false;
      }

      if (!isDir && extFilter) {
        const ext = e.slice(e.lastIndexOf('.'));

        return extFilter.has(ext);
      }

      return true;
    })
    .sort((a, b) => {
      const aIsDir = statIfExists(join(dir, a))?.isDirectory() ?? false;
      const bIsDir = statIfExists(join(dir, b))?.isDirectory() ?? false;

      if (aIsDir && !bIsDir) {
        return -1;
      }

      if (!aIsDir && bIsDir) {
        return 1;
      }

      return a.localeCompare(b);
    });

  entries.forEach((entry, i) => {
    const isLast = i === entries.length - 1;
    const connector = isLast ? '└── ' : '├── ';
    const childPrefix = isLast ? '    ' : '│   ';
    const fullPath = join(dir, entry);
    const stat = statIfExists(fullPath);

    if (!stat) {
      return;
    }

    const isDir = stat.isDirectory();

    lines.push(`${prefix}${connector}${entry}${isDir ? '/' : ''}`);

    if (isDir) {
      collectTreeLines({
        workspaceRoot,
        dir: fullPath,
        prefix: prefix + childPrefix,
        depth: depth + 1,
        maxDepth,
        extFilter,
        gitignoreRules,
        lines,
      });
    }
  });
}

export type BuildWorkspaceTreeProps = {
  workspaceRoot: string;
  targetDirRelative: string | null;
  maxDepth: number;
  extFilter: Set<string> | null;
};

export function buildWorkspaceTree({
  workspaceRoot,
  targetDirRelative,
  maxDepth,
  extFilter,
}: BuildWorkspaceTreeProps): string {
  const targetDir = resolveTreeTargetDir({ workspaceRoot, targetDirRelative });
  const lines: string[] = [targetDir];

  collectTreeLines({
    workspaceRoot,
    dir: targetDir,
    prefix: '',
    depth: 0,
    maxDepth,
    extFilter,
    gitignoreRules: [],
    lines,
  });

  return lines.join('\n');
}

export type WorkspaceTreeListRow = {
  name: string;
  relativePosix: string;
  isDirectory: boolean;
  git: WorkspaceGitStatusDecoration | null;
};

export type ListWorkspaceDirectoryResult =
  | { type: 'ok'; rows: WorkspaceTreeListRow[]; displayPath: string }
  | { type: 'error'; text: string };

type ListWorkspaceDirectoryEntriesProps = {
  workspaceRoot: string;
  targetDirRelative: string | null;
  extFilter: Set<string> | null;
  revealPath: string | null;
  gitDecorations: Map<string, WorkspaceGitStatusDecoration>;
  includeIgnored: boolean;
};

function resolveWebTreeDir(props: ListWorkspaceDirectoryEntriesProps): string {
  const dir = resolveTreeTargetDir(props);
  const rel = relative(realpathSync(props.workspaceRoot), realpathSync(dir));

  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error('Path escapes workspace');
  }

  return dir;
}

type RenderDirectoryRowsProps = {
  source: ListWorkspaceDirectoryEntriesProps;
  dir: string;
  entries: Dirent[];
};

function renderDirectoryRows({
  source,
  dir,
  entries,
}: RenderDirectoryRowsProps): Extract<
  ListWorkspaceDirectoryResult,
  { type: 'ok' }
> {
  const root = resolve(source.workspaceRoot);
  const displayPath = relative(root, dir).split(sep).join('/') || '.';
  const gitignoreRules: IgnoreRule[] = [];

  if (!source.includeIgnored) {
    let ancestor = root;

    for (const segment of [
      '.',
      ...relative(root, dir).split(sep).filter(Boolean),
    ]) {
      ancestor = join(ancestor, segment);

      gitignoreRules.push(
        ...gitignoreRulesForDir({ dirAbs: ancestor, workspaceRoot: root }),
      );
    }
  }

  const rows = entries.flatMap((entry): WorkspaceTreeListRow[] => {
    const isDirectory = entry.isDirectory();
    const fullPath = join(dir, entry.name);
    const dot = entry.name.lastIndexOf('.');
    const ext = dot < 0 ? '' : entry.name.slice(dot);

    if (
      (!isDirectory && !entry.isFile()) ||
      entry.name === '.git' ||
      entry.name === '.DS_Store' ||
      (!source.includeIgnored &&
        (shouldIgnore(entry.name) ||
          isIgnoredByGitignoreRules({
            fullPath,
            isDirectory,
            rules: gitignoreRules,
          }))) ||
      (!isDirectory && source.extFilter !== null && !source.extFilter.has(ext))
    ) {
      return [];
    }

    const relativePosix = relative(root, fullPath).split(sep).join('/');

    return [
      {
        name: entry.name,
        relativePosix,
        isDirectory,
        git: source.gitDecorations.get(relativePosix) ?? null,
      },
    ];
  });

  rows.sort((a, b) =>
    compareWorkspaceTreeRows({ a, b, revealPath: source.revealPath }),
  );

  return { type: 'ok', rows, displayPath };
}

type CompareWorkspaceTreeRowsProps = {
  a: WorkspaceTreeListRow;
  b: WorkspaceTreeListRow;
  revealPath: string | null;
};

export function compareWorkspaceTreeRows({
  a,
  b,
  revealPath,
}: CompareWorkspaceTreeRowsProps): number {
  const isReveal = (row: WorkspaceTreeListRow) =>
    revealPath === row.relativePosix ||
    revealPath?.startsWith(`${row.relativePosix}/`) === true;

  return (
    Number(isReveal(b)) - Number(isReveal(a)) ||
    Number(b.isDirectory) - Number(a.isDirectory) ||
    a.name.localeCompare(b.name) ||
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  );
}

export function listWorkspaceDirectoryEntries(
  props: ListWorkspaceDirectoryEntriesProps,
): ListWorkspaceDirectoryResult {
  try {
    const dir = resolveWebTreeDir(props);

    return renderDirectoryRows({
      source: props,
      dir,
      entries: readdirSync(dir, { withFileTypes: true }),
    });
  } catch (err) {
    return {
      type: 'error',
      text: String(err instanceof Error ? err.message : err),
    };
  }
}

export async function readWorkspaceDirectoryEntries(
  props: ListWorkspaceDirectoryEntriesProps,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const dir = resolveWebTreeDir(props);
  const entries = await readdir(dir, { withFileTypes: true });
  signal.throwIfAborted();

  return renderDirectoryRows({ source: props, dir, entries });
}
