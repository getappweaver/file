import { readFileSync, realpathSync, statSync } from 'fs';
import { basename, relative, resolve } from 'path';

import { registerWebDownload } from '@src/web/transfers';

const DEFAULT_MAX_BYTES = 256 * 1024;
const MAX_INLINE_IMAGE_BYTES = 1024 * 1024;

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  avif: 'image/avif',
};

const AUDIO_MIME_BY_EXT: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  m4a: 'audio/mp4',
  opus: 'audio/opus',
  aac: 'audio/aac',
  flac: 'audio/flac',
};

const VIDEO_MIME_BY_EXT: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/mp4',
  ogv: 'video/ogg',
  '3gp': 'video/3gpp',
};

export type FileViewMediaKind = 'audio' | 'video';

type MediaInfo = {
  kind: FileViewMediaKind;
  mimeType: string;
};

function mediaInfoFromPath(path: string): MediaInfo | null {
  const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  const base = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = base.lastIndexOf('.');

  if (dot < 0) {
    return null;
  }

  const ext = base.slice(dot + 1).toLowerCase();
  const audioMimeType = AUDIO_MIME_BY_EXT[ext];

  if (audioMimeType !== undefined) {
    return { kind: 'audio', mimeType: audioMimeType };
  }

  const videoMimeType = VIDEO_MIME_BY_EXT[ext];

  return videoMimeType === undefined
    ? null
    : { kind: 'video', mimeType: videoMimeType };
}

function imageMimeTypeFromPath(path: string): string | null {
  const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  const base = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = base.lastIndexOf('.');

  if (dot < 0) {
    return null;
  }

  const ext = base.slice(dot + 1).toLowerCase();

  return IMAGE_MIME_BY_EXT[ext] ?? null;
}

type HandleViewCommandProps = {
  workspaceRoot: string;
  relativePath: string;
  maxBytes: number;
};

export type FileViewOk = {
  type: 'ok';
  relativePath: string;
  content: string;
  truncated: boolean;
  binary: boolean;
  byteLength: number;
  imageMimeType: string | null;
  imageDataUrl: string | null;
  mediaKind: FileViewMediaKind | null;
  mediaMimeType: string | null;
  mediaTransferId: string | null;
  mediaFilename: string | null;
};

const NO_MEDIA = {
  mediaKind: null,
  mediaMimeType: null,
  mediaTransferId: null,
  mediaFilename: null,
} as const;

type RegisterMediaDownloadProps = {
  workspaceRoot: string;
  absPath: string;
  normalizedPath: string;
  mimeType: string;
};

function registerMediaDownload(props: RegisterMediaDownloadProps): string {
  return registerWebDownload((signal) => {
    signal.throwIfAborted();

    let realRoot: string;
    let realPath: string;

    try {
      realRoot = realpathSync(props.workspaceRoot);
      realPath = realpathSync(props.absPath);
    } catch {
      throw new Error(`Not found: ${props.normalizedPath}`);
    }

    const underReal = relative(realRoot, realPath);

    if (
      underReal === '..' ||
      underReal.startsWith('..') ||
      underReal.startsWith('/')
    ) {
      throw new Error('Path escapes workspace.');
    }

    const currentStat = statSync(realPath);

    if (!currentStat.isFile()) {
      throw new Error(`Not a file: ${props.normalizedPath}`);
    }

    return {
      filename: basename(props.absPath),
      mimeType: props.mimeType,
      body: Bun.file(realPath),
      byteLength: currentStat.size,
    };
  });
}

export type FileViewErr = {
  type: 'error';
  text: string;
};

export type FileViewResult = FileViewOk | FileViewErr;

export function handleViewCommand(
  props: HandleViewCommandProps,
): FileViewResult {
  const rel = props.relativePath.trim();

  if (rel.length === 0) {
    return { type: 'error', text: 'Missing file path.' };
  }

  const abs = resolve(props.workspaceRoot, rel);
  const under = relative(props.workspaceRoot, abs);

  if (under.startsWith('..') || under === '..') {
    return { type: 'error', text: 'Path escapes workspace.' };
  }

  let st: ReturnType<typeof statSync>;

  try {
    st = statSync(abs);
  } catch {
    return { type: 'error', text: `Not found: ${rel}` };
  }

  if (st.isDirectory()) {
    return { type: 'error', text: `Not a file: ${rel}` };
  }

  const size = st.size;
  const normalizedPath = under.replace(/\\/g, '/');
  const imageMimeType = imageMimeTypeFromPath(normalizedPath);

  if (imageMimeType !== null) {
    if (size > MAX_INLINE_IMAGE_BYTES) {
      return {
        type: 'ok',
        relativePath: normalizedPath,
        content: '',
        truncated: true,
        binary: true,
        byteLength: size,
        imageMimeType,
        imageDataUrl: null,
        ...NO_MEDIA,
      };
    }

    const buf = readFileSync(abs);

    return {
      type: 'ok',
      relativePath: normalizedPath,
      content: '',
      truncated: false,
      binary: true,
      byteLength: size,
      imageMimeType,
      imageDataUrl: `data:${imageMimeType};base64,${buf.toString('base64')}`,
      ...NO_MEDIA,
    };
  }

  const media = mediaInfoFromPath(normalizedPath);

  if (media !== null) {
    return {
      type: 'ok',
      relativePath: normalizedPath,
      content: '',
      truncated: false,
      binary: true,
      byteLength: size,
      imageMimeType: null,
      imageDataUrl: null,
      mediaKind: media.kind,
      mediaMimeType: media.mimeType,
      mediaTransferId: registerMediaDownload({
        workspaceRoot: props.workspaceRoot,
        absPath: abs,
        normalizedPath,
        mimeType: media.mimeType,
      }),
      mediaFilename: basename(abs),
    };
  }

  const buf = readFileSync(abs);
  const truncated = buf.length > props.maxBytes;
  const slice = buf.subarray(0, props.maxBytes);

  if (slice.includes(0)) {
    return {
      type: 'ok',
      relativePath: normalizedPath,
      content: '',
      truncated,
      binary: true,
      byteLength: size,
      imageMimeType: null,
      imageDataUrl: null,
      ...NO_MEDIA,
    };
  }

  const content = slice.toString('utf8');

  return {
    type: 'ok',
    relativePath: normalizedPath,
    content,
    truncated,
    binary: false,
    byteLength: size,
    imageMimeType: null,
    imageDataUrl: null,
    ...NO_MEDIA,
  };
}

export function defaultViewMaxBytes(): number {
  return DEFAULT_MAX_BYTES;
}
