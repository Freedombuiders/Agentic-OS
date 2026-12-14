import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

// Tài liệu hướng dẫn sử dụng Lenxy SMP + Founder Agentic OS (AIOS). Tiếng Việt là bản gốc (/), tiếng Anh ở /en/
// (i18n/en/docusaurus-plugin-content-docs/current). Ảnh chụp: scripts/capture.mjs.
const config: Config = {
  title: 'Lenxy · AIOS',
  tagline: 'Hướng dẫn sử dụng Lenxy SMP và Founder Agentic OS',
  favicon: 'img/favicon.ico',
  future: {v4: true},
  // Deploy dưới đường dẫn con (vd lenxy.ainexus.vn/docs/): DOCS_URL=https://lenxy.ainexus.vn DOCS_BASE_URL=/docs/ npm run build
  url: process.env.DOCS_URL ?? 'http://localhost',
  baseUrl: process.env.DOCS_BASE_URL ?? '/',
  onBrokenLinks: 'throw',
  markdown: {hooks: {onBrokenMarkdownLinks: 'warn'}},
  i18n: {
    defaultLocale: 'vi',
    locales: ['vi', 'en'],
    localeConfigs: {
      vi: {label: 'Tiếng Việt', htmlLang: 'vi'},
      en: {label: 'English', htmlLang: 'en'},
    },
  },
  presets: [
    [
      'classic',
      {
        docs: {sidebarPath: './sidebars.ts', routeBasePath: '/'},
        blog: false,
        theme: {customCss: './src/css/custom.css'},
      } satisfies Preset.Options,
    ],
  ],
  themeConfig: {
    colorMode: {respectPrefersColorScheme: true},
    docs: {sidebar: {hideable: true}},
    navbar: {
      title: 'Lenxy · AIOS',
      logo: {alt: 'Logo', src: 'img/logo.svg'},
      items: [
        {type: 'docSidebar', sidebarId: 'spa', position: 'left', label: 'Lenxy SMP (Spa)'},
        {type: 'docSidebar', sidebarId: 'system', position: 'left', label: 'Hệ thống AIOS'},
        {type: 'localeDropdown', position: 'right'},
      ],
    },
    footer: {style: 'dark', copyright: `Lenxy SMP · Founder Agentic OS — ${new Date().getFullYear()}`},
    prism: {theme: prismThemes.github, darkTheme: prismThemes.dracula},
  } satisfies Preset.ThemeConfig,
};

export default config;
