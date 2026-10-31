// Lets Node import the router's TypeScript as Metro does, without extensions.
import {registerHooks} from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(
      /^\.\/[^.]+$/.test(specifier) ? `${specifier}.ts`
        : specifier,
      context,
    );
  },
});
