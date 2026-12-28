import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Order from '../models/Order.js';
import GullakPlan from '../models/GullakPlan.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const TEST_PASSWORD = 'TestUser@123';

async function upsertUser({ name, email, phone, city = 'Agra' }) {
  let user = await User.findOne({ email });
  if (!user) {
    user = new User({
      name,
      email,
      phone,
      password: TEST_PASSWORD,
      role: 'customer',
      isActive: true,
      accountStatus: 'active',
      addresses: [
        {
          label: 'Home',
          name,
          phone,
          line1: '12 Civil Lines, Near Suresh Mall',
          city,
          state: 'Uttar Pradesh',
          pincode: '282002',
          isDefault: true,
        },
      ],
    });
    await user.save();
    console.log(`Created user: ${email}`);
  } else {
    console.log(`Existing user reused: ${email}`);
  }
  return user;
}

async function upsertOrder(orderNumber, payload) {
  const existing = await Order.findOne({ orderNumber });
  if (existing) {
    console.log(`Existing order reused: ${orderNumber}`);
    return existing;
  }
  const created = await Order.create({ orderNumber, ...payload });
  console.log(`Created order: ${orderNumber} (${payload.status})`);
  return created;
}

async function upsertGullakPlan(gullakId, payload) {
  const existing = await GullakPlan.findOne({ gullakId });
  if (existing) {
    console.log(`Existing Gullak plan reused: ${gullakId}`);
    return existing;
  }
  const created = await GullakPlan.create({ gullakId, ...payload });
  console.log(`Created Gullak plan: ${gullakId}`);
  return created;
}

