/**
 * React Native GTK's section of an app's AGENTS.md, which tells AI agents how
 * apps are written, where the docs of the version installed are, and how to
 * check their work, from this version's template, so it follows the platform
 * as the app upgrades: `init-gtk` writes it, `run-gtk` and `drive-gtk` refresh
 * it, and `agents-gtk` writes it again where it was removed. Only what is
 * between the section's markers is replaced; the rest is the app's own.
 * CLAUDE.md imports AGENTS.md, for Claude Code.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {fail} = require('./fail');

const TEMPLATE = path.join(__dirname, '..', 'template', 'AGENTS.md');
const BEGIN = '<!-- BEGIN:react-native-gtk -->';
const END = '<!-- END:react-native-gtk -->';
const IMPORT = '@AGENTS.md';

/**
 * `content`, an AGENTS.md, with this version's section: in place of the one
 * between the markers, or before the rest if it has none.
 *
 * @param {string | null} content
 * @param {string} section
 * @returns {string}
 */
function withSection(content, section) {
  if (content == null) {
    return section;
  }
  const begin = content.indexOf(BEGIN);
  const end = content.indexOf(END);
  if (begin < 0 && end < 0) {
    return `${section}\n${content}`;
  }
  if (begin < 0 || end < begin) {
    fail(
      `AGENTS.md has one of ${BEGIN} and ${END} without the other: fix it, then run this again.`,
    );
  }
  return content.slice(0, begin) + section.trimEnd() + content.slice(end + END.length);
}

/**
 * Writes the section into the AGENTS.md in `root`, and the import into its
 * CLAUDE.md. Returns what it changed, for the user.
 *
 * @param {string} root
 * @returns {string[]}
 */
function writeAgentsSection(root) {
  const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
  const changed = [];
  const agents = path.join(root, 'AGENTS.md');
  const before = read(agents);
  const after = withSection(before, fs.readFileSync(TEMPLATE, 'utf8'));
  if (after !== before) {
    fs.writeFileSync(agents, after);
    changed.push(
      before == null ? 'Wrote AGENTS.md' : "Updated React Native GTK's section of AGENTS.md",
    );
  }
  const claude = path.join(root, 'CLAUDE.md');
  const claudeContent = read(claude);
  if (claudeContent == null || !claudeContent.split('\n').some(line => line.trim() === IMPORT)) {
    fs.writeFileSync(
      claude,
      claudeContent == null ? `${IMPORT}\n` : `${IMPORT}\n\n${claudeContent}`,
    );
    changed.push(
      `${claudeContent == null ? 'Wrote' : 'Added the import of AGENTS.md to'} CLAUDE.md`,
    );
  }
  return changed;
}

/**
 * Replaces the section of the AGENTS.md in `root` with this version's, if it
 * has the section whole, as running the app does, so an upgrade brings its
 * own: an app that removed the section, or never had one, keeps it so.
 * Returns what it changed, for the user, or null.
 *
 * @param {string} root
 * @returns {string | null}
 */
function refreshAgentsSection(root) {
  const file = path.join(root, 'AGENTS.md');
  if (!fs.existsSync(file)) {
    return null;
  }
  const content = fs.readFileSync(file, 'utf8');
  const begin = content.indexOf(BEGIN);
  const end = content.indexOf(END);
  if (begin < 0 || end < begin) {
    return null;
  }
  const refreshed = withSection(content, fs.readFileSync(TEMPLATE, 'utf8'));
  if (refreshed === content) {
    return null;
  }
  fs.writeFileSync(file, refreshed);
  return "Updated React Native GTK's section of AGENTS.md, for this version";
}

module.exports = {refreshAgentsSection, writeAgentsSection};
