export type AppView = 'generator' | 'saved' | 'docs';

interface HeaderProps {
  activeView: AppView;
  savedCount: number;
  onNavigate: (view: AppView) => void;
  onRunActiveUrl: () => void;
  canRun: boolean;
}

export function Header({
  activeView,
  savedCount,
  onNavigate,
  onRunActiveUrl,
  canRun,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E6ED] bg-[#FFFFFF]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-2 px-3.5 sm:gap-8 sm:px-6">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('generator')}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822] focus-visible:ring-offset-2 rounded-sm"
        >
          Smart Pack
        </button>

        {/* Zone 2: Concise single-line nav links */}
        <nav aria-label="Primary" className="flex items-center gap-3 sm:gap-7">
          <button
            type="button"
            onClick={() => onNavigate('generator')}
            aria-current={activeView === 'generator' ? 'page' : undefined}
            className={`text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822] rounded-xs ${
              activeView === 'generator'
                ? 'border-[#C23822] text-[#0F172A]'
                : 'border-transparent text-[#525B6B] hover:text-[#0F172A]'
            }`}
          >
            Generator
          </button>
          <button
            type="button"
            onClick={() => onNavigate('saved')}
            aria-current={activeView === 'saved' ? 'page' : undefined}
            className={`text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822] rounded-xs ${
              activeView === 'saved'
                ? 'border-[#C23822] text-[#0F172A]'
                : 'border-transparent text-[#525B6B] hover:text-[#0F172A]'
            }`}
          >
            <span className="sm:hidden">Saved{savedCount > 0 ? ` (${savedCount})` : ''}</span>
            <span className="hidden sm:inline">Saved Links{savedCount > 0 ? ` (${savedCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('docs')}
            aria-current={activeView === 'docs' ? 'page' : undefined}
            className={`text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822] rounded-xs ${
              activeView === 'docs'
                ? 'border-[#C23822] text-[#0F172A]'
                : 'border-transparent text-[#525B6B] hover:text-[#0F172A]'
            }`}
          >
            <span className="sm:hidden">API Docs</span>
            <span className="hidden sm:inline">API Reference</span>
          </button>
        </nav>

        {/* Zone 3: Primary action */}
        <div className="hidden sm:flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              onNavigate('generator');
              onRunActiveUrl();
            }}
            disabled={!canRun}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#C23822] hover:bg-[#A62C19] disabled:bg-[#CBD5E1] disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822] focus-visible:ring-offset-2"
          >
            Test Endpoint
          </button>
        </div>
      </div>
    </header>
  );
}
