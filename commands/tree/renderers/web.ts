import { resolve } from 'path';

import { WEB_FRAGMENT_MAX_BYTES } from '@src/web/fragment-protocol';
import { registerWebFragment } from '@src/web/fragments';
import type { WebAction, WebNode, WebNodeRoot } from '@src/web/ui-schema';
import { stack, textNode } from '@src/web/widgets';

import {
  openSurfaceMenuButton,
  openTimelineAction,
  renderFileBreadcrumb,
} from '../../shared/web-breadcrumb';

import {
  compareWorkspaceTreeRows,
  type ListWorkspaceDirectoryResult,
  type WorkspaceGitStatusDecoration,
  type WorkspaceTreeListRow,
} from '../workspace-tree';

import { filePluginTreeStylesheet } from './stylesheet';

type TreeRefreshActionProps = {
  commandAlias: string;
  rest: string[];
  extOption: string | null;
  expandedPaths: Set<string>;
  revealPath: string | null;
  includeIgnored: boolean;
};

function encodedExpandedPaths(expandedPaths: Set<string>): string | null {
  if (expandedPaths.size === 0) {
    return null;
  }

  return encodeURIComponent(JSON.stringify([...expandedPaths].sort()));
}

function treeRefreshAction(props: TreeRefreshActionProps): WebAction {
  const arguments_ = { rest: props.rest };
  const options: Record<string, unknown> = {};
  const expanded = encodedExpandedPaths(props.expandedPaths);

  if (props.extOption !== null) {
    options.ext = props.extOption;
  }

  if (expanded !== null) {
    options.expanded = expanded;
  }

  if (props.revealPath !== null) {
    options.reveal = props.revealPath;
  }

  if (props.includeIgnored) {
    options.includeIgnored = true;
  }

  return {
    type: 'command',
    command: props.commandAlias,
    subcommand: 'tree',
    arguments: arguments_,
    options,
    recordInTimeline: false,
  };
}

function hideInlineFormAction(targetId: string): WebAction {
  return { type: 'hideReveal', targetId };
}

type ViewFileActionProps = {
  commandAlias: string;
  relativePosix: string;
  previousDir: string;
};

function viewFileAction(props: ViewFileActionProps): WebAction {
  const arguments_ = { path: props.relativePosix };

  return {
    type: 'command',
    command: props.commandAlias,
    subcommand: 'view',
    arguments: arguments_,
    options: {
      previousDir: props.previousDir,
    },
    recordInTimeline: false,
  };
}

type DownloadFileActionProps = {
  commandAlias: string;
  relativePosix: string;
};

function downloadFileAction({
  commandAlias,
  relativePosix,
}: DownloadFileActionProps): WebAction {
  return {
    type: 'clientAction',
    action: 'web.downloadCommand',
    payload: {
      command: commandAlias,
      subcommand: 'export',
      arguments: { path: relativePosix },
      options: {},
    },
  };
}

function copyPathAction(text: string): WebAction {
  return {
    type: 'clientAction',
    action: 'clipboard.writeText',
    payload: { text },
  };
}

type UploadFolderActionProps = {
  commandAlias: string;
  targetDir: string;
  displayPath: string;
  extOption: string | null;
  expandedPaths: Set<string>;
  includeIgnored: boolean;
};

function uploadFolderAction({
  commandAlias,
  targetDir,
  displayPath,
  extOption,
  expandedPaths,
  includeIgnored,
}: UploadFolderActionProps): WebAction {
  const nextExpanded = expandedPathsForReveal({
    current: expandedPaths,
    revealPath: `${targetDir}/_`,
  });

  const refreshOptions: Record<string, unknown> = {};
  const expanded = encodedExpandedPaths(nextExpanded);

  if (extOption !== null) {
    refreshOptions.ext = extOption;
  }

  if (expanded !== null) {
    refreshOptions.expanded = expanded;
  }

  if (includeIgnored) {
    refreshOptions.includeIgnored = true;
  }

  return {
    type: 'clientAction',
    action: 'web.uploadCommand',
    payload: {
      command: commandAlias,
      subcommand: 'import',
      arguments: { dir: targetDir },
      options: {},
      multiple: true,
      refresh: {
        command: commandAlias,
        subcommand: 'tree',
        arguments: {
          rest: displayPath === '.' ? [] : [displayPath],
        },
        options: refreshOptions,
        revealPathOption: 'reveal',
      },
    },
  };
}

