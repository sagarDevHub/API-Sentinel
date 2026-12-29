import { isValidObjectId, Types } from 'mongoose';
import logger from '../../../shared/config/logger.js';
import Invite, { IInvite, InviteDocument } from '../../../shared/models/Invite.js';

export class InviteRepository {
  async create(data: Partial<IInvite>): Promise<InviteDocument> {
    try {
      const invite = new Invite(data);
      await invite.save();
      return invite;
    } catch (error) {
      logger.error('Error creating invite: ', error);
      throw error;
    }
  }

  async findActivePendingByEmail(email: string): Promise<InviteDocument | null> {
    return Invite.findOne({
      email: email.toLowerCase().trim(),
      status: 'pending',
      expiresAt: { $gt: new Date() },
    });
  }

  async claimByTokenHash(tokenHash: string): Promise<InviteDocument | null> {
    return Invite.findOneAndUpdate(
      {
        tokenHash,
        status: 'pending',
        expiresAt: { $gt: new Date() },
      },
      {
        $set: { status: 'accepted', acceptedAt: new Date() },
      },
      {
        new: true,
      }
    );
  }

  async revertClaim(inviteId: Types.ObjectId): Promise<void> {
    await Invite.findByIdAndUpdate(inviteId, {
      $set: { status: 'pending' },
      $unset: { acceptedAt: 1 },
    });
  }

  async findAll(clientId?: Types.ObjectId): Promise<InviteDocument[]> {
    const filter = clientId ? { clientId } : {};
    return Invite.find(filter).sort({ createdAt: -1 });
  }

  async revokeById(id: string, clientId?: Types.ObjectId): Promise<InviteDocument | null> {
    if (!isValidObjectId(id)) {
      return null;
    }

    const filter: { _id: string; status: 'pending'; clientId?: Types.ObjectId } = {
      _id: id,
      status: 'pending',
      ...(clientId ? { clientId } : {}),
    };

    return Invite.findOneAndUpdate(filter, { $set: { status: 'revoked' } }, { new: true });
  }
}

export default InviteRepository;
