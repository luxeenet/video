'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Rocket, Loader2, Check } from 'lucide-react';
import type { PlatformTemplateId } from '@ppv/shared';
import { CreatorShell } from '../../CreatorShell';
import { apiFetch } from '@/lib/api';
import { TEMPLATE_CATALOG } from '@/lib/templates';

export default function NewCreatorPlatformPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [templateId, setTemplateId] = useState<PlatformTemplateId>('cinema-dark');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ data: { id: string } }>('/api/v1/creator/platforms', {
        method: 'POST',
        body: JSON.stringify({
          name,
          ...(slug.trim() ? { slug: slug.trim() } : {}),
          ...(description.trim() ? { description: description.trim() } : {}),
          templateId,
        }),
      });
      router.push(`/creator/platforms/${res.data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch platform');
      setLoading(false);
    }
  };

  return (
    <CreatorShell>
      <h1 className="text-xl font-bold text-white">Launch New Video Platform</h1>
      <p className="mt-1 text-xs text-zinc-400">
        Choose a storefront template and your platform link. Payments and video hosting are pre-configured automatically.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 max-w-3xl space-y-6">
        <div className="rounded-2xl border border-white/10 bg-[#12151b] p-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-300">Platform Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Seal Studio"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300">
                Custom Link Slug (Optional)
              </label>
              <div className="mt-1.5 flex items-center rounded-lg border border-white/10 bg-[#181c24] px-3">
                <span className="text-xs text-zinc-500 mr-1">/</span>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="h-10 w-full bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">Short Description (Optional)</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What kind of videos do you publish?"
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#181c24] p-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-3">
          <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wide">
            Choose Storefront Template
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TEMPLATE_CATALOG.map((tpl) => {
              const selected = templateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplateId(tpl.id)}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    selected
                      ? 'border-blue-500 bg-blue-500/10 ring-1 ring-blue-500'
                      : 'border-white/10 bg-[#12151b] hover:border-white/25'
                  }`}
                >
                  <div className={`h-24 w-full rounded-xl border border-white/10 p-2.5 ${tpl.previewBg} flex flex-col justify-between`}>
                    <div className="flex items-center justify-between">
                      <span className={`h-2 w-2 rounded-full ${tpl.accentDot}`} />
                      <span className="rounded bg-black/30 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                        {tpl.badge}
                      </span>
                    </div>
                    <div className="flex gap-1.5 w-full">
                      <span className="h-4 w-1/3 rounded bg-current opacity-20" />
                      <span className="h-4 w-1/3 rounded bg-current opacity-20" />
                      <span className="h-4 w-1/3 rounded bg-current opacity-20" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">{tpl.name}</span>
                    {selected && <Check className="h-4 w-4 text-blue-400" />}
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-blue-400">{tpl.tagline}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{tpl.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
          Launch Platform Now
        </button>
      </form>
    </CreatorShell>
  );
}

