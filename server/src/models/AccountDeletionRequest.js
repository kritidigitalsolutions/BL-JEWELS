import mongoose from 'mongoose';

const accountDeletionRequestSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: { type: String, default: '', trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    phone: { type: String, default: '', trim: true },
    reason: { type: String, required: true, trim: true },
    userOtpVerified: { type: Boolean, default: true },
    userOtpVerifiedAt: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['pending', 'deactivated_60d', 'deleted_immediate', 'recovered', 'rejected'],
      default: 'pending',
      index: true,
    },
    adminNote: { type: String, default: '', trim: true },
    processedBy: { type: String, default: '' },
    processedAt: { type: Date, default: null },
    scheduledDeleteAt: { type: Date, default: null },
    recoveredAt: { type: Date, default: null },
    adminViewed: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

accountDeletionRequestSchema.index({ status: 1, createdAt: -1 });

const AccountDeletionRequest =
  mongoose.models.AccountDeletionRequest ||
  mongoose.model('AccountDeletionRequest', accountDeletionRequestSchema);

export default AccountDeletionRequest;
