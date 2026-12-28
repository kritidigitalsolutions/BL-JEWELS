import express from 'express';
import {
  getUsers,
  getUserStats,
  getUserById,
  updateUserStatus,
  updateUserRole,
  updateUserDetails,
  deleteUser,
  markUserViewed,
  markAllUsersViewed,
} from '../controllers/userController.js';
import {
  getDeletionRequests,
  sendAdminDeletionOtp,
  deactivateAccount60Days,
  deleteAccountImmediate,
  rejectDeletionRequest,
  recoverDeactivatedAccount,
  sendAdminDeletionOtpForUser,
  deactivateUser60Days,
  deleteUserImmediate,
} from '../controllers/accountDeletionController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Enforce admin privileges on all user management routes
router.use(protect, adminOnly);

router.get('/stats', getUserStats);
router.post('/mark-all-viewed', markAllUsersViewed);
// Account deletion workflow routes (must appear BEFORE /:id)
router.get('/deletion-requests', getDeletionRequests);
router.post('/deletion-requests/:id/send-admin-otp', sendAdminDeletionOtp);
router.post('/deletion-requests/:id/deactivate-60d', deactivateAccount60Days);
router.post('/deletion-requests/:id/delete-immediate', deleteAccountImmediate);
router.post('/deletion-requests/:id/reject', rejectDeletionRequest);
router.post('/deletion-requests/:id/recover', recoverDeactivatedAccount);
router.get('/', getUsers);
router.patch('/:id/view', markUserViewed);
router.post('/:id/recover', recoverDeactivatedAccount);
router.post('/:id/send-deletion-otp', sendAdminDeletionOtpForUser);
router.post('/:id/deactivate-60d', deactivateUser60Days);
router.post('/:id/delete-immediate', deleteUserImmediate);
router.get('/:id', getUserById);
router.put('/:id', updateUserDetails);
router.patch('/:id/status', updateUserStatus);
router.patch('/:id/role', updateUserRole);
router.delete('/:id', deleteUser);

export default router;

