import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import {
  generateRandomShortKey,
  validateCustomShortKey,
  isPrivateOrReservedHostname,
  validateExternalHttpUrl,
  decodeMyUrlsLongUrl,
  MemoryShortUrlStore,
  CloudflareKvShortUrlStore,
  ShortUrlBackendService,
  encodeStandardBase64,
  encodeWebShareHash,
  decodeWebShareHash,
  buildDynamicSubscriptionUrl,
  buildClientImportSchemeUrl,
} from '@/lib/shorturl';
import { POST as shortPost } from '@/app/api/short/route';
import { GET as resolveShortGet } from '@/app/s/[key]/route';

describe('Short URL Module (CareyWang/MyUrls & sub-web integration)', () => {
  describe('1. Key generation & custom shortKey validation', () => {
    it('generates 7-character alphanumeric Base62 random short keys', () => {
      for (let i = 0; i < 20; i++) {
        const key = generateRandomShortKey();
        expect(key).toMatch(/^[0-9A-Za-z]{7}$/);
      }
    });

    it('accepts valid custom short keys and rejects reserved or malformed keys', () => {
      expect(validateCustomShortKey('my-clash_01')).toEqual({
        valid: true,
        normalized: 'my-clash_01',
      });
      expect(validateCustomShortKey('short').valid).toBe(false);
      expect(validateCustomShortKey('api').valid).toBe(false);
      expect(validateCustomShortKey('en').valid).toBe(false);
      expect(validateCustomShortKey('a'.repeat(21)).valid).toBe(false);
      expect(validateCustomShortKey('bad/key').valid).toBe(false);
    });
  });

  describe('2. SSRF protection & MyUrls Base64 longUrl decoding', () => {
    it('blocks private, loopback, and metadata hostnames', () => {
      expect(isPrivateOrReservedHostname('localhost')).toBe(true);
      expect(isPrivateOrReservedHostname('127.0.0.1')).toBe(true);
      expect(isPrivateOrReservedHostname('10.0.0.5')).toBe(true);
      expect(isPrivateOrReservedHostname('172.16.10.2')).toBe(true);
      expect(isPrivateOrReservedHostname('192.168.1.1')).toBe(true);
      expect(isPrivateOrReservedHostname('169.254.169.254')).toBe(true);
      expect(isPrivateOrReservedHostname('[::1]')).toBe(true);

      expect(isPrivateOrReservedHostname('sub.example.com')).toBe(false);
      expect(isPrivateOrReservedHostname('8.8.8.8')).toBe(false);
    });

    it('validates external HTTP/HTTPS URLs and rejects file/javascript/private URLs', () => {
      expect(validateExternalHttpUrl('https://sub.example.com/api/v1/client/subscribe?token=abc').valid).toBe(true);
      expect(validateExternalHttpUrl('javascript:alert(1)').valid).toBe(false);
      expect(validateExternalHttpUrl('http://127.0.0.1:8080/sub').valid).toBe(false);
    });

    it('decodes both plain and Base64-encoded MyUrls longUrl payloads', () => {
      const target = 'https://clashconverter.com/api/sub?target=clash-meta&url=https%3A%2F%2Fsub.example.com';
      const b64 = encodeStandardBase64(target);
      expect(decodeMyUrlsLongUrl(target)).toBe(target);
      expect(decodeMyUrlsLongUrl(b64)).toBe(target);
    });
  });

  describe('3. ShortUrlBackendService & atomic non-overwrite behavior', () => {
    it('creates redirect short links and refuses to overwrite an existing custom shortKey', async () => {
      const store = new MemoryShortUrlStore(new Map());
      const service = new ShortUrlBackendService(store);

      const first = await service.createShortUrl({
        baseOrigin: 'https://clashconverter.com',
        longUrl: encodeStandardBase64('https://clashconverter.com/api/sub?target=clash-meta&url=https%3A%2F%2Fexample.com%2Fsub'),
        shortKey: 'vip-sub',
      });

      expect(first.Code).toBe(1);
      expect(first.ShortUrl).toBe('https://clashconverter.com/s/vip-sub');

      // Duplicate key attempt must fail with Code: 0 (MyUrls atomic SetNX rule)
      const duplicate = await service.createShortUrl({
        baseOrigin: 'https://clashconverter.com',
        longUrl: 'https://example.org/other',
        shortKey: 'vip-sub',
      });
      expect(duplicate.Code).toBe(0);
      expect(duplicate.Message).toContain('already exists');

      // Loop prevention: cannot shorten /s/* or /short on same host
      const selfLoop = await service.createShortUrl({
        baseOrigin: 'https://clashconverter.com',
        longUrl: 'https://clashconverter.com/s/vip-sub',
      });
      expect(selfLoop.Code).toBe(0);
    });

    it('supports Cloudflare KV adapter with TTL expiration', async () => {
      const mockMap = new Map<string, string>();
      const kvStore = new CloudflareKvShortUrlStore({
        async get(k) {
          return mockMap.get(k) ?? null;
        },
        async put(k, v) {
          mockMap.set(k, v);
        },
      });
      const service = new ShortUrlBackendService(kvStore);

      const created = await service.createShortUrl({
        baseOrigin: 'https://clashconverter.com',
        content: 'proxies:\n  - name: HK\n    type: ss\n',
        format: 'clash-meta',
        ttl: '7d',
      });

      expect(created.Code).toBe(1);
      expect(created.ShortKey).toMatch(/^[0-9A-Za-z]{7}$/);

      const resolved = await service.resolveKey(created.ShortKey!);
      expect(resolved?.type).toBe('raw-config');
      expect(resolved?.format).toBe('clash-meta');
      expect(resolved?.content).toContain('proxies:');
    });
  });

  describe('4. Route Handlers: POST /api/short and GET /s/[key]', () => {
    it('accepts MyUrls multipart/form-data POST and resolves 302 redirect on GET /s/[key]', async () => {
      const uniqueKey = `t_${Date.now().toString(36)}`;
      const targetUrl = 'https://example.com/subscribe?clash=1';

      const form = new FormData();
      form.append('longUrl', encodeStandardBase64(targetUrl));
      form.append('shortKey', uniqueKey);

      const postReq = new NextRequest('https://clashconverter.com/short', {
        method: 'POST',
        body: form,
      });

      const postRes = await shortPost(postReq);
      const postJson = await postRes.json();

      expect(postRes.status).toBe(200);
      expect(postJson.Code).toBe(1);
      expect(postJson.ShortUrl).toBe(`https://clashconverter.com/s/${uniqueKey}`);

      const getReq = new NextRequest(`https://clashconverter.com/s/${uniqueKey}`);
      const getRes = await resolveShortGet(getReq, {
        params: Promise.resolve({ key: uniqueKey }),
      });

      expect(getRes.status).toBe(302);
      expect(getRes.headers.get('location')).toBe(targetUrl);
    });

    it('serves hosted config YAML directly when resolving a snapshot short link (including >500 KB Clash configs & compact sourceInput)', async () => {
      // 1. Test large >500 KB raw config (simulating full Clash YAML with massive built-in ruleset)
      const largeKey = `lg_${Date.now().toString(36)}`;
      const largeYaml = 'mixed-port: 7890\nproxies:\n  - name: Test\nrules:\n' + '  - DOMAIN-SUFFIX,example.com,PROXY\n'.repeat(18000);
      expect(Buffer.byteLength(largeYaml, 'utf-8')).toBeGreaterThan(500 * 1024);

      const largePostReq = new NextRequest('https://clashconverter.com/api/short', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: largeYaml,
          format: 'clash-meta',
          shortKey: largeKey,
          ttl: '24h',
        }),
      });

      const largePostRes = await shortPost(largePostReq);
      const largePostJson = await largePostRes.json();
      expect(largePostJson.Code).toBe(1);

      const largeGetReq = new NextRequest(`https://clashconverter.com/s/${largeKey}`);
      const largeGetRes = await resolveShortGet(largeGetReq, {
        params: Promise.resolve({ key: largeKey }),
      });
      expect(largeGetRes.status).toBe(200);
      expect(await largeGetRes.text()).toBe(largeYaml);

      // 2. Test compact `sourceInput` proxy links regenerating full Clash YAML and on-demand `?target=loon`
      const nodeKey = `nd_${Date.now().toString(36)}`;
      const rawLinks = 'trojan://password123@hk.example.com:443#HK-Trojan';

      const nodePostReq = new NextRequest('https://clashconverter.com/api/short', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceInput: rawLinks,
          format: 'clash-meta',
          shortKey: nodeKey,
          ttl: '7d',
        }),
      });

      const nodePostRes = await shortPost(nodePostReq);
      expect((await nodePostRes.json()).Code).toBe(1);

      // Default resolution -> Clash Meta YAML (~500 KB full config generated on demand)
      const clashRes = await resolveShortGet(
        new NextRequest(`https://clashconverter.com/s/${nodeKey}`),
        { params: Promise.resolve({ key: nodeKey }) }
      );
      expect(clashRes.status).toBe(200);
      expect(clashRes.headers.get('content-type')).toContain('text/yaml');
      const clashText = await clashRes.text();
      expect(clashText).toContain('HK-Trojan');
      expect(clashText).toContain('proxy-groups:');

      // Dynamic target override -> Loon .conf from the exact same short key!
      const loonRes = await resolveShortGet(
        new NextRequest(`https://clashconverter.com/s/${nodeKey}?target=loon`),
        { params: Promise.resolve({ key: nodeKey }) }
      );
      expect(loonRes.status).toBe(200);
      const loonText = await loonRes.text();
      expect(loonText).toContain('[Proxy]');
      expect(loonText).toContain('HK-Trojan = trojan');
    });
  });

  describe('5. Frontend codecs & One-Click Client Import deep links', () => {
    it('round-trips compressed web share hash payloads losslessly', async () => {
      const payload = {
        v: 1 as const,
        inFmt: 'txt' as const,
        outFmt: 'sing-box' as const,
        input: 'trojan://secret@hk.example.com:443#香港节点-01',
      };

      const token = await encodeWebShareHash(payload);
      const decoded = await decodeWebShareHash(token);
      expect(decoded).toEqual(payload);
    });

    it('builds dynamic /api/sub URLs and client URI schemes accurately', () => {
      const subUrl = buildDynamicSubscriptionUrl({
        origin: 'https://clashconverter.com',
        subscriptionUrl: 'https://a.example.com/sub|https://b.example.com/sub',
        targetFormat: 'clash-meta',
      });
      expect(subUrl).toContain('/api/sub?target=clash-meta');

      const clashScheme = buildClientImportSchemeUrl('https://clashconverter.com/s/Abc1234', 'clash-meta');
      expect(clashScheme?.schemeUrl).toContain('clash://install-config?url=');

      const singboxScheme = buildClientImportSchemeUrl('https://clashconverter.com/s/Abc1234', 'sing-box');
      expect(singboxScheme?.schemeUrl).toContain('sing-box://import-remote-profile?url=');

      const loonScheme = buildClientImportSchemeUrl('https://clashconverter.com/s/Abc1234', 'loon');
      expect(loonScheme?.schemeUrl).toContain('loon://import?sub=');
    });
  });
});
