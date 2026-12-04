import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';

function isImageIcon(icon: string): boolean {
  return /^(https?:|data:image\/)/i.test(icon) || /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(icon);
}

/** Icon beside a breadcrumb name: the note emoji, an image icon, or a page glyph. */
export function BreadcrumbIcon({ icon }: { icon?: string }) {
  const value = icon?.trim() ?? '';
  if (value && isImageIcon(value)) {
    return (
      <img
        src={value}
        alt=""
        className="h-4 w-auto max-w-4 shrink-0 rounded-[3px] object-contain"
      />
    );
  }
  if (value) {
    return (
      <span className="shrink-0 text-[16px] leading-none" aria-hidden>
        {value}
      </span>
    );
  }
  return <FileText className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />;
}

export function NoteCoverBanner({
  cover,
  onUpdateCover,
}: {
  cover: string;
  onUpdateCover?: (cover: string) => void;
}) {
  const isGradient = cover.startsWith('gradient:');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  useEffect(() => {
    if (isGradient) {
      setImageUrl(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      if (!window.polymatica?.readAsset) return;
      try {
        const bytes = (await window.polymatica.readAsset(cover)) as Uint8Array;
        const blob = new Blob([bytes]);
        const url = URL.createObjectURL(blob);
        if (!cancelled) setImageUrl(url);
      } catch {
        if (!cancelled) setImageUrl(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cover, isGradient]);
  useEffect(
    () => () => {
      if (imageUrl && imageUrl.startsWith('blob:')) URL.revokeObjectURL(imageUrl);
    },
    [imageUrl]
  );
  const backgroundImage = isGradient
    ? cover.replace(/^gradient:/, '')
    : imageUrl
      ? `url("${imageUrl}")`
      : undefined;
  return (
    <div
      className="relative -mx-8 mb-6 h-44 w-[calc(100%+4rem)] overflow-hidden rounded-xl bg-cover bg-center bg-zinc-100"
      style={backgroundImage ? { backgroundImage } : undefined}
    >
      {onUpdateCover && (
        <div className="absolute right-3 top-3 flex gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateCover('')}
            className="rounded-md bg-black/40 px-2 py-1 text-xs text-white hover:bg-black/55 cursor-pointer"
          >
            Remove
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!window.polymatica) return;
              const rel = (await window.polymatica.copyAsset()) as string | null;
              if (rel) onUpdateCover(rel);
            }}
            className="rounded-md bg-black/40 px-2 py-1 text-xs text-white hover:bg-black/55 cursor-pointer"
          >
            Upload Image
          </button>
        </div>
      )}
    </div>
  );
}