type ViewDiffActionProps = {
  commandAlias: string;
  relativePosix: string;
  previousDir: string;
};

function viewDiffAction(props: ViewDiffActionProps): WebAction {
  return {
    type: 'command',
    command: props.commandAlias,
    subcommand: 'diff',
    arguments: { path: props.relativePosix },
    options: {
      previousDir: props.previousDir,
    },
    recordInTimeline: false,
  };
}

function viewTimelineDiffAction(props: ViewDiffActionProps): WebAction {
  return {
    type: 'command',
    command: props.commandAlias,
    subcommand: 'diff',
    arguments: { path: props.relativePosix },
    options: {
      previousDir: props.previousDir,
      timeline: true,
    },
    recordInTimeline: false,
    surface: 'timeline',
  };
}

function viewHistoryAction(props: {
  commandAlias: string;
  relativePosix: string;
}): WebAction {
  return {
    type: 'command',
    command: props.commandAlias,
    subcommand: 'history',
    arguments: props.relativePosix === '.' ? {} : { path: props.relativePosix },
    options: {},
  };
}

function searchFormAction(props: {
  commandAlias: string;
  displayPath: string;
  extOption: string | null;
}): WebAction {
  const options: Record<string, string> = {};

  if (props.displayPath !== '.') {
    options.path = props.displayPath;
  }

  if (props.extOption !== null) {
    options.ext = props.extOption;
  }

  return {
    type: 'command',
    command: props.commandAlias,
    subcommand: 'search',
    arguments: {},
    options,
    presentation: 'form',
  };
}

function searchFormButton(action: WebAction): WebNode {
  return {
    type: 'element',
    tag: 'button',
    props: {
      label: 'Advanced search',
      action,
      stopPropagation: true,
      className: 'web-file-advanced-search-button',
    },
  };
}

function newFileButton(action: WebAction): WebNode {
  return {
    type: 'element',
    tag: 'button',
    props: {
      label: 'Create file here',
      action,
      stopPropagation: true,
      className: 'web-file-new-file',
    },
  };
}

function newFolderButton(action: WebAction): WebNode {
  return {
    type: 'element',
    tag: 'button',
    props: {
      label: 'Create folder here',
      action,
      stopPropagation: true,
      className: 'web-file-new-folder',
    },
  };
}

function timelineDiffButton(
  action: WebAction,
  storyTargetId?: string,
): WebNode {
  return {
    type: 'element',
    tag: 'button',
    props: {
      label: 'Show folder diff',
      action,
      stopPropagation: true,
      className: 'web-file-timeline-diff-button',
      ...(storyTargetId ? { storyTargetId } : {}),
    },
  };
}

function historyButton(action: WebAction, storyTargetId?: string): WebNode {
  return {
    type: 'element',
    tag: 'button',
    props: {
      label: 'View history',
      action,
      stopPropagation: true,
      className: 'web-file-history-button',
      ...(storyTargetId ? { storyTargetId } : {}),
    },
  };
}

const TREE_LINK_BUTTON_CLASS = 'web-tree-link';

function treeLinkButton(props: {
  label: string;
  action: WebAction;
  variant: 'dir' | 'file' | 'nav';
  className?: string;
  storyTargetId?: string;
}): WebNode {
  const variantClass =
    props.variant === 'dir'
      ? 'web-tree-link-dir'
      : props.variant === 'file'
        ? 'web-tree-link-file'
        : 'web-tree-link-nav';

  return {
    type: 'element',
    tag: 'button',
    props: {
      label: props.label,
      action: props.action,
      stopPropagation: true,
      className: `${TREE_LINK_BUTTON_CLASS} ${variantClass}${props.className ? ` ${props.className}` : ''}`,
      ...(props.storyTargetId ? { storyTargetId: props.storyTargetId } : {}),
    },
  };
}

