import { MetadataRoute } from 'next';
import { seoConfig } from '@/lib/seo';

/**
 * Dynamic sitemap.xml generation
 * Includes all localized pages with proper hreflang support
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = seoConfig.siteUrl;
  const lastModified = new Date('2026-12-19');

  // Define all pages with their SEO metadata
  // Note: middleware uses localePrefix: 'always', so live canonical pages are /en/* and /zh/*
  const pages = [
    {
      path: '',
      priority: 1.0,
      changeFrequency: 'weekly' as const,
      lastModified
    },
    {
      path: '/about',
      priority: 0.9,
      changeFrequency: 'monthly' as const,
      lastModified
    },
    {
      path: '/resources',
      priority: 0.8,
      changeFrequency: 'weekly' as const,
      lastModified
    },
    {
      path: '/privacy',
      priority: 0.3,
      changeFrequency: 'yearly' as const,
      lastModified
    },
    {
      path: '/terms',
      priority: 0.3,
      changeFrequency: 'yearly' as const,
      lastModified
    },
    {
      path: '/contact',
      priority: 0.3,
      changeFrequency: 'yearly' as const,
      lastModified
    }
  ];

  // Generate sitemap entries for each page with alternates
  const entries: MetadataRoute.Sitemap = [];

  for (const page of pages) {
    const enUrl = `${baseUrl}/en${page.path}`;
    const zhUrl = `${baseUrl}/zh${page.path}`;
    const languages = {
      en: enUrl,
      zh: zhUrl,
      'x-default': enUrl,
    };

    // English version
    entries.push({
      url: enUrl,
      lastModified: page.lastModified,
      changeFrequency: page.changeFrequency,
      priority: page.priority,
      alternates: { languages },
    });

    // Chinese version
    entries.push({
      url: zhUrl,
      lastModified: page.lastModified,
      changeFrequency: page.changeFrequency,
      priority: Number((page.priority * 0.95).toFixed(2)),
      alternates: { languages },
    });
  }

  return entries;
}
