import mongoose, { Schema, type Types, type Document } from 'mongoose';

export interface IPasswordResetToken extends Document {
  userId: Types.ObjectId;
  clientId: Types.ObjectId | null;
  tokenHash: string;
  createdBy: Types.ObjectId;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const passworResetTokenSchema = new Schema<IPasswordResetToken>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    clientId: {
      type: Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true, collection: 'password_reset_token' }
);

// Background TTL cleanup once expiresAt passes (queries still check expiresAt > now explicitly)
passworResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const PassworResetTokenModel =
  (mongoose.models.PasswordResetToken as mongoose.Model<IPasswordResetToken> | undefined) ??
  mongoose.model<IPasswordResetToken>('PasswordResetToken', passworResetTokenSchema);

export default PassworResetTokenModel;
