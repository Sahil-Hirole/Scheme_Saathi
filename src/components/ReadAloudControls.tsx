import { Pause, Play, Square, Volume2 } from 'lucide-react';
import type { Language } from '../shared/types.ts';
import type { TtsPlaybackStatus } from '../utils/useSpeech.ts';
import { UI_COPY } from '../i18n/translations.ts';

interface ReadAloudControlsProps {
  id: string;
  text: string;
  lang: Language;
  activeId: string | null;
  status: TtsPlaybackStatus;
  onPlay: (id: string, text: string) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  size?: 'compact' | 'regular';
  surface?: 'white' | 'stone';
}

export function ReadAloudControls({
  id,
  text,
  lang,
  activeId,
  status,
  onPlay,
  onPause,
  onResume,
  onStop,
  size = 'compact',
  surface = 'white',
}: ReadAloudControlsProps) {
  const isActive = activeId === id;
  const heightClass = size === 'regular' ? 'min-h-[44px] px-4 py-2 text-sm' : 'min-h-[36px] px-2.5 py-1 text-xs';
  const bgClass =
    surface === 'stone'
      ? 'border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100'
      : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100';

  if (!isActive) {
    return (
      <button
        type="button"
        onClick={() => onPlay(id, text)}
        disabled={!text.trim()}
        className={`inline-flex ${heightClass} items-center gap-1.5 rounded-md border font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap ${bgClass}`}
      >
        <Volume2 className="h-3.5 w-3.5 text-[#1E3A8A]" aria-hidden="true" />
        <span>{UI_COPY.results.readAloudBtn[lang]}</span>
      </button>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5" role="group" aria-label={UI_COPY.results.readAloudBtn[lang]}>
      <button
        type="button"
        onClick={() => (status === 'playing' ? onPause() : onResume())}
        className={`inline-flex ${heightClass} items-center gap-1 rounded-md border font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap ${bgClass}`}
      >
        {status === 'playing' ? (
          <>
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{UI_COPY.results.pauseAloudBtn[lang]}</span>
          </>
        ) : (
          <>
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{UI_COPY.results.resumeAloudBtn[lang]}</span>
          </>
        )}
      </button>
      <button
        type="button"
        onClick={onStop}
        className={`inline-flex ${heightClass} items-center gap-1 rounded-md border font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap ${bgClass}`}
      >
        <Square className="h-3 w-3" aria-hidden="true" />
        <span>{UI_COPY.results.stopAloudBtn[lang]}</span>
      </button>
    </div>
  );
}
