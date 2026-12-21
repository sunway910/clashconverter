'use client';

import { useEffect, useState } from 'react';
import { SubscriptionDialog } from '@/components/dialogs/subscription-dialog';
import { ShortUrlDialog } from '@/components/dialogs/short-url-dialog';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  buildClientImportSchemeUrl,
  buildDynamicSubscriptionUrl,
  decodeWebShareHash,
  requestShortUrl,
  saveShortUrlHistoryItem,
} from '@/lib/shorturl/client';
import { convert } from '@/lib/core';
import { ConverterHeader } from './converter-header';
import { InputSection } from './converter-input-section';
import { OutputSection } from './converter-output-section';
import { SwapButton } from './converter-swap-button';
import {
  useConverterState,
  useConverterToasts,
  useSubscriptionDetection,
  useFileOperations,
} from '@/lib/hooks';
import { getInputFormatOptions, getOutputFormatOptions } from '@/lib/utils/converter';

export function Converter() {
  const t = useTranslations();

  // State management hook
  const {
    input,
    setInput,
    inputFormat,
    setInputFormat,
    outputFormat,
    setOutputFormat,
    pendingInputRef,
    output,
    filteredCounts,
    unsupported,
    inputLanguage,
    outputLanguage,
    inputPlaceholder,
    outputPlaceholder,
    itemCount,
    kernelTitle,
    kernelDescription,
    kernelFeatures,
  } = useConverterState();

  // Toast notifications hook
  useConverterToasts({
    input,
    unsupported,
    filteredCounts,
    outputFormat,
  });

  // Subscription detection hook
  const {
    subscriptionDialogOpen,
    setSubscriptionDialogOpen,
    pendingSubscriptionUrl,
    activeSubscriptionUrl,
    handleSubscriptionConvert,
  } = useSubscriptionDetection({
    input,
    setInput,
    setInputFormat,
    setOutputFormat,
  });

  const [shortUrlDialogOpen, setShortUrlDialogOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const handleDirectImport = async () => {
    const schemePreview = buildClientImportSchemeUrl('https://clashconverter.com', outputFormat);
    if (!schemePreview) {
      toast.error(t('shortUrl.errors.unsupportedImport'));
      return;
    }

    setIsImporting(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://clashconverter.com';
      let result: { shortUrl: string; expiresAt?: string };

      if (activeSubscriptionUrl && activeSubscriptionUrl.trim()) {
        const longUrl = buildDynamicSubscriptionUrl({
          origin,
          subscriptionUrl: activeSubscriptionUrl.trim(),
          targetFormat: outputFormat,
        });
        result = await requestShortUrl({
          endpoint: '/api/short',
          longUrl,
          ttl: '7d',
        });
        saveShortUrlHistoryItem({
          shortUrl: result.shortUrl,
          mode: 'dynamic-sub',
          format: outputFormat,
          createdAt: Date.now(),
          expiresAt: result.expiresAt,
        });
      } else {
        const compactLinks =
          inputFormat === 'txt' ? input : convert(input, inputFormat, 'txt').output;
        result = await requestShortUrl({
          endpoint: '/api/short',
          sourceInput: compactLinks.trim() ? compactLinks : undefined,
          content: compactLinks.trim() ? undefined : output,
          format: outputFormat,
          ttl: '7d',
        });
        saveShortUrlHistoryItem({
          shortUrl: result.shortUrl,
          mode: 'snapshot-sub',
          format: outputFormat,
          createdAt: Date.now(),
          expiresAt: result.expiresAt,
        });
      }

      const target = buildClientImportSchemeUrl(result.shortUrl, outputFormat);
      if (target) {
        window.location.href = target.schemeUrl;
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : t('shortUrl.errors.generateFailed');
      toast.error(msg);
    } finally {
      setIsImporting(false);
    }
  };

  // Hydrate shared configuration when user opens a `#share=...` link
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash;
    if (!hash.startsWith('#share=')) return;

    const token = hash.slice('#share='.length);
    if (!token) return;

    decodeWebShareHash(token).then((payload) => {
      if (!payload) return;
      setInputFormat(payload.inFmt);
      setOutputFormat(payload.outFmt);
      pendingInputRef.current = payload.input;
      setInput(payload.input);
      toast.success(t('shortUrl.restoredToast'));
      // Clean URL hash without page reload
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    });
  }, [setInput, setInputFormat, setOutputFormat, pendingInputRef, t]);

  // File operations hook
  const { handleCopy, handleDownload, handleSwapFormat } = useFileOperations({
    output,
    outputFormat,
    inputFormat,
    setInputFormat,
    setOutputFormat,
    pendingInputRef,
  });

  // Format options
  const inputFormatOptions = getInputFormatOptions(t);
  const outputFormatOptions = getOutputFormatOptions(t);

  // Handle pending input after format change
  useEffect(() => {
    if (pendingInputRef.current !== null) {
      setInput(pendingInputRef.current);
      pendingInputRef.current = null;
    }
  }, [inputFormat, setInput, pendingInputRef]);

  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-8 md:py-12 lg:py-16 space-y-6 md:space-y-8">
      {/* Header - Entrance with stagger */}
      <ConverterHeader title={t('title')} subtitle={t('subtitle')} />

      {/* Main converter grid - Asymmetric, purposeful spacing */}
      <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2 lg:gap-8 relative">
        {/* Input Section - Left Side */}
        <div className="min-h-[520px] md:min-h-[560px] animate-neo-enter" style={{ animationDelay: '0.05s' }}>
          <InputSection
            input={input}
            inputFormat={inputFormat}
            inputLanguage={inputLanguage}
            inputPlaceholder={inputPlaceholder}
            itemCount={itemCount}
            onInputChange={setInput}
            onFormatChange={setInputFormat}
            onClear={() => setInput('')}
            formatOptions={inputFormatOptions}
            labels={{
              inputLabel: t('inputLabel'),
              supportedProtocols: t('supportedProtocols'),
              formatTypes: t.raw('formatTypes') as Record<string, string>,
              clear: t('clear'),
              itemsFound: t('itemsFound', { count: itemCount }),
            }}
          />
        </div>

        {/* Swap Button (centered) - Desktop only */}
        <div className="absolute left-1/2 top-[180px] -translate-x-1/2 z-10 hidden lg:block">
          <SwapButton onClick={handleSwapFormat} variant="desktop" />
        </div>

        {/* Output Section - Right Side */}
        <div className="min-h-[520px] md:min-h-[560px] animate-neo-enter" style={{ animationDelay: '0.1s' }}>
          <OutputSection
            output={output}
            outputFormat={outputFormat}
            outputLanguage={outputLanguage}
            outputPlaceholder={outputPlaceholder}
            itemCount={itemCount}
            canShare={itemCount > 0 || Boolean(activeSubscriptionUrl)}
            kernelTitle={kernelTitle}
            kernelDescription={kernelDescription}
            kernelFeatures={kernelFeatures}
            onCopy={handleCopy}
            onDownload={handleDownload}
            onShare={() => setShortUrlDialogOpen(true)}
            onImport={
              buildClientImportSchemeUrl('https://clashconverter.com', outputFormat)
                ? handleDirectImport
                : undefined
            }
            isImporting={isImporting}
            onFormatChange={setOutputFormat}
            formatOptions={outputFormatOptions}
            labels={{
              outputLabel: t('outputLabel'),
              formatTypes: t.raw('formatTypes') as Record<string, string>,
              download: t('download'),
              copy: t('copy'),
              share: t('shortUrl.buttonLabel'),
              import: t('shortUrl.importButtonLabel'),
            }}
          />
        </div>
      </div>

      {/* Mobile swap button */}
      <div className="lg:hidden flex justify-center animate-neo-enter" style={{ animationDelay: '0.15s' }}>
        <SwapButton onClick={handleSwapFormat} variant="mobile" />
      </div>

      {/* Subscription Dialog */}
      <SubscriptionDialog
        open={subscriptionDialogOpen}
        onOpenChange={setSubscriptionDialogOpen}
        subscriptionUrl={pendingSubscriptionUrl}
        onConvert={handleSubscriptionConvert}
      />

      {/* Short URL Share Dialog (MyUrls / sub-web compatible) */}
      <ShortUrlDialog
        open={shortUrlDialogOpen}
        onOpenChange={setShortUrlDialogOpen}
        input={input}
        output={output}
        inputFormat={inputFormat}
        outputFormat={outputFormat}
        activeSubscriptionUrl={activeSubscriptionUrl}
      />
    </div>
  );
}