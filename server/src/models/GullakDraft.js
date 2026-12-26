import mongoose from 'mongoose';

const addressSubSchema = new mongoose.Schema(
  {
    addressLine: { type: String, default: '', trim: true },
    city: { type: String, default: '', trim: true },
    state: { type: String, default: '', trim: true },
    pincode: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const gullakDraftSchema = new mongoose.Schema(
  {
    phoneDigits: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    phoneRaw: {
      type: String,
      default: '',
      trim: true,
    },
    monthlyAmount: {
      type: Number,
      default: 5000,
      min: 100,
    },
    dueDayOfMonth: {
      type: Number,
      default: 1,
      min: 1,
      max: 28,
    },
    currentStep: {
      type: Number,
      enum: [1, 2],
      default: 1,
    },
    maxStepReached: {
      type: Number,
      enum: [1, 2],
      default: 1,
    },
    stepBackCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    stoppedAtStage: {
      type: String,
      default: 'Page 1: Entered Mobile Number',
      trim: true,
    },
    dropOffPoint: {
      type: String,
      default: 'step1_mobile',
      trim: true,
      index: true,
    },
    lastAction: {
      type: String,
      default: 'Started Enrollment',
      trim: true,
    },
    stepTimeline: {
      type: [
        {
          action: { type: String, required: true },
          step: { type: Number, default: 1 },
          stage: { type: String, default: '' },
          at: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    verifiedEmail: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
    },
    subscriberDetails: {
      fullName: { type: String, default: '', trim: true },
      phone: { type: String, default: '', trim: true },
      email: { type: String, default: '', trim: true, lowercase: true },
      dob: { type: String, default: '', trim: true },
      isResidentIndian: { type: Boolean, default: true },
      panNumber: { type: String, default: '', trim: true, uppercase: true },
      panCardUrl: { type: String, default: '', trim: true },
      panCardPublicId: { type: String, default: '', trim: true },
      aadhaarNumber: { type: String, default: '', trim: true },
      aadhaarFrontUrl: { type: String, default: '', trim: true },
      aadhaarFrontPublicId: { type: String, default: '', trim: true },
      aadhaarBackUrl: { type: String, default: '', trim: true },
      aadhaarBackPublicId: { type: String, default: '', trim: true },
      address: { type: addressSubSchema, default: () => ({}) },
    },
    nomineeDetails: {
      name: { type: String, default: '', trim: true },
      relationship: { type: String, default: 'Spouse', trim: true },
      phone: { type: String, default: '', trim: true },
      email: { type: String, default: '', trim: true, lowercase: true },
      dob: { type: String, default: '', trim: true },
      sameAsSubscriberAddress: { type: Boolean, default: true },
      panNumber: { type: String, default: '', trim: true, uppercase: true },
      panCardUrl: { type: String, default: '', trim: true },
      panCardPublicId: { type: String, default: '', trim: true },
      aadhaarNumber: { type: String, default: '', trim: true },
      aadhaarFrontUrl: { type: String, default: '', trim: true },
      aadhaarFrontPublicId: { type: String, default: '', trim: true },
      aadhaarBackUrl: { type: String, default: '', trim: true },
      aadhaarBackPublicId: { type: String, default: '', trim: true },
      address: { type: addressSubSchema, default: () => ({}) },
    },
    acceptedTerms: {
      type: Boolean,
      default: false,
    },
    adminViewed: {
      type: Boolean,
      default: false,
      index: true,
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

const GullakDraft = mongoose.models.GullakDraft || mongoose.model('GullakDraft', gullakDraftSchema);
export default GullakDraft;
