import type { Config } from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import { themes as prismThemes } from 'prism-react-renderer';

// O conteúdo NÃO fica aqui: o site lê ../../docs e ../../specs direto,
// para existir uma única fonte da verdade (decisão 27).
// URL e caminho vêm do workflow de deploy (GitHub Pages).
const githubUser = process.env.GITHUB_USER ?? 'SEU-USUARIO';
const repoName = process.env.REPO_NAME ?? 'plataforma-estudos';
const repoUrl = `https://github.com/${githubUser}/${repoName}`;

const config: Config = {
  title: 'Plataforma de Organização de Estudos',
  tagline: 'Documentação do projeto',
  favicon: 'img/favicon.svg',

  url: process.env.DOCS_URL ?? `https://${githubUser}.github.io`,
  baseUrl: process.env.DOCS_BASE_URL ?? '/',
  organizationName: githubUser,
  projectName: repoName,
  trailingSlash: false,

  onBrokenLinks: 'throw',

  i18n: {
    defaultLocale: 'pt-BR',
    locales: ['pt-BR'],
  },

  markdown: {
    // .md é lido como CommonMark (não MDX): textos como <conteudo_do_usuario>
    // e chaves de JSON não quebram o build. Só .mdx usaria MDX.
    format: 'detect',
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'throw',
    },
  },

  themes: ['@docusaurus/theme-mermaid'],

  presets: [
    [
      'classic',
      {
        docs: {
          path: '../../docs',
          routeBasePath: '/',
          sidebarPath: './sidebars.ts',
          editUrl: `${repoUrl}/edit/main/apps/docs/`,
          showLastUpdateTime: false,
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  plugins: [
    [
      '@docusaurus/plugin-content-docs',
      {
        id: 'specs',
        path: '../../specs',
        routeBasePath: 'specs',
        sidebarPath: './sidebars-specs.ts',
        editUrl: `${repoUrl}/edit/main/apps/docs/`,
      },
    ],
  ],

  themeConfig: {
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'Estudos',
      logo: {
        alt: 'Logo',
        src: 'img/favicon.svg',
      },
      items: [
        { type: 'docSidebar', sidebarId: 'docs', position: 'left', label: 'Documentação' },
        { type: 'docSidebar', docsPluginId: 'specs', sidebarId: 'specs', position: 'left', label: 'Specs' },
        { href: repoUrl, label: 'GitHub', position: 'right' },
      ],
    },
    footer: {
      style: 'dark',
      copyright: `Projeto Final da Especialização em Desenvolvimento com IA (Programadores do Amanhã), ${new Date().getFullYear()}.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['bash', 'json', 'yaml'],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
