import { IStoreSettings, StoreSettings } from '../models/StoreSettings.model';

export async function getOrCreateSettings(): Promise<IStoreSettings> {
  let settings = await StoreSettings.findOne();
  if (!settings) {
    settings = await StoreSettings.create({
      storeName: 'Gift & more',
      address: 'Nemji Market, Ranoli, Sikar, Rajasthan, India',
      whatsappNumber: '+918233277125',
      instagramUrl: 'https://instagram.com/giftn.more/',
      deliveryCharge: 50,
      freeDeliveryThreshold: 999,
      codEnabled: true,
      isStoreOpen: true,
    });
  }
  return settings;
}

export async function getPublicSettings(): Promise<IStoreSettings> {
  return getOrCreateSettings();
}

export async function updateStoreSettings(
  data: Partial<IStoreSettings>
): Promise<IStoreSettings> {
  const settings = await getOrCreateSettings();
  Object.assign(settings, data);
  await settings.save();
  return settings;
}
