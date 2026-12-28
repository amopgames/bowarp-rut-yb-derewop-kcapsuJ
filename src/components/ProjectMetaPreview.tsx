import { useState, useEffect } from 'react';
import { ExternalLink, Layers } from 'lucide-react';
import type { ProjectMeta } from '../shared/smartPack';

interface ProjectMetaPreviewProps {
  projectId: string | null;
  meta: ProjectMeta | null;
  loading: boolean;
  error: string | null;
}

export function ProjectMetaPreview({
  projectId,
  meta,
  loading,
  error,
}: ProjectMetaPreviewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [meta?.image, projectId]);

  if (!projectId) {
    return null;
  }

  if (loading) {
    return (
      <div className="flex items-center gap-4 border-t border-[#E2E6ED] pt-4" aria-busy="true">
        <div className="h-[68px] w-[90px] shrink-0 rounded-md bg-[#E9ECF2] animate-pulse" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-4 w-48 rounded bg-[#E9ECF2] animate-pulse" />
          <div className="h-3.5 w-64 max-w-full rounded bg-[#E9ECF2] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="border-t border-[#E2E6ED] pt-4 text-sm text-[#B91C1C]">
        <p className="font-medium">Metadata unavailable</p>
        <p className="mt-0.5 text-xs text-[#7F1D1D]">{error}</p>
      </div>
    );
  }

  if (!meta) {
    return null;
  }

  const formatStat = (n: number) => n.toLocaleString('en-US');

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-t border-[#E2E6ED] pt-4">
      <div className="relative h-[72px] w-[96px] shrink-0 overflow-hidden rounded-md border border-[#E2E6ED] bg-[#F1F3F6]">
        {!imgFailed && meta.image ? (
          <img
            src={meta.image}
            alt={`Thumbnail for ${meta.title}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#EEF0F4] to-[#E2E6ED] text-[#525B6B]">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="truncate font-display text-base font-semibold text-[#0F172A]">
            {meta.title}
          </h3>
          <a
            href={`https://scratch.mit.edu/projects/${encodeURIComponent(meta.id)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#525B6B] hover:text-[#C23822] whitespace-nowrap shrink-0 transition-colors"
            aria-label={`View ${meta.title} on Scratch`}
          >
            Scratch
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525B6B] tabular-nums">
          <span>by {meta.author}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">ID {meta.id}</span>
          {meta.views > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{formatStat(meta.views)} views</span>
            </>
          )}
          {meta.loves > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{formatStat(meta.loves)} loves</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
