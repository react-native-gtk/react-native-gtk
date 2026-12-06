/**
 * Extracts the packages the API reference documents and plans its pages,
 * for the website's and the shipped docs' renderers.
 */

import {extract} from './extract.mts';
import {PACKAGES} from './pages.mts';
import {type Plan, planPages} from './plan.mts';
import {type Dialect, renderPages} from './render.mts';

// The reference's pages in a dialect, by path, and every error found
// extracting, placing and writing them.
export function buildReference(dialect: Dialect): {
  plan: Plan;
  pages: Map<string, string>;
  errors: string[];
} {
  const packages = extract(PACKAGES.map(config => ({name: config.package, omit: config.omit}))).map(
    (pkg, index) => ({
      ...pkg,
      summary: PACKAGES[index].summary ?? pkg.summary,
    }),
  );
  const plan = planPages(packages);
  const {pages, errors} = renderPages(plan, dialect);
  return {
    plan,
    pages,
    errors: [...packages.flatMap(pkg => pkg.errors), ...plan.errors, ...errors],
  };
}