function treeGitStatusBadge(props: {
  status: WorkspaceGitStatusDecoration;
  action: WebAction | null;
  storyTargetId?: string;
}): WebNode {
  if (props.action !== null) {
    return {
      type: 'element',
      tag: 'button',
      props: {
        label: props.status.label,
        action: props.action,
        stopPropagation: true,
        className: `web-tree-git-badge web-tree-git-badge-button web-tree-git-${props.status.kind} web-tree-git-scope-${props.status.scope}`,
        ...(props.storyTargetId ? { storyTargetId: props.storyTargetId } : {}),
      },
    };
  }

  return {
    type: 'element',
    tag: 'badge',
    props: {
      label: props.status.label,
      className: `web-tree-git-badge web-tree-git-${props.status.kind} web-tree-git-scope-${props.status.scope}`,
    },
  };
}

function fileTreeItemId(relativePosix: string): string {
  return `file-tree-item-${relativePosix.replace(/[^a-zA-Z0-9_-]+/g, '_')}`;
}

const FILE_TREE_FORM_KINDS = [
  'create-file',
  'create-folder',
  'rename',
  'delete',
] as const;

type FileTreeFormKind = (typeof FILE_TREE_FORM_KINDS)[number];

function fileTreeRevealId(kind: FileTreeFormKind): string {
  return `file-tree-form-${kind}`;
}

function fileTreeStoryTargetId(
  kind: 'open' | 'diff',
  relativePosix: string,
): string {
  return `file-tree-${kind}-${relativePosix.replace(/[^a-zA-Z0-9_-]+/g, '_')}`;
}

function parentDir(relativePosix: string): string {
  const index = relativePosix.lastIndexOf('/');

  return index === -1 ? '.' : relativePosix.slice(0, index);
}

function expandedPathsForReveal(props: {
  current: Set<string>;
  revealPath: string;
}): Set<string> {
  const next = new Set(props.current);
  const parts = props.revealPath.split('/').filter((part) => part.length > 0);

  for (let index = 1; index < parts.length; index++) {
    next.add(parts.slice(0, index).join('/'));
  }

  return next;
}

function treeMutationOptions(props: {
  displayPath: string;
  extOption: string | null;
  expandedPaths: Set<string>;
}): Record<string, string> {
  const options: Record<string, string> = {
    treeDir: props.displayPath,
  };

  const expanded = encodedExpandedPaths(props.expandedPaths);

  if (props.extOption !== null) {
    options.ext = props.extOption;
  }

  if (expanded !== null) {
    options.expanded = expanded;
  }

  return options;
}

function fileTreeFormAction(props: {
  kind: FileTreeFormKind;
  path: string;
  name: string | null;
  expandedPaths: Set<string>;
}): WebAction {
  const { kind, path, name, expandedPaths } = props;
  const create = kind === 'create-file' || kind === 'create-folder';

  const expanded = encodedExpandedPaths(
    expandedPathsForReveal({
      current: expandedPaths,
      revealPath: create ? path : parentDir(path),
    }),
  );

  return {
    type: 'reveal',
    targetId: fileTreeRevealId(kind),
    form: {
      arguments: create ? { dir: path } : { path },
      options: expanded === null ? {} : { expanded },
      values: kind === 'rename' && name !== null ? { name } : {},
      label: create
        ? `Create ${kind === 'create-folder' ? 'folder' : 'file'} in ${path}/`
        : kind === 'rename'
          ? `Rename ${path}`
          : `Delete ${path}?`,
    },
  };
}

