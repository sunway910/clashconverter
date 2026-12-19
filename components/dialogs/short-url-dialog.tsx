'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Link2,
  Copy,
  Check,
  Loader2,
  ExternalLink,
  Shield,
  Clock,
  Trash2,
} from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { toast } from 'sonner';
import type { FormatType } from '@/lib/core/interfaces';
import { convert } from '@/lib/core';
import type { ShortUrlTtlPreset } from '@/lib/shorturl/types';
import {
  buildAllClientImportSchemes,
  buildClientImportSchemeUrl,
  buildDynamicSubscriptionUrl,
  clearShortUrlHistory,
  encodeWebShareHash,
  getShortBackendOptions,
  loadShortUrlHistory,
  requestShortUrl,
  saveShortUrlHistoryItem,
  type ShortHistoryItem,
} from '@/lib/shorturl/client';

type ShareMode = 'dynamic-sub' | 'snapshot-sub' | 'web-share';

interface ShortUrlDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  input: string;
  output: string;
  inputFormat: FormatType;
  outputFormat: FormatType;
  activeSubscriptionUrl?: string;
}

export function ShortUrlDialog({
  open,
  onOpenChange,
  input,
  output,
  inputFormat,
  outputFormat,
  activeSubscriptionUrl,
}: ShortUrlDialogProps) {
  const t = useTranslations('shortUrl');
  const locale = useLocale();

  const hasSubscriptionSource = Boolean(activeSubscriptionUrl && activeSubscriptionUrl.trim().length > 0);

  const [mode, setMode] = useState<ShareMode>(hasSubscriptionSource ? 'dynamic-sub' : 'snapshot-sub');
  const [customKey, setCustomKey] = useState('');
  const [ttl, setTtl] = useState<ShortUrlTtlPreset>('7d');
  const [backendId, setBackendId] = useState<'builtin' | 'env-myurls' | 'custom'>('builtin');
  const [customEndpoint, setCustomEndpoint] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [generatedExpiresAt, setGeneratedExpiresAt] = useState('');
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<ShortHistoryItem[]>([]);

  const [sourceSubUrl, setSourceSubUrl] = useState(activeSubscriptionUrl || '');

  const backendOptions = useMemo(() => getShortBackendOptions(), []);

  useEffect(() => {
    if (open) {
      setHistory(loadShortUrlHistory());
      setSourceSubUrl(activeSubscriptionUrl || '');
      setMode(hasSubscriptionSource ? 'dynamic-sub' : 'snapshot-sub');
      setGeneratedUrl('');
      setGeneratedExpiresAt('');
      setCopied(false);
    }
  }, [open, hasSubscriptionSource, activeSubscriptionUrl]);

  const formattedExpiry = useMemo(() => {
    if (!generatedExpiresAt) return '';
    const date = new Date(generatedExpiresAt);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }, [generatedExpiresAt, locale]);

  // Snapshot hosting requires built-in endpoint (external MyUrls only shortens URLs, not raw config text)
  const effectiveBackendId = mode === 'snapshot-sub' ? 'builtin' : backendId;

  const activeEndpoint = useMemo(() => {
    if (effectiveBackendId === 'custom') return customEndpoint.trim();
    const found = backendOptions.find((opt) => opt.id === effectiveBackendId);
    return found?.endpoint || '/api/short';
  }, [effectiveBackendId, customEndpoint, backendOptions]);

  const allClientSchemes = useMemo(() => {
    if (!generatedUrl || mode === 'web-share') return null;
    // In snapshot-sub mode (`source-nodes`) or dynamic-sub mode, append format hint for non-default clients
    const withTarget = (target: FormatType) => {
      if (target === outputFormat) return generatedUrl;
      const sep = generatedUrl.includes('?') ? '&' : '?';
      return `${generatedUrl}${sep}target=${target}`;
    };
    return {
      clash: buildAllClientImportSchemes(
        outputFormat === 'clash-meta' || outputFormat === 'clash-premium'
          ? generatedUrl
          : withTarget('clash-meta')
      ).clash,
      singBox: buildAllClientImportSchemes(
        outputFormat === 'sing-box' ? generatedUrl : withTarget('sing-box')
      ).singBox,
      loon: buildAllClientImportSchemes(
        outputFormat === 'loon' ? generatedUrl : withTarget('loon')
      ).loon,
    };
  }, [generatedUrl, mode, outputFormat]);

  const primaryClientImport = useMemo(() => {
    if (!generatedUrl || mode === 'web-share') return null;
    return buildClientImportSchemeUrl(generatedUrl, outputFormat);
  }, [generatedUrl, mode, outputFormat]);

  const handleGenerate = async () => {
    if (mode === 'dynamic-sub' && !sourceSubUrl.trim()) {
      toast.error(t('errors.missingSubUrl'));
      return;
    }

    if (mode !== 'dynamic-sub' && !output.trim()) {
      toast.error(t('errors.emptyOutput'));
      return;
    }

    if (effectiveBackendId === 'custom' && !customEndpoint.trim()) {
      toast.error(t('errors.missingEndpoint'));
      return;
    }

    setLoading(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://clashconverter.com';
      let result: { shortUrl: string; expiresAt?: string };

      if (mode === 'dynamic-sub') {
        const longUrl = buildDynamicSubscriptionUrl({
          origin,
          subscriptionUrl: sourceSubUrl.trim(),
          targetFormat: outputFormat,
        });
        result = await requestShortUrl({
          endpoint: activeEndpoint,
          longUrl,
          shortKey: customKey,
          ttl,
        });
      } else if (mode === 'web-share') {
        const shareToken = await encodeWebShareHash({
          v: 1,
          inFmt: inputFormat,
          outFmt: outputFormat,
          input,
        });
        const localePrefix = locale === 'zh' ? '/zh' : '/en';
        const webShareLongUrl = `${origin}${localePrefix}#share=${shareToken}`;

        result = await requestShortUrl({
          endpoint: activeEndpoint,
          longUrl: webShareLongUrl,
          shortKey: customKey,
          ttl,
        });
      } else {
        // Snapshot subscription mode:
        // Extract compact proxy URI links (~1-5 KB instead of ~500 KB expanded Clash ruleset YAML)
        // so upload & KV storage remain tiny while GET /s/:key serves the full Clash/Sing-Box/Loon config!
        const compactLinks =
          inputFormat === 'txt'
            ? input
            : convert(input, inputFormat, 'txt').output;

        result = await requestShortUrl({
          endpoint: '/api/short',
          sourceInput: compactLinks.trim() ? compactLinks : undefined,
          content: compactLinks.trim() ? undefined : output,
          format: outputFormat,
          shortKey: customKey,
          ttl,
        });
      }

      setGeneratedUrl(result.shortUrl);
      setGeneratedExpiresAt(result.expiresAt || '');
      const nextHistory = saveShortUrlHistoryItem({
        shortUrl: result.shortUrl,
        mode,
        format: outputFormat,
        createdAt: Date.now(),
        expiresAt: result.expiresAt,
      });
      setHistory(nextHistory);

      // Auto copy on success (matching sub-web convenience UX)
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(result.shortUrl).catch(() => undefined);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
      toast.success(t('generatedToast'));
    } catch (error) {
      const msg = error instanceof Error ? error.message : t('errors.generateFailed');
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyUrl = async (urlToCopy: string) => {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      toast.success(t('copiedToast'));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('errors.copyFailed'));
    }
  };

  const handleClearHistory = () => {
    clearShortUrlHistory();
    setHistory([]);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-neoLg border border-neo-border dark:border-neo-borderDark bg-neo-card dark:bg-neo-cardDark">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-semibold text-neo-foreground dark:text-white tracking-tight">
            <Link2 className="w-5 h-5" />
            {t('title')}
          </DialogTitle>
          <DialogDescription className="text-neo-muted dark:text-neo-mutedLight">
            {t('description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* Share Mode Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-neo-muted dark:text-neo-mutedLight uppercase tracking-wider">
              {t('modeLabel')}
            </label>
            <Select value={mode} onValueChange={(v) => setMode(v as ShareMode)}>
              <SelectTrigger className="w-full h-10 rounded-neoMd bg-neo-canvas dark:bg-neo-canvasDark border-neo-border dark:border-neo-borderDark">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dynamic-sub">{t('modes.dynamicSub')}</SelectItem>
                <SelectItem value="snapshot-sub">{t('modes.snapshotSub')}</SelectItem>
                <SelectItem value="web-share">{t('modes.webShare')}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-neo-muted dark:text-neo-mutedLight leading-relaxed">
              {mode === 'dynamic-sub' && t('modeHints.dynamicSub')}
              {mode === 'snapshot-sub' && t('modeHints.snapshotSub')}
              {mode === 'web-share' && t('modeHints.webShare')}
            </p>
          </div>

          {/* Upstream Subscription URL Input (shown in Live Dynamic Subscription mode) */}
          {mode === 'dynamic-sub' && (
            <div className="space-y-1.5">
              <label
                htmlFor="short-source-sub-url"
                className="text-xs font-medium text-neo-muted dark:text-neo-mutedLight uppercase tracking-wider"
              >
                {t('sourceSubLabel')}
              </label>
              <input
                id="short-source-sub-url"
                type="text"
                value={sourceSubUrl}
                onChange={(e) => setSourceSubUrl(e.target.value)}
                placeholder={t('sourceSubPlaceholder')}
                className="w-full h-10 px-3 text-xs sm:text-sm font-mono rounded-neoMd bg-neo-canvas dark:bg-neo-canvasDark border border-neo-border dark:border-neo-borderDark text-neo-foreground dark:text-white placeholder:text-neo-muted/60 focus:outline-none focus:ring-1 focus:ring-neo-foreground dark:focus:ring-white"
              />
            </div>
          )}

          {/* Custom Short Key & Expiration TTL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="short-custom-key"
                className="text-xs font-medium text-neo-muted dark:text-neo-mutedLight uppercase tracking-wider"
              >
                {t('customKeyLabel')}
              </label>
              <input
                id="short-custom-key"
                type="text"
                maxLength={20}
                value={customKey}
                onChange={(e) => setCustomKey(e.target.value)}
                placeholder={t('customKeyPlaceholder')}
                className="w-full h-10 px-3 text-sm rounded-neoMd bg-neo-canvas dark:bg-neo-canvasDark border border-neo-border dark:border-neo-borderDark text-neo-foreground dark:text-white placeholder:text-neo-muted/60 focus:outline-none focus:ring-1 focus:ring-neo-foreground dark:focus:ring-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neo-muted dark:text-neo-mutedLight uppercase tracking-wider flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {t('ttlLabel')}
              </label>
              <Select value={ttl} onValueChange={(v) => setTtl(v as ShortUrlTtlPreset)}>
                <SelectTrigger className="w-full h-10 rounded-neoMd bg-neo-canvas dark:bg-neo-canvasDark border-neo-border dark:border-neo-borderDark">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="24h">{t('ttlOptions.24h')}</SelectItem>
                  <SelectItem value="7d">{t('ttlOptions.7d')}</SelectItem>
                  <SelectItem value="30d">{t('ttlOptions.30d')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* MyUrls Shortener Service Selector (for URL redirect modes) */}
          {mode !== 'snapshot-sub' && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-neo-muted dark:text-neo-mutedLight uppercase tracking-wider">
                {t('backendLabel')}
              </label>
              <Select
                value={backendId}
                onValueChange={(v) => setBackendId(v as 'builtin' | 'env-myurls' | 'custom')}
              >
                <SelectTrigger className="w-full h-10 rounded-neoMd bg-neo-canvas dark:bg-neo-canvasDark border-neo-border dark:border-neo-borderDark">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {backendOptions.map((opt) => (
                    <SelectItem key={opt.id} value={opt.id}>
                      {t(`backends.${opt.labelKey}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {backendId === 'custom' && (
                <input
                  type="url"
                  value={customEndpoint}
                  onChange={(e) => setCustomEndpoint(e.target.value)}
                  placeholder="https://myurls.example.com/short"
                  className="w-full h-10 px-3 text-sm font-mono rounded-neoMd bg-neo-canvas dark:bg-neo-canvasDark border border-neo-border dark:border-neo-borderDark text-neo-foreground dark:text-white placeholder:text-neo-muted/60 focus:outline-none focus:ring-1 focus:ring-neo-foreground dark:focus:ring-white"
                />
              )}
            </div>
          )}

          {/* Privacy Notice */}
          <div className="flex items-start gap-2.5 p-3 rounded-neoMd bg-neo-canvas/70 dark:bg-neo-canvasDark/70 border border-neo-border dark:border-neo-borderDark text-xs text-neo-muted dark:text-neo-mutedLight">
            <Shield className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
            <span>{t('privacyNotice')}</span>
          </div>

          {/* Primary Generate Button */}
          <Button
            onClick={handleGenerate}
            disabled={loading}
            className="w-full h-10 rounded-neoMd bg-neo-foreground dark:bg-white text-neo-canvas dark:text-neo-canvasDark font-medium hover:opacity-90"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {t('generating')}
              </>
            ) : (
              <>
                <Link2 className="w-4 h-4 mr-2" />
                {t('generateButton')}
              </>
            )}
          </Button>

          {/* Generated Result & One-Click Client Import */}
          {generatedUrl && (
            <div className="space-y-2.5 p-3.5 rounded-neoMd border border-neo-border dark:border-neo-borderDark bg-neo-canvas dark:bg-neo-canvasDark">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={generatedUrl}
                  aria-label="Generated short URL"
                  className="flex-1 bg-transparent text-xs sm:text-sm font-mono text-neo-foreground dark:text-white focus:outline-none select-all"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleCopyUrl(generatedUrl)}
                  className="h-8 px-3 shrink-0"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </Button>
              </div>

              {formattedExpiry && (
                <p className="flex items-center gap-1.5 text-xs text-neo-muted dark:text-neo-mutedLight">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  {t('expiresNotice', { date: formattedExpiry })}
                </p>
              )}

              {allClientSchemes && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={allClientSchemes.clash}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 px-2 text-xs font-medium rounded-neoMd border transition-colors ${
                        outputFormat === 'clash-meta' || outputFormat === 'clash-premium'
                          ? 'bg-neo-foreground dark:bg-white text-neo-canvas dark:text-neo-canvasDark border-transparent'
                          : 'border-neo-border dark:border-neo-borderDark hover:bg-neo-border/50 dark:hover:bg-neo-borderDark/50 text-neo-foreground dark:text-white'
                      }`}
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t('importClash')}</span>
                    </a>
                    <a
                      href={allClientSchemes.singBox}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 px-2 text-xs font-medium rounded-neoMd border transition-colors ${
                        outputFormat === 'sing-box'
                          ? 'bg-neo-foreground dark:bg-white text-neo-canvas dark:text-neo-canvasDark border-transparent'
                          : 'border-neo-border dark:border-neo-borderDark hover:bg-neo-border/50 dark:hover:bg-neo-borderDark/50 text-neo-foreground dark:text-white'
                      }`}
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t('importSingBox')}</span>
                    </a>
                    <a
                      href={allClientSchemes.loon}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 px-2 text-xs font-medium rounded-neoMd border transition-colors ${
                        outputFormat === 'loon'
                          ? 'bg-neo-foreground dark:bg-white text-neo-canvas dark:text-neo-canvasDark border-transparent'
                          : 'border-neo-border dark:border-neo-borderDark hover:bg-neo-border/50 dark:hover:bg-neo-borderDark/50 text-neo-foreground dark:text-white'
                      }`}
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t('importLoon')}</span>
                    </a>
                  </div>

                  {primaryClientImport &&
                    outputFormat !== 'clash-meta' &&
                    outputFormat !== 'clash-premium' &&
                    outputFormat !== 'sing-box' &&
                    outputFormat !== 'loon' && (
                      <a
                        href={primaryClientImport.schemeUrl}
                        className="inline-flex items-center justify-center gap-2 w-full h-9 px-3 text-xs font-medium rounded-neoMd bg-neo-foreground dark:bg-white text-neo-canvas dark:text-neo-canvasDark transition-opacity hover:opacity-90"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {t('importToClient', { client: primaryClientImport.clientName })}
                      </a>
                    )}
                </div>
              )}
            </div>
          )}

          {/* Local History */}
          {history.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-neo-border dark:border-neo-borderDark">
              <div className="flex items-center justify-between text-xs text-neo-muted dark:text-neo-mutedLight">
                <span className="font-medium uppercase tracking-wider">{t('recentTitle')}</span>
                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="inline-flex items-center gap-1 hover:text-neo-foreground dark:hover:text-white transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  {t('clearHistory')}
                </button>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
                {history.slice(0, 4).map((item) => (
                  <div
                    key={item.shortUrl}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-neo-canvas/60 dark:bg-neo-canvasDark/60 text-xs"
                  >
                    <span className="font-mono truncate text-neo-foreground dark:text-white">
                      {item.shortUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(item.shortUrl)}
                      className="shrink-0 text-neo-muted hover:text-neo-foreground dark:hover:text-white"
                      title={t('copyButton')}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
