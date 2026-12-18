import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Share2,
  X,
} from 'lucide-react';
import type { BattleMvpSummary, BattleState } from '../shared/types.ts';
import {
  canNativeSharePoster,
  copyPosterImageWithFallback,
  copyTextResilient,
  downloadPosterPng,
  generateBattleReportPoster,
  sharePosterNative,
  type GeneratedPosterResult,
} from '../utils/battleReportPoster.ts';
import { sound } from '../utils/sound.ts';

interface BattleReportShareModalProps {
  battle: BattleState;
  mvpSummary: BattleMvpSummary;
  myCombatantId: string | null;
  onClose: () => void;
}

export function BattleReportShareModal({
  battle,
  mvpSummary,
  myCombatantId,
  onClose,
}: BattleReportShareModalProps) {
  const [poster, setPoster] = useState<GeneratedPosterResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<'downloaded' | 'copied_img' | 'copied_txt' | 'shared' | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void generateBattleReportPoster({ battle, mvpSummary, myCombatantId })
      .then((res) => {
        if (!cancelled) {
          setPoster(res);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('產生戰報圖卡時發生錯誤，請稍後再試。');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [battle, mvpSummary, myCombatantId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const showTempFeedback = (next: 'downloaded' | 'copied_img' | 'copied_txt' | 'shared') => {
    sound.playConfirm();
    setFeedback(next);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === next ? null : cur));
    }, 2200);
  };

  const handleDownload = () => {
    if (!poster) return;
    downloadPosterPng(poster.dataUrl, poster.filename);
    showTempFeedback('downloaded');
  };

  const handleCopyImage = () => {
    if (!poster) return;
    void copyPosterImageWithFallback(poster.blob, poster.textSummary).then((result) => {
      if (result === 'image') {
        showTempFeedback('copied_img');
      } else if (result === 'text') {
        showTempFeedback('copied_txt');
      }
    });
  };

  const handleCopyText = () => {
    if (!poster) return;
    void copyTextResilient(poster.textSummary).then((ok) => {
      if (ok) showTempFeedback('copied_txt');
    });
  };

  const handleNativeShare = () => {
    if (!poster?.blob) return;
    void sharePosterNative(poster.blob, poster.filename, poster.textSummary).then((ok) => {
      if (ok) showTempFeedback('shared');
    });
  };

  const nativeShareSupported = Boolean(poster && canNativeSharePoster(poster.blob, poster.filename));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="battle-poster-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/82 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="hd2d-panel rounded-xl border-[#e0b354]/80 w-full max-w-lg max-h-[92dvh] overflow-y-auto p-4 sm:p-5 space-y-3.5 shadow-[0_24px_64px_rgba(0,0,0,0.8)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#fde68a]/85">
              <ImageIcon className="w-3.5 h-3.5 text-[#e0b354]" />
              <span>HD-2D 戰役紀念圖卡</span>
            </div>
            <h3
              id="battle-poster-modal-title"
              className="font-display text-lg sm:text-xl font-bold text-[#f3efe6] mt-0.5"
            >
              分享本場 MVP 戰報與高光詞語
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉戰報圖卡視窗"
            className="shrink-0 p-1.5 rounded border border-[#3b4459] text-[#cbd5e1] hover:text-white hover:border-[#e0b354] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* High-DPI Canvas Poster Preview */}
        <div className="rounded-lg bg-[#090c14] border border-[#e0b354]/45 p-2 flex items-center justify-center min-h-[260px]">
          {error ? (
            <div className="text-xs text-[#fda4af] py-12 text-center">{error}</div>
          ) : !poster ? (
            <div className="inline-flex items-center gap-2 text-xs text-[#fde68a] py-16">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>正在繪製高畫質戰報圖卡…</span>
            </div>
          ) : (
            <img
              src={poster.dataUrl}
              alt="注音光旅戰役紀念戰報圖卡"
              className="w-full max-w-[360px] rounded-md shadow-[0_12px_32px_rgba(0,0,0,0.65)] select-none"
            />
          )}
        </div>

        {/* Instant 1-Click Share & Download Controls */}
        <div className="space-y-2">
          <button
            type="button"
            disabled={!poster}
            onClick={handleDownload}
            className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-black transition-all cursor-pointer disabled:opacity-50 ${
              feedback === 'downloaded'
                ? 'bg-[#0e2a21] border border-[#34d399] text-[#a7f3d0]'
                : 'bg-[#e0b354] text-[#11131a] hover:bg-[#f2ca70] shadow-[0_0_20px_rgba(224,179,84,0.3)]'
            }`}
          >
            {feedback === 'downloaded' ? (
              <>
                <Check className="w-4 h-4 text-[#34d399]" />
                <span>已下載高畫質 PNG 戰報圖卡！</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>一鍵下載高畫質 PNG 戰報圖卡</span>
              </>
            )}
          </button>

          <div className={`grid gap-2 ${nativeShareSupported ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <button
              type="button"
              disabled={!poster}
              onClick={handleCopyImage}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                feedback === 'copied_img'
                  ? 'bg-[#0e2a21] border-[#34d399] text-[#a7f3d0]'
                  : 'bg-[#182133] border-[#38bdf8]/60 text-[#bae6fd] hover:bg-[#21304a]'
              }`}
            >
              {feedback === 'copied_img' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#34d399]" />
                  <span>已複製圖片！</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>複製圖卡直貼</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!poster}
              onClick={handleCopyText}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                feedback === 'copied_txt'
                  ? 'bg-[#0e2a21] border-[#34d399] text-[#a7f3d0]'
                  : 'bg-[#1f1b13] border-[#e0b354]/60 text-[#fde68a] hover:bg-[#2b2417]'
              }`}
            >
              {feedback === 'copied_txt' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#34d399]" />
                  <span>已複製文字！</span>
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  <span>複製文字戰報</span>
                </>
              )}
            </button>

            {nativeShareSupported && (
              <button
                type="button"
                disabled={!poster}
                onClick={handleNativeShare}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                  feedback === 'shared'
                    ? 'bg-[#0e2a21] border-[#34d399] text-[#a7f3d0]'
                    : 'bg-[#132620] border-[#34d399]/60 text-[#a7f3d0] hover:bg-[#1a352c]'
                }`}
              >
                {feedback === 'shared' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#34d399]" />
                    <span>已分享！</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>分享給好友</span>
                  </>
                )}
              </button>
            )}
          </div>

          <p className="text-[11px] text-center text-[#94a3b8]">
            圖片為 1080×1350 高畫質格式，適合直接傳到 LINE 群組、Discord 或限時動態與隊友回味！
          </p>
        </div>
      </div>
    </div>
  );
}
