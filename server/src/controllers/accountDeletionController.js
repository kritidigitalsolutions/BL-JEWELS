import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Order from '../models/Order.js';
import GullakPlan from '../models/GullakPlan.js';
import GullakVoucher from '../models/GullakVoucher.js';
import SupportTicket from '../models/SupportTicket.js';
import DeletedRecordTrace from '../models/DeletedRecordTrace.js';
import EmailChallenge from '../models/EmailChallenge.js';
import AccountDeletionRequest from '../models/AccountDeletionRequest.js';
import { getDbStatus } from '../config/db.js';
import { runWithOptionalTransaction } from '../utils/dbTransaction.js';
import {
  isEmailConfigured,
  sendAccountDeletionOtpEmail,
  sendAccountDeletionStatusEmail,
} from '../services/emailService.js';

const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV !== 'production') return 'bl_jewels_super_secret_jwt_key_2026_dev';
  throw new Error('JWT_SECRET environment variable must be configured.');
};

const makeDigest = (email, purpose, otp) =>
  crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${String(email).toLowerCase()}:${purpose}:${otp}`)
    .digest('hex');

const COOLDOWN_MS = 30 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const GRACE_DAYS = 60;

async function issueDeletionOtp({ email, purpose, customerName, mode }) {
  if (!isEmailConfigured()) {
    throw Object.assign(new Error('Email service is temporarily unavailable. Please try again later.'), { statusCode: 503 });
  }
  const cleanEmail = String(email || '').trim().toLowerCase();
  const existing = await EmailChallenge.findOne({ email: cleanEmail, purpose });
  if (existing && existing.sentAt && Date.now() - new Date(existing.sentAt).getTime() < COOLDOWN_MS) {
    const waitSec = Math.ceil((COOLDOWN_MS - (Date.now() - new Date(existing.sentAt).getTime())) / 1000);
    throw Object.assign(new Error(`Please wait ${waitSec} seconds before requesting another OTP.`), {
      statusCode: 429,
      retryAfter: waitSec,
    });
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const now = new Date();
  await EmailChallenge.findOneAndUpdate(
    { email: cleanEmail, purpose },
    {
      $set: {
        digest: makeDigest(cleanEmail, purpose, otp),
        attempts: 0,
        sentAt: now,
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    },
    { upsert: true, new: true }
  );

  const mailResult = await sendAccountDeletionOtpEmail({
    to: cleanEmail,
    customerName: customerName || 'Customer',
    otp,
    mode,
  });
  if (!mailResult?.sent) {
    throw Object.assign(new Error('Could not deliver OTP email. Please try again shortly.'), { statusCode: 503 });
  }
  return { retryAfter: 30 };
}

async function verifyAndConsumeOtp({ email, purpose, otp }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    throw Object.assign(new Error('Enter a valid 6-digit OTP code.'), { statusCode: 400 });
  }

  const challenge = await EmailChallenge.findOneAndUpdate(
    { email: cleanEmail, purpose, attempts: { $lt: 5 }, expiresAt: { $gt: new Date() } },
    { $inc: { attempts: 1 } },
    { new: true }
  );
  if (!challenge || challenge.digest !== makeDigest(cleanEmail, purpose, cleanOtp)) {
    throw Object.assign(new Error('Invalid or expired OTP code. Please verify and try again.'), { statusCode: 400 });
  }

  const deleted = await EmailChallenge.findOneAndDelete({ _id: challenge._id, digest: challenge.digest });
  if (!deleted) {
    throw Object.assign(new Error('This OTP code has already been used. Request a new code.'), { statusCode: 400 });
  }
  return true;
}

const computeDaysLeft = (scheduledDeleteAt) => {
  if (!scheduledDeleteAt) return null;
  const diff = new Date(scheduledDeleteAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (24 * 60 * 60 * 1000)));
};

const computeGullakPaid = (plans = []) =>
  plans.reduce((sum, plan) => {
    const paidFromInstallments = (plan.installments || []).reduce(
      (s, ins) => (ins.status === 'paid' || ins.status === 'late_paid' ? s + Number(ins.amountPaid || 0) : s),
      0
    );
    return sum + Number(plan.totalPrincipalPaid || plan.totalPaid || paidFromInstallments || 0);
  }, 0);

// ─────────────────────────────────────────────────────────────────────────────
// USER ENDPOINTS (mounted under /api/v1/auth/account-deletion/* with protect)
// ─────────────────────────────────────────────────────────────────────────────

export const getMyDeletionRequest = async (req, res) => {
  try {
    if (!getDbStatus()) return res.json({ success: true, request: null });
    const latest = await AccountDeletionRequest.findOne({ user: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({
      success: true,
      request: latest || null,
      accountStatus: req.user.accountStatus || 'active',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Could not load deletion request status.' });
  }
};

export const sendDeletionRequestOtp = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Service temporarily unavailable.' });
    }
    if (req.user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Administrator accounts cannot submit customer deletion requests.' });
    }
    const existingPending = await AccountDeletionRequest.findOne({ user: req.user._id, status: 'pending' });
    if (existingPending) {
      return res.status(400).json({
        success: false,
        message: 'You already have a pending account deletion request under admin review.',
      });
    }
    const { retryAfter } = await issueDeletionOtp({
      email: req.user.email,
      purpose: 'account_delete_request',
      customerName: req.user.name,
      mode: 'request',
    });
    return res.json({
      success: true,
      message: `A 6-digit verification OTP has been sent to ${req.user.email}.`,
      retryAfter,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Could not send deletion OTP.',
      ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}),
    });
  }
};

export const verifyDeletionRequestOtp = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Service temporarily unavailable.' });
    }
    await verifyAndConsumeOtp({
      email: req.user.email,
      purpose: 'account_delete_request',
      otp: req.body?.otp,
    });
    const deleteRequestOtpToken = jwt.sign(
      {
        sub: String(req.user._id),
        email: String(req.user.email).toLowerCase(),
        purpose: 'account_delete_request',
      },
      getJwtSecret(),
      { expiresIn: '15m' }
    );
    return res.json({
      success: true,
      message: 'Email OTP verified. You can now submit your account deletion request.',
      deleteRequestOtpToken,
    });
  } catch (error) {
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'OTP verification failed.',
    });
  }
};

export const submitDeletionRequest = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Service temporarily unavailable.' });
    }
    if (req.user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Administrator accounts cannot submit customer deletion requests.' });
    }
    const reason = String(req.body?.reason || '').trim();
    if (!reason || reason.length < 10) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a clear reason (at least 10 characters) for deleting your account.',
      });
    }
    const token = String(req.body?.deleteRequestOtpToken || '').trim();
    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'Email OTP verification is mandatory before submitting an account deletion request.',
      });
    }
    try {
      const payload = jwt.verify(token, getJwtSecret());
      if (
        payload.purpose !== 'account_delete_request' ||
        String(payload.sub) !== String(req.user._id) ||
        String(payload.email).toLowerCase() !== String(req.user.email).toLowerCase()
      ) {
        return res.status(403).json({ success: false, message: 'OTP verification token is invalid for this account.' });
      }
    } catch {
      return res.status(400).json({
        success: false,
        message: 'OTP verification has expired. Please verify your email OTP again.',
      });
    }

    const existingPending = await AccountDeletionRequest.findOne({ user: req.user._id, status: 'pending' });
    if (existingPending) {
      return res.status(400).json({
        success: false,
        message: 'You already have a pending account deletion request.',
      });
    }

    const request = await AccountDeletionRequest.create({
      user: req.user._id,
      name: req.user.name || '',
      email: req.user.email,
      phone: req.user.phone || '',
      reason: reason.slice(0, 1000),
      userOtpVerified: true,
      userOtpVerifiedAt: new Date(),
      status: 'pending',
      adminViewed: false,
    });

    await User.updateOne(
      { _id: req.user._id },
      { $set: { accountStatus: 'deletion_requested' } }
    );

    sendAccountDeletionStatusEmail({
      to: req.user.email,
      customerName: req.user.name,
      status: 'submitted',
      reason: request.reason,
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: 'Your account deletion request has been submitted for admin review. You will receive an email update.',
      request,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Could not submit account deletion request.',
    });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN ENDPOINTS (mounted under /api/v1/users/* with protect + adminOnly)
// ─────────────────────────────────────────────────────────────────────────────

export const getDeletionRequests = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.json({ success: true, requests: [], deactivatedUsers: [], counts: { pending: 0, deactivated60d: 0 } });
    }
    const statusFilter = String(req.query.status || '').trim();
    const query = statusFilter && statusFilter !== 'all' ? { status: statusFilter } : {};

    const [requests, deactivatedUsersRaw] = await Promise.all([
      AccountDeletionRequest.find(query).sort({ createdAt: -1 }).lean(),
      User.find({
        role: { $ne: 'admin' },
        accountStatus: 'deactivated_pending_delete',
        isActive: false,
      })
        .select('-password -resetToken -resetOtp -refreshToken')
        .sort({ scheduledDeleteAt: 1 })
        .lean(),
    ]);

    const allUserIds = Array.from(
      new Set([
        ...requests.map((r) => String(r.user)),
        ...deactivatedUsersRaw.map((u) => String(u._id)),
      ])
    );

    const [users, orders, gullakPlans, tickets] = allUserIds.length
      ? await Promise.all([
          User.find({ _id: { $in: allUserIds } })
            .select('_id name email phone isActive accountStatus deactivatedAt scheduledDeleteAt deactivationReason')
            .lean(),
          Order.find({ user: { $in: allUserIds } })
            .select('_id user status pricing')
            .lean(),
          GullakPlan.find({ user: { $in: allUserIds } })
            .select('_id user status monthlyAmount totalPrincipalPaid installments')
            .lean(),
          SupportTicket.find({ user: { $in: allUserIds } })
            .select('_id user status')
            .lean(),
        ])
      : [[], [], [], []];

    const userMap = new Map(users.map((u) => [String(u._id), u]));

    const buildSummary = (uid) => {
      const uOrders = orders.filter((o) => String(o.user) === uid);
      const uPlans = gullakPlans.filter((g) => String(g.user) === uid);
      const uTickets = tickets.filter((t) => String(t.user) === uid);
      const u = userMap.get(uid) || null;
      return {
        userExists: Boolean(u),
        userIsActive: u ? u.isActive !== false : false,
        userAccountStatus: u?.accountStatus || (u ? 'active' : 'deleted'),
        scheduledDeleteAt: u?.scheduledDeleteAt || null,
        daysRemaining: u?.scheduledDeleteAt ? computeDaysLeft(u.scheduledDeleteAt) : null,
        totalOrders: uOrders.length,
        activeOrders: uOrders.filter((o) => ['placed', 'confirmed', 'packed', 'shipped', 'cancel_requested', 'return_requested'].includes(o.status)).length,
        deliveredOrders: uOrders.filter((o) => o.status === 'delivered').length,
        cancelledOrders: uOrders.filter((o) => o.status === 'cancelled').length,
        totalOrderValue: uOrders
          .filter((o) => o.status !== 'cancelled')
          .reduce((s, o) => s + Number(o.pricing?.total || 0), 0),
        totalGullakPlans: uPlans.length,
        activeGullakCount: uPlans.filter((g) => g.status === 'active').length,
        totalGullakPaid: computeGullakPaid(uPlans),
        openTickets: uTickets.filter((t) => t.status !== 'closed' && t.status !== 'resolved').length,
      };
    };

    const enrichedRequests = requests.map((r) => ({
      ...r,
      daysRemaining: r.scheduledDeleteAt ? computeDaysLeft(r.scheduledDeleteAt) : null,
      summary: buildSummary(String(r.user)),
    }));

    const deactivatedUsers = deactivatedUsersRaw.map((u) => ({
      ...u,
      daysRemaining: computeDaysLeft(u.scheduledDeleteAt),
      summary: buildSummary(String(u._id)),
    }));

    const pendingCount = await AccountDeletionRequest.countDocuments({ status: 'pending' });

    return res.json({
      success: true,
      requests: enrichedRequests,
      deactivatedUsers,
      counts: {
        pending: pendingCount,
        deactivated60d: deactivatedUsers.length,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Could not load deletion requests.' });
  }
};

export const sendAdminDeletionOtp = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const request = await AccountDeletionRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Deletion request not found.' });
    }
    if (!['pending', 'deactivated_60d'].includes(request.status)) {
      return res.status(400).json({ success: false, message: 'This deletion request is already closed.' });
    }
    const user = await User.findById(request.user);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Customer account no longer exists.' });
    }
    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Administrator accounts cannot be deleted.' });
    }

    const { retryAfter } = await issueDeletionOtp({
      email: user.email,
      purpose: 'account_delete_admin_confirm',
      customerName: user.name,
      mode: 'admin_confirm',
    });

    await AccountDeletionRequest.updateOne({ _id: request._id }, { $set: { adminViewed: true } });

    return res.json({
      success: true,
      message: `Confirmation OTP sent to ${user.email}. Ask the customer for the 6-digit code to proceed.`,
      retryAfter,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Failed to send confirmation OTP.',
      ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}),
    });
  }
};

export const deactivateAccount60Days = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const { otp, adminNote = '' } = req.body || {};
    const request = await AccountDeletionRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Deletion request not found.' });
    }
    if (request.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Only pending requests can be deactivated for 60 days.' });
    }
    const user = await User.findById(request.user);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Customer account not found.' });
    }
    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Administrator accounts cannot be deactivated.' });
    }

    await verifyAndConsumeOtp({
      email: user.email,
      purpose: 'account_delete_admin_confirm',
      otp,
    });

    const now = new Date();
    const scheduledDeleteAt = new Date(now.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000);
    const note = String(adminNote || '').trim().slice(0, 500);

    user.isActive = false;
    user.accountStatus = 'deactivated_pending_delete';
    user.deactivatedAt = now;
    user.scheduledDeleteAt = scheduledDeleteAt;
    user.deactivationReason = note || request.reason;
    user.refreshToken = null;
    await user.save();

    request.status = 'deactivated_60d';
    request.adminNote = note;
    request.processedBy = req.user?.name || req.user?.email || 'Administrator';
    request.processedAt = now;
    request.scheduledDeleteAt = scheduledDeleteAt;
    request.adminViewed = true;
    await request.save();

    sendAccountDeletionStatusEmail({
      to: user.email,
      customerName: user.name,
      status: 'deactivated_60d',
      reason: note || request.reason,
      scheduledDeleteAt,
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Account temporarily deactivated for 60 days (recoverable until ${scheduledDeleteAt.toLocaleDateString('en-IN')}).`,
      request,
      scheduledDeleteAt,
    });
  } catch (error) {
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'Could not deactivate account.',
    });
  }
};

