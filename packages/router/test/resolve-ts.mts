// Lets Node import the router's modules as Metro does, without extensions:
// its TypeScript, and the plain JavaScript it shares with the CLI.
import {registerHooks} from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (!/^\.\.?\/[^.]+$/.test(specifier)) {
      return nextResolve(specifier, context);
    }
    try {
      return nextResolve(`${specifier}.ts`, context);
    } catch {
      return nextResolve(`${specifier}.js`, context);
    }
  },
});
