import { createInventoryOrder, cancelInventoryOrder } from '../services/orderInventory.js';
import { getDbStatus } from '../config/db.js';
import Order from '../models/Order.js';
import { memoryStore } from '../config/memoryStore.js';
import { sendOrderCancelDecisionEmail } from '../services/emailService.js';

export const createOrder = async (req, res) => {
  if (!getDbStatus()) return res.status(503).json({ message: 'Ordering is temporarily unavailable. Please try again.' });
  try { const order = await createInventoryOrder(req.user._id, req.body); res.status(201).json({ success: true, order }); }
  catch (error) { res.status(400).json({ success: false, message: error.message }); }
};

export const getMyOrders = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id || 'usr_customer';

    if (getDbStatus()) {
      const orders = await Order.find({ user: userId }).sort({ createdAt: -1 });
      return res.json({ success: true, count: orders.length, orders });
    } else {
      const orders = memoryStore.orders.filter(o => o.user === userId || o.user === 'usr_customer');
      return res.json({ success: true, count: orders.length, orders });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getOrderById = async (req, res) => {
  try {
    const { id } = req.params;

    if (getDbStatus()) {
      const order = await Order.findOne({
        ...(req.user.role === 'admin' ? {} : { user: req.user._id }),
        $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { orderNumber: id }]
      });
      if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
      return res.json({ success: true, order });
    } else {
      const order = memoryStore.orders.find(
        o =>
          (o._id === id || o.orderNumber === id) &&
          (req.user.role === 'admin' || String(o.user) === String(req.user._id || req.user.id))
      );
      if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
      return res.json({ success: true, order });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getAllOrders = async (req, res) => {
  try {
    if (getDbStatus()) {
      const orders = await Order.find().sort({ createdAt: -1 });
      return res.json({ success: true, count: orders.length, orders });
    } else {
      return res.json({ success: true, count: memoryStore.orders.length, orders: memoryStore.orders });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const nextStatus = req.body.status || req.body.orderStatus;
    const { note, paymentStatus, trackingNumber, carrier } = req.body;
    const validPayStatuses = ['pending', 'verification_pending', 'paid', 'failed', 'refunded'];

    if (getDbStatus()) {
      if (nextStatus === 'cancelled') {
        const order = await cancelInventoryOrder({ _id: id }, note, '', '', { allowAdminOverride: true });
        return res.json({ success: true, order });
      }
      const order = await Order.findById(id);
      if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

      if (nextStatus) {
        if (order.status === 'cancelled') {
          return res.status(400).json({ message: 'A cancelled order cannot be reopened. Create a new order.' });
        }
        if (nextStatus === 'returned' && order.inventoryReserved) {
          const Product = (await import('../models/Product.js')).default;
          for (const item of order.items || []) {
            if (item.snapshot?.variant?.sku) {
              await Product.updateOne(
                { _id: item.product, 'variants.sku': item.snapshot.variant.sku },
                { $inc: { 'variants.$.stock': item.quantity } }
              );
            }
          }
          order.inventoryReserved = false;
        } else if (nextStatus === 'delivered') {
          order.inventoryReserved = false;
        }
        order.status = nextStatus;
        order.statusHistory.push({
          status: nextStatus,
          note: note || `Order updated to ${nextStatus}`,
          updatedAt: new Date(),
        });
      }

      if (trackingNumber) {
        order.tracking = {
          ...(order.tracking?.toObject?.() || order.tracking || {}),
          trackingId: String(trackingNumber).trim(),
          carrier: carrier || order.tracking?.carrier || 'Blue Dart Armored Security Logistics',
        };
      }

      if (paymentStatus && validPayStatuses.includes(paymentStatus)) {
        order.payment.status = paymentStatus;
        if (paymentStatus === 'paid') {
          order.payment.verifiedAt = new Date();
          order.payment.paidAt = order.payment.paidAt || new Date();
          if (order.status === 'placed') {
            order.status = 'confirmed';
          }
          order.statusHistory.push({
            status: order.status,
            note: note || 'Bank transfer payment verified by administrator.',
            updatedAt: new Date(),
          });
        } else if (paymentStatus === 'failed') {
          order.statusHistory.push({
            status: order.status,
            note: note || 'Bank transfer payment proof marked failed / rejected.',
            updatedAt: new Date(),
          });
        }
      }

      await order.save();
      return res.json({ success: true, order });
    } else {
      const order = memoryStore.orders.find(
        o =>
          (o._id === id || o.orderNumber === id) &&
          (req.user.role === 'admin' || String(o.user) === String(req.user._id || req.user.id))
      );
      if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

      if (nextStatus) {
        order.status = nextStatus;
        order.statusHistory = order.statusHistory || [];
        order.statusHistory.push({
          status: nextStatus,
          note: note || `Order updated to ${nextStatus}`,
          updatedAt: new Date(),
        });
      }
      if (paymentStatus && validPayStatuses.includes(paymentStatus)) {
        order.payment = { ...(order.payment || {}), status: paymentStatus };
      }
      return res.json({ success: true, order });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const markOrderViewed = async (req, res) => {
  try {
    const { id } = req.params;
    if (getDbStatus()) {
      await Order.findOneAndUpdate(
        { $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { orderNumber: id }] },
        { $set: { adminViewed: true } }
      );
    } else {
      const o = (memoryStore.orders || []).find((ord) => ord._id === id || ord.orderNumber === id);
      if (o) o.adminViewed = true;
    }
    return res.json({ success: true, message: 'Order marked as viewed.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const markAllOrdersViewed = async (req, res) => {
  try {
    if (getDbStatus()) {
      await Order.updateMany({ adminViewed: { $ne: true } }, { $set: { adminViewed: true } });
    } else {
      (memoryStore.orders || []).forEach((o) => {
        o.adminViewed = true;
      });
    }
    return res.json({ success: true, message: 'All orders marked as viewed.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const approveOrderCancel = async (req, res) => {
  try {
    const { id } = req.params;
    const adminNote = String(req.body?.note || '').trim();
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const existing = await Order.findById(id).populate('user', 'name email');
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (existing.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'This order is already cancelled.' });
    }
    if (existing.status !== 'cancel_requested') {
      return res.status(400).json({ success: false, message: 'No pending cancellation request found for this order.' });
    }

    const note = adminNote
      ? `Cancellation approved by admin. Note: ${adminNote}`
      : `Cancellation request approved by admin. Reason: ${existing.cancelReason || 'Customer request'}`;

    const order = await cancelInventoryOrder(
      { _id: id, status: 'cancel_requested' },
      note,
      existing.cancelReason || 'Customer request',
      existing.cancelComments || '',
      { allowAdminOverride: true }
    );
    await Order.updateOne({ _id: id }, { $set: { adminViewed: true, cancelRejectionReason: '' } });
    order.adminViewed = true;

    const recipientEmail = existing.user?.email || existing.shippingAddress?.email || '';
    const recipientName = existing.user?.name || existing.shippingAddress?.name || 'Customer';
    if (recipientEmail) {
      sendOrderCancelDecisionEmail({
        to: recipientEmail,
        customerName: recipientName,
        orderNumber: order.orderNumber,
        decision: 'approved',
        reason: adminNote,
      }).catch(() => {});
    }

    return res.json({
      success: true,
      message: 'Cancellation approved, stock restored, and customer notified via email.',
      order,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message || 'Could not approve cancellation.' });
  }
};

export const rejectOrderCancel = async (req, res) => {
  try {
    const { id } = req.params;
    const rejectionReason = String(req.body?.reason || req.body?.note || '').trim();
    if (!rejectionReason || rejectionReason.length < 3) {
      return res.status(400).json({ success: false, message: 'Please enter a rejection reason for the customer.' });
    }
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }

    const order = await Order.findById(id).populate('user', 'name email');
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.status !== 'cancel_requested') {
      return res.status(400).json({ success: false, message: 'No pending cancellation request found for this order.' });
    }

    const restoreStatus =
      order.previousStatusBeforeCancel && ['placed', 'confirmed'].includes(order.previousStatusBeforeCancel)
        ? order.previousStatusBeforeCancel
        : 'confirmed';

    order.status = restoreStatus;
    order.cancelRejectionReason = rejectionReason.slice(0, 500);
    order.adminViewed = true;
    order.statusHistory.push({
      status: restoreStatus,
      note: `Cancellation request rejected by admin. Reason: ${rejectionReason}`,
      updatedAt: new Date(),
    });
    await order.save();

    const recipientEmail = order.user?.email || order.shippingAddress?.email || '';
    const recipientName = order.user?.name || order.shippingAddress?.name || 'Customer';
    if (recipientEmail) {
      sendOrderCancelDecisionEmail({
        to: recipientEmail,
        customerName: recipientName,
        orderNumber: order.orderNumber,
        decision: 'rejected',
        reason: rejectionReason,
      }).catch(() => {});
    }

    return res.json({
      success: true,
      message: `Cancellation request rejected. Order restored to "${restoreStatus}".`,
      order,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message || 'Could not reject cancellation.' });
  }
};


