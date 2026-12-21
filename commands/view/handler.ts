import { readFileSync, statSync } from 'fs';
import { relative, resolve } from 'path';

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
};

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
  };
}

export function defaultViewMaxBytes(): number {
  return DEFAULT_MAX_BYTES;
}
