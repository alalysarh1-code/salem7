import { config } from './config.js';
import { getDb } from './db.js';
import { seedCatalog, seedPlans } from '../ai/catalog.js';
import { createUser, getUserByEmail } from '../models/users.js';
import { createOrg, addMember } from '../models/orgs.js';
import { upsertSubscription, getPlanBySlug } from '../models/platform.js';
import { repo } from '../models/repo.js';
import { logger } from './logger.js';

export async function seedPlatformData(): Promise<{ templates: number }> {
  getDb();
  await seedPlans();
  const templates = await seedCatalog();
  return { templates };
}

async function seedDemo(): Promise<void> {
  const adminEmail = process.env.DEMO_ADMIN_EMAIL || 'admin@enjaz.force';
  const adminPassword = process.env.DEMO_ADMIN_PASSWORD || 'AdminDemo123!';
  let admin = await getUserByEmail(adminEmail);
  if (!admin) {
    admin = await createUser({ email: adminEmail, password: adminPassword, name: 'Platform Administrator', locale: 'en', isPlatformAdmin: true });
    logger.info('demo platform admin created', { email: adminEmail });
  }
  const demoEmail = process.env.DEMO_USER_EMAIL || 'demo@enjaz.force';
  const demoPassword = process.env.DEMO_USER_PASSWORD || 'DemoPass123!';
  let demo = await getUserByEmail(demoEmail);
  if (!demo) {
    demo = await createUser({ email: demoEmail, password: demoPassword, name: 'Demo Manager', locale: 'en' });
    logger.info('demo user created', { email: demoEmail });
  }
  const existing = await getDb().prepare('SELECT id FROM organizations WHERE slug = ?').get('demo-store') as { id: string } | undefined;
  if (existing) {
    logger.info('demo organization already exists, skipping sample data');
    return;
  }
  const org = await createOrg({ name: 'Demo Store', locale: 'en' });
  await addMember(org.id, demo.id, 'owner');
  await addMember(org.id, admin.id, 'admin');
  const growth = await getPlanBySlug('growth');
  if (growth) await upsertSubscription(org.id, growth.id, 'active');

  const contacts = repo('contacts');
  const companies = repo('companies');
  const leads = repo('leads');
  const opps = repo('opportunities');
  const tickets = repo('tickets');
  const products = repo('products');
  const tasks = repo('tasks');

  const acme = await companies.create(org.id, { name: 'Acme Trading Co.', industry: 'Retail', website: 'https://example.com', email: 'hello@acme.example' });
  const c1 = await contacts.create(org.id, { first_name: 'Sara', last_name: 'Ahmed', email: 'sara@acme.example', phone: '+967700000001', company: 'Acme Trading Co.', job_title: 'Operations Manager', lifecycle_stage: 'customer' });
  await contacts.create(org.id, { first_name: 'Omar', last_name: 'Khalid', email: 'omar@example.com', phone: '+967700000002', company: 'Northwind LLC', lifecycle_stage: 'lead' });
  await leads.create(org.id, { contact_id: c1.id, company_id: acme.id, status: 'qualified', score: 82, source: 'website', notes: 'Interested in WhatsApp support automation.' });
  await opps.create(org.id, { name: 'Acme — Annual Support Package', contact_id: c1.id, company_id: acme.id, stage: 'proposal', amount: 4800, probability: 60 });
  await tickets.create(org.id, { number: 'SUP-DEMO-1', contact_id: c1.id, subject: 'Delivery delay on order #1042', description: 'Customer reported a delayed shipment.', status: 'open', priority: 'high', channel: 'web_chat' });
  await products.create(org.id, { name: 'Support Care Package', description: '12-month priority support.', sku: 'SUP-12', price: 4800, currency: 'USD', tax_rate: 0 });
  await products.create(org.id, { name: 'Onboarding Workshop', description: 'Half-day team onboarding.', sku: 'ONB-01', price: 350, currency: 'USD', tax_rate: 0 });
  await tasks.create(org.id, { title: 'Send Acme proposal follow-up', description: 'Follow up on the annual support package proposal.', status: 'open', priority: 'high' });
  logger.info('demo workspace seeded', { orgId: org.id, slug: org.slug });
  void config;
}

const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  (async () => {
    const { templates } = await seedPlatformData();
    logger.info('platform seed complete', { templates });
    if (process.argv.includes('--demo') || process.env.SEED_DEMO === '1') {
      await seedDemo();
    }
    process.exit(0);
  })();
}