export const deleteAccountImmediate = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const { otp, adminNote = '', confirmedAsPerUser } = req.body || {};
    if (confirmedAsPerUser !== true) {
      return res.status(400).json({
        success: false,
        message: 'Please confirm "Deletion as per User Request" before proceeding.',
      });
    }
    const request = await AccountDeletionRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Deletion request not found.' });
    }
    if (!['pending', 'deactivated_60d'].includes(request.status)) {
      return res.status(400).json({ success: false, message: 'This deletion request is already closed.' });
    }
    const user = await User.findById(request.user);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Customer account not found.' });
    }
    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Administrator accounts cannot be deleted.' });
    }

    await verifyAndConsumeOtp({
      email: user.email,
      purpose: 'account_delete_admin_confirm',
      otp,
    });

    const recipientEmail = user.email;
    const recipientName = user.name;
    const finalReason = String(adminNote || request.reason || 'Confirmed deletion as per user request').trim();
    let deletedSummary = '';

    await runWithOptionalTransaction(async (session) => {
      const sessOpt = session ? { session } : {};
      const liveUser = await User.findById(user._id)
        .select('-password -resetToken -resetOtp -refreshToken')
        .session(session);
      if (!liveUser) throw Object.assign(new Error('Customer account not found.'), { statusCode: 404 });

      const [gullakPlans, gullakVouchers, orders, tickets] = await Promise.all([
        GullakPlan.find({ user: liveUser._id }).session(session),
        GullakVoucher.find({ user: liveUser._id }).session(session),
        Order.find({ user: liveUser._id }).session(session),
        SupportTicket.find({ user: liveUser._id }).session(session),
      ]);

      const deletedAt = new Date();
      const purgeAt = new Date(deletedAt.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000);
      deletedSummary = `${gullakPlans.length} Gullak plan(s), ${orders.length} order(s), ${tickets.length} ticket(s)`;

      await DeletedRecordTrace.create(
        [
          {
            entityType: 'user_bundle',
            originalId: String(liveUser._id),
            identifier: liveUser.email || liveUser.phone || String(liveUser._id),
            displayName: liveUser.name || 'Customer',
            summary: `Immediate delete as per user request (${deletedSummary})`,
            snapshot: {
              user: liveUser.toObject(),
              deletionRequest: request.toObject(),
              gullakPlans: gullakPlans.map((g) => g.toObject()),
              gullakVouchers: gullakVouchers.map((v) => v.toObject()),
              orders: orders.map((o) => o.toObject()),
              tickets: tickets.map((t) => t.toObject()),
            },
            deletedByAdminId: String(req.user?._id || ''),
            deletedByAdminName: req.user?.name || 'Administrator',
            deleteReason: finalReason,
            deletedAt,
            purgeAt,
          },
        ],
        sessOpt
      );

      await Promise.all([
        GullakPlan.deleteMany({ user: liveUser._id }).session(session),
        GullakVoucher.deleteMany({ user: liveUser._id }).session(session),
        Order.deleteMany({ user: liveUser._id }).session(session),
        SupportTicket.deleteMany({ user: liveUser._id }).session(session),
        User.deleteOne({ _id: liveUser._id }).session(session),
      ]);

      await AccountDeletionRequest.updateOne(
        { _id: request._id },
        {
          $set: {
            status: 'deleted_immediate',
            adminNote: finalReason,
            processedBy: req.user?.name || req.user?.email || 'Administrator',
            processedAt: deletedAt,
            adminViewed: true,
          },
        },
        sessOpt
      );
    });

    sendAccountDeletionStatusEmail({
      to: recipientEmail,
      customerName: recipientName,
      status: 'deleted_immediate',
      reason: finalReason,
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Account permanently deleted as per user request (${deletedSummary}) and archived in 60-day trace vault.`,
    });
  } catch (error) {
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'Could not delete account.',
    });
  }
};

export const rejectDeletionRequest = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const adminNote = String(req.body?.adminNote || req.body?.reason || '').trim();
    if (!adminNote || adminNote.length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a note explaining why this deletion request is declined.',
      });
    }
    const request = await AccountDeletionRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Deletion request not found.' });
    }
    if (request.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Only pending requests can be rejected.' });
    }

    request.status = 'rejected';
    request.adminNote = adminNote.slice(0, 500);
    request.processedBy = req.user?.name || req.user?.email || 'Administrator';
    request.processedAt = new Date();
    request.adminViewed = true;
    await request.save();

    const user = await User.findById(request.user);
    if (user && user.accountStatus === 'deletion_requested') {
      user.accountStatus = 'active';
      await user.save();
    }

    sendAccountDeletionStatusEmail({
      to: user?.email || request.email,
      customerName: user?.name || request.name,
      status: 'rejected',
      reason: adminNote,
    }).catch(() => {});

    return res.json({
      success: true,
      message: 'Account deletion request rejected. Customer account remains active.',
      request,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Could not reject deletion request.' });
  }
};

export const recoverDeactivatedAccount = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }

    let user = null;
    let linkedRequest = null;

    if (req.params.id && req.path.includes('deletion-requests')) {
      linkedRequest = await AccountDeletionRequest.findById(req.params.id);
      if (linkedRequest) {
        user = await User.findById(linkedRequest.user);
      }
    } else {
      user = await User.findById(req.params.id);
      linkedRequest = await AccountDeletionRequest.findOne({
        user: req.params.id,
        status: 'deactivated_60d',
      }).sort({ createdAt: -1 });
    }

    if (!user) {
      return res.status(404).json({ success: false, message: 'Customer account not found.' });
    }
    if (user.accountStatus !== 'deactivated_pending_delete' && user.isActive !== false) {
      return res.status(400).json({ success: false, message: 'This account is already active.' });
    }

    const now = new Date();
    user.isActive = true;
    user.accountStatus = 'active';
    user.deactivatedAt = null;
    user.scheduledDeleteAt = null;
    user.deactivationReason = '';
    user.recoveredAt = now;
    await user.save();

    if (linkedRequest && linkedRequest.status === 'deactivated_60d') {
      linkedRequest.status = 'recovered';
      linkedRequest.recoveredAt = now;
      linkedRequest.adminNote = String(req.body?.adminNote || linkedRequest.adminNote || 'Recovered by administrator').trim();
      linkedRequest.processedBy = req.user?.name || req.user?.email || 'Administrator';
      linkedRequest.processedAt = now;
      await linkedRequest.save();
    }

    sendAccountDeletionStatusEmail({
      to: user.email,
      customerName: user.name,
      status: 'recovered',
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Account for ${user.name || user.email} has been recovered and reactivated!`,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        isActive: user.isActive,
        accountStatus: user.accountStatus,
        recoveredAt: user.recoveredAt,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Could not recover account.' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// UNIFIED DIRECT-USER ENDPOINTS (reuse the exact same OTP + 60d/immediate flow)
// ─────────────────────────────────────────────────────────────────────────────

export const sendAdminDeletionOtpForUser = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Customer account not found.' });
    }
    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Administrator accounts cannot be deleted.' });
    }
    const { retryAfter } = await issueDeletionOtp({
      email: user.email,
      purpose: 'account_delete_admin_confirm',
      customerName: user.name,
      mode: 'admin_confirm',
    });
    return res.json({
      success: true,
      message: `Confirmation OTP sent to ${user.email}. Ask the customer for the 6-digit code to proceed.`,
      retryAfter,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Failed to send confirmation OTP.',
      ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}),
    });
  }
};