function buildFileTreeForm(props: {
  kind: FileTreeFormKind;
  commandAlias: string;
  options: Record<string, string>;
}): WebNode {
  const { kind, commandAlias, options } = props;
  const revealId = fileTreeRevealId(kind);
  const deleting = kind === 'delete';
  const subcommand = kind === 'rename' || deleting ? kind : 'create';

  return {
    type: 'element',
    tag: 'form',
    props: {
      className: `web-form web-form--stacked web-file-tree-inline-form${deleting ? ' web-file-tree-delete-form' : ''}`,
      revealId,
      hiddenUntilRevealed: true,
      requiresRevealFormInput: true,
      action: {
        type: 'command',
        command: commandAlias,
        subcommand,
        arguments: {},
        options: {
          ...options,
          ...(kind === 'create-folder' ? { folder: true } : {}),
        },
        recordInTimeline: false,
      },
    },
    children: [
      ...(deleting
        ? []
        : [
            {
              type: 'element' as const,
              tag: 'textField' as const,
              props: {
                formFieldName: 'name',
                inputPlaceholder:
                  kind === 'create-folder' ? 'folder-name' : 'filename.ext',
                autoFocus: true as const,
              },
            },
          ]),
      {
        type: 'element',
        tag: 'row',
        props: { className: 'web-form__actions', gap: 'sm' },
        children: [
          {
            type: 'element',
            tag: 'button',
            props: {
              label: deleting
                ? 'Delete'
                : kind === 'rename'
                  ? 'Rename'
                  : 'Create',
              htmlType: 'submit',
              ...(deleting ? { className: 'web-file-tree-delete-submit' } : {}),
            },
          },
          {
            type: 'element',
            tag: 'button',
            props: {
              label: 'Close',
              className: 'web-button',
              action: hideInlineFormAction(revealId),
            },
          },
        ],
      },
    ],
  };
}

function fileTreeRowActionsMenu(props: {
  row: WorkspaceTreeListRow;
  commandAlias: string;
  displayPath: string;
  workspaceRoot: string | null;
  extOption: string | null;
  expandedPaths: Set<string>;
  includeIgnored: boolean;
}): WebNode {
  const {
    row,
    commandAlias,
    displayPath,
    workspaceRoot,
    extOption,
    expandedPaths,
    includeIgnored,
  } = props;

  const formAction = (kind: FileTreeFormKind) =>
    fileTreeFormAction({
      kind,
      path: row.relativePosix,
      name: row.name,
      expandedPaths,
    });

  return {
    type: 'element',
    tag: 'overflowMenu',
    props: {
      label: '⋮',
      buttonVariant: 'icon',
      className: 'web-file-tree-row-menu',
      storyTargetId: `file-tree-row-actions-${row.relativePosix}`,
    },
    children: [
      ...(row.isDirectory
        ? [
            {
              type: 'element' as const,
              tag: 'menuItem' as const,
              props: {
                label: 'Create file here…',
                action: formAction('create-file'),
              },
            },
            {
              type: 'element' as const,
              tag: 'menuItem' as const,
              props: {
                label: 'Create folder here…',
                action: formAction('create-folder'),
              },
            },
            {
              type: 'element' as const,
              tag: 'menuItem' as const,
              props: {
                label: 'Upload here…',
                action: uploadFolderAction({
                  commandAlias,
                  targetDir: row.relativePosix,
                  displayPath,
                  extOption,
                  expandedPaths,
                  includeIgnored,
                }),
              },
            },
            ...(!includeIgnored
              ? [
                  {
                    type: 'element' as const,
                    tag: 'menuItem' as const,
                    props: {
                      label: 'Show ignored files',
                      action: treeRefreshAction({
                        commandAlias,
                        rest: [row.relativePosix],
                        extOption,
                        expandedPaths: new Set(),
                        revealPath: null,
                        includeIgnored: true,
                      }),
                    },
                  },
                ]
              : []),
          ]
        : [
            {
              type: 'element' as const,
              tag: 'menuItem' as const,
              props: {
                label: 'Download',
                action: downloadFileAction({
                  commandAlias,
                  relativePosix: row.relativePosix,
                }),
              },
            },
          ]),
      {
        type: 'element',
        tag: 'menuItem',
        props: {
          label: 'Copy relative path',
          action: copyPathAction(row.relativePosix),
        },
      },
      ...(workspaceRoot !== null
        ? [
            {
              type: 'element' as const,
              tag: 'menuItem' as const,
              props: {
                label: 'Copy full path',
                action: copyPathAction(
                  resolve(workspaceRoot, row.relativePosix),
                ),
              },
            },
          ]
        : []),
      {
        type: 'element',
        tag: 'menuItem',
        props: {
          label: 'Rename…',
          action: formAction('rename'),
        },
      },
      ...(row.isDirectory
        ? [
            {
              type: 'element' as const,
              tag: 'menuItem' as const,
              props: {
                label: 'Search here…',
                action: searchFormAction({
                  commandAlias,
                  displayPath: row.relativePosix,
                  extOption,
                }),
              },
            },
          ]
        : []),
      {
        type: 'element',
        tag: 'menuItem',
        props: {
          label: 'Check diff',
          action: row.isDirectory
            ? viewTimelineDiffAction({
                commandAlias,
                relativePosix: row.relativePosix,
                previousDir: displayPath,
              })
            : viewDiffAction({
                commandAlias,
                relativePosix: row.relativePosix,
                previousDir: displayPath,
              }),
        },
      },
      {
        type: 'element',
        tag: 'menuItem',
        props: {
          label: 'Check history',
          action: viewHistoryAction({
            commandAlias,
            relativePosix: row.relativePosix,
          }),
        },
      },
      ...(!row.isDirectory
        ? [
            {
              type: 'element' as const,
              tag: 'menuItem' as const,
              props: {
                label: 'Open in timeline',
                action: openTimelineAction({
                  commandAlias,
                  subcommand: 'view',
                  arguments_: { path: row.relativePosix },
                  options: { previousDir: displayPath },
                }),
              },
            },
          ]
        : []),
      {
        type: 'element',
        tag: 'menuItem',
        props: {
          label: 'Delete…',
          className: 'web-file-tree-delete-menu-item',
          action: formAction('delete'),
        },
      },
    ],
  };
}

