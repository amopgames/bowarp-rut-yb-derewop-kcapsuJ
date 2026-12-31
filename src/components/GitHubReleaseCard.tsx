import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Terminal } from 'lucide-react';
import {
  buildGitHubReleaseUrl,
  buildWorkflowDispatchCurl,
} from '../shared/smartPack';

const GH_OWNER_KEY = 'smart_pack_gh_owner_v1';
const GH_REPO_KEY = 'smart_pack_gh_repo_v1';
const DEFAULT_GH_OWNER = 'amopgames';
const DEFAULT_GH_REPO = 'bowarp-rut-yb-derewop-kcapsuJ';

interface GitHubReleaseCardProps {
  projectId: string | null;
}

export function GitHubReleaseCard({ projectId }: GitHubReleaseCardProps) {
  const [owner, setOwner] = useState(() => {
    try {
      return window.localStorage.getItem(GH_OWNER_KEY) || DEFAULT_GH_OWNER;
    } catch {
      return DEFAULT_GH_OWNER;
    }
  });
  const [repo, setRepo] = useState(() => {
    try {
      return window.localStorage.getItem(GH_REPO_KEY) || DEFAULT_GH_REPO;
    } catch {
      return DEFAULT_GH_REPO;
    }
  });
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(GH_OWNER_KEY, owner);
    } catch {
      // Ignore storage errors
    }
  }, [owner]);

  useEffect(() => {
    try {
      window.localStorage.setItem(GH_REPO_KEY, repo);
    } catch {
      // Ignore storage errors
    }
  }, [repo]);

  const effectiveProjectId = projectId || '1374399929';
  const releaseUrl = buildGitHubReleaseUrl(owner, repo, 'game.html');
  const isConfigured = Boolean(owner.trim() && repo.trim());
  const dispatchCmd = buildWorkflowDispatchCurl(owner, repo, effectiveProjectId);
  const actionsUrl = isConfigured
    ? `https://github.com/${encodeURIComponent(owner.trim())}/${encodeURIComponent(repo.trim())}/actions/workflows/pack.yml`
    : null;

  const copyValue = async (text: string, which: 'url' | 'cmd') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'url') {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 1800);
      } else {
        setCopiedCmd(true);
        setTimeout(() => setCopiedCmd(false), 1800);
      }
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  return (
    <section
      aria-label="GitHub Release HTML URL"
      className="rounded-lg border border-[#E2E6ED] bg-[#FFFFFF]"
    >
      <div className="border-b border-[#E2E6ED] px-5 py-3.5">
        <h2 className="font-display text-base font-semibold text-[#0F172A]">
          GitHub Release Build (Large Projects)
        </h2>
        <p className="mt-0.5 text-xs text-[#525B6B]">
          Compiles in Node.js 20 via GitHub Actions (<code className="font-mono">pack.yml</code> + <code className="font-mono">pack.js</code>) to avoid the 128 MB Cloudflare edge memory limit.
        </p>
      </div>

      <div className="p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="gh-owner" className="block text-xs font-medium text-[#0F172A]">
              GitHub Owner
            </label>
            <input
              id="gh-owner"
              type="text"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              placeholder="e.g. your-username"
              className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
            />
          </div>
          <div>
            <label htmlFor="gh-repo" className="block text-xs font-medium text-[#0F172A]">
              Repository Name
            </label>
            <input
              id="gh-repo"
              type="text"
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              placeholder="e.g. smart-pack"
              className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
            />
          </div>
        </div>

        {/* Direct GitHub Release URL */}
        <div className="rounded-md border border-[#E2E6ED] bg-[#F1F3F6] px-3.5 py-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 font-mono text-[11px] font-semibold text-[#15803D] shrink-0">
              GET
            </span>
            <code
              data-testid="github-release-url"
              className="min-w-0 flex-1 break-all font-mono text-[12.5px] leading-relaxed text-[#0F172A] select-all"
            >
              {releaseUrl}
            </code>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => copyValue(releaseUrl, 'url')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-white hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
          >
            {copiedUrl ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Copied Release URL
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Release URL
              </>
            )}
          </button>

          {isConfigured && (
            <>
              <a
                href={releaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs sm:text-[13px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap shrink-0"
              >
                Open game.html
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              {actionsUrl && (
                <a
                  href={actionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs sm:text-[13px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap shrink-0"
                >
                  Open Actions
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </>
          )}
        </div>

        {/* Step-by-step trigger instructions */}
        <div className="border-t border-[#E2E6ED] pt-4 space-y-2.5 text-xs text-[#525B6B]">
          <h3 className="font-display text-sm font-semibold text-[#0F172A]">
            How to trigger the build
          </h3>
          <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
            <li>
              Push <code className="font-mono text-[#0F172A]">.github/workflows/pack.yml</code> and <code className="font-mono text-[#0F172A]">pack.js</code> to your GitHub repository.
            </li>
            <li>
              Open <span className="font-medium text-[#0F172A]">Actions</span> → <span className="font-medium text-[#0F172A]">Package Scratch Project</span> → click <span className="font-medium text-[#0F172A]">Run workflow</span> (defaults to project <code className="font-mono text-[#0F172A]">{effectiveProjectId}</code>).
            </li>
            <li>
              Wait for Node.js 20 to compile <code className="font-mono text-[#0F172A]">dist/game.html</code> and publish it to the <code className="font-mono text-[#0F172A]">latest</code> release tag. It also rebuilds weekly on Mondays at 06:00 UTC.
            </li>
          </ol>

          <div className="pt-1.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A]">
                <Terminal className="h-3.5 w-3.5 text-[#525B6B]" aria-hidden="true" />
                Trigger via GitHub REST API
              </span>
              <button
                type="button"
                onClick={() => copyValue(dispatchCmd, 'cmd')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#525B6B] hover:text-[#0F172A] cursor-pointer"
              >
                {copiedCmd ? (
                  <>
                    <Check className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Copy command
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-md bg-[#0F172A] px-3.5 py-3 text-[11.5px] leading-relaxed font-mono text-[#E2E8F0]">
              <code>{dispatchCmd}</code>
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
