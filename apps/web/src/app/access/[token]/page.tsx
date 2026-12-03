import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import type { VideoDetailDTO } from '@ppv/shared';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { WatchClient } from '@/app/watch/[slug]/WatchClient';
import { apiFetch } from '@/lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Private Viewing Access',
  robots: { index: false, follow: false },
};

export default async function PrivateAccessTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const cookieStore = await cookies();

  let accessData: { videoId: string; videoSlug: string; videoTitle: string; purchaseReference: string } | null = null;
  try {
    const res = await apiFetch<{
      data: { videoId: string; videoSlug: string; videoTitle: string; purchaseReference: string };
    }>(`/api/v1/access/token/${encodeURIComponent(token)}`, {
      isServer: true,
      cookieHeader: cookieStore.toString(),
    });
    accessData = res.data;
  } catch {
    accessData = null;
  }

  if (!accessData) {
    return (
      <>
        <Navbar />
        <main className="mx-auto w-full max-w-md flex-1 px-4 py-16 text-center">
          <h1 className="text-lg font-bold text-white">Access Link Invalid or Revoked</h1>
          <p className="mt-2 text-sm text-zinc-400">
            This private viewing link is no longer valid. Try recovering your purchase with your reference number.
          </p>
          <Link
            href="/access"
            className="mt-5 inline-flex rounded-full bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            Recover Access
          </Link>
        </main>
        <Footer />
      </>
    );
  }

  const videoRes = await apiFetch<{ data: VideoDetailDTO }>(
    `/api/v1/videos/${encodeURIComponent(accessData.videoSlug)}`,
    { isServer: true }
  );

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-6 sm:px-6 space-y-5">
        <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 px-4 py-2.5 text-xs text-blue-200">
          Private Viewing Session • Purchase Reference: <strong className="text-white">{accessData.purchaseReference}</strong>
        </div>
        <WatchClient video={{ ...videoRes.data, hasAccess: true }} initialAccessToken={token} />
      </main>
      <Footer />
    </>
  );
}
