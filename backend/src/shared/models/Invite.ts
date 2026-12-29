import mongoose, { HydratedDocument, Schema, type Types } from 'mongoose';
import { UserRole } from './User.js';

export type InviteStatus = 'pending' | 'accepted' | 'revoked';

export interface IInvite {
  email: string;
  role: UserRole;
  clientId?: Types.ObjectId;
  tokenHash: string;
  invitedBy: Types.ObjectId;
  status: InviteStatus;
  expiresAt: Date;
  acceptedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export type InviteDocument = HydratedDocument<IInvite>;

const inviteSchema = new Schema<IInvite>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['super_admin', 'client_admin', 'client_viewer'],
      required: true,
    },
    clientId: {
      type: Schema.Types.ObjectId,
      ref: 'Client',
      required: function (this: IInvite) {
        return this.role !== 'super_admin';
      },
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'revoked'],
      default: 'pending',
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    acceptedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

inviteSchema.index({ expriresAt: 1 }, { expireAfterSeconds: 0 });

const Invite = mongoose.model<IInvite>('Invite', inviteSchema);
export default Invite;