function fileTreeSummaryLine(params: {
  row: WorkspaceTreeListRow;
  commandAlias: string;
  displayPath: string;
  workspaceRoot: string | null;
  extOption: string | null;
  expandedPaths: Set<string>;
  revealPath: string | null;
  includeIgnored: boolean;
}): WebNode {
  const {
    row,
    commandAlias,
    displayPath,
    workspaceRoot,
    extOption,
    expandedPaths,
    revealPath,
    includeIgnored,
  } = params;

  const action = row.isDirectory
    ? treeRefreshAction({
        commandAlias,
        rest: [row.relativePosix],
        extOption,
        expandedPaths: new Set(),
        revealPath: null,
        includeIgnored,
      })
    : viewFileAction({
        commandAlias,
        relativePosix: row.relativePosix,
        previousDir: displayPath,
      });

  const linkLabel = row.isDirectory ? `${row.name}/` : row.name;

  const gitClassName = row.git
    ? `web-tree-link-git web-tree-link-git-${row.git.kind}`
    : undefined;

  const gitBadgeAction =
    row.git !== null && !row.isDirectory && row.git.scope === 'file'
      ? viewDiffAction({
          commandAlias,
          relativePosix: row.relativePosix,
          previousDir: displayPath,
        })
      : null;

  return {
    type: 'element',
    tag: 'row',
    props: {
      align: 'start',
      itemAlign: 'center',
      className: `web-file-tree-line${row.git ? ` web-file-tree-line-git web-file-tree-line-git-${row.git.kind}` : ''}`,
      ...(row.relativePosix === revealPath
        ? { scrollIntoViewOnMount: true }
        : {}),
    },
    children: [
      {
        type: 'element',
        tag: 'row',
        props: {
          className: 'web-file-tree-link-wrap',
          fill: true,
        },
        children: [
          treeLinkButton({
            label: linkLabel,
            action,
            variant: row.isDirectory ? 'dir' : 'file',
            className: gitClassName,
            storyTargetId: fileTreeStoryTargetId('open', row.relativePosix),
          }),
        ],
      },
      ...(row.git
        ? [
            treeGitStatusBadge({
              status: row.git,
              action: gitBadgeAction,
              storyTargetId:
                gitBadgeAction === null
                  ? undefined
                  : fileTreeStoryTargetId('diff', row.relativePosix),
            }),
          ]
        : []),
      fileTreeRowActionsMenu({
        row,
        commandAlias,
        displayPath,
        workspaceRoot,
        extOption,
        expandedPaths,
        includeIgnored,
      }),
    ],
  };
}

