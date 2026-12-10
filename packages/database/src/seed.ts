import { scryptSync, randomBytes } from 'node:crypto';
import { prisma } from './index.js';

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

async function main() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@kinostream.local').trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!Admin';
  const adminName = process.env.SEED_ADMIN_NAME || 'Platform Administrator';
  const resetPassword = process.env.SEED_RESET_ADMIN_PASSWORD === 'true';

  const existingAdmin = await prisma.admin.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    await prisma.admin.create({
      data: {
        email: adminEmail,
        name: adminName,
        passwordHash: hashPassword(adminPassword),
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    });
    console.log(`Seeded SUPER_ADMIN: ${adminEmail}`);
  } else if (resetPassword) {
    await prisma.admin.update({
      where: { email: adminEmail },
      data: {
        passwordHash: hashPassword(adminPassword),
        isActive: true,
      },
    });
    console.log(`Updated password for SUPER_ADMIN: ${adminEmail}`);
  } else {
    console.log(`Admin already exists: ${adminEmail}`);
  }

  const defaultCategories = [
    { name: 'Documentaries', slug: 'documentaries', description: 'In-depth non-fiction storytelling', sortOrder: 1 },
    { name: 'Cinema', slug: 'cinema', description: 'Independent feature films and shorts', sortOrder: 2 },
    { name: 'Music & Live', slug: 'music-live', description: 'Concerts, sessions, and visual albums', sortOrder: 3 },
    { name: 'Education', slug: 'education', description: 'Masterclasses, lectures, and workshops', sortOrder: 4 },
  ];

  for (const cat of defaultCategories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: cat,
    });
  }

  const defaultSettings = [
    { key: 'brandName', value: process.env.NEXT_PUBLIC_BRAND_NAME || 'KinoStream' },
    { key: 'brandTagline', value: process.env.NEXT_PUBLIC_BRAND_TAGLINE || 'Independent Cinema & Documentaries on Demand' },
    { key: 'supportEmail', value: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@kinostream.example' },
    { key: 'withdrawalCommissionPercent', value: '10' },
  ];

  for (const setting of defaultSettings) {
    await prisma.platformSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }

  console.log('Seed completed.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

