import mongoose from 'mongoose';
import { HTTP_STATUS } from '../constants/httpStatus';
import { Category } from '../models/Category.model';
import { IProduct, Product } from '../models/Product.model';
import { AppError } from '../utils/AppError';
import { slugify } from '../utils/slugify';
import { deleteCloudinaryImage } from './upload.service';

export interface ProductQueryFilters {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  pricingType?: 'fixed' | 'price_on_request';
  featured?: 'true' | 'false';
  sort?: 'newest' | 'price_asc' | 'price_desc';
  page: number;
  limit: number;
  includeInactive?: boolean;
}

export async function listProducts(filters: ProductQueryFilters): Promise<{
  items: IProduct[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const query: Record<string, unknown> = {};

  if (!filters.includeInactive) {
    query.isActive = true;
  }

  if (filters.search) {
    const safeRegex = new RegExp(filters.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [
      { name: safeRegex },
      { shortDescription: safeRegex },
      { tags: safeRegex },
    ];
  }

  if (filters.category) {
    if (mongoose.Types.ObjectId.isValid(filters.category)) {
      query.category = filters.category;
    } else {
      const cat = await Category.findOne({ slug: filters.category }).select('_id');
      if (cat) {
        query.category = cat._id;
      } else {
        return {
          items: [],
          pagination: { page: filters.page, limit: filters.limit, total: 0, totalPages: 0 },
        };
      }
    }
  }

  if (filters.pricingType) {
    query.pricingType = filters.pricingType;
  }

  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    query.pricingType = 'fixed';
    const priceRange: Record<string, number> = {};
    if (filters.minPrice !== undefined) {
      priceRange.$gte = filters.minPrice;
    }
    if (filters.maxPrice !== undefined) {
      priceRange.$lte = filters.maxPrice;
    }
    query.price = priceRange;
  }

  if (filters.featured === 'true') {
    query.isFeatured = true;
  }

  let sortOption: Record<string, 1 | -1> = { createdAt: -1 };
  if (filters.sort === 'price_asc') {
    sortOption = { price: 1, createdAt: -1 };
  } else if (filters.sort === 'price_desc') {
    sortOption = { price: -1, createdAt: -1 };
  }

  const skip = (filters.page - 1) * filters.limit;

  const [items, total] = await Promise.all([
    Product.find(query)
      .populate('category', 'name slug')
      .sort(sortOption)
      .skip(skip)
      .limit(filters.limit),
    Product.countDocuments(query),
  ]);

  return {
    items,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
}

export async function getProductBySlug(slug: string): Promise<IProduct> {
  const product = await Product.findOne({ slug, isActive: true }).populate('category', 'name slug');
  if (!product) {
    throw new AppError('Product not found', HTTP_STATUS.NOT_FOUND);
  }
  return product;
}

export async function createProduct(data: Record<string, unknown>): Promise<IProduct> {
  const name = String(data.name);
  const baseSlug = data.slug ? slugify(String(data.slug)) : slugify(name);

  let finalSlug = baseSlug;
  const existing = await Product.findOne({ slug: finalSlug });
  if (existing) {
    finalSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  }

  const categoryExists = await Category.exists({ _id: String(data.category) });
  if (!categoryExists) {
    throw new AppError('Selected category does not exist', HTTP_STATUS.BAD_REQUEST);
  }

  const created = await Product.create({
    ...data,
    slug: finalSlug,
  });

  return created.populate('category', 'name slug');
}

export async function updateProduct(
  id: string,
  data: Record<string, unknown>
): Promise<IProduct> {
  const existing = await Product.findById(id);
  if (!existing) {
    throw new AppError('Product not found', HTTP_STATUS.NOT_FOUND);
  }

  const nextPricingType =
    (data.pricingType as 'fixed' | 'price_on_request' | undefined) ?? existing.pricingType;
  const nextPrice = data.price !== undefined ? Number(data.price) : existing.price;
  const nextCompareAt =
    data.compareAtPrice !== undefined ? Number(data.compareAtPrice) : existing.compareAtPrice;

  if (nextPricingType === 'fixed' && (typeof nextPrice !== 'number' || Number.isNaN(nextPrice))) {
    throw new AppError('Price is required when pricingType is fixed', HTTP_STATUS.BAD_REQUEST);
  }

  if (
    nextPricingType === 'fixed' &&
    typeof nextPrice === 'number' &&
    typeof nextCompareAt === 'number' &&
    nextCompareAt > 0 &&
    nextCompareAt < nextPrice
  ) {
    throw new AppError(
      'Compare-at price must be greater than or equal to selling price',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const updatePayload = { ...data };
  if (data.slug) {
    updatePayload.slug = slugify(String(data.slug));
  }

  if (data.category) {
    const categoryExists = await Category.exists({ _id: String(data.category) });
    if (!categoryExists) {
      throw new AppError('Selected category does not exist', HTTP_STATUS.BAD_REQUEST);
    }
  }

  const updated = await Product.findByIdAndUpdate(id, updatePayload, {
    new: true,
    runValidators: true,
  }).populate('category', 'name slug');

  if (!updated) {
    throw new AppError('Product not found', HTTP_STATUS.NOT_FOUND);
  }
  return updated;
}

export async function validateCartItems(
  items: Array<{ productId: string; quantity: number }>
) {
  const ids = items.map((i) => i.productId);
  const products = await Product.find({ _id: { $in: ids } }).select(
    'name slug price stock isActive pricingType images'
  );
  const map = new Map(products.map((p) => [p._id.toString(), p]));

  return items.map((reqItem) => {
    const prod = map.get(reqItem.productId);
    if (!prod || !prod.isActive || prod.pricingType !== 'fixed' || typeof prod.price !== 'number') {
      return {
        productId: reqItem.productId,
        available: false,
        reason: 'Product is no longer available for COD checkout',
      };
    }

    return {
      productId: prod._id.toString(),
      available: prod.stock > 0,
      name: prod.name,
      slug: prod.slug,
      unitPrice: prod.price,
      maxStock: prod.stock,
      image: prod.images[0]?.url,
      adjustedQuantity: Math.min(reqItem.quantity, prod.stock),
    };
  });
}

export async function updateProductStock(id: string, stock: number): Promise<IProduct> {
  const updated = await Product.findByIdAndUpdate(
    id,
    { stock },
    { new: true, runValidators: true }
  ).populate('category', 'name slug');

  if (!updated) {
    throw new AppError('Product not found', HTTP_STATUS.NOT_FOUND);
  }
  return updated;
}

export async function archiveProduct(id: string): Promise<IProduct> {
  const archived = await Product.findByIdAndUpdate(
    id,
    { isActive: false },
    { new: true }
  ).populate('category', 'name slug');

  if (!archived) {
    throw new AppError('Product not found', HTTP_STATUS.NOT_FOUND);
  }
  return archived;
}

export async function restoreProduct(id: string): Promise<IProduct> {
  const existing = await Product.findById(id);
  if (!existing) {
    throw new AppError('Product not found', HTTP_STATUS.NOT_FOUND);
  }

  if (existing.pricingType === 'fixed' && typeof existing.price !== 'number') {
    throw new AppError(
      'Cannot restore fixed-price product without a valid price',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  existing.isActive = true;
  await existing.save();
  return existing.populate('category', 'name slug');
}

export async function safeDeleteUnreferencedCloudinaryImage(
  publicId: string,
  excludeProductId?: string
): Promise<void> {
  const refCount = await Product.countDocuments({
    ...(excludeProductId ? { _id: { $ne: excludeProductId } } : {}),
    'images.publicId': publicId,
  });
  if (refCount > 0) {
    return;
  }
  await deleteCloudinaryImage(publicId);
}
