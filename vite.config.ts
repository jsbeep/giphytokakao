import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { giphyConfigFromEnv } from './api/_config'
import {
  DEFAULT_SEARCH_LIMIT,
  DEFAULT_TREND_LIMIT,
  handleGiphyRequest,
  type GiphyHandlerConfig,
} from './api/_giphyHandler'

const giphyDevApi = (config: GiphyHandlerConfig): Plugin => ({
  name: 'giphy-dev-api',
  configureServer(server) {
    server.middlewares.use('/api/giphy', (req, res) => {
      void handleGiphyRequest(req, res, config)
    })
  },
})

/** seo/* templates served at the site root, keyed by file name */
const SEO_TEMPLATES: Record<string, string> = {
  'robots.txt': 'text/plain; charset=utf-8',
  'sitemap.xml': 'application/xml; charset=utf-8',
  'llms.txt': 'text/plain; charset=utf-8',
}

/**
 * Umami's tracker, when both VITE_UMAMI_* are set. It loads async so it never holds up the app
 * (src/utils/analytics.ts queues events until it's ready), leaves the query string out of page URLs so
 * search terms (?q=) and shared GIF ids (?send=) aren't recorded, and counts only on VITE_SITE_URL's host,
 * so local dev and preview deployments stay out of the numbers.
 */
const umamiScriptTag = (env: Record<string, string>): HtmlTagDescriptor | null => {
  const src = env.VITE_UMAMI_SCRIPT_URL?.trim()
  const websiteId = env.VITE_UMAMI_WEBSITE_ID?.trim()
  if (!src || !websiteId) {
    return null
  }
  let siteHost = ''
  try {
    siteHost = env.VITE_SITE_URL ? new URL(env.VITE_SITE_URL).hostname : ''
  } catch {
    // an invalid VITE_SITE_URL: count on any host rather than none
  }
  return {
    tag: 'script',
    attrs: {
      async: true,
      src,
      'data-website-id': websiteId,
      'data-exclude-search': 'true',
      ...(siteHost ? { 'data-domains': siteHost } : {}),
    },
    injectTo: 'head',
  }
}

/** fills %VITE_*% placeholders in index.html and seo/* so deploy-specific URLs live in .env */
const siteEnv = (env: Record<string, string>): Plugin => {
  const vars: Record<string, string> = {
    VITE_SITE_URL: (env.VITE_SITE_URL || '').replace(/\/+$/, ''),
    VITE_GITHUB_URL: env.VITE_GITHUB_URL || '',
  }
  const render = (text: string) => text.replace(/%(VITE_[A-Z_]+)%/g, (match, name: string) => vars[name] ?? match)
  let root = process.cwd()
  const readTemplate = (name: string) => render(readFileSync(resolve(root, 'seo', name), 'utf8'))

  return {
    name: 'site-env',
    configResolved(config) {
      root = config.root
      if (config.command === 'build' && !vars.VITE_SITE_URL) {
        config.logger.warn('VITE_SITE_URL is not set: canonical, og:url and sitemap URLs will be relative.')
      }
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const tags: HtmlTagDescriptor[] = env.VITE_GOOGLE_SITE_VERIFICATION
          ? [{ tag: 'meta', attrs: { name: 'google-site-verification', content: env.VITE_GOOGLE_SITE_VERIFICATION }, injectTo: 'head' }]
          : []
        const umamiTag = umamiScriptTag(env)
        if (umamiTag) {
          tags.push(umamiTag)
        }
        return { html: render(html), tags }
      },
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url || '').split('?')[0].replace(/^\//, '')
        const contentType = SEO_TEMPLATES[name]
        if (!contentType) {
          next()
          return
        }
        res.setHeader('Content-Type', contentType)
        res.end(readTemplate(name))
      })
    },
    generateBundle() {
      for (const name of Object.keys(SEO_TEMPLATES)) {
        this.emitFile({ type: 'asset', fileName: name, source: readTemplate(name) })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const giphyConfig = giphyConfigFromEnv(env)
  const appVersion: string = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')).version

  return {
    base: './',
    plugins: [react(), tailwindcss(), giphyDevApi(giphyConfig), siteEnv(env)],
    // the browser calls GIPHY directly when a visitor brings their own key, so it needs the same limits
    define: {
      // shown at the bottom of Settings
      __APP_VERSION__: JSON.stringify(appVersion),
      __GIPHY_TREND_LIMIT__: JSON.stringify(giphyConfig.trendLimit ?? DEFAULT_TREND_LIMIT),
      __GIPHY_SEARCH_LIMIT__: JSON.stringify(giphyConfig.searchLimit ?? DEFAULT_SEARCH_LIMIT),
    },
    server: {
      host: '0.0.0.0',
      port: 31500,
      strictPort: true,
    },
    preview: {
      host: '0.0.0.0',
      port: 31500,
      strictPort: true,
    },
  }
})
