import starlight from '@astrojs/starlight';
import {defineConfig, sharpImageService} from 'astro/config';

import {reference} from './scripts/reference/integration.mts';
import {PACKAGES} from './scripts/reference/pages.mts';

export default defineConfig({
  // For absolute links: canonical URLs, and link previews' pages and pictures.
  site: 'https://react-native-gtk.dev',
  // The site's pictures are screenshots, of text and flat colors, which
  // lossy WebP blurs and fringes: lossless keeps them sharp, and small.
  image: {service: sharpImageService({webp: {lossless: true}})},
  integrations: [
    reference(),
    starlight({
      title: 'React Native GTK',
      description: 'Build native Linux apps with React Native, rendered with GTK and libadwaita.',
      favicon: '/favicon.svg',
      customCss: ['./src/styles/theme.css'],
      // The header the home page has too, with the site's links, and the
      // system's light or dark style, with no picker.
      components: {
        Header: './src/components/Header.astro',
        ThemeProvider: './src/components/ThemeProvider.astro',
        ThemeSelect: './src/components/ThemeSelect.astro',
      },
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
            'guides/adwaita',
            'guides/styling',
            'guides/accessibility',
            'guides/icons',
            'icons',
            'guides/file-system',
            'guides/notifications',
            'guides/video',
          ],
        },
        {
          label: 'Develop',
          items: ['guides/testing-apps', 'guides/driving', 'guides/native-packages'],
        },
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
