import { useState } from 'react';
import { Check, Copy, ExternalLink, Globe, KeyRound, Lock, Share2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { buildQuizShareUrl } from '../../services/customQuizService';
import { useToast } from '../../contexts/ToastContext';
import type { CustomQuizVisibility } from '../../types/game';

interface ShareQuizModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  shareCode: string;
  visibility: CustomQuizVisibility;
  status: 'draft' | 'published';
  onOpenQuiz?: () => void;
}

export function ShareQuizModal({
  open,
  onClose,
  title,
  shareCode,
  visibility,
  status,
  onOpenQuiz,
}: ShareQuizModalProps) {
  const { showToast } = useToast();
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const shareUrl = buildQuizShareUrl(shareCode);

  const copyText = async (value: string, type: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(value);
      if (type === 'link') {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
        showToast('Quiz link copied to clipboard!', 'success');
      } else {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
        showToast('Quiz code copied to clipboard!', 'success');
      }
    } catch {
      showToast('Copy failed — please select and copy manually.', 'error');
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${title} — QuizMaster`,
          text: `Take my quiz "${title}" on QuizMaster! Quiz Code: ${shareCode}`,
          url: shareUrl,
        });
        return;
      } catch {
        // User canceled share sheet
      }
    }
    await copyText(shareUrl, 'link');
  };

  return (
    <Modal open={open} onClose={onClose} title="Share Your Quiz" maxWidthClass="max-w-lg">
      <div className="space-y-5">
        <div className="rounded-2xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] p-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
              Quiz Title
            </p>
            <h4 className="font-display text-lg font-bold text-[var(--qm-heading)] truncate mt-0.5">
              {title || 'Untitled Quiz'}
            </h4>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold border border-[var(--qm-border-subtle)] bg-[var(--qm-surface)] text-[var(--qm-heading)]">
            {visibility === 'public' ? (
              <>
                <Globe className="w-3.5 h-3.5 text-[#20BF78]" /> Public
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-[#FB923C]" /> Private Link
              </>
            )}
          </span>
        </div>

        {status !== 'published' && (
          <div className="rounded-xl bg-[#FFE681] text-[#17150A] p-3.5 text-sm font-bold border border-[#E8E4D5]">
            This quiz is still a Draft. Publish it so participants can open this link and submit answers.
          </div>
        )}

        {/* Unique Quiz Code */}
        <div className="space-y-1.5">
          <label className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)] flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-[#20BF78]" /> Unique Quiz Code
          </label>
          <div className="flex items-center gap-2">
            <div className="flex-1 px-4 py-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] font-mono text-xl font-black tracking-[0.18em] text-[var(--qm-heading)] text-center select-all">
              {shareCode}
            </div>
            <button
              type="button"
              onClick={() => copyText(shareCode, 'code')}
              className="px-4 py-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] hover:bg-[#20BF78] hover:text-white hover:border-[#20BF78] font-extrabold text-sm transition flex items-center gap-2 cursor-pointer"
            >
              {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedCode ? 'Copied' : 'Copy Code'}
            </button>
          </div>
        </div>

        {/* Shareable URL */}
        <div className="space-y-1.5">
          <label className="text-xs font-extrabold uppercase tracking-wider text-[var(--qm-muted)]">
            Shareable Quiz Link
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] text-sm text-[var(--qm-text)] font-medium focus:outline-none"
            />
            <button
              type="button"
              onClick={() => copyText(shareUrl, 'link')}
              className="shrink-0 px-4 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm hover:brightness-110 transition flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? 'Copied' : 'Copy Link'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[var(--qm-border-subtle)]">
          <button
            type="button"
            onClick={handleNativeShare}
            className="px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border)] text-[var(--qm-heading)] font-extrabold text-sm hover:border-[#20BF78] transition flex items-center gap-2 cursor-pointer"
          >
            <Share2 className="w-4 h-4 text-[#20BF78]" /> Share
          </button>
          {onOpenQuiz && status === 'published' && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQuiz();
              }}
              className="px-4 py-2.5 rounded-xl bg-[#20BF78] text-white font-extrabold text-sm hover:brightness-110 transition flex items-center gap-2 cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" /> Open Quiz Page
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
