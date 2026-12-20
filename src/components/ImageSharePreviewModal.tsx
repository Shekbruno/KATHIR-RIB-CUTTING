import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Share2, DownloadCloud, Copy, Check, MessageSquare, Image as ImageIcon, Loader2 } from 'lucide-react';
import {
  buildWhatsAppChatUrl,
  GeneratedImageResult,
  shareOrDownloadImage,
  ShowToastFn,
  triggerBlobDownload,
} from '../lib/pdfGenerator';

interface ImageSharePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  image: GeneratedImageResult | null;
  shareTitle?: string;
  shareText: string;
  customerPhone?: string | null;
  customerName?: string;
  isDuplicate?: boolean;
  onAfterShare?: () => void;
  showToast?: ShowToastFn;
}

export default function ImageSharePreviewModal({
  isOpen,
  onClose,
  image,
  shareTitle,
  shareText,
  customerPhone,
  customerName,
  isDuplicate = false,
  onAfterShare,
  showToast,
}: ImageSharePreviewModalProps) {
  const [busy, setBusy] = useState<'share' | 'copy' | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen || !image) return null;

  const sizeKb = Math.max(1, Math.round(image.blob.size / 1024));
  const whatsappUrl = buildWhatsAppChatUrl(customerPhone, shareText);

  const handleShare = async () => {
    if (busy) return;
    setBusy('share');
    try {
      const result = await shareOrDownloadImage(image.blob, image.fileName, {
        shareTitle: shareTitle || image.fileName,
        shareText,
        customerPhone,
      });
      if (result.mode === 'shared') {
        showToast?.(isDuplicate ? 'Duplicate bill image shared!' : 'Bill image ready to share!', 'success');
        onAfterShare?.();
      } else if (result.mode === 'downloaded') {
        showToast?.(
          'Image saved. Attach it in WhatsApp.',
          'info',
          result.whatsappUrl
            ? { label: 'Open WhatsApp chat', href: result.whatsappUrl }
            : undefined
        );
        onAfterShare?.();
      }
    } catch (err: any) {
      console.error('Image share error:', err);
      showToast?.(`Could not share image: ${err?.message || 'Unexpected error'}`, 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSave = () => {
    triggerBlobDownload(image.blob, image.fileName);
    showToast?.(
      isDuplicate ? `Duplicate image saved: ${image.fileName}` : `Image saved: ${image.fileName}`,
      'success'
    );
    onAfterShare?.();
  };

  const handleCopyImage = async () => {
    if (busy) return;
    setBusy('copy');
    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard ||
        typeof navigator.clipboard.write !== 'function' ||
        typeof ClipboardItem === 'undefined'
      ) {
        triggerBlobDownload(image.blob, image.fileName);
        showToast?.('Image copy not supported on this browser — image saved instead.', 'info');
        return;
      }

      // ClipboardItem requires image/png on most desktop browsers
      const img = new Image();
      const loaded = await new Promise<HTMLImageElement>((resolve, reject) => {
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not decode bill image.'));
        img.src = image.dataUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = loaded.naturalWidth || image.width;
      canvas.height = loaded.naturalHeight || image.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable for copy.');
      ctx.drawImage(loaded, 0, 0);

      const pngBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG conversion failed.'))), 'image/png');
      });

      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setCopied(true);
      showToast?.('Image copied! Paste it directly into WhatsApp Web.', 'success');
      setTimeout(() => setCopied(false), 2200);
    } catch (err: any) {
      console.warn('Copy image fallback:', err);
      showToast?.('Could not copy image directly. Tap Save Image instead.', 'info');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`p-2 rounded-xl shrink-0 ${isDuplicate ? 'bg-rose-600/30 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
              <ImageIcon size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black uppercase tracking-tight truncate">
                {isDuplicate ? 'Duplicate Bill Image' : 'Share Bill Image'}
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {customerName ? `${customerName} • ` : ''}
                {sizeKb} KB • {image.fileName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label="Close image preview"
          >
            <X size={18} />
          </button>
        </div>

        {/* Image Preview */}
        <div className="p-4 sm:p-5 bg-slate-100 dark:bg-slate-950 overflow-y-auto flex-1 flex flex-col items-center">
          <p className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-3 text-center">
            Easy-to-open photo version for WhatsApp — tap <strong>Share Image</strong> to send directly.
          </p>
          <img
            src={image.dataUrl}
            alt={`Bill preview for ${customerName || 'customer'}`}
            className="w-full max-w-lg h-auto rounded-2xl shadow-lg border border-slate-300/70 dark:border-slate-700 bg-[#fcfbf7]"
          />
        </div>

        {/* Actions */}
        <div className="p-4 sm:p-5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleShare()}
              className="py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md border-b-2 border-emerald-800 cursor-pointer transition-all"
            >
              {busy === 'share' ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />}
              <span>{busy === 'share' ? 'Sharing...' : 'Share Image'}</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md border-b-2 border-indigo-800 cursor-pointer transition-all"
            >
              <DownloadCloud size={15} />
              <span>Save Image</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleCopyImage()}
              className="flex-1 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
            >
              {busy === 'copy' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : copied ? (
                <Check size={14} className="text-emerald-600" />
              ) : (
                <Copy size={14} />
              )}
              <span>{copied ? 'Copied Image!' : 'Copy Image'}</span>
            </button>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 px-3 bg-green-50 hover:bg-green-100 dark:bg-green-950/30 text-green-700 dark:text-green-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border border-green-200 dark:border-green-800 transition-colors"
              >
                <MessageSquare size={14} />
                <span>Open WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
