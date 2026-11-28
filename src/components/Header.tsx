import { Languages } from 'lucide-react';
import type { Language } from '../shared/types.ts';
import { UI_COPY } from '../i18n/translations.ts';

export type WizardStep = 'upload' | 'review' | 'results';

interface HeaderProps {
  lang: Language;
  onChangeLanguage: (lang: Language) => void;
  textScale: 'normal' | 'large';
  onToggleTextScale: () => void;
  currentStep: WizardStep;
  canVisitReview: boolean;
  canVisitResults: boolean;
  onSelectStep: (step: WizardStep) => void;
}

export function Header({
  lang,
  onChangeLanguage,
  textScale,
  onToggleTextScale,
  currentStep,
  canVisitReview,
  canVisitResults,
  onSelectStep,
}: HeaderProps) {
  const steps: { id: WizardStep; label: string; enabled: boolean }[] = [
    { id: 'upload', label: UI_COPY.steps.upload[lang], enabled: true },
    { id: 'review', label: UI_COPY.steps.review[lang], enabled: canVisitReview },
    { id: 'results', label: UI_COPY.steps.results[lang], enabled: canVisitResults },
  ];

  const navLabel =
    lang === 'hi' ? 'प्रगति चरण' : lang === 'kn' ? 'ಪ್ರಗತಿ ಹಂತಗಳು' : 'Application steps';

  const langSelectLabel =
    lang === 'hi'
      ? 'भाषा चुनें (Select language)'
      : lang === 'kn'
        ? 'ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ (Select language)'
        : 'Select language (English, Hindi, Kannada)';

  const isLarge = textScale === 'large';

  return (
    <header className="no-print sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-1 px-2 py-2 sm:gap-6 sm:px-8 sm:py-2.5">
        {/* Zone 1: Single-line Brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectStep('upload')}
          className="min-h-[44px] text-left text-xs font-bold tracking-tight text-stone-900 transition-colors hover:text-[#1E3A8A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0 sm:text-xl"
        >
          {UI_COPY.brandName[lang]}
        </button>

        {/* Zone 2: 3-Step Progress Indicator */}
        <nav
          aria-label={navLabel}
          className="flex items-center gap-0.5 sm:gap-5 min-w-0 shrink"
        >
          {steps.map((step, index) => {
            const isCurrent = currentStep === step.id;
            return (
              <div key={step.id} className="flex items-center gap-0.5 sm:gap-5 shrink-0">
                <button
                  type="button"
                  disabled={!step.enabled}
                  onClick={() => step.enabled && onSelectStep(step.id)}
                  aria-label={step.label}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`min-h-[44px] min-w-[24px] px-1 sm:px-3 text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                    isCurrent
                      ? 'border-[#1E3A8A] text-[#1E3A8A]'
                      : step.enabled
                        ? 'border-transparent text-stone-600 hover:text-stone-900 hover:border-stone-300'
                        : 'border-transparent text-stone-400 cursor-not-allowed'
                  }`}
                >
                  <span className="sm:hidden">{isCurrent ? step.label : `${index + 1}.`}</span>
                  <span className="hidden sm:inline">{step.label}</span>
                </button>
                {index < steps.length - 1 && (
                  <span aria-hidden="true" className="hidden sm:inline text-stone-300 select-none">
                    /
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        {/* Zone 3: Text Size Toggle (A / A+) + Trilingual Language Switcher */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          <button
            type="button"
            id="text-size-toggle"
            onClick={onToggleTextScale}
            aria-pressed={isLarge}
            aria-label={UI_COPY.header.textSizeToggleAria[lang]}
            title={UI_COPY.header.textSizeToggleAria[lang]}
            className={`min-h-[44px] min-w-[38px] sm:min-w-[44px] rounded-lg border px-1.5 sm:px-2 py-2 text-xs sm:text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap ${
              isLarge
                ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]'
                : 'border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100 hover:border-stone-400'
            }`}
          >
            {isLarge ? 'A+' : 'A'}
          </button>

          <div className="relative inline-flex items-center">
            <Languages
              className="pointer-events-none hidden sm:block absolute left-2.5 h-4 w-4 text-[#1E3A8A]"
              aria-hidden="true"
            />
            <select
              id="app-language-switcher"
              aria-label={langSelectLabel}
              value={lang}
              onChange={(e) => onChangeLanguage(e.target.value as Language)}
              className="min-h-[44px] cursor-pointer rounded-lg border border-stone-300 bg-stone-50 pl-1.5 sm:pl-8 pr-1 sm:pr-8 py-2 text-xs sm:text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 hover:border-stone-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
              <option value="kn">ಕನ್ನಡ</option>
            </select>
          </div>
        </div>
      </div>
    </header>
  );
}
