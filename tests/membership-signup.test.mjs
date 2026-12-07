import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const catalog = require('../lib/membership-catalog.ts');
const code = ts.transpileModule(readFileSync(new URL('../app/actions/auth.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
for (const slug of [...catalog.MEMBERSHIP_LEVELS.map(p => p.slug), catalog.FOUNDING_OFFER.slug]) {
  test(`signup retains ${slug} and leaves payment pending`, async () => {
    const statements = [];
    const connection = {
      query: async (sql) => sql.includes('FROM organizations') ? [[{ id: 'org', slug: 'evoalliance' }]] : [[{ id: 'selected-plan' }]],
      execute: async (sql, params) => { statements.push({ sql, params }); },
    };
    const mocks = {
      'next/navigation': { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } },
      'next/headers': { headers: async () => new Headers(), cookies: async () => ({ set() {} }) },
      '@/lib/db/mysql': { queryOne: async () => null, transaction: async fn => fn(connection) },
      '@/lib/auth/password': { hashPassword: async () => 'hash' },
      '@/lib/auth/jwt': { signJwt: () => 'session' },
      '@/lib/auth/constants': { DEFAULT_ORG_SLUG: 'evoalliance', DEFAULT_MARKET_REGION: 'DFW' },
      '@/lib/security/rate-limit': { checkRateLimit: () => ({ allowed: true }) },
      '@/lib/security/audit': { logAuditEvent: async () => {} },
      '@/lib/services/notifications': { sendPlatformEmail: async () => {} },
      '@/lib/membership-catalog': catalog,
    };
    const context = { exports: {}, require: id => mocks[id] ?? require(id), process: { env: {} }, console };
    vm.runInNewContext(code, context);
    const form = new FormData();
    Object.entries({ businessName: 'Test Business', contactName: 'Test Person', email: 'test@example.com', password: 'test-password', industry: 'Technology', marketRegion: 'DFW', planSlug: slug }).forEach(([key, value]) => form.set(key, value));
    await assert.rejects(context.exports.joinAlliance(undefined, form), /REDIRECT:\/portal/);
    const plan = statements.find(s => s.sql.includes('INSERT INTO membership_plans'));
    assert.equal(plan.params[2], slug);
    const member = statements.find(s => s.sql.includes('INSERT INTO members ('));
    assert.equal(member.params[3], 'selected-plan');
    assert.match(member.sql, /'pending'/);
    if (slug === 'founding-alliance') {
      assert.equal(plan.params[6], null);
      assert.equal(plan.params[7], 990);
      assert.equal(plan.params[8], 790);
    }
  });
}

