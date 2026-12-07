import starlight from '@astrojs/starlight';
import {defineConfig} from 'astro/config';

import {reference} from './scripts/reference/integration.mts';
import {PACKAGES} from './scripts/reference/pages.mts';

export default defineConfig({
  integrations: [
    reference(),
    starlight({
      title: 'React Native GTK',
      description: 'Build native Linux apps with React Native, rendered with GTK and libadwaita.',
      favicon: '/favicon.svg',
      customCss: ['./src/styles/theme.css'],
      head: [
        {
          tag: 'link',
          attrs: {
            rel: 'preload',
            href: '/fonts/AdwaitaSans-Regular.woff2',
            as: 'font',
            type: 'font/woff2',
            crossorigin: '',
          },
        },
      ],
      // The docs for apps, by what you're doing, then the contributors' own.
      sidebar: [
        {label: 'Start', items: [{autogenerate: {directory: 'getting-started'}}]},
        {
          label: 'Build',
          items: [
            'guides/routing',
            'guides/navigation',
            'guides/adwaita',
            'guides/icons',
            'guides/file-system',
            'guides/portals',
            'guides/video',
          ],
        },
        {label: 'Develop', items: ['guides/testing-apps', 'guides/native-packages']},
        {label: 'Ship', items: ['guides/flatpak', 'reference/app-json']},
        {
          label: 'API',
          // A group of each package, of the pages the reference writes.
          items: PACKAGES.map(config => ({
            label: config.title,
            collapsed: true,
            items: [{autogenerate: {directory: `api/${config.slug}`}}],
          })),
        },
        {label: 'Reference', items: ['reference/components']},
        {
          label: 'Contributing',
          collapsed: true,
          items: [
            'contributing',
            'contributing/setup',
            'contributing/running',
            'contributing/testing',
            {
              label: 'How it works',
              items: [{autogenerate: {directory: 'contributing/architecture'}}],
            },
          ],
        },
      ],
    }),
  ],
});