type ReadTreeDirectoryProps = {
  dir: string;
  signal: AbortSignal;
  includeIgnored: boolean;
};

type FileTreePageContext = {
  commandAlias: string;
  displayPath: string;
  workspaceRoot: string | null;
  extOption: string | null;
  expandedPaths: Set<string>;
  revealPath: string | null;
  includeIgnored: boolean;
  readDirectory:
    | ((
        props: ReadTreeDirectoryProps,
      ) => Promise<Extract<ListWorkspaceDirectoryResult, { type: 'ok' }>>)
    | null;
  inlineRows: WorkspaceTreeListRow[] | null;
};

type FileTreePageRequest = {
  context: FileTreePageContext;
  dir: string;
  after: WorkspaceTreeListRow | null;
};

function directoryFragment({
  context,
  dir,
  after,
}: FileTreePageRequest): WebNode {
  const readDirectory = context.readDirectory;

  if (!readDirectory) {
    return stack(
      (context.inlineRows ?? [])
        .filter((row) => parentDir(row.relativePosix) === dir)
        .map((row) => fileTreeRow(context, row)),
      'xs',
    );
  }

  const fragmentId = registerWebFragment(async (signal) => {
    const { rows } = await readDirectory({
      dir,
      signal,
      includeIgnored: context.includeIgnored,
    });

    return { nodes: fileTreePage({ context, dir, after, rows }) };
  });

  return {
    type: 'element',
    tag: 'fragment',
    props: {
      fragmentId,
      ...(after
        ? { label: 'Load more' }
        : { fragmentAutoLoad: true, label: 'Load folder' }),
      lazyLoadingLabel: 'Loading folder…',
    },
  };
}

function showIgnoredFragment({
  context,
  dir,
}: {
  context: FileTreePageContext;
  dir: string;
}): WebNode {
  const readDirectory = context.readDirectory!;

  const unlockedContext: FileTreePageContext = {
    ...context,
    includeIgnored: true,
  };

  const fragmentId = registerWebFragment(async (signal) => {
    const { rows } = await readDirectory({
      dir,
      signal,
      includeIgnored: true,
    });

    return {
      nodes: fileTreePage({
        context: unlockedContext,
        dir,
        after: null,
        rows,
      }),
    };
  });

  return {
    type: 'element',
    tag: 'fragment',
    props: {
      fragmentId,
      label: 'Show ignored files',
      lazyLoadingLabel: 'Loading ignored files…',
    },
  };
}

function fileTreeRow(
  context: FileTreePageContext,
  row: WorkspaceTreeListRow,
): WebNode {
  const {
    commandAlias,
    displayPath,
    workspaceRoot,
    extOption,
    expandedPaths,
    revealPath,
    includeIgnored,
  } = context;

  return {
    type: 'element',
    tag: 'treeItem',
    props: {
      id: fileTreeItemId(row.relativePosix),
      ui: 'file-tree-item',
      ...(!row.isDirectory ? { className: 'web-file-tree-item-leaf' } : {}),
      filterText: `${row.name}\n${row.relativePosix}${row.git ? `\n${row.git.label}\n${row.git.kind}\n${row.git.scope}` : ''}`,
      filterName: row.name,
      filterPath: row.relativePosix,
      defaultExpanded:
        row.isDirectory &&
        (expandedPaths.has(row.relativePosix) ||
          revealPath?.startsWith(`${row.relativePosix}/`) === true),
      ...(row.isDirectory ? { autoLoadExpandedFragments: true as const } : {}),
    },
    children: [
      fileTreeSummaryLine({
        row,
        commandAlias,
        displayPath,
        workspaceRoot,
        extOption,
        expandedPaths,
        revealPath,
        includeIgnored,
      }),
      ...(row.isDirectory
        ? [
            {
              type: 'element' as const,
              tag: 'stack' as const,
              props: {
                gap: 'xs' as const,
                className: 'web-file-tree-children',
              },
              children: [
                directoryFragment({
                  context,
                  dir: row.relativePosix,
                  after: null,
                }),
              ],
            },
          ]
        : []),
    ],
  };
}

