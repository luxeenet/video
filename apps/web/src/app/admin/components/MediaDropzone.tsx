'use client';

import { useEffect, useRef, useState } from 'react';
import { UploadCloud, Film, Image as ImageIcon, Sparkles, X, CheckCircle2 } from 'lucide-react';

interface MediaDropzoneProps {
  label: string;
  hint: string;
  accept: string;
  kind: 'video' | 'image' | 'animated';
  file: File | null;
  existingUrl?: string | null;
  onChange: (file: File | null) => void;
  required?: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function MediaDropzone({
  label,
  hint,
  accept,
  kind,
  file,
  existingUrl,
  onChange,
  required,
}: MediaDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const skipLargeVideoPreview = kind === 'video' && Boolean(file && file.size > 50 * 1024 * 1024);

  useEffect(() => {
    if (!file || skipLargeVideoPreview) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, skipLargeVideoPreview]);

  const activePreview = previewUrl || existingUrl || null;
  const isVideoPreview =
    kind === 'video' ||
    Boolean(file?.type.startsWith('video/')) ||
    Boolean(!file && existingUrl && /\.(mp4|webm)(\?|$)/i.test(existingUrl));

  const Icon = kind === 'video' ? Film : kind === 'animated' ? Sparkles : ImageIcon;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) onChange(dropped);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-gray-800">
          {label}
          {required && <span className="ml-1 text-red-500">*</span>}
        </label>
        {file && (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              if (inputRef.current) inputRef.current.value = '';
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 hover:text-red-600"
          >
            <X className="h-3 w-3" />
            Remove
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={(e) => onChange(e.target.files?.[0] || null)}
        className="hidden"
      />

      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`group relative overflow-hidden rounded-xl border-2 border-dashed transition-all cursor-pointer ${
          dragging
            ? 'border-blue-500 bg-blue-50/70'
            : activePreview
              ? 'border-gray-200 bg-gray-50 hover:border-blue-400'
              : 'border-gray-300 bg-gray-50/60 hover:border-blue-400 hover:bg-blue-50/30'
        }`}
      >
        {activePreview || skipLargeVideoPreview ? (
          <div className="relative">
            <div className="aspect-video w-full bg-gray-900 overflow-hidden">
              {skipLargeVideoPreview ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-white">
                  <Film className="h-8 w-8 text-blue-400" />
                  <p className="max-w-full truncate text-xs font-medium">{file?.name}</p>
                  <p className="text-[11px] text-gray-400">
                    {file ? `${formatBytes(file.size)} • Ready to upload` : 'Ready to upload'}
                  </p>
                </div>
              ) : isVideoPreview && activePreview ? (
                <video
                  src={activePreview}
                  controls={kind === 'video'}
                  autoPlay={kind === 'animated'}
                  loop={kind === 'animated'}
                  muted={kind === 'animated'}
                  playsInline
                  onClick={(e) => {
                    if (kind === 'video') e.stopPropagation();
                  }}
                  className="h-full w-full object-contain"
                />
              ) : activePreview ? (
                <img src={activePreview} alt={label} className="h-full w-full object-cover" />
              ) : null}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-gray-200 bg-white px-3 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate font-medium text-gray-800">
                  {file ? file.name : 'Current uploaded media'}
                </span>
                {file && <span className="shrink-0 text-gray-400">({formatBytes(file.size)})</span>}
              </div>
              <span className="shrink-0 font-medium text-blue-600 group-hover:underline">Replace</span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center px-4 py-7 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-gray-200 text-gray-500 group-hover:text-blue-600 group-hover:border-blue-200 transition-colors">
              <Icon className="h-5 w-5" />
            </div>
            <p className="mt-2.5 text-xs font-medium text-gray-800">
              <span className="text-blue-600">Click to select</span> or drag & drop
            </p>
            <p className="mt-1 text-[11px] text-gray-500">{hint}</p>
            <UploadCloud className="mt-2 h-4 w-4 text-gray-300" />
          </div>
        )}
      </div>
    </div>
  );
}

