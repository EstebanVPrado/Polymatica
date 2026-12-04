import {
  attachmentDetail,
  parseChatDropPayload,
  CHAT_DROP_MIME,
  CHAT_DROP_TEXT_PREFIX,
  type ChatAttachment,
} from '@shared/types';

function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  const mb = size / (1024 * 1024);
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
}

export function isAttachDrag(data: DataTransfer | null): boolean {
  if (!data) return false;
  const types = Array.from(data.types);
  return types.includes(CHAT_DROP_MIME) || types.includes('Files');
}

export function attachmentsFromTransfer(data: DataTransfer): ChatAttachment[] {
  const custom = data.getData(CHAT_DROP_MIME);
  const plain = data.getData('text/plain');
  const payload =
    (custom ? parseChatDropPayload(custom) : null) ||
    (plain.startsWith(CHAT_DROP_TEXT_PREFIX) ? parseChatDropPayload(plain) : null);
  if (payload) {
    return [
      {
        id: `vault:${payload.id}`,
        kind: payload.kind,
        name: payload.name,
        detail: attachmentDetail(payload.kind, payload.name),
        fileId: payload.id,
        icon: payload.icon,
      },
    ];
  }

  const files: File[] = [];
  const items = Array.from(data.items ?? []);
  if (items.length > 0) {
    for (const item of items) {
      if (item.kind !== 'file') continue;
      const entry = item.webkitGetAsEntry?.();
      if (entry?.isDirectory) continue;
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  } else {
    files.push(...Array.from(data.files));
  }

  return files.map((file) => {
    const base = attachmentDetail('file', file.name || 'File');
    const size = formatBytes(file.size);
    return {
      id: `os:${file.name}:${file.size}:${file.lastModified}`,
      kind: 'file' as const,
      name: file.name || 'File',
      detail: size ? `${base} · ${size}` : base,
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    };
  });
}