const FILE_TREE_PAGE_MAX_ROWS = 32;

// Leave space for the surrounding widget, and the small continuation node.
const FILE_TREE_PAGE_MAX_BYTES = Math.min(
  128 * 1024,
  WEB_FRAGMENT_MAX_BYTES - 1024,
);

function fileTreePage({
  context,
  dir,
  after,
  rows,
}: FileTreePageRequest & { rows: WorkspaceTreeListRow[] }): WebNode[] {
  const nodes: WebNode[] = [];
  let bytes = 0;
  let last = after;

  for (const row of rows) {
    if (
      after &&
      compareWorkspaceTreeRows({
        a: row,
        b: after,
        revealPath: context.revealPath,
      }) <= 0
    ) {
      continue;
    }

    if (nodes.length === FILE_TREE_PAGE_MAX_ROWS && last) {
      nodes.push(directoryFragment({ context, dir, after: last }));
      break;
    }

    const node = fileTreeRow(context, row);
    const size = Buffer.byteLength(JSON.stringify(node)) + 1;

    if (bytes + size > FILE_TREE_PAGE_MAX_BYTES && nodes.length > 0 && last) {
      nodes.push(directoryFragment({ context, dir, after: last }));
      break;
    }

    if (size > FILE_TREE_PAGE_MAX_BYTES) {
      nodes.push(textNode(`Cannot display this entry: ${row.name}`));
      nodes.push(directoryFragment({ context, dir, after: row }));
      break;
    }

    nodes.push(node);
    bytes += size;
    last = row;
  }

  if (nodes.length > 0) {
    return nodes;
  }

  if (!context.includeIgnored && after === null && context.readDirectory) {
    return [showIgnoredFragment({ context, dir })];
  }

  return [textNode('(empty directory)')];
}

type RenderFileTreeBrowserWebProps = Omit<
  FileTreePageContext,
  'displayPath'
> & {
  list: ListWorkspaceDirectoryResult;
};

