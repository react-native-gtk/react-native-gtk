import starlight from '@astrojs/starlight';
import {defineConfig} from 'astro/config';

export default defineConfig({
  integrations: [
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
      sidebar: [
        {label: 'Getting started', items: [{autogenerate: {directory: 'getting-started'}}]},
        {label: 'Guides', items: [{autogenerate: {directory: 'guides'}}]},
        {
          label: 'API',
          items: [
            {
              label: 'Adwaita',
              collapsed: true,
              items: [{autogenerate: {directory: 'api/adwaita'}}],
            },
          ],
        },
        {label: 'Reference', items: [{autogenerate: {directory: 'reference'}}]},
        {label: 'Architecture', items: [{autogenerate: {directory: 'architecture'}}]},
      ],
    }),
  ],
});
