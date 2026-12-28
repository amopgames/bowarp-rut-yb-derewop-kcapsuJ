import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  DEFAULT_PACK_OPTIONS,
  countModifiedOptions,
  type PackOptions,
  type ResizeMode,
} from '../shared/smartPack';

interface OptionsPanelProps {
  options: PackOptions;
  onChange: (next: PackOptions) => void;
  onReset: () => void;
}

type OptionTab = 'runtime' | 'stage' | 'appearance';

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleRow({ id, label, description, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium text-[#0F172A] cursor-pointer">
          {label}
        </label>
        <p className="mt-0.5 text-xs text-[#525B6B]">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822] focus-visible:ring-offset-2 ${
          checked ? 'bg-[#C23822]' : 'bg-[#CBD5E1]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export function OptionsPanel({ options, onChange, onReset }: OptionsPanelProps) {
  const [activeTab, setActiveTab] = useState<OptionTab>('runtime');
  const modifiedCount = countModifiedOptions(options);

  const update = <K extends keyof PackOptions>(key: K, value: PackOptions[K]) => {
    onChange({ ...options, [key]: value });
  };

  return (
    <section aria-label="Packager options" className="rounded-lg border border-[#E2E6ED] bg-[#FFFFFF]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6ED] px-5 py-3.5">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Packaging Options
          </h2>
          {modifiedCount > 0 && (
            <span className="text-xs text-[#525B6B] tabular-nums">
              {modifiedCount} custom {modifiedCount === 1 ? 'param' : 'params'}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onReset}
          disabled={modifiedCount === 0}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525B6B] hover:text-[#0F172A] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822] rounded-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset defaults
        </button>
      </div>

      {/* Interactive segmented tab selector */}
      <div className="border-b border-[#E2E6ED] px-4 sm:px-5 py-2.5 bg-[#FAFBFD] overflow-x-auto">
        <div
          role="tablist"
          aria-label="Option categories"
          className="inline-flex items-center gap-1 rounded-md bg-[#EEF0F4] p-1"
        >
          {(
            [
              { id: 'runtime', label: 'Runtime' },
              { id: 'stage', label: 'Controls & Stage' },
              { id: 'appearance', label: 'Appearance' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822] ${
                  active
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#525B6B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-5 py-2">
        {activeTab === 'runtime' && (
          <div className="divide-y divide-[#EEF0F4]">
            <ToggleRow
              id="opt-turbo"
              label="Turbo Mode"
              description="Runs blocks as quickly as possible without waiting for screen refreshes."
              checked={options.turbo}
              onChange={(v) => update('turbo', v)}
            />
            <ToggleRow
              id="opt-interpolation"
              label="Interpolation"
              description="Generates smooth intermediate frames between project ticks."
              checked={options.interpolation}
              onChange={(v) => update('interpolation', v)}
            />
            <ToggleRow
              id="opt-autoplay"
              label="Autoplay on Load"
              description="Starts the green flag automatically as soon as the HTML loads."
              checked={options.autoplay}
              onChange={(v) => update('autoplay', v)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-3.5">
              <div>
                <label htmlFor="opt-fps" className="block text-sm font-medium text-[#0F172A]">
                  Framerate (FPS)
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="opt-fps"
                    type="number"
                    min={1}
                    max={250}
                    value={options.framerate}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        update('framerate', Math.min(250, Math.max(1, Math.round(val))));
                      }
                    }}
                    className="w-24 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono tabular-nums text-[#0F172A] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
                  />
                  <div className="flex items-center gap-1">
                    {[30, 60].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => update('framerate', preset)}
                        className={`px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          options.framerate === preset
                            ? 'border-[#C23822] bg-[#C23822]/8 text-[#C23822] font-semibold'
                            : 'border-[#E2E6ED] bg-[#F7F8FA] text-[#525B6B] hover:text-[#0F172A]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <label htmlFor="opt-clones" className="block text-sm font-medium text-[#0F172A]">
                  Max Clones
                </label>
                <input
                  id="opt-clones"
                  type="number"
                  min={1}
                  max={10000}
                  value={options.maxClones}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val)) {
                      update('maxClones', Math.min(10000, Math.max(1, Math.round(val))));
                    }
                  }}
                  className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono tabular-nums text-[#0F172A] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
                />
              </div>
            </div>
            <ToggleRow
              id="opt-hqpen"
              label="High Quality Pen"
              description="Renders pen strokes at full display resolution instead of 480×360."
              checked={options.highQualityPen}
              onChange={(v) => update('highQualityPen', v)}
            />
            <ToggleRow
              id="opt-compiler"
              label="JavaScript Compiler"
              description="Compiles Scratch scripts to JavaScript for dramatic speed improvements."
              checked={options.compiler}
              onChange={(v) => update('compiler', v)}
            />
            <ToggleRow
              id="opt-warptimer"
              label="Warp Timer"
              description="Prevents infinite loops in custom blocks from freezing the tab."
              checked={options.warpTimer}
              onChange={(v) => update('warpTimer', v)}
            />
            <ToggleRow
              id="opt-fencing"
              label="Sprite Fencing"
              description="Keeps sprites from moving completely off-screen or shrinking to zero."
              checked={options.fencing}
              onChange={(v) => update('fencing', v)}
            />
            <ToggleRow
              id="opt-misclimits"
              label="Miscellaneous Limits"
              description="Enforces standard Scratch sound, rotation, and effect limits."
              checked={options.miscLimits}
              onChange={(v) => update('miscLimits', v)}
            />
          </div>
        )}

        {activeTab === 'stage' && (
          <div className="divide-y divide-[#EEF0F4]">
            <ToggleRow
              id="opt-greenflag"
              label="Green Flag Button"
              description="Show the start button in the player control bar."
              checked={options.greenFlag}
              onChange={(v) => update('greenFlag', v)}
            />
            <ToggleRow
              id="opt-stopall"
              label="Stop Button"
              description="Show the stop all button in the player control bar."
              checked={options.stopAll}
              onChange={(v) => update('stopAll', v)}
            />
            <ToggleRow
              id="opt-fullscreen"
              label="Fullscreen Button"
              description="Allow users to toggle browser fullscreen mode."
              checked={options.fullscreen}
              onChange={(v) => update('fullscreen', v)}
            />
            <ToggleRow
              id="opt-pause"
              label="Pause Button"
              description="Add a TurboWarp pause/resume toggle to the toolbar."
              checked={options.pause}
              onChange={(v) => update('pause', v)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-3.5">
              <div>
                <label htmlFor="opt-width" className="block text-sm font-medium text-[#0F172A]">
                  Stage Width (px)
                </label>
                <input
                  id="opt-width"
                  type="number"
                  min={1}
                  max={4096}
                  value={options.stageWidth}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val)) {
                      update('stageWidth', Math.min(4096, Math.max(1, Math.round(val))));
                    }
                  }}
                  className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono tabular-nums text-[#0F172A] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
                />
              </div>
              <div>
                <label htmlFor="opt-height" className="block text-sm font-medium text-[#0F172A]">
                  Stage Height (px)
                </label>
                <input
                  id="opt-height"
                  type="number"
                  min={1}
                  max={4096}
                  value={options.stageHeight}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val)) {
                      update('stageHeight', Math.min(4096, Math.max(1, Math.round(val))));
                    }
                  }}
                  className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono tabular-nums text-[#0F172A] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-3.5">
              <div>
                <label htmlFor="opt-resize" className="block text-sm font-medium text-[#0F172A]">
                  Resize Behavior
                </label>
                <select
                  id="opt-resize"
                  value={options.resizeMode}
                  onChange={(e) => update('resizeMode', e.target.value as ResizeMode)}
                  className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
                >
                  <option value="preserve-ratio">Preserve aspect ratio</option>
                  <option value="stretch">Stretch to fill</option>
                  <option value="dynamic-resize">Dynamic resize</option>
                </select>
              </div>
              <div>
                <label htmlFor="opt-username" className="block text-sm font-medium text-[#0F172A]">
                  Default Username
                </label>
                <input
                  id="opt-username"
                  type="text"
                  maxLength={64}
                  value={options.username}
                  placeholder={DEFAULT_PACK_OPTIONS.username}
                  onChange={(e) => update('username', e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono text-[#0F172A] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'appearance' && (
          <div className="divide-y divide-[#EEF0F4]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-3.5">
              <div>
                <label htmlFor="opt-title" className="block text-sm font-medium text-[#0F172A]">
                  Window Title
                </label>
                <input
                  id="opt-title"
                  type="text"
                  maxLength={120}
                  value={options.title}
                  placeholder="Uses Scratch project title"
                  onChange={(e) => update('title', e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
                />
              </div>
              <div>
                <label htmlFor="opt-loading-text" className="block text-sm font-medium text-[#0F172A]">
                  Loading Screen Text
                </label>
                <input
                  id="opt-loading-text"
                  type="text"
                  maxLength={120}
                  value={options.loadingText}
                  placeholder="Optional message while loading"
                  onChange={(e) => update('loadingText', e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3.5">
              {(
                [
                  { id: 'opt-bg', key: 'background', label: 'Background' },
                  { id: 'opt-fg', key: 'foreground', label: 'Foreground' },
                  { id: 'opt-accent', key: 'accent', label: 'Player Accent' },
                ] as const
              ).map(({ id, key, label }) => (
                <div key={key}>
                  <label htmlFor={id} className="block text-sm font-medium text-[#0F172A]">
                    {label}
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      type="color"
                      aria-label={`${label} color picker`}
                      value={/^#[0-9a-fA-F]{6}$/.test(options[key]) ? options[key] : '#000000'}
                      onChange={(e) => update(key, e.target.value)}
                      className="h-9 w-10 shrink-0 cursor-pointer rounded border border-[#CBD5E1] bg-white p-0.5"
                    />
                    <input
                      id={id}
                      type="text"
                      maxLength={7}
                      value={options[key]}
                      onChange={(e) => update(key, e.target.value)}
                      className="w-full min-w-0 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-mono text-[#0F172A] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
                    />
                  </div>
                </div>
              ))}
            </div>

            <ToggleRow
              id="opt-progressbar"
              label="Loading Progress Bar"
              description="Show the asset download bar before the project starts."
              checked={options.progressBar}
              onChange={(v) => update('progressBar', v)}
            />
            <ToggleRow
              id="opt-download"
              label="Force HTML File Download"
              description="Sets Content-Disposition to attachment instead of rendering inline in the browser."
              checked={options.download}
              onChange={(v) => update('download', v)}
            />
          </div>
        )}
      </div>
    </section>
  );
}
