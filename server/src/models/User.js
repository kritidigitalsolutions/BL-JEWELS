import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide your full name'],
    trim: true,
  },
  email: {
    type: String,
    required: [true, 'Please provide your email address'],
    unique: true,
    lowercase: true,
    trim: true,
  },
  username: {
    type: String,
    unique: true,
    sparse: true,
    lowercase: true,
    trim: true,
  },
  phone: {
    type: String,
    trim: true,
  },
  password: {
    type: String,
    required: [true, 'Please provide a password'],
    minlength: 6,
    select: false,
  },
  role: {
    type: String,
    enum: ['customer', 'admin'],
    default: 'customer',
  },
  avatar: {
    type: String,
    default: '',
  },
  panNumber: {
    type: String,
    trim: true,
    uppercase: true,
    default: '',
  },
  panCardImage: {
    type: String,
    default: '',
  },
  addresses: [{
    label: { type: String, enum: ['Home', 'Office', 'Other'], default: 'Home' },
    name: String,
    phone: String,
    line1: String,
    line2: String,
    city: String,
    state: String,
    pincode: String,
    country: { type: String, default: 'India' },
    isDefault: { type: Boolean, default: false },
  }],
  wishlist: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
  }],
  refreshToken: {
    type: String,
    select: false,
  },
  resetToken: { type: String, select: false },
  resetOtp: { type: String, select: false },
  resetExpiry: Date,
  resetAction: { type: String, select: false },
  resetOtpAttempts: { type: Number, default: 0, select: false },
  isActive: {
    type: Boolean,
    default: true,
  },
  accountStatus: {
    type: String,
    enum: ['active', 'deletion_requested', 'deactivated_pending_delete'],
    default: 'active',
    index: true,
  },
  deactivatedAt: {
    type: Date,
    default: null,
  },
  scheduledDeleteAt: {
    type: Date,
    default: null,
  },
  deactivationReason: {
    type: String,
    default: '',
    trim: true,
  },
  recoveredAt: {
    type: Date,
    default: null,
  },
  adminViewed: {
    type: Boolean,
    default: false,
    index: true,
  },
}, { timestamps: true });

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model('User', userSchema);
export default User;

