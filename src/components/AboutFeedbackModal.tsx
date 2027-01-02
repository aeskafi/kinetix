import React, { useEffect, useState } from 'react';
import { APP_VERSION } from '../utils/version';
import {
  X,
  Star,
  Globe,
  Mail,
  Send,
  Copy,
  Check,
  Sparkles,
  Heart,
  ExternalLink,
  MessageSquarePlus,
} from 'lucide-react';

interface AboutFeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify?: (title: string, subtitle?: string) => void;
}

type FeedbackCategory =
  | 'Praise / Rating'
  | 'Feature Request'
  | 'Bug Report'
  | 'General Feedback';

const RATING_LABELS: Record<number, string> = {
  5: '5/5 — Awesome! Love using Kinetix',
  4: '4/5 — Great experience & very useful',
  3: '3/5 — Good, with room to grow',
  2: '2/5 — Had some issues',
  1: '1/5 — Needs critical fixes',
};

export const AboutFeedbackModal: React.FC<AboutFeedbackModalProps> = ({
  isOpen,
  onClose,
  onNotify,
}) => {
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [category, setCategory] = useState<FeedbackCategory>('Praise / Rating');
  const [senderName, setSenderName] = useState('');
  const [message, setMessage] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeStars = hoverRating ?? rating;
  const starSymbols = '★'.repeat(rating) + '☆'.repeat(5 - rating);

  const buildFormattedBody = (asciiOnly = false) => {
    const bullet = asciiOnly ? '-' : '•';
    const ratingLine = asciiOnly
      ? `${bullet} Rating: ${rating}/5 stars`
      : `${bullet} Rating: ${starSymbols} (${rating}/5)`;
    const eol = asciiOnly ? '\r\n' : '\n';
    return [
      `Hi Arham,`,
      ``,
      `Here is my rating & feedback for Kinetix v${APP_VERSION}:`,
      ratingLine,
      `${bullet} Category: ${category}`,
      senderName.trim() ? `${bullet} From: ${senderName.trim()}` : null,
      ``,
      `Message:`,
      message.trim() || '(Sent 5-star rating for Kinetix!)',
      ``,
      `---`,
      `Sent from Kinetix Desktop (${navigator.platform})`,
    ]
      .filter((line) => line !== null)
      .join(eol);
  };

  const handleOpenWebsite = () => {
    void window.kinetix.openExternal('https://arham.dev');
  };

  const handleCopyEmail = () => {
    void navigator.clipboard.writeText('me@arham.dev');
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2500);
    onNotify?.('Copied Email Address', 'me@arham.dev copied to clipboard');
  };

  const handleCopyFullFeedback = () => {
    const subject = `[Kinetix v${APP_VERSION}] ${starSymbols} (${rating}/5) - ${category}`;
    const fullText = `To: me@arham.dev\nSubject: ${subject}\n\n${buildFormattedBody()}`;
    void navigator.clipboard.writeText(fullText);
    setCopiedFeedback(true);
    setTimeout(() => setCopiedFeedback(false), 2500);
    onNotify?.(
      'Feedback Copied to Clipboard',
      'Ready to paste into your email or message to me@arham.dev'
    );
  };

  const handleSendViaEmailClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const subjectText = `[Kinetix v${APP_VERSION}] ${rating}/5 - ${category}`;
    const bodyText = buildFormattedBody(true);
    const mailtoUrl = `mailto:me@arham.dev?subject=${encodeURIComponent(
      subjectText
    )}&body=${encodeURIComponent(bodyText)}`;
    const opened = await window.kinetix.openExternal(mailtoUrl);
    if (opened) {
      onNotify?.(
        'Opening Email Client...',
        'Sending your rating & feedback to Arham Eskafi (me@arham.dev)'
      );
    } else {
      const fullText = `To: me@arham.dev\nSubject: ${subjectText}\n\n${buildFormattedBody(false)}`;
      void navigator.clipboard.writeText(fullText);
      setCopiedFeedback(true);
      setTimeout(() => setCopiedFeedback(false), 3000);
      onNotify?.(
        'No Email Client Found — Copied!',
        'Your feedback was copied to clipboard. Paste it into webmail to send to me@arham.dev.'
      );
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 kinetix-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-[#111621] border-t sm:border border-[#222b3d] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] kinetix-sheet-enter pb-[env(safe-area-inset-bottom)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1f293d] flex items-center justify-between gap-3 bg-[#0d111a] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./icon.png"
              alt="Kinetix"
              className="w-9 h-9 rounded-xl shadow-md shadow-blue-950/40 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2 flex-wrap">
                <span>About Kinetix</span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-blue-500/15 text-blue-300 border border-blue-500/30">
                  v{APP_VERSION}
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Creator info, ratings &amp; direct feedback
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close About dialog"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-[#1a2234] transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSendViaEmailClient}
          className="p-5 overflow-y-auto space-y-4 text-xs"
        >
          {/* Creator Profile Card: Arham Eskafi */}
          <div className="p-4 rounded-xl bg-gradient-to-br from-blue-950/40 via-[#0b0e14] to-indigo-950/30 border border-blue-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-blue-400">
                <Sparkles className="w-3.5 h-3.5" />
                Creator & Architect
              </div>
              <div className="text-base font-extrabold text-white flex items-center gap-2">
                Arham Eskafi
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Have an idea, bug report, or enjoying Kinetix? Visit my website or reach
                out directly anytime.
              </p>
            </div>

            <div className="flex flex-col gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleOpenWebsite}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition"
                title="Open https://arham.dev in browser"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>arham.dev</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void window.kinetix.openExternal('mailto:me@arham.dev')}
                  className="flex-1 px-3 py-1.5 rounded-xl bg-[#161e2e] hover:bg-[#1f293d] text-slate-200 border border-[#232f46] text-xs font-mono flex items-center justify-center gap-1.5 transition"
                  title="Send email to me@arham.dev"
                >
                  <Mail className="w-3.5 h-3.5 text-emerald-400" />
                  <span>me@arham.dev</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="p-1.5 rounded-xl bg-[#161e2e] hover:bg-[#1f293d] text-slate-300 border border-[#232f46] transition"
                  title="Copy me@arham.dev to clipboard"
                >
                  {copiedEmail ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Interactive 5-Star Rating Picker */}
          <div className="p-4 rounded-xl bg-[#0b0e14] border border-[#222b3d] space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-rose-400" />
                Rate Your Experience with Kinetix
              </span>
              <span className="text-[11px] font-medium text-amber-300">
                {RATING_LABELS[activeStars]}
              </span>
            </div>

            <div className="flex items-center justify-center gap-2 py-1">
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = star <= activeStars;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(null)}
                    className={`p-2 rounded-xl border transition-all transform hover:scale-110 ${
                      filled
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-400 shadow-sm'
                        : 'bg-[#111621] border-[#222b3d] text-slate-600 hover:text-slate-400'
                    }`}
                  >
                    <Star
                      className={`w-6 h-6 ${
                        filled ? 'fill-amber-400 text-amber-400' : ''
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Category Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {(
                [
                  'Praise / Rating',
                  'Feature Request',
                  'Bug Report',
                  'General Feedback',
                ] as FeedbackCategory[]
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                    category === cat
                      ? 'bg-blue-600/25 text-blue-300 border-blue-500/40'
                      : 'bg-[#111621] text-slate-400 border-[#222b3d] hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Optional Name & Message */}
            <div className="space-y-2.5 pt-1">
              <div>
                <label className="block text-slate-400 mb-1">
                  Your Name or GitHub / Social Handle (Optional)
                </label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="e.g. Alex"
                  className="w-full px-3 py-2 bg-[#111621] border border-[#222b3d] focus:border-blue-500 rounded-lg text-slate-100 text-xs outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 flex items-center gap-1">
                  <MessageSquarePlus className="w-3.5 h-3.5 text-blue-400" />
                  Your Message or Feature Suggestion for Arham
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share what you like, suggest a new feature, or report an issue..."
                  className="w-full p-3 bg-[#111621] border border-[#222b3d] focus:border-blue-500 rounded-lg text-slate-100 text-xs outline-none resize-none"
                />
              </div>
            </div>
          </div>
        </form>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-[#0d111a] border-t border-[#222b3d] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleCopyFullFeedback}
            className="px-3.5 py-2 rounded-xl bg-[#161c2a] hover:bg-[#1f293d] text-xs font-medium text-slate-200 border border-[#222b3d] flex items-center gap-1.5 transition"
            title="Copy formatted rating & message to paste in webmail"
          >
            {copiedFeedback ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>{copiedFeedback ? 'Copied Feedback!' : 'Copy for Webmail'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-[#161c2a] hover:bg-[#1f293d] text-xs font-medium text-slate-300"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleSendViaEmailClient}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm transition"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send to me@arham.dev</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
