import { useEffect, useLayoutEffect } from 'react'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

const DEFAULT_META = {
  title: 'Taraj Global | B2B Lead Generation & Demand Generation Agency',
  description: 'Scale your B2B sales pipeline with Taraj Global. We deliver high-impact B2B lead generation, account-based marketing (ABM), appointment setting, and verified B2B data.',
  keywords: 'B2B lead generation, demand generation, account-based marketing, appointment setting, B2B data, BANT qualification, MQL, SQL, email marketing, content syndication',
  siteUrl: 'https://tarajglobal.com',
  defaultImage: 'https://tarajglobal.com/OnlyTG-%203.png',
  siteName: 'Taraj Global',
  twitterHandle: '@tarajglobal'
}

/**
 * Reusable SEO Component with React 19-safe imperative <head> synchronization.
 *
 * Updates standard meta tags, canonical URL, robots directives, Open Graph,
 * Twitter Cards, and JSON-LD structured data directly on document.head without
 * React 19 HostHoistable fibers, preventing removeChild crashes during unmount
 * and route/history transitions. Static/SSR builds emit initial crawlable tags
 * via prerender-meta.mjs, pageSeoRenderer.js, and blogSeoRenderer.js.
 */
const SEO = ({
  title,
  description,
  keywords,
  canonical,
  ogTitle,
  ogDescription,
  ogImage,
  ogType = 'website',
  twitterCard = 'summary_large_image',
  twitterTitle,
  twitterDescription,
  twitterImage,
  robots,
  noIndex = false,
  schemaJson,
  isFromCMS = false
}) => {
  const fullTitle = title 
    ? (isFromCMS ? title : (title.includes('Taraj Global') || title.includes('TaRaj Global') ? title : `${title} | Taraj Global`))
    : DEFAULT_META.title

  const metaDescription = description || DEFAULT_META.description
  const metaKeywords = keywords || DEFAULT_META.keywords

  // Ensure canonical URL is always page-specific and NEVER falls back to homepage on subroutes
  const canonicalUrl = canonical 
    ? (canonical.startsWith('http://') || canonical.startsWith('https://')
        ? canonical 
        : `${DEFAULT_META.siteUrl}${canonical.startsWith('/') ? '' : '/'}${canonical}`)
    : (typeof window !== 'undefined' && window.location.pathname && window.location.pathname !== '/'
        ? `${DEFAULT_META.siteUrl}${window.location.pathname.replace(/\/+$/, '')}`
        : DEFAULT_META.siteUrl)

  const metaOgTitle = ogTitle || fullTitle
  const metaOgDescription = ogDescription || metaDescription
  const metaOgImage = ogImage 
    ? (ogImage.startsWith('http://') || ogImage.startsWith('https://')
        ? ogImage 
        : `${DEFAULT_META.siteUrl}${ogImage.startsWith('/') ? '' : '/'}${ogImage}`)
    : DEFAULT_META.defaultImage

  const metaTwitterTitle = twitterTitle || metaOgTitle
  const metaTwitterDescription = twitterDescription || metaOgDescription
  const metaTwitterImage = twitterImage 
    ? (twitterImage.startsWith('http://') || twitterImage.startsWith('https://')
        ? twitterImage 
        : `${DEFAULT_META.siteUrl}${twitterImage.startsWith('/') ? '' : '/'}${twitterImage}`)
    : metaOgImage

  const isNoIndex = noIndex || (robots && robots.toLowerCase().includes('noindex'))
  const robotsDirective = isNoIndex
    ? (robots && robots.includes('noindex') ? robots : 'noindex, nofollow')
    : (robots || 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1')

  // Active client-side DOM synchronization before paint to prevent stale metadata
  // and eliminate React 19 HostHoistable removeChild crashes on unmount/back navigation.
  useIsomorphicLayoutEffect(() => {
    if (typeof document === 'undefined' || !document.head) return

    // 1. Update document.title and deduplicate any extra <title> tags
    document.title = fullTitle
    const titleTags = document.querySelectorAll('head > title')
    if (titleTags.length > 0) {
      titleTags[0].textContent = fullTitle
      titleTags[0].removeAttribute('data-prerender')
      for (let i = 1; i < titleTags.length; i++) {
        titleTags[i].remove()
      }
    } else {
      const t = document.createElement('title')
      t.textContent = fullTitle
      document.head.appendChild(t)
    }

    // Helper to safely set a meta tag, update in place, and purge stale duplicates
    const syncMetaTag = (attrName, attrValue, content) => {
      const selector = `meta[${attrName}="${attrValue}"]`
      const matches = document.querySelectorAll(selector)
      if (content === undefined || content === null || content === '') {
        matches.forEach((m) => m.remove())
        return
      }
      if (matches.length > 0) {
        matches[0].setAttribute('content', content)
        matches[0].removeAttribute('data-prerender')
        for (let i = 1; i < matches.length; i++) {
          matches[i].remove()
        }
      } else {
        const tag = document.createElement('meta')
        tag.setAttribute(attrName, attrValue)
        tag.setAttribute('content', content)
        document.head.appendChild(tag)
      }
    }

    // 2. Standard Meta Tags
    syncMetaTag('name', 'description', metaDescription)
    syncMetaTag('name', 'keywords', metaKeywords)
    syncMetaTag('name', 'robots', robotsDirective)

    // 3. Canonical Link Tag
    const canonicalMatches = document.querySelectorAll('link[rel="canonical"]')
    if (isNoIndex) {
      canonicalMatches.forEach((c) => c.remove())
    } else {
      if (canonicalMatches.length > 0) {
        canonicalMatches[0].setAttribute('href', canonicalUrl)
        canonicalMatches[0].removeAttribute('data-prerender')
        for (let i = 1; i < canonicalMatches.length; i++) {
          canonicalMatches[i].remove()
        }
      } else {
        const canonicalTag = document.createElement('link')
        canonicalTag.setAttribute('rel', 'canonical')
        canonicalTag.setAttribute('href', canonicalUrl)
        document.head.appendChild(canonicalTag)
      }
    }

    // 4. Open Graph Tags
    syncMetaTag('property', 'og:site_name', DEFAULT_META.siteName)
    syncMetaTag('property', 'og:title', metaOgTitle)
    syncMetaTag('property', 'og:description', metaOgDescription)
    syncMetaTag('property', 'og:type', ogType)
    syncMetaTag('property', 'og:url', canonicalUrl)
    syncMetaTag('property', 'og:image', metaOgImage)
    syncMetaTag('property', 'og:locale', 'en_US')

    // 5. Twitter Card Tags
    syncMetaTag('name', 'twitter:card', twitterCard)
    syncMetaTag('name', 'twitter:site', DEFAULT_META.twitterHandle)
    syncMetaTag('name', 'twitter:creator', DEFAULT_META.twitterHandle)
    syncMetaTag('name', 'twitter:title', metaTwitterTitle)
    syncMetaTag('name', 'twitter:description', metaTwitterDescription)
    syncMetaTag('name', 'twitter:image', metaTwitterImage)

    // 6. JSON-LD Structured Data Schema Tag
    document.querySelectorAll('script[type="application/ld+json"][data-prerender]').forEach((s) => s.remove())
    let schemaTag = document.querySelector('script[data-managed="seo-schema"]')
    if (schemaJson) {
      if (!schemaTag) {
        schemaTag = document.createElement('script')
        schemaTag.setAttribute('type', 'application/ld+json')
        schemaTag.setAttribute('data-managed', 'seo-schema')
        document.head.appendChild(schemaTag)
      }
      schemaTag.textContent = typeof schemaJson === 'string' ? schemaJson : JSON.stringify(schemaJson)
    } else if (schemaTag) {
      schemaTag.remove()
    }
  }, [
    fullTitle,
    metaDescription,
    metaKeywords,
    canonicalUrl,
    metaOgTitle,
    metaOgDescription,
    metaOgImage,
    metaTwitterTitle,
    metaTwitterDescription,
    metaTwitterImage,
    robotsDirective,
    isNoIndex,
    ogType,
    twitterCard,
    schemaJson
  ])

  return null
}

export default SEO