export const deactivateUser60Days = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const { otp, reason = '', adminNote = '' } = req.body || {};
    const finalReason = String(reason || adminNote || '').trim();
    if (finalReason.length < 3) {
      return res.status(400).json({ success: false, message: 'Please enter a deletion reason before deactivating this account.' });
    }
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Customer account not found.' });
    }
    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Administrator accounts cannot be deactivated.' });
    }
    if (user.accountStatus === 'deactivated_pending_delete' && user.isActive === false) {
      return res.status(400).json({ success: false, message: 'This account is already in the 60-day deactivation period.' });
    }

    await verifyAndConsumeOtp({
      email: user.email,
      purpose: 'account_delete_admin_confirm',
      otp,
    });

    const now = new Date();
    const scheduledDeleteAt = new Date(now.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000);
    const note = String(adminNote || '').trim().slice(0, 500);

    user.isActive = false;
    user.accountStatus = 'deactivated_pending_delete';
    user.deactivatedAt = now;
    user.scheduledDeleteAt = scheduledDeleteAt;
    user.deactivationReason = note || finalReason;
    user.refreshToken = null;
    await user.save();

    let request = await AccountDeletionRequest.findOne({ user: user._id, status: 'pending' });
    if (request) {
      request.status = 'deactivated_60d';
      request.adminNote = note || request.adminNote;
      request.processedBy = req.user?.name || req.user?.email || 'Administrator';
      request.processedAt = now;
      request.scheduledDeleteAt = scheduledDeleteAt;
      request.adminViewed = true;
      await request.save();
    } else {
      request = await AccountDeletionRequest.create({
        user: user._id,
        name: user.name || '',
        email: user.email,
        phone: user.phone || '',
        reason: finalReason.slice(0, 1000),
        userOtpVerified: true,
        userOtpVerifiedAt: now,
        status: 'deactivated_60d',
        adminNote: note,
        processedBy: req.user?.name || req.user?.email || 'Administrator',
        processedAt: now,
        scheduledDeleteAt,
        adminViewed: true,
      });
    }

    sendAccountDeletionStatusEmail({
      to: user.email,
      customerName: user.name,
      status: 'deactivated_60d',
      reason: note || finalReason,
      scheduledDeleteAt,
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Account temporarily deactivated for 60 days (recoverable until ${scheduledDeleteAt.toLocaleDateString('en-IN')}).`,
      request,
      scheduledDeleteAt,
    });
  } catch (error) {
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'Could not deactivate account.',
    });
  }
};

export const deleteUserImmediate = async (req, res) => {
  try {
    if (!getDbStatus()) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const { otp, reason = '', adminNote = '', confirmedAsPerUser } = req.body || {};
    if (confirmedAsPerUser !== true) {
      return res.status(400).json({
        success: false,
        message: 'Please confirm "Deletion as per User Request" before proceeding.',
      });
    }
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Customer account not found.' });
    }
    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Administrator accounts cannot be deleted.' });
    }
    const finalReason = String(reason || adminNote || 'Confirmed deletion via admin OTP flow').trim();
    if (finalReason.length < 3) {
      return res.status(400).json({ success: false, message: 'Please enter a mandatory deletion reason.' });
    }

    await verifyAndConsumeOtp({
      email: user.email,
      purpose: 'account_delete_admin_confirm',
      otp,
    });

    const recipientEmail = user.email;
    const recipientName = user.name;
    let deletedSummary = '';

    await runWithOptionalTransaction(async (session) => {
      const sessOpt = session ? { session } : {};
      const liveUser = await User.findById(user._id)
        .select('-password -resetToken -resetOtp -refreshToken')
        .session(session);
      if (!liveUser) throw Object.assign(new Error('Customer account not found.'), { statusCode: 404 });

      const existingReq = await AccountDeletionRequest.findOne({
        user: liveUser._id,
        status: { $in: ['pending', 'deactivated_60d'] },
      }).session(session);

      const [gullakPlans, gullakVouchers, orders, tickets] = await Promise.all([
        GullakPlan.find({ user: liveUser._id }).session(session),
        GullakVoucher.find({ user: liveUser._id }).session(session),
        Order.find({ user: liveUser._id }).session(session),
        SupportTicket.find({ user: liveUser._id }).session(session),
      ]);

      const deletedAt = new Date();
      const purgeAt = new Date(deletedAt.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000);
      deletedSummary = `${gullakPlans.length} Gullak plan(s), ${orders.length} order(s), ${tickets.length} ticket(s)`;

      await DeletedRecordTrace.create(
        [
          {
            entityType: 'user_bundle',
            originalId: String(liveUser._id),
            identifier: liveUser.email || liveUser.phone || String(liveUser._id),
            displayName: liveUser.name || 'Customer',
            summary: `OTP-verified immediate delete (${deletedSummary})`,
            snapshot: {
              user: liveUser.toObject(),
              deletionRequest: existingReq ? existingReq.toObject() : null,
              gullakPlans: gullakPlans.map((g) => g.toObject()),
              gullakVouchers: gullakVouchers.map((v) => v.toObject()),
              orders: orders.map((o) => o.toObject()),
              tickets: tickets.map((t) => t.toObject()),
            },
            deletedByAdminId: String(req.user?._id || ''),
            deletedByAdminName: req.user?.name || 'Administrator',
            deleteReason: finalReason,
            deletedAt,
            purgeAt,
          },
        ],
        sessOpt
      );

      await Promise.all([
        GullakPlan.deleteMany({ user: liveUser._id }).session(session),
        GullakVoucher.deleteMany({ user: liveUser._id }).session(session),
        Order.deleteMany({ user: liveUser._id }).session(session),
        SupportTicket.deleteMany({ user: liveUser._id }).session(session),
        User.deleteOne({ _id: liveUser._id }).session(session),
      ]);

      if (existingReq) {
        await AccountDeletionRequest.updateOne(
          { _id: existingReq._id },
          {
            $set: {
              status: 'deleted_immediate',
              adminNote: finalReason,
              processedBy: req.user?.name || req.user?.email || 'Administrator',
              processedAt: deletedAt,
              adminViewed: true,
            },
          },
          sessOpt
        );
      } else {
        await AccountDeletionRequest.create(
          [
            {
              user: liveUser._id,
              name: liveUser.name || '',
              email: liveUser.email,
              phone: liveUser.phone || '',
              reason: finalReason.slice(0, 1000),
              userOtpVerified: true,
              userOtpVerifiedAt: deletedAt,
              status: 'deleted_immediate',
              adminNote: String(adminNote || '').trim().slice(0, 500),
              processedBy: req.user?.name || req.user?.email || 'Administrator',
              processedAt: deletedAt,
              adminViewed: true,
            },
          ],
          sessOpt
        );
      }
    });

    sendAccountDeletionStatusEmail({
      to: recipientEmail,
      customerName: recipientName,
      status: 'deleted_immediate',
      reason: finalReason,
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Account permanently deleted via OTP confirmation (${deletedSummary}) and archived in 60-Day Trace Vault.`,
    });
  } catch (error) {
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'Could not delete account.',
    });
  }
};
