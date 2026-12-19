import { useState, useEffect, useRef, useCallback } from 'react';
import { isSubscriptionLink } from '@/lib/subscription';
import { FormatType } from '@/lib/parser';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';

interface UseSubscriptionDetectionProps {
  input: string;
  setInput: (value: string) => void;
  setInputFormat: (format: FormatType) => void;
  setOutputFormat: (format: FormatType) => void;
}

export function useSubscriptionDetection({
  input,
  setInput,
  setInputFormat,
  setOutputFormat,
}: UseSubscriptionDetectionProps) {
  const [subscriptionDialogOpen, setSubscriptionDialogOpen] = useState(false);
  const [pendingSubscriptionUrl, setPendingSubscriptionUrl] = useState('');
  const [activeSubscriptionUrl, setActiveSubscriptionUrl] = useState('');
  const t = useTranslations();
  const lastProcessedInputRef = useRef<string>('');

  // Detect subscription link and show dialog
  useEffect(() => {
    const trimmedInput = input.trim();
    if (!trimmedInput) {
      setActiveSubscriptionUrl('');
      return;
    }

    // Track single-line or pipe-merged subscription URLs directly entered by user
    const lines = trimmedInput.split(/[\r\n]+/).filter((line) => line.trim());
    if (lines.length === 1) {
      const parts = lines[0].split('|').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 1 && parts.every((part) => isSubscriptionLink(part))) {
        setActiveSubscriptionUrl(lines[0]);
      }
    }

    // Skip dialog auto-popup if already processed
    if (trimmedInput === lastProcessedInputRef.current) {
      return;
    }

    // Check if input is a single subscription URL (not already processed content)
    if (lines.length === 1 && isSubscriptionLink(lines[0])) {
      // Store the URL and show dialog
      setPendingSubscriptionUrl(lines[0]);
      setActiveSubscriptionUrl(lines[0]);
      setSubscriptionDialogOpen(true);
      // Mark as processed to avoid showing dialog again
      lastProcessedInputRef.current = trimmedInput;
    }
  }, [input]);

  // Handle subscription conversion callback
  const handleSubscriptionConvert = useCallback(
    (content: string, detectedInputFormat: string, suggestedOutputFormat?: string) => {
      // Set the converted content as input while retaining activeSubscriptionUrl for dynamic short URLs
      setInput(content);
      setInputFormat(detectedInputFormat as FormatType);

      // Set suggested output format if provided
      if (suggestedOutputFormat) {
        setOutputFormat(suggestedOutputFormat as FormatType);
      }

      // Update last processed input to avoid re-triggering
      lastProcessedInputRef.current = content;

      toast.success(t('subscription.successToast'));
    },
    [t, setInput, setInputFormat, setOutputFormat]
  );

  return {
    subscriptionDialogOpen,
    setSubscriptionDialogOpen,
    pendingSubscriptionUrl,
    activeSubscriptionUrl,
    handleSubscriptionConvert,
  };
}
