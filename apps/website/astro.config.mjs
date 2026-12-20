import starlight from '@astrojs/starlight';
import {defineConfig, sharpImageService} from 'astro/config';

import {reference} from './scripts/reference/integration.mts';
import {PACKAGES} from './scripts/reference/pages.mts';
import {socialPreview} from './src/social-preview.ts';

// For absolute links: canonical URLs, and link previews' pages and pictures.
const site = 'https://react-native-gtk.dev';

// The docs pages' link preview picture, the home page's too.
const previewTags = Object.entries({
  'og:image': new URL(socialPreview.path, site).href,
  'og:image:width': String(socialPreview.width),
  'og:image:height': String(socialPreview.height),
  'og:image:alt': socialPreview.alt,
}).map(([property, content]) => ({tag: 'meta', attrs: {property, content}}));

export default defineConfig({
  site,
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
        ...previewTags,
      ],
      // The docs for apps, by what you're doing, then the contributors' own.
      sidebar: [
        {label: 'Start', items: [{autogenerate: {directory: 'getting-started'}}]},
        {
          label: 'Build',
          items: [
            'guides/routing',
            'guides/widgets',
            'guides/styling',
            'guides/accessibility',
            'guides/icons',
            'icons',
            'guides/clipboard',
            'guides/file-system',
            'guides/notifications',
            'guides/storage',
            'guides/video',
          ],
        },
        {
          label: 'Develop',
          items: ['guides/testing-apps', 'guides/driving', 'guides/native-packages'],
        },
        {label: 'Ship', items: ['guides/flatpak', 'guides/without-flatpak', 'reference/app-json']},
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
