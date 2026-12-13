import mongoose from "mongoose";
import crypto from "crypto";
import Order from "../models/Order.model.js";
import Product from "../models/Product.model.js";

const generateTrackingNumber = async () => {
  // 8 hex characters — retry on the (rare) collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = crypto.randomBytes(4).toString("hex").toUpperCase();
    if (!(await Order.exists({ trackingNumber: candidate }))) return candidate;
  }
  throw new Error("Could not generate a unique tracking number");
};

// Public tracking must never expose the customer's shipping details.
export const publicOrder = (order) => ({
  trackingNumber: order.trackingNumber,
  status: order.status,
  createdAt: order.createdAt,
  items: order.items.map((item) => ({
    _id: item._id,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    image: item.image,
  })),
  total: order.total,
});

export const createOrder = async (req, res) => {
  try {
    const {productId, quantity = 1, shipping} = req.body;

    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({message: "Invalid product"});
    }
    if (!shipping?.name || !shipping?.address || !shipping?.city || !shipping?.phone) {
      return res.status(400).json({message: "Please provide full shipping details"});
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({message: "Quantity must be a positive integer"});
    }

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({message: "Product not found"});
    }

    // Atomic reservation: succeeds only if enough stock is still available.
    const reserved = await Product.findOneAndUpdate(
      {_id: productId, stock: {$gte: quantity}},
      {$inc: {stock: -quantity}},
      {returnDocument: "after"},
    );
    if (!reserved) {
      return res.status(400).json({message: `Only ${product.stock} in stock`});
    }

    let order;
    try {
      order = await Order.create({
        user: req.user.id,
        items: [
          {
            product: reserved._id,
            name: reserved.name,
            price: reserved.price,
            quantity,
            image: reserved.image,
          },
        ],
        total: reserved.price * quantity,
        shipping,
        trackingNumber: await generateTrackingNumber(),
      });
    } catch (error) {
      // Roll back the reservation if the order itself could not be saved.
      await Product.findByIdAndUpdate(productId, {$inc: {stock: quantity}});
      throw error;
    }

    res.status(201).json({message: "Order placed successfully", order});
  } catch (error) {
    console.error("Error creating order:", error.message);
    res.status(500).json({message: "Server error"});
  }
};

export const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({user: req.user.id}).sort({createdAt: -1});
    res.status(200).json({orders});
  } catch (error) {
    res.status(500).json({message: "Server error"});
  }
};

export const getOrderById = async (req, res) => {
  try {
    const {id} = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({message: "Invalid order id"});
    }
    const order = await Order.findById(id);
    if (!order) return res.status(404).json({message: "Order not found"});

    // only owner or admin
    if (order.user.toString() !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({message: "Not authorized"});
    }
    res.status(200).json({order});
  } catch (error) {
    res.status(500).json({message: "Server error"});
  }
};

export const trackOrder = async (req, res) => {
  try {
    const {trackingNumber} = req.params;
    if (!trackingNumber) {
      return res.status(400).json({message: "Tracking number is required"});
    }
    const order = await Order.findOne({trackingNumber: trackingNumber.toUpperCase()});
    if (!order) {
      return res.status(404).json({message: "No order found with that tracking number"});
    }
    // Deliberately minimal: the tracking number is shared publicly, so no
    // shipping name, address, phone or user id leaves this endpoint.
    res.status(200).json({order: publicOrder(order)});
  } catch (error) {
    res.status(500).json({message: "Server error"});
  }
};

export const getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find().sort({createdAt: -1});
    res.status(200).json({orders});
  } catch (error) {
    res.status(500).json({message: "Server error"});
  }
};

export const updateOrderStatus = async (req, res) => {
  try {
    const {id} = req.params;
    const {status} = req.body;
    const validStatuses = ["pending", "processing", "shipped", "delivered", "cancelled"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({message: "Invalid status"});
    }
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({message: "Invalid order id"});
    }

    const existing = await Order.findById(id);
    if (!existing) return res.status(404).json({message: "Order not found"});

    if (status === "cancelled") {
      // Flip the status first and only restock if THIS request performed the
      // transition — a retry or a second admin cannot restore stock twice.
      const cancelled = await Order.findOneAndUpdate(
        {_id: id, status: {$ne: "cancelled"}},
        {status: "cancelled"},
        {returnDocument: "after", runValidators: true},
      );
      if (!cancelled) {
        return res.status(200).json({order: existing}); // already cancelled
      }
      for (const item of cancelled.items) {
        await Product.findByIdAndUpdate(item.product, {
          $inc: {stock: item.quantity},
        });
      }
      return res.status(200).json({order: cancelled});
    }

    const order = await Order.findByIdAndUpdate(
      id,
      {status},
      {returnDocument: "after", runValidators: true},
    );
    res.status(200).json({order});
  } catch (error) {
    res.status(500).json({message: "Server error"});
  }
};