export function renderFileTreeBrowserWeb(
  props: RenderFileTreeBrowserWebProps,
): WebNodeRoot {
  if (props.list.type === 'error') {
    return {
      kind: 'ui',
      version: 1,
      meta: { command: props.commandAlias, subcommand: 'tree' },
      tree: stack(
        [
          {
            type: 'element',
            tag: 'text',
            props: { tone: 'danger', whiteSpace: 'pre-wrap' },
            children: [textNode(props.list.text)],
          },
        ],
        'sm',
      ),
      stylesheets: [filePluginTreeStylesheet],
      shadowMountOverflow: 'hidden',
    };
  }

  const { rows, displayPath } = props.list;

  const openTreeOptions: Record<string, unknown> = {};

  if (props.extOption !== null) {
    openTreeOptions.ext = props.extOption;
  }

  if (props.includeIgnored) {
    openTreeOptions.includeIgnored = true;
  }

  const controlsRow: WebNode = {
    type: 'element',
    tag: 'row',
    props: {
      gap: 'sm',
      align: 'between',
      itemAlign: 'baseline',
      className: 'web-file-tree-controls',
    },
    children: [
      renderFileBreadcrumb({
        commandAlias: props.commandAlias,
        path: displayPath,
        className: 'web-file-tree-breadcrumb',
        extOption: props.extOption,
      }),
      newFileButton(
        fileTreeFormAction({
          kind: 'create-file',
          path: displayPath,
          name: null,
          expandedPaths: props.expandedPaths,
        }),
      ),
      newFolderButton(
        fileTreeFormAction({
          kind: 'create-folder',
          path: displayPath,
          name: null,
          expandedPaths: props.expandedPaths,
        }),
      ),
      searchFormButton(
        searchFormAction({
          commandAlias: props.commandAlias,
          displayPath,
          extOption: props.extOption,
        }),
      ),
      timelineDiffButton(
        viewTimelineDiffAction({
          commandAlias: props.commandAlias,
          relativePosix: displayPath,
          previousDir: displayPath,
        }),
        `file-tree-diff-${displayPath}`,
      ),
      historyButton(
        viewHistoryAction({
          commandAlias: props.commandAlias,
          relativePosix: displayPath,
        }),
        `file-tree-history-${displayPath}`,
      ),
      openSurfaceMenuButton({
        commandAlias: props.commandAlias,
        subcommand: 'tree',
        arguments_: { rest: displayPath === '.' ? [] : [displayPath] },
        options: openTreeOptions,
        modalTitle:
          displayPath === '.' ? 'Workspace tree' : `Tree: ${displayPath}`,
      }),
    ],
  };

  const { list: _list, ...pageProps } = props;

  const treeBodyChildren = fileTreePage({
    context: { ...pageProps, displayPath },
    dir: displayPath,
    after: null,
    rows: props.inlineRows
      ? rows.filter((row) => parentDir(row.relativePosix) === displayPath)
      : rows,
  });

  const treeBlock: WebNode = {
    type: 'element',
    tag: 'box',
    props: {
      className: 'web-file-tree-block',
    },
    children: [
      {
        type: 'element',
        tag: 'tree',
        props: {
          gap: 'xs',
          ui: 'file-workspace-tree',
          filterable: true,
          filterPlaceholder: 'Filter loaded files',
        },
        children: treeBodyChildren,
      },
    ],
  };

  const treeLayout: WebNode = {
    type: 'element',
    tag: 'stack',
    props: {
      gap: 'md',
      className: 'web-file-tree-modal-layout',
    },
    children: [
      controlsRow,
      ...FILE_TREE_FORM_KINDS.map((kind) =>
        buildFileTreeForm({
          commandAlias: props.commandAlias,
          kind,
          options: treeMutationOptions({
            displayPath,
            extOption: props.extOption,
            expandedPaths: props.expandedPaths,
          }),
        }),
      ),
      treeBlock,
    ],
  };

  return {
    kind: 'ui',
    version: 1,
    meta: {
      command: props.commandAlias,
      subcommand: 'tree',
      arguments: { rest: displayPath === '.' ? [] : [displayPath] },
      options: openTreeOptions,
    },
    sessionRestorePayload: {
      arguments: { rest: displayPath === '.' ? [] : [displayPath] },
      options: openTreeOptions,
    },
    widgetHelp: {
      title: 'File manager',
      body: [
        'Browse project files, open markdown or code, inspect history, and jump into diffs without leaving the app.',
      ],
      stories: [
        {
          id: 'file-tree-edit-diff-markdown',
          title: 'Edit markdown and check the diff',
          description:
            'Open a markdown file from the tree, save an edit, and review the resulting diff.',
          pluginAlias: props.commandAlias,
          iconUrl: '/plugin-icons/file/commands__tree__renderers__tree.svg',
        },
        {
          id: 'file-tree-review-commit-diff',
          title: 'Review multiple file changes and commit',
          description:
            'Open a workspace diff card, review multiple changed files, and commit the selected set.',
          pluginAlias: props.commandAlias,
          iconUrl: '/plugin-icons/file/commands__tree__renderers__tree.svg',
        },
        {
          id: 'file-tree-history-commit-diff',
          title: 'Check commit history and inspect a diff',
          description:
            'Open workspace history, pick a commit, and review the files changed by that commit.',
          pluginAlias: props.commandAlias,
          iconUrl: '/plugin-icons/file/commands__tree__renderers__tree.svg',
        },
      ],
    },
    tree: treeLayout,
    stylesheets: [filePluginTreeStylesheet],
    shadowMountOverflow: 'hidden',
  };
}
