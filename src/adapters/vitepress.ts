import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isFunction, parseUrl, setKey, t } from 'trousse'
import type {
  DefaultTheme,
  HeadConfig,
  PageData,
  SiteConfig,
  SiteData,
  TransformContext,
} from 'vitepress'
import { faviconSize } from '../defaults.js'
import { renderFavicon } from '../favicon.js'
import locales from '../locales.json' with { type: 'json' }
import { composeMetadata, composeMetaTags, getImageUrl } from '../metadata.js'
import { createRenderer } from '../render.js'
import type { Card, ImageRef } from '../types/card.js'
import type { Style } from '../types/style.js'

export type VitepressSiteData = SiteData<DefaultTheme.Config>

export type VitepressOptions = {
  site: {
    hostname: string
    imageDir?: string
    imageUrl?: (path: string) => string
    favicon?: ImageRef & { size?: number }
  }
  card?: Partial<Card> | ((pageData: PageData, siteData: VitepressSiteData) => Partial<Card>)
  style?: Style
}

type VitepressHeadContext = Pick<
  TransformContext<DefaultTheme.Config>,
  'pageData' | 'siteData' | 'description'
>

type VitepressHooks = {
  transformHead: (context: VitepressHeadContext) => Array<HeadConfig>
  buildEnd: (config: Pick<SiteConfig, 'outDir'>) => Promise<void>
}

type Page = {
  file: string
  card: Card
}

const mdRegex = /\.md$/
const indexRegex = /(^|\/)index$/
const indexNameRegex = /index$/
const slashRegex = /\//g

const getTrail = (
  items: Array<DefaultTheme.SidebarItem>,
  link: string,
): Array<string> | undefined => {
  for (const item of items) {
    if (item.link === link) {
      return []
    }

    const trail = getTrail(item.items ?? [], link)

    if (trail && item.text) {
      return [item.text, ...trail]
    }
  }
}

const getEyebrow = (sidebar: DefaultTheme.Sidebar | undefined, path: string) => {
  if (!Array.isArray(sidebar)) {
    return
  }

  const trail = getTrail(sidebar, `/${path.replace(indexRegex, '')}`)

  return trail?.join(' › ')
}

// The page's path as VitePress serves it: an index page by its folder, any other page with .html
// unless cleanUrls drops it.
const getPageUrl = (path: string, siteData: VitepressSiteData) => {
  if (indexRegex.test(path)) {
    return path.replace(indexNameRegex, '')
  }

  return siteData.cleanUrls ? path : `${path}.html`
}

export const vitepress = (options: VitepressOptions): VitepressHooks => {
  const { site, card: cardOption, style = {} } = options
  const { hostname, imageDir = 'og', imageUrl, favicon } = site
  const faviconFile = 'favicon.png'
  const pages: Array<Page> = []
  const sources: Record<string, string> = {}
  const renderer = createRenderer(style)

  const transformHead = (context: VitepressHeadContext): Array<HeadConfig> => {
    const { pageData, siteData, description } = context
    const path = pageData.relativePath.replace(mdRegex, '')
    const isHome = path === 'index'
    const title = pageData.title || siteData.title
    const file = `${path.replace(slashRegex, '-')}.png`
    const source = sources[file]

    if (source && source !== pageData.relativePath) {
      throw new Error(
        t(locales.errors.pagesShareImage, { first: source, second: pageData.relativePath, file }),
      )
    }

    setKey(sources, file, pageData.relativePath)

    const homeCard: Card = siteData.description
      ? { description: siteData.description }
      : { title: siteData.title }
    const defaults: Card = isHome
      ? homeCard
      : {
          eyebrow: getEyebrow(siteData.themeConfig.sidebar, path),
          title,
        }
    const overrides = isFunction(cardOption) ? cardOption(pageData, siteData) : cardOption
    const card: Card = { ...defaults, ...overrides }
    // The base is absolute, so it takes the place of any path in the hostname.
    const siteUrl = parseUrl(siteData.base, hostname)?.href ?? hostname
    const image = imageUrl ? imageUrl(path) : getImageUrl(siteUrl, path, imageDir)

    pages.push({ file, card })

    const metadata = composeMetadata({
      url: parseUrl(getPageUrl(path, siteData), siteUrl)?.href ?? siteUrl,
      title,
      description,
      image: { url: image, width: style.sizes?.cardWidth, height: style.sizes?.cardHeight },
    })

    const tags: Array<HeadConfig> = composeMetaTags(metadata)

    if (favicon) {
      const sizes = `${favicon.size ?? faviconSize}x${favicon.size ?? faviconSize}`

      tags.push([
        'link',
        { rel: 'icon', href: `${siteData.base}${faviconFile}`, type: 'image/png', sizes },
      ])
    }

    return tags
  }

  const buildEnd = async ({ outDir }: Pick<SiteConfig, 'outDir'>) => {
    const dir = join(outDir, imageDir)

    await mkdir(dir, { recursive: true })

    if (favicon) {
      await writeFile(join(outDir, faviconFile), await renderFavicon(favicon, favicon.size))
    }

    for (const page of pages) {
      const png = await renderer.renderPng(page.card)

      await writeFile(join(dir, page.file), png)
    }
  }

  return { transformHead, buildEnd }
}