async function run() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is not set in server/.env');
  }
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB.');

  // 1. Order Cancellation Test User
  const cancelUser = await upsertUser({
    name: 'Aarav Sharma (Cancel Test)',
    email: 'test.cancel@bljewels.in',
    phone: '9000000101',
  });
  await upsertOrder('BLJ-TEST-CANCEL-001', {
    user: cancelUser._id,
    items: [
      {
        snapshot: {
          name: '22K Gold Temple Bangle Set',
          image: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
          variant: { sku: 'TEST-BANGLE-22K', purity: '22K (916)', weight: '18.5g' },
        },
        quantity: 1,
        price: 128000,
      },
    ],
    shippingAddress: {
      name: cancelUser.name,
      phone: cancelUser.phone,
      line1: '12 Civil Lines',
      city: 'Agra',
      state: 'Uttar Pradesh',
      pincode: '282002',
    },
    pricing: { subtotal: 128000, discount: 0, shipping: 0, gst: 0, total: 128000 },
    payment: { method: 'upi', status: 'paid', paidAt: new Date() },
    status: 'placed',
    statusHistory: [{ status: 'placed', note: 'Test order placed for cancellation workflow', updatedAt: new Date() }],
    adminViewed: true,
  });
  await upsertOrder('BLJ-TEST-CANCEL-002', {
    user: cancelUser._id,
    items: [
      {
        snapshot: {
          name: 'Diamond Solitaire Pendant',
          image: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
          variant: { sku: 'TEST-PENDANT-18K', purity: '18K (750)', weight: '4.2g' },
        },
        quantity: 1,
        price: 64500,
      },
    ],
    shippingAddress: {
      name: cancelUser.name,
      phone: cancelUser.phone,
      line1: '12 Civil Lines',
      city: 'Agra',
      state: 'Uttar Pradesh',
      pincode: '282002',
    },
    pricing: { subtotal: 64500, discount: 0, shipping: 0, gst: 0, total: 64500 },
    payment: { method: 'razorpay', status: 'paid', paidAt: new Date() },
    status: 'confirmed',
    statusHistory: [{ status: 'confirmed', note: 'Test confirmed order for cancellation review', updatedAt: new Date() }],
    adminViewed: true,
  });

  // 2. Active Gullak + Delivered Order Test User
  const gullakUser = await upsertUser({
    name: 'Meera Verma (Gullak Test)',
    email: 'test.gullak@bljewels.in',
    phone: '9000000102',
  });
  await upsertOrder('BLJ-TEST-GULLAK-ORD1', {
    user: gullakUser._id,
    items: [
      {
        snapshot: {
          name: '22K Classic Gold Ring',
          image: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
          variant: { sku: 'TEST-RING-22K', purity: '22K (916)', weight: '5.1g' },
        },
        quantity: 1,
        price: 38500,
      },
    ],
    shippingAddress: {
      name: gullakUser.name,
      phone: gullakUser.phone,
      line1: '45 Sadar Bazaar',
      city: 'Agra',
      state: 'Uttar Pradesh',
      pincode: '282001',
    },
    pricing: { subtotal: 38500, discount: 0, shipping: 0, gst: 0, total: 38500 },
    payment: { method: 'razorpay', status: 'paid', paidAt: new Date(Date.now() - 45 * 86400000) },
    status: 'delivered',
    statusHistory: [{ status: 'delivered', note: 'Delivered test order', updatedAt: new Date(Date.now() - 40 * 86400000) }],
    adminViewed: true,
  });
  const startDate = new Date(Date.now() - 60 * 86400000);
  const maturityDate = new Date(startDate.getTime() + 300 * 86400000);
  const kycDueDate = new Date(startDate.getTime() + 30 * 86400000);
  const installments = Array.from({ length: 10 }, (_, idx) => {
    const m = idx + 1;
    const dueDate = new Date(startDate.getTime() + idx * 30 * 86400000);
    const isPaid = m <= 2;
    return {
      monthNumber: m,
      dueDate,
      status: isPaid ? 'paid' : 'upcoming',
      amountPaid: isPaid ? 5000 : 0,
      paidAt: isPaid ? dueDate : null,
      paymentMethod: 'razorpay',
      receiptNumber: isPaid ? `SG-TEST-RCP-${m}` : '',
    };
  });
  await upsertGullakPlan('SG-TEST-2026-001', {
    user: gullakUser._id,
    monthlyAmount: 5000,
    tenureMonths: 10,
    startDate,
    dueDayOfMonth: Math.min(28, Math.max(1, startDate.getDate())),
    maturityDate,
    subscriberDetails: {
      fullName: gullakUser.name,
      phone: gullakUser.phone,
      email: gullakUser.email,
      dob: new Date('1994-05-14'),
      isResidentIndian: true,
      isAbove18: true,
      kycStatus: 'verified',
      kycDueDate,
      address: { addressLine: '45 Sadar Bazaar', city: 'Agra', state: 'Uttar Pradesh', pincode: '282001' },
    },
    installments,
    paidCount: 2,
    totalPrincipalPaid: 10000,
    eligibleDiscountPercent: 0,
    status: 'active',
    adminViewed: true,
  });

  // 3. Clean Account Deletion Test User (safe to deactivate/delete)
  const deleteUser = await upsertUser({
    name: 'Rohan Kapoor (Delete Test)',
    email: 'test.delete@bljewels.in',
    phone: '9000000103',
  });
  await upsertOrder('BLJ-TEST-DELETE-ORD1', {
    user: deleteUser._id,
    items: [
      {
        snapshot: {
          name: '22K Gold Coin (2g)',
          image: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
          variant: { sku: 'TEST-COIN-2G', purity: '22K (916)', weight: '2.0g' },
        },
        quantity: 1,
        price: 15200,
      },
    ],
    shippingAddress: {
      name: deleteUser.name,
      phone: deleteUser.phone,
      line1: '88 Sanjay Place',
      city: 'Agra',
      state: 'Uttar Pradesh',
      pincode: '282002',
    },
    pricing: { subtotal: 15200, discount: 0, shipping: 0, gst: 0, total: 15200 },
    payment: { method: 'upi', status: 'paid', paidAt: new Date(Date.now() - 30 * 86400000) },
    status: 'delivered',
    statusHistory: [{ status: 'delivered', note: 'Delivered test order', updatedAt: new Date(Date.now() - 25 * 86400000) }],
    adminViewed: true,
  });

  console.log('\nSeeded 3 test accounts successfully! Password for all 3:', TEST_PASSWORD);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
