/**
 * `react-native agents-gtk`: writes React Native GTK's section of the app's
 * AGENTS.md from the version installed (agentsSection.js), where it is
 * missing, as `run-gtk` and `drive-gtk` refresh only a section that is there.
 */

'use strict';

const {writeAgentsSection} = require('./agentsSection');

/**
 * @param {string[]} _argv
 * @param {import('@react-native-community/cli-types').Config} ctx
 */
function agentsGtk(_argv, ctx) {
  const changed = writeAgentsSection(ctx.root);
  console.log(changed.length > 0 ? `${changed.join('. ')}.` : 'AGENTS.md is up to date.');
}

module.exports = {
  name: 'agents-gtk',
  description:
    "Writes React Native GTK's section of AGENTS.md, for AI agents, from the version installed, keeping the rest, and CLAUDE.md's import of AGENTS.md. Running the app refreshes a section that is there; this adds one that is not.",
  func: agentsGtk,
};
