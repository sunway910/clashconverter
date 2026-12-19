import { describe, it, expect } from 'vitest';
import robots, { AI_CRAWLERS } from '@/app/robots';
import sitemap from '@/app/sitemap';
import { generateLlmsTxt, generateLlmsFullTxt, GEO_PROTOCOL_COMPATIBILITY } from '@/lib/llms';
import {
  seoConfig,
  getLocalizedMetadata,
  generateOrganizationSchema,
  generateWebSiteSchema,
  generateSoftwareApplicationSchema,
  generateProfilePageSchema,
  generateCollectionPageSchema,
} from '@/lib/seo';

describe('GEO Audit Readiness (seo-skills/geo-audit-skill criteria)', () => {
  describe('1. Technical Access & AI Crawler Permissions (/geo:technical)', () => {
    it('explicitly allows major AI search and retrieval crawlers in robots.txt', () => {
      const config = robots();
      const rules = Array.isArray(config.rules) ? config.rules : [config.rules];

      expect(AI_CRAWLERS).toContain('GPTBot');
      expect(AI_CRAWLERS).toContain('OAI-SearchBot');
      expect(AI_CRAWLERS).toContain('ChatGPT-User');
      expect(AI_CRAWLERS).toContain('ClaudeBot');
      expect(AI_CRAWLERS).toContain('PerplexityBot');
      expect(AI_CRAWLERS).toContain('Google-Extended');

      const aiRule = rules.find(
        (r) => Array.isArray(r.userAgent) && r.userAgent.includes('GPTBot')
      );
      expect(aiRule).toBeDefined();
      expect(aiRule?.allow).toContain('/');
      expect(aiRule?.allow).toContain('/llms.txt');
      expect(aiRule?.allow).toContain('/llms-full.txt');
      expect(config.sitemap).toBe('https://clashconverter.com/sitemap.xml');
    });

    it('generates direct non-redirecting /en and /zh URLs with language alternates in sitemap.xml', () => {
      const entries = sitemap();
      const urls = entries.map((e) => e.url);

      expect(urls).toContain('https://clashconverter.com/en');
      expect(urls).toContain('https://clashconverter.com/zh');
      expect(urls).toContain('https://clashconverter.com/en/about');
      expect(urls).toContain('https://clashconverter.com/zh/about');
      expect(urls).toContain('https://clashconverter.com/en/resources');
      expect(urls).toContain('https://clashconverter.com/zh/resources');
      // Root URL redirects via 307 in middleware, so sitemap should not list bare root
      expect(urls).not.toContain('https://clashconverter.com');

      for (const entry of entries) {
        expect(entry.alternates?.languages).toBeDefined();
        expect(entry.alternates?.languages?.['x-default']).toMatch(/^https:\/\/clashconverter\.com\/en/);
      }
    });

    it('aligns localized canonical URLs with live /en and /zh routes', () => {
      expect(getLocalizedMetadata('en').canonical).toBe('https://clashconverter.com/en');
      expect(getLocalizedMetadata('zh').canonical).toBe('https://clashconverter.com/zh');
    });
  });

  describe('2. Platform Readiness & llms.txt Specification (/geo:llmstxt)', () => {
    it('formats llms.txt according to llmstxt.org (H1 first line, summary blockquote, H2 link lists)', () => {
      const txt = generateLlmsTxt();
      const lines = txt.trim().split('\n');

      // H1 heading on first line
      expect(lines[0]).toBe('# ClashConverter');
      // Summary blockquote present
      expect(txt).toContain('\n> ClashConverter is an open-source, privacy-first, client-side proxy configuration converter');
      // Categorized H2 sections with markdown links
      expect(txt).toContain('## Core Tools & Pages');
      expect(txt).toContain('## Technical Reference');
      expect(txt).toContain('## Optional');
      expect(txt).toContain('https://clashconverter.com/en');
      expect(txt).toContain('https://clashconverter.com/llms-full.txt');
    });

    it('includes full protocol compatibility table and direct FAQs in llms-full.txt', () => {
      const fullTxt = generateLlmsFullTxt();
      expect(fullTxt.startsWith('# ClashConverter')).toBe(true);
      expect(fullTxt).toContain('| Output Format | File Extension | Supported Protocols |');
      for (const row of GEO_PROTOCOL_COMPATIBILITY) {
        expect(fullTxt).toContain(row.format);
      }
      expect(fullTxt).toContain('## 6. Frequently Asked Questions');
    });
  });

  describe('3. Schema Markup & Brand Authority (/geo:schema & /geo:brand)', () => {
    it('links Organization, WebSite, WebApplication, AboutPage, and CollectionPage via @id and sameAs', () => {
      const org = generateOrganizationSchema();
      const site = generateWebSiteSchema();
      const app = generateSoftwareApplicationSchema('en');
      const about = generateProfilePageSchema('en');
      const resources = generateCollectionPageSchema('en');

      expect(org['@id']).toBe('https://clashconverter.com/#organization');
      expect(org.sameAs).toContain(seoConfig.githubUrl);

      expect(site['@id']).toBe('https://clashconverter.com/#website');
      expect(site).not.toHaveProperty('potentialAction'); // No dead /search endpoint

      expect(app['@id']).toBe('https://clashconverter.com/#webapp');
      expect(app.codeRepository).toBe(seoConfig.githubUrl);
      expect(app.author).toEqual({ '@id': 'https://clashconverter.com/#organization' });

      expect(about['@type']).toBe('AboutPage');
      expect(about.url).toBe('https://clashconverter.com/en/about');
      expect(resources.url).toBe('https://clashconverter.com/en/resources');
    });
  });
});
