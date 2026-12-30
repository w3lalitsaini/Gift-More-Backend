import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { ADMIN_ROLES } from '../constants/roles';
import { AdminUser } from '../models/AdminUser.model';
import { StoreSettings } from '../models/StoreSettings.model';

async function seed(): Promise<void> {
  await connectDB();

  const existingSettings = await StoreSettings.findOne();
  if (!existingSettings) {
    await StoreSettings.create({
      storeName: 'Gift & more',
      address: 'Nemji Market, Ranoli, Sikar, Rajasthan, India',
      whatsappNumber: '+918233277125',
      instagramUrl: 'https://instagram.com/giftn.more/',
      deliveryCharge: 50,
      freeDeliveryThreshold: 999,
      codEnabled: true,
      isStoreOpen: true,
    });
    console.log('✅ Default StoreSettings created.');
  } else {
    console.log('ℹ️ StoreSettings already exists.');
  }

  if (!env.ADMIN_SEED_EMAIL || !env.ADMIN_SEED_PASSWORD) {
    console.warn('⚠️ ADMIN_SEED_EMAIL or ADMIN_SEED_PASSWORD not set. Skipping admin creation.');
    await disconnectDB();
    return;
  }

  const existingAdmin = await AdminUser.findOne({ email: env.ADMIN_SEED_EMAIL.toLowerCase() });
  if (existingAdmin) {
    console.log(`ℹ️ Admin user already exists: ${existingAdmin.email}`);
  } else {
    const passwordHash = await bcrypt.hash(env.ADMIN_SEED_PASSWORD, 12);
    await AdminUser.create({
      name: env.ADMIN_SEED_NAME,
      email: env.ADMIN_SEED_EMAIL.toLowerCase(),
      passwordHash,
      role: ADMIN_ROLES.OWNER,
      isActive: true,
    });
    console.log(`✅ Initial admin user created: ${env.ADMIN_SEED_EMAIL}`);
  }

  await disconnectDB();
}

seed().catch(async (err) => {
  console.error('❌ Seed failed:', err);
  await disconnectDB();
  process.exit(1);
});
