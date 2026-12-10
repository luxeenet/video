'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, HardDrive, CreditCard, Film, Globe, Loader2, AlertCircle } from 'lucide-react';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface SecretField {
  isSet: boolean;
  masked: string;
}

interface AdminSettingsView {
  brandName: string;
  brandTagline: string;
  supportEmail: string;
  paymentProviderMode: 'mock' | 'sonicpesa';
  sonicpesaBaseUrl: string;
  sonicpesaApiKey: SecretField;
  sonicpesaApiSecret: SecretField;
  sonicpesaWebhookSecret: SecretField;
  storageDriver: 'local' | 'r2' | 's3';
  r2AccountId: string;
  s3Endpoint: string;
  s3Region: string;
  s3Bucket: string;
  s3AccessKeyId: SecretField;
  s3SecretAccessKey: SecretField;
  s3PublicCdnUrl: string;
  streamWatermarkText: string;
  maxUploadSizeBytes: number;
  withdrawalCommissionPercent: number;
  showCreatorCtaOnHome: boolean;
}

export default function AdminSettingsPage() {
  const [view, setView] = useState<AdminSettingsView | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandTagline, setBrandTagline] = useState('');
  const [supportEmail, setSupportEmail] = useState('');

  const [paymentProviderMode, setPaymentProviderMode] = useState<'mock' | 'sonicpesa'>('mock');
  const [sonicpesaBaseUrl, setSonicpesaBaseUrl] = useState('https://api.sonicpesa.com/api/v1');
  const [sonicpesaApiKey, setSonicpesaApiKey] = useState('');
  const [sonicpesaApiSecret, setSonicpesaApiSecret] = useState('');
  const [sonicpesaWebhookSecret, setSonicpesaWebhookSecret] = useState('');

  const [storageDriver, setStorageDriver] = useState<'local' | 'r2' | 's3'>('local');
  const [r2AccountId, setR2AccountId] = useState('');
  const [s3Endpoint, setS3Endpoint] = useState('');
  const [s3Region, setS3Region] = useState('auto');
  const [s3Bucket, setS3Bucket] = useState('');
  const [s3AccessKeyId, setS3AccessKeyId] = useState('');
  const [s3SecretAccessKey, setS3SecretAccessKey] = useState('');
  const [s3PublicCdnUrl, setS3PublicCdnUrl] = useState('');

  const [streamWatermarkText, setStreamWatermarkText] = useState('');
  const [maxUploadGb, setMaxUploadGb] = useState('5');
  const [withdrawalCommissionPercent, setWithdrawalCommissionPercent] = useState('10');
  const [showCreatorCtaOnHome, setShowCreatorCtaOnHome] = useState(true);

  const [saving, setSaving] = useState(false);
  const [testingStorage, setTestingStorage] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadSettings = () => {
    apiFetch<{ data: AdminSettingsView }>('/api/v1/admin/settings')
      .then((res) => {
        const d = res.data;
        setView(d);
        setBrandName(d.brandName || '');
        setBrandTagline(d.brandTagline || '');
        setSupportEmail(d.supportEmail || '');
        setPaymentProviderMode(d.paymentProviderMode || 'mock');
        setSonicpesaBaseUrl(d.sonicpesaBaseUrl || 'https://api.sonicpesa.com/api/v1');
        setStorageDriver(d.storageDriver || 'local');
        setR2AccountId(d.r2AccountId || '');
        setS3Endpoint(d.s3Endpoint || '');
        setS3Region(d.s3Region || 'auto');
        setS3Bucket(d.s3Bucket || '');
        setS3PublicCdnUrl(d.s3PublicCdnUrl || '');
        setStreamWatermarkText(d.streamWatermarkText || '');
        setMaxUploadGb(String(Math.max(1, Math.round((d.maxUploadSizeBytes || 5368709120) / 1073741824))));
        setWithdrawalCommissionPercent(String(d.withdrawalCommissionPercent ?? 10));
        setShowCreatorCtaOnHome(d.showCreatorCtaOnHome !== false);
        setSonicpesaApiKey('');
        setSonicpesaApiSecret('');
        setSonicpesaWebhookSecret('');
        setS3AccessKeyId('');
        setS3SecretAccessKey('');
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      await apiFetch('/api/v1/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          brandName,
          brandTagline,
          supportEmail,
          paymentProviderMode,
          sonicpesaBaseUrl,
          ...(sonicpesaApiKey ? { sonicpesaApiKey } : {}),
          ...(sonicpesaApiSecret ? { sonicpesaApiSecret } : {}),
          ...(sonicpesaWebhookSecret ? { sonicpesaWebhookSecret } : {}),
          storageDriver,
          r2AccountId,
          s3Endpoint,
          s3Region,
          s3Bucket,
          ...(s3AccessKeyId ? { s3AccessKeyId } : {}),
          ...(s3SecretAccessKey ? { s3SecretAccessKey } : {}),
          s3PublicCdnUrl,
          streamWatermarkText,
          maxUploadSizeBytes: Math.max(1, Number(maxUploadGb || '5')) * 1024 * 1024 * 1024,
          withdrawalCommissionPercent: Math.min(50, Math.max(0, Number(withdrawalCommissionPercent || '10'))),
          showCreatorCtaOnHome,
        }),
      });
      setStatusMsg({ type: 'ok', text: 'Settings encrypted and saved. Active immediately.' });
      loadSettings();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save settings' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestStorage = async () => {
    setTestingStorage(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; driver: string }>('/api/v1/admin/settings/test-storage', {
        method: 'POST',
      });
      setStatusMsg({
        type: res.ok ? 'ok' : 'err',
        text: res.ok
          ? `Storage connectivity verified (${res.driver.toUpperCase()}).`
          : 'Storage write/read check failed.',
      });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Storage test failed' });
    } finally {
      setTestingStorage(false);
    }
  };

  const webhookUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/v1/webhooks/sonicpesa` : '/api/v1/webhooks/sonicpesa';

  return (
    <AdminShell>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Platform & Integration Settings</h1>
          <p className="mt-1 text-xs text-gray-500">
            API keys and storage secrets are encrypted at rest (AES-256-GCM) and never returned in plaintext.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-6 max-w-3xl space-y-6">
        {/* Brand */}
        <section className="rounded-lg border border-gray-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
            <Globe className="h-4 w-4 text-blue-600" />
            Brand & Identity
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-gray-700">Brand Name</label>
              <input
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Support Email</label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700">Tagline</label>
            <input
              type="text"
              value={brandTagline}
              onChange={(e) => setBrandTagline(e.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
            />
          </div>
        </section>

        {/* SonicPesa */}
        <section className="rounded-lg border border-gray-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <CreditCard className="h-4 w-4 text-blue-600" />
              SonicPesa Payment Gateway (TZS)
            </div>
            <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">
              Mode: {paymentProviderMode.toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-gray-700">Gateway Mode</label>
              <select
                value={paymentProviderMode}
                onChange={(e) => setPaymentProviderMode(e.target.value as 'mock' | 'sonicpesa')}
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-2 text-sm"
              >
                <option value="mock">Mock (Dev/Testing)</option>
                <option value="sonicpesa">SonicPesa Live API</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Base API URL</label>
              <input
                type="url"
                value={sonicpesaBaseUrl}
                onChange={(e) => setSonicpesaBaseUrl(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="flex items-center justify-between text-xs font-medium text-gray-700">
                <span>X-API-KEY</span>
                {view?.sonicpesaApiKey.isSet && (
                  <span className="text-[11px] text-emerald-600">Saved ({view.sonicpesaApiKey.masked})</span>
                )}
              </label>
              <input
                type="password"
                value={sonicpesaApiKey}
                onChange={(e) => setSonicpesaApiKey(e.target.value)}
                placeholder={view?.sonicpesaApiKey.isSet ? 'Leave blank to keep existing key' : 'Enter SonicPesa API Key'}
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-medium text-gray-700">
                <span>X-API-SECRET</span>
                {view?.sonicpesaApiSecret.isSet && (
                  <span className="text-[11px] text-emerald-600">Saved ({view.sonicpesaApiSecret.masked})</span>
                )}
              </label>
              <input
                type="password"
                value={sonicpesaApiSecret}
                onChange={(e) => setSonicpesaApiSecret(e.target.value)}
                placeholder={
                  view?.sonicpesaApiSecret.isSet ? 'Leave blank to keep existing secret' : 'Enter SonicPesa API Secret'
                }
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center justify-between text-xs font-medium text-gray-700">
              <span>Webhook Secret (Optional — defaults to X-API-SECRET)</span>
              {view?.sonicpesaWebhookSecret.isSet && (
                <span className="text-[11px] text-emerald-600">Saved ({view.sonicpesaWebhookSecret.masked})</span>
              )}
            </label>
            <input
              type="password"
              value={sonicpesaWebhookSecret}
              onChange={(e) => setSonicpesaWebhookSecret(e.target.value)}
              placeholder="Optional override for X-Sonicpesa-Signature"
              className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
            />
          </div>

          <div className="rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
            <span className="font-medium text-gray-800">SonicPesa Webhook URL:</span>{' '}
            <code className="select-all font-mono text-gray-900">{webhookUrl}</code>
          </div>
        </section>

        {/* Cloudflare R2 / S3 Storage */}
        <section className="rounded-lg border border-gray-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <HardDrive className="h-4 w-4 text-blue-600" />
              Cloudflare R2 / Object Storage
            </div>
            <button
              type="button"
              onClick={handleTestStorage}
              disabled={testingStorage}
              className="inline-flex items-center gap-1.5 rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              {testingStorage && <Loader2 className="h-3 w-3 animate-spin" />}
              Test Connection
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-gray-700">Storage Driver</label>
              <select
                value={storageDriver}
                onChange={(e) => setStorageDriver(e.target.value as 'local' | 'r2' | 's3')}
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-2 text-sm"
              >
                <option value="local">Local Filesystem</option>
                <option value="r2">Cloudflare R2</option>
                <option value="s3">Generic S3</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">R2 Account ID</label>
              <input
                type="text"
                value={r2AccountId}
                onChange={(e) => setR2AccountId(e.target.value)}
                placeholder="Cloudflare Account ID"
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Bucket Name</label>
              <input
                type="text"
                value={s3Bucket}
                onChange={(e) => setS3Bucket(e.target.value)}
                placeholder="ppv-media"
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="flex items-center justify-between text-xs font-medium text-gray-700">
                <span>Access Key ID</span>
                {view?.s3AccessKeyId.isSet && (
                  <span className="text-[11px] text-emerald-600">Saved ({view.s3AccessKeyId.masked})</span>
                )}
              </label>
              <input
                type="password"
                value={s3AccessKeyId}
                onChange={(e) => setS3AccessKeyId(e.target.value)}
                placeholder={view?.s3AccessKeyId.isSet ? 'Leave blank to keep existing key' : 'R2 Access Key ID'}
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="flex items-center justify-between text-xs font-medium text-gray-700">
                <span>Secret Access Key</span>
                {view?.s3SecretAccessKey.isSet && (
                  <span className="text-[11px] text-emerald-600">Saved ({view.s3SecretAccessKey.masked})</span>
                )}
              </label>
              <input
                type="password"
                value={s3SecretAccessKey}
                onChange={(e) => setS3SecretAccessKey(e.target.value)}
                placeholder={
                  view?.s3SecretAccessKey.isSet ? 'Leave blank to keep existing secret' : 'R2 Secret Access Key'
                }
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-gray-700">Public CDN URL (Optional, for thumbnails)</label>
              <input
                type="text"
                value={s3PublicCdnUrl}
                onChange={(e) => setS3PublicCdnUrl(e.target.value)}
                placeholder="https://cdn.yourdomain.com"
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Custom S3 Endpoint (Optional override)</label>
              <input
                type="text"
                value={s3Endpoint}
                onChange={(e) => setS3Endpoint(e.target.value)}
                placeholder="Auto-built from R2 Account ID"
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Video Processing */}
        <section className="rounded-lg border border-gray-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
            <Film className="h-4 w-4 text-blue-600" />
            Video Processing
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-gray-700">Optional Visible Watermark Text</label>
              <input
                type="text"
                value={streamWatermarkText}
                onChange={(e) => setStreamWatermarkText(e.target.value)}
                placeholder="e.g. KinoStream PPV"
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Max Upload Size (GB)</label>
              <input
                type="number"
                min={1}
                max={20}
                value={maxUploadGb}
                onChange={(e) => setMaxUploadGb(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-gray-100">
            <label className="block text-xs font-medium text-gray-700">
              Creator Withdrawal Commission Fee (%)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              value={withdrawalCommissionPercent}
              onChange={(e) => setWithdrawalCommissionPercent(e.target.value)}
              className="mt-1 h-9 w-40 rounded-md border border-gray-300 px-3 text-sm"
            />
            <p className="mt-1 text-[11px] text-gray-500">
              Percentage deducted when a creator requests cash-out (0% – 50%).
            </p>
          </div>

          <div className="pt-2 border-t border-gray-100">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-800 cursor-pointer">
              <input
                type="checkbox"
                checked={showCreatorCtaOnHome}
                onChange={(e) => setShowCreatorCtaOnHome(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600"
              />
              Show &ldquo;Launch Your Own Video Platform&rdquo; banner on homepage
            </label>
          </div>
        </section>

        {statusMsg && (
          <div
            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium ${
              statusMsg.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {statusMsg.type === 'ok' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            {statusMsg.text}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          Save & Encrypt Settings
        </button>
      </form>
    </AdminShell>
  );
}
