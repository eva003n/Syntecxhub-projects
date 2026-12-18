import { Product } from "../models/product.model.js";
import { asyncHandler } from "../utils/asynchandler.js";
import { diff, recordAudit, snapshot } from "../lib/audit.js";

const notFound = (res) => res.status(404).json({ error: "Product not found" });

export const createProduct = asyncHandler(async (req, res) => {
  const product = await Product.create(req.validated);

  await recordAudit(req, {
    action: "product.create",
    resourceType: "product",
    resourceId: product._id,
    metadata: { product: snapshot(product) },
  });

  return res.status(201).json({ data: product });
});

export const getProducts = asyncHandler(async (req, res) => {
  const { category, minPrice, maxPrice, page, limit } = req.validated;

  const filter = {};
  if (category) filter.category = category;
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }

  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Product.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit);

  return res.status(200).json({
    data: products,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  });
});

export const getProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.validated.id);
  if (!product) return notFound(res);

  return res.status(200).json({ data: product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const { id, ...updates } = req.validated;

  const before = await Product.findById(id);
  if (!before) return notFound(res);
  const changes = diff(before, updates);

  const product = await Product.findByIdAndUpdate(id, updates, {
    returnDocument: "after",
    runValidators: true,
  });
  if (!product) return notFound(res);

  if (changes.length) {
    await recordAudit(req, {
      action: "product.update",
      resourceType: "product",
      resourceId: product._id,
      changes,
      metadata: { method: req.method },
    });
  }

  return res.status(200).json({ data: product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findByIdAndDelete(req.validated.id);
  if (!product) return notFound(res);

  await recordAudit(req, {
    action: "product.delete",
    resourceType: "product",
    resourceId: product._id,
    // The record is gone, so keep its last state in the log
    metadata: { product: snapshot(product) },
  });

  return res.status(204).end();
});
