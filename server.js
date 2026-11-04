const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const API_KEY = process.env.API_KEY;

function requireApiKey(req, res, next) {
  if (!API_KEY) {
    return res.status(500).json({ success: false, error: 'Server misconfiguration: API_KEY is not set' });
  }
  const authHeader = req.headers['x-api-key'] || req.query.api_key;
  if (!authHeader || authHeader !== API_KEY) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Missing or invalid x-api-key' });
  }
  next();
}

// Categories
app.get('/api/categories', (req, res) => {
  res.json({ success: true, data: db.getCategories() });
});

// Products
app.get('/api/products', (req, res) => {
  const { category_id } = req.query;
  if (category_id) {
    return res.json({ success: true, data: db.getProductsByCategory(Number(category_id)) });
  }
  res.json({ success: true, data: db.getAllProducts() });
});

app.get('/api/products/:id', (req, res) => {
  const product = db.getProductById(Number(req.params.id));
  if (!product) return res.status(404).json({ success: false, error: 'Product not found' });
  res.json({ success: true, data: product });
});

// Cart
app.get('/api/cart/:userId', requireApiKey, (req, res) => {
  const cart = db.getCart(Number(req.params.userId));
  const total = cart.reduce((sum, item) => sum + item.subtotal, 0);
  res.json({ success: true, data: { items: cart, total: Number(total.toFixed(2)) } });
});

app.post('/api/cart', requireApiKey, (req, res) => {
  const { userId, productId, quantity } = req.body;
  if (!userId || !productId) return res.status(400).json({ success: false, error: 'Missing fields' });
  const safeQty = Math.max(1, Math.floor(Number(quantity || 1)));
  db.addToCart(Number(userId), Number(productId), safeQty);
  res.json({ success: true, message: 'Item added to cart' });
});

app.delete('/api/cart/:userId/:productId', requireApiKey, (req, res) => {
  db.removeFromCart(Number(req.params.userId), Number(req.params.productId));
  res.json({ success: true, message: 'Item removed' });
});

// Orders
app.post('/api/checkout', requireApiKey, (req, res) => {
  const { userId, userName, userHandle, shippingName, phone, address, paymentMethod } = req.body;
  if (!userId || !shippingName || !address) {
    return res.status(400).json({ success: false, error: 'Name and shipping address required' });
  }
  const order = db.createOrder({ userId, userName, userHandle, shippingName, phone, address, paymentMethod });
  if (!order) return res.status(400).json({ success: false, error: 'Cart is empty or item is out of stock' });
  res.json({ success: true, data: order });
});

app.get('/api/orders/user/:userId', requireApiKey, (req, res) => {
  res.json({ success: true, data: db.getUserOrders(Number(req.params.userId)) });
});

app.get('/api/orders/:id', requireApiKey, (req, res) => {
  const order = db.getOrderDetails(Number(req.params.id));
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
  res.json({ success: true, data: order });
});

// Wallet
app.get('/api/wallet/:userId', requireApiKey, (req, res) => {
  const wallet = db.getWallet(Number(req.params.userId));
  res.json({ success: true, data: wallet });
});

// Live CBE Exchange Rate
app.get('/api/exchange-rate', (req, res) => {
  const cur = require('./currency');
  res.json({ success: true, data: cur.getRate() });
});

// Health / Status
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', brand: 'Velomart', version: '1.0.0' });
});

module.exports = app;

