import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PACK_OPTIONS,
  buildApiUrl,
  buildCodeSnippets,
  buildGitHubReleaseUrl,
  buildWorkflowDispatchCurl,
  countModifiedOptions,
  formatBytes,
  parsePackOptionsFromQuery,
  parseProjectInput,
  sanitizeFilename,
} from './smartPack';

test('parseProjectInput accepts numeric IDs and strips .html suffix', () => {
  assert.deepEqual(parseProjectInput('104'), { ok: true, projectId: '104', source: 'id' });
  assert.deepEqual(parseProjectInput('  60917032.html  '), {
    ok: true,
    projectId: '60917032',
    source: 'id',
  });
});

test('parseProjectInput accepts Scratch and TurboWarp URLs', () => {
  assert.deepEqual(parseProjectInput('https://scratch.mit.edu/projects/104/'), {
    ok: true,
    projectId: '104',
    source: 'scratch-url',
  });
  assert.deepEqual(parseProjectInput('https://scratch.mit.edu/projects/10128407/editor'), {
    ok: true,
    projectId: '10128407',
    source: 'scratch-url',
  });
  assert.deepEqual(parseProjectInput('https://turbowarp.org/60917032/fullscreen'), {
    ok: true,
    projectId: '60917032',
    source: 'turbowarp-url',
  });
  assert.deepEqual(parseProjectInput('scratch.mit.edu/projects/104'), {
    ok: true,
    projectId: '104',
    source: 'scratch-url',
  });
});

test('parseProjectInput rejects empty, disallowed hosts, and unsafe schemes', () => {
  assert.equal(parseProjectInput('').ok, false);
  assert.equal(parseProjectInput('javascript:alert(1)').ok, false);
  assert.equal(parseProjectInput('http://127.0.0.1:8080/projects/104').ok, false);
  assert.equal(parseProjectInput('https://evil.example.com/projects/104').ok, false);
  assert.equal(parseProjectInput('https://scratch.mit.edu/users/griffpatch').ok, false);
  assert.equal(parseProjectInput('0').ok, false);
});

test('parsePackOptionsFromQuery validates and clamps bounds safely', () => {
  const opts = parsePackOptionsFromQuery({
    turbo: 'true',
    fps: '999',
    width: '-10',
    height: '720',
    bg: '112233',
    accent: 'not-a-color',
    resize: 'stretch',
    download: '1',
    username: 'coder\u0000name',
  });
  assert.equal(opts.turbo, true);
  assert.equal(opts.framerate, 250);
  assert.equal(opts.stageWidth, 1);
  assert.equal(opts.stageHeight, 720);
  assert.equal(opts.background, '#112233');
  assert.equal(opts.accent, DEFAULT_PACK_OPTIONS.accent);
  assert.equal(opts.resizeMode, 'stretch');
  assert.equal(opts.download, true);
  assert.equal(opts.username, 'codername');
});

test('buildApiUrl omits defaults and supports path and query styles', () => {
  const base = 'https://smartpack.example.com/';
  assert.equal(
    buildApiUrl(base, '104', DEFAULT_PACK_OPTIONS, 'path'),
    'https://smartpack.example.com/api/pack/104.html'
  );
  assert.equal(
    buildApiUrl(base, '104', DEFAULT_PACK_OPTIONS, 'query'),
    'https://smartpack.example.com/api/pack?project=104'
  );

  const custom = { ...DEFAULT_PACK_OPTIONS, turbo: true, framerate: 60, download: true };
  assert.equal(countModifiedOptions(custom), 3);
  assert.equal(
    buildApiUrl(base, '104', custom, 'path'),
    'https://smartpack.example.com/api/pack/104.html?turbo=true&fps=60&download=1'
  );
  assert.equal(
    buildApiUrl(base, '104', custom, 'query'),
    'https://smartpack.example.com/api/pack?project=104&turbo=true&fps=60&download=1'
  );
});

test('sanitizeFilename strips unsafe header chars and keeps .html extension', () => {
  assert.equal(sanitizeFilename('My Cool Project! \r\n', '104'), 'My-Cool-Project.html');
  assert.equal(sanitizeFilename('***', '60917032'), 'project-60917032.html');
});

test('formatBytes and buildCodeSnippets format consistently', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');

  const url = 'https://smartpack.example.com/api/pack/104.html?turbo=true&download=1';
  const snippets = buildCodeSnippets(url, '104', { ...DEFAULT_PACK_OPTIONS, title: 'Weekend' });
  assert.match(snippets.curl, /Weekend\.html/);
  assert.match(snippets.javascript, /fetch\("https:\/\/smartpack\.example\.com/);
  assert.match(snippets.python, /requests\.get/);
  assert.doesNotMatch(snippets.iframe, /download=1/);
});

test('buildGitHubReleaseUrl builds valid GitHub release URLs and sanitizes segments', () => {
  assert.equal(
    buildGitHubReleaseUrl('', ''),
    'https://github.com/<OWNER>/<REPO>/releases/latest/download/game.html'
  );
  assert.equal(
    buildGitHubReleaseUrl('Amos11Scratch', 'smart-pack'),
    'https://github.com/Amos11Scratch/smart-pack/releases/latest/download/game.html'
  );
  assert.equal(
    buildGitHubReleaseUrl('owner/bad', 'repo?bad'),
    'https://github.com/ownerbad/repobad/releases/latest/download/game.html'
  );
});

test('buildWorkflowDispatchCurl targets pack.yml workflow with project_id', () => {
  const cmd = buildWorkflowDispatchCurl('Amos11Scratch', 'smart-pack', '1374399929');
  assert.match(cmd, /repos\/Amos11Scratch\/smart-pack\/actions\/workflows\/pack\.yml\/dispatches/);
  assert.match(cmd, /"project_id":"1374399929"/);
});
