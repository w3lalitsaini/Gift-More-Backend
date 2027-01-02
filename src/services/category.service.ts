import { HTTP_STATUS } from '../constants/httpStatus';
import { Category, ICategory } from '../models/Category.model';
import { Product } from '../models/Product.model';
import { AppError } from '../utils/AppError';
import { slugify } from '../utils/slugify';
import { deleteCloudinaryImage } from './upload.service';

export async function listPublicCategories(): Promise<ICategory[]> {
  return Category.find({ isActive: true }).sort({ displayOrder: 1, name: 1 });
}

export async function getCategoryBySlug(slug: string): Promise<ICategory> {
  const category = await Category.findOne({ slug, isActive: true });
  if (!category) {
    throw new AppError('Category not found', HTTP_STATUS.NOT_FOUND);
  }
  return category;
}

export async function listAdminCategories(): Promise<ICategory[]> {
  return Category.find().sort({ displayOrder: 1, name: 1 });
}

export async function createCategory(data: {
  name: string;
  slug?: string;
  description?: string;
  image?: { url: string; publicId: string };
  displayOrder?: number;
  isActive?: boolean;
}): Promise<ICategory> {
  const finalSlug = data.slug ? slugify(data.slug) : slugify(data.name);
  const existing = await Category.findOne({
    $or: [{ name: data.name.trim() }, { slug: finalSlug }],
  });

  if (existing) {
    throw new AppError('A category with this name or slug already exists', HTTP_STATUS.CONFLICT);
  }

  return Category.create({
    ...data,
    slug: finalSlug,
  });
}

export async function updateCategory(
  id: string,
  data: Partial<{
    name: string;
    slug: string;
    description: string;
    image: { url: string; publicId: string };
    displayOrder: number;
    isActive: boolean;
  }>
): Promise<ICategory> {
  const updatePayload = { ...data };
  if (data.slug) {
    updatePayload.slug = slugify(data.slug);
  }

  const category = await Category.findByIdAndUpdate(id, updatePayload, {
    new: true,
    runValidators: true,
  });

  if (!category) {
    throw new AppError('Category not found', HTTP_STATUS.NOT_FOUND);
  }
  return category;
}

export async function deleteCategory(id: string): Promise<void> {
  const productCount = await Product.countDocuments({ category: id });
  if (productCount > 0) {
    throw new AppError(
      'Cannot delete category with assigned products. Reassign or delete those products first.',
      HTTP_STATUS.CONFLICT
    );
  }

  const deleted = await Category.findByIdAndDelete(id);
  if (!deleted) {
    throw new AppError('Category not found', HTTP_STATUS.NOT_FOUND);
  }

  if (deleted.image?.publicId) {
    void deleteCloudinaryImage(deleted.image.publicId).catch((err) =>
      console.error('Cloudinary cleanup failed for category image:', err)
    );
  }
}
