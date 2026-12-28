import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { memoryStore } from '../config/memoryStore.js';

const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV !== 'production') return 'bl_jewels_super_secret_jwt_key_2026_dev';
  throw new Error('JWT_SECRET environment variable must be configured.');
};

export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route. Please log in.',
    });
  }

  try {
    const secret = getJwtSecret();
    const decoded = jwt.verify(token, secret);

    let user = null;
    if (getDbStatus()) {
      try {
        user = await User.findById(decoded.id).select('-password');
      } catch {
        // Invalid ObjectId format -> rejected as 401 below
      }
    } else {
      user = (memoryStore.users || []).find(
        (u) => String(u._id || u.id) === String(decoded.id)
      );
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this token no longer exists.',
      });
    }

    if (user.isActive === false) {
      if (user.accountStatus === 'deactivated_pending_delete') {
        const scheduled = user.scheduledDeleteAt ? new Date(user.scheduledDeleteAt) : null;
        const daysLeft = scheduled ? Math.max(0, Math.ceil((scheduled.getTime() - Date.now()) / (24 * 60 * 60 * 1000))) : 60;
        const dateStr = scheduled
          ? scheduled.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          : '60 days';
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_DEACTIVATED_60D',
          scheduledDeleteAt: user.scheduledDeleteAt,
          daysRemaining: daysLeft,
          message: `Your account is temporarily deactivated and scheduled for deletion on ${dateStr} (${daysLeft} day(s) remaining). Contact BL Jewels Support to recover it.`,
        });
      }
      return res.status(403).json({
        success: false,
        message: 'Your account is currently deactivated. Please contact support.',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    if (!['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) {
      return res.status(503).json({ success: false, message: 'Account service is temporarily unavailable.' });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token.',
    });
  }
};

export const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({
      success: false,
      message: 'Access denied: BL Jewels Admin privileges required.',
    });
  }
};

export const requireAuth = protect;
export const requireAdmin = adminOnly;

export const optionalAuth = async (req, res, next) => {
  let token = null;
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }

  if (token) {
    try {
      const secret = getJwtSecret();
      const decoded = jwt.verify(token, secret);
      let user = null;
      if (getDbStatus()) {
        user = await User.findById(decoded.id).select('-password');
      } else {
        user = (memoryStore.users || []).find(
          (u) => String(u._id || u.id) === String(decoded.id)
        );
      }
      if (user && user.isActive !== false) {
        req.user = user;
      }
    } catch {
      // Ignore token validation failure in optionalAuth
    }
  }
  next();
};

