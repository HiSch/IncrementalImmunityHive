// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * License gate for everything that ships to players.
 *
 * Walks the production dependency tree (no devDependencies: they never end up
 * in the delivered game), checks every package license against the allowlist
 * and generates
 *   - THIRD_PARTY_NOTICES.md (the part between the GENERATED markers), and
 *   - data/third-party.json (shown on the credits screen).
 *
 * Usage:
 *   node scripts/third-party-notices.mjs --write   regenerate both files
 *   node scripts/third-party-notices.mjs --check   fail if a license is not allowed
 *                                                  or a file is out of date (CI)
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Licenses compatible with AGPL-3.0-or-later, as defined in the technical concept. */
export const ALLOWED_LICENSES = new Set([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'CC0-1.0',
  'MPL-2.0',
]);

const ROOT = new URL('..', import.meta.url).pathname;
const NOTICES = join(ROOT, 'THIRD_PARTY_NOTICES.md');
const JSON_OUT = join(ROOT, 'data/third-party.json');
const BEGIN = '<!-- BEGIN GENERATED: scripts/third-party-notices.mjs -->';
const END = '<!-- END GENERATED -->';

function productionPackages() {
  const raw = execFileSync('npm', ['ls', '--omit=dev', '--all', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const found = new Map();
  const walk = (deps) => {
    for (const [name, info] of Object.entries(deps ?? {})) {
      // Unmet optional peer dependencies show up without a version: not installed, not shipped.
      if (!info.version) continue;
      const key = `${name}@${info.version}`;
      if (found.has(key)) continue;
      found.set(key, { name, version: info.version });
      walk(info.dependencies);
    }
  };
  walk(JSON.parse(raw).dependencies);
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function describe({ name, version }) {
  const dir = join(ROOT, 'node_modules', name);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const license = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type;
  const author = typeof pkg.author === 'string' ? pkg.author : (pkg.author?.name ?? 'unknown');
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  const url = (pkg.homepage ?? repo ?? `https://www.npmjs.com/package/${name}`)
    .replace(/^git\+/, '')
    .replace(/\.git$/, '');
  const licenseFile = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f));
  const text = licenseFile ? readFileSync(join(dir, licenseFile), 'utf8').trim() : null;
  // Fall back to the copyright holder named in the license text.
  const holder = text?.match(
    /copyright\s*(?:\(c\)|©)?\s*(?:[\d\s,-]+(?:present)?\s*)?([^\n]+)/i,
  )?.[1];
  const who = author !== 'unknown' ? author : (holder?.trim() ?? 'unknown');
  return { name, version, author: who.replace(/\s*<[^>]*>/, ''), license, url, text };
}

function render(packages) {
  const parts = [BEGIN, ''];
  for (const p of packages) {
    parts.push(`### ${p.name} ${p.version}`, '');
    parts.push(`- Author: ${p.author}`);
    parts.push(`- Source: ${p.url}`);
    parts.push(`- License: ${p.license}`);
    parts.push('- Used for: shipped in the game bundle', '');
    parts.push('```text', p.text ?? '(no license file in package)', '```', '');
  }
  parts.push(END);
  return parts.join('\n');
}

const mode = process.argv[2];
if (mode !== '--write' && mode !== '--check') {
  console.error('Usage: third-party-notices.mjs --write | --check');
  process.exit(2);
}

const packages = productionPackages().map(describe);
const errors = [];
for (const p of packages) {
  if (!ALLOWED_LICENSES.has(p.license)) {
    errors.push(`${p.name}@${p.version}: license "${p.license}" is not on the allowlist`);
  }
  if (!p.text) errors.push(`${p.name}@${p.version}: no license file found`);
}

const current = existsSync(NOTICES) ? readFileSync(NOTICES, 'utf8') : '';
const start = current.indexOf(BEGIN);
const stop = current.indexOf(END);
if (start < 0 || stop < 0) {
  errors.push('THIRD_PARTY_NOTICES.md is missing the GENERATED markers');
}
const notices =
  start >= 0 && stop >= 0
    ? current.slice(0, start) + render(packages) + current.slice(stop + END.length)
    : current;
const json =
  JSON.stringify(
    packages.map(({ name, version, author, license, url }) => ({
      name,
      version,
      author,
      license,
      url,
    })),
    null,
    2,
  ) + '\n';

if (mode === '--write') {
  writeFileSync(NOTICES, notices);
  writeFileSync(JSON_OUT, json);
} else {
  if (notices !== current)
    errors.push('THIRD_PARTY_NOTICES.md is out of date: run npm run licenses:generate');
  const currentJson = existsSync(JSON_OUT) ? readFileSync(JSON_OUT, 'utf8') : '';
  if (json !== currentJson)
    errors.push('data/third-party.json is out of date: run npm run licenses:generate');
}

if (errors.length > 0) {
  for (const e of errors) console.error(`✗ ${e}`);
  process.exit(1);
}
console.log(`✓ ${packages.length} production package(s), all licenses allowed.`);
