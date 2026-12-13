import Product from "../models/Product.model.js";
import mongoose from "mongoose";

// User input goes into a RegExp, so characters like "(" or "*" must be escaped
// or the query throws (and pathological input can cause ReDoS).
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getProducts = async (req, res) => {
  try {
    const {search, category} = req.query;
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
    const filter = {};

    if (search) {
      filter.name = {$regex: escapeRegex(String(search)), $options: "i"};
    }
    if (category) {
      filter.category = category;
    }

    const products = await Product.find(filter).sort({createdAt: -1}).limit(limit);
    res.status(200).json({success: true, data: products});
  } catch (error) {
    console.log("error in fetching products:", error.message);
    res.status(500).json({success: false, message: "servererror"});
  }
};
export const createProduct = async (req, res) => {
  const {name, price, image, description, category, stock, oldPrice, onSale} = req.body;

  if (!name || price === undefined || !image) {
    return res
      .status(400)
      .json({success: false, message: "Please provide name, price and image"});
  }
  if (typeof price !== "number" || price < 0) {
    return res
      .status(400)
      .json({success: false, message: "Price must be a non-negative number"});
  }
  if (stock !== undefined && (typeof stock !== "number" || stock < 0)) {
    return res
      .status(400)
      .json({success: false, message: "Stock must be a non-negative number"});
  }
  if (oldPrice !== undefined && (typeof oldPrice !== "number" || oldPrice < 0)) {
    return res
      .status(400)
      .json({success: false, message: "Old price must be a non-negative number"});
  }

  // Auto-flag a sale when there is a higher "before" price.
  const onSaleFinal =
    typeof onSale === "boolean" ? onSale : oldPrice !== undefined && oldPrice > price;

  const newProduct = new Product({
    name,
    price,
    image,
    description,
    category,
    stock,
    oldPrice,
    onSale: onSaleFinal,
  });

  try {
    await newProduct.save();
    res.status(201).json({success: true, data: newProduct});
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({success: false, message: error.message});
    }
    console.error("Error creating product:", error.message);
    res.status(500).json({success: false, message: "Server Error"});
  }
};
export const updateProduct = async (req, res) => {
  const {id} = req.params;
  // Whitelist fields: req.body could otherwise overwrite createdAt, _id, etc.
  const allowed = [
    "name",
    "price",
    "image",
    "description",
    "category",
    "stock",
    "oldPrice",
    "onSale",
  ];
  const updates = Object.fromEntries(
    Object.entries(req.body).filter(([key]) => allowed.includes(key))
  );

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res
      .status(404)
      .json({success: false, message: "no product found with that id..."});
  }
  if (updates.price !== undefined && (typeof updates.price !== "number" || updates.price < 0)) {
    return res
      .status(400)
      .json({success: false, message: "Price must be a non-negative number"});
  }
  if (updates.stock !== undefined && (typeof updates.stock !== "number" || updates.stock < 0)) {
    return res
      .status(400)
      .json({success: false, message: "Stock must be a non-negative number"});
  }
  if (
    updates.oldPrice !== undefined &&
    updates.oldPrice !== null &&
    (typeof updates.oldPrice !== "number" || updates.oldPrice < 0)
  ) {
    return res
      .status(400)
      .json({success: false, message: "Old price must be a non-negative number"});
  }
  try {
    const UpdatedProduct = await Product.findByIdAndUpdate(id, updates, {
      returnDocument: "after",
      runValidators: true,
    });
    if (!UpdatedProduct) {
      return res
        .status(404)
        .json({success: false, message: "no product found with that id..."});
    }
    res.status(200).json({success: true, data: UpdatedProduct});
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({success: false, message: error.message});
    }
    res.status(500).json({success: false, message: "Server error"});
  }
};
export const deleteProduct = async (req, res) => {
  const {id} = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res
      .status(404)
      .json({success: false, message: "no product found with that id..."});
  }
  try {
    await Product.findByIdAndDelete(id);
    res.status(200).json({success: true, message: "Product deleted"});
  } catch (error) {
    res.status(500).json({success: false, message: "Server Error..."});
  }
};
