import crypto from 'node:crypto';
import PasswordResetTokenModel, {
  IPasswordResetToken,
} from '../../../shared/models/PasswordResetToken.js';
import { Types, type Model } from 'mongoose';
import User, { IUser } from '../../../shared/models/User.js';
import redis from '../../../shared/config/redis.js';
import AppError from '../../../shared/utils/AppError.js';
import bcrypt from 'bcryptjs';
import logger from '../../../shared/config/logger.js';
import { AuthenticatedUser } from '../../../types/express.js';
import { APPLICATION_ROLES } from '../../../shared/constants/roles.js';

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const BCRYPT_SALT_ROUNDS = 10;

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function buildResetUrl(rawToken: string): string | null {
  const origin = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '');
  if (!origin) return null;
  if (!origin.startsWith('http://') && !origin.startsWith('https://')) return null;
  // Fragment keeps the raw token out of server/proxy access logs and Referer headers
  return `${origin}/reset-password#token=${encodeURIComponent(rawToken)}`;
}

function deriveResetStatus(doc: IPasswordResetToken): 'pending' | 'used' | 'revoked' | 'expired' {
  if (doc.usedAt) return 'used';
  if (doc.revokedAt) return 'revoked';
  if (doc.expiresAt.getTime() <= Date.now()) return 'expired';
  return 'pending';
}

export class PasswordService {
  private readonly userModel: Model<IUser>;

  constructor(userModel: Model<IUser> = User) {
    this.userModel = userModel;
  }

  private async clearAuthStateCache(userId: string): Promise<void> {
    try {
      await redis.del(`auth:state:${userId}`);
    } catch (redisError) {
      logger.warn('Failed to clear auth state cache in Redis:', redisError);
    }
  }

  public async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const user = await this.userModel.findById(userId).select('+password');
    if (!user || !user.password) {
      throw new AppError('User not found', 404);
    }
    if (!user.isActive) {
      throw new AppError('Account is deactivated', 403);
    }

    const matches = await bcrypt.compare(currentPassword, user.password);
    if (!matches) {
      throw new AppError('Current password is incorrect', 400);
    }

    const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
    await this.userModel.updateOne(
      {
        _id: user._id,
      },
      {
        $set: { password: hashedPassword },
        $inc: { tokenVersion: 1 },
      }
    );

    await this.clearAuthStateCache(user._id.toString());

    await PasswordResetTokenModel.updateMany(
      { userId: user._id, usedAt: null, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    logger.info('[PasswordService] Password changed', { userId: user._id.toString() });
  }

  public async listManagedUsers(actor: AuthenticatedUser) {
    const filter: Record<string, unknown> = {};

    if (actor.role !== APPLICATION_ROLES.SUPER_ADMIN) {
      if (!actor.clientId || !Types.ObjectId.isValid(actor.clientId)) {
        throw new AppError('Access denied — no valid client association', 403);
      }
      filter.clientId = new Types.ObjectId(actor.clientId);
      filter.role = { $ne: APPLICATION_ROLES.SUPER_ADMIN };
    }

    const users = await this.userModel
      .find(filter)
      .select('username email role clientId isActive createdAt')
      .sort({ createdAt: -1 })
      .lean();

    return users.map(u => ({
      id: String(u._id),
      username: u.username,
      email: u.email,
      role: u.role,
      clientId: u.clientId ? String(u.clientId) : null,
      isActive: u.isActive !== false,
      createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : undefined,
    }));
  }

  public async createResetLink(actor: AuthenticatedUser, targetUserId: string) {
    const targetUser = await this.userModel
      .findById(targetUserId)
      .select('username email role clientId isActive');

    if (!targetUser) {
      throw new AppError('User not found', 404);
    }

    if (actor.role !== APPLICATION_ROLES.SUPER_ADMIN) {
      if (!actor.clientId || !Types.ObjectId.isValid(actor.clientId)) {
        throw new AppError('Access denied — no valid client association', 403);
      }
      if (targetUser.role === APPLICATION_ROLES.SUPER_ADMIN) {
        throw new AppError('Insufficient permissions to reset a super admin password', 403);
      }
      if (!targetUser.clientId || String(targetUser.clientId) !== String(actor.clientId)) {
        throw new AppError('You can only reset passwords for users in your own client', 403);
      }
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS);

    await PasswordResetTokenModel.updateMany(
      { userId: targetUser._id, usedAt: null, revokedAt: null },
      { $set: { revokedAt: now } }
    );

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);

    const created = await PasswordResetTokenModel.create({
      userId: targetUser._id,
      clientId: targetUser.clientId ?? null,
      tokenHash,
      createdBy: new Types.ObjectId(actor.userId),
      expiresAt,
    });

    logger.info('[PasswordService] Admin reset link issued', {
      actorId: actor.userId,
      targetUserId: targetUser._id.toString(),
      resetId: String(created._id),
    });

    return {
      id: String(created._id),
      userId: targetUser._id.toString(),
      username: targetUser.username,
      email: targetUser.email,
      token: rawToken,
      resetUrl: buildResetUrl(rawToken),
      expiresAt: expiresAt.toISOString(),
    };
  }

  public async listResetLinks(actor: AuthenticatedUser) {
    const filter: Record<string, unknown> = {};
    if (actor.role !== APPLICATION_ROLES.SUPER_ADMIN) {
      if (!actor.clientId || !Types.ObjectId.isValid(actor.clientId)) {
        throw new AppError('Access denied — no valid client association', 403);
      }
      filter.clientId = new Types.ObjectId(actor.clientId);
    }

    const tokens = await PasswordResetTokenModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('userId', 'username email role')
      .exec();

    return tokens.map(doc => {
      const populatedUser = doc.userId as unknown as {
        _id?: Types.ObjectId;
        username?: string;
        email?: string;
        role?: string;
      } | null;

      return {
        id: String(doc._id),
        userId: populatedUser?._id ? String(populatedUser._id) : String(doc.userId),
        username: populatedUser?.username ?? 'Unknown user',
        email: populatedUser?.email ?? '',
        clientId: doc.clientId ? String(doc.clientId) : null,
        status: deriveResetStatus(doc),
        expiresAt: doc.expiresAt.toISOString(),
        usedAt: doc.usedAt ? doc.usedAt.toISOString() : null,
        revokedAt: doc.revokedAt ? doc.revokedAt.toISOString() : null,
        createdAt: doc.createdAt.toISOString(),
      };
    });
  }

  public async revokeResetLink(actor: AuthenticatedUser, resetId: string) {
    const doc = await PasswordResetTokenModel.findById(resetId);
    if (!doc) {
      throw new AppError('Reset link not found', 404);
    }

    if (actor.role !== APPLICATION_ROLES.SUPER_ADMIN) {
      if (!actor.clientId || !doc.clientId || String(doc.clientId) !== String(actor.clientId)) {
        throw new AppError('Insufficient permissions to revoke this reset link', 403);
      }
    }

    if (doc.usedAt) {
      throw new AppError('Reset link has already been used', 409);
    }
    if (!doc.revokedAt) {
      doc.revokedAt = new Date();
      await doc.save();
    }

    return {
      id: String(doc._id),
      status: deriveResetStatus(doc),
      revokedAt: doc.revokedAt.toISOString(),
    };
  }

  public async resetPasswordWithToken(rawToken: string, newPassword: string): Promise<void> {
    const tokenHash = hashToken(rawToken);
    const now = new Date();

    // Atomic single-use claim prevents concurrent requests from consuming the same link
    const claimed = await PasswordResetTokenModel.findOneAndUpdate(
      {
        tokenHash,
        usedAt: null,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { usedAt: now } },
      { new: true }
    );

    if (!claimed) {
      throw new AppError('Invalid, expired, or already used reset token', 400);
    }

    const user = await this.userModel.findById(claimed.userId).select('isActive');
    if (!user || !user.isActive) {
      throw new AppError('Account is unavailable for password reset', 403);
    }

    try {
      const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
      await this.userModel.updateOne(
        { _id: claimed.userId },
        {
          $set: { password: hashedPassword },
          $inc: { tokenVersion: 1 },
        }
      );
    } catch (error) {
      // Revert claim on transient DB failure so the link isn't burned (mirrors acceptInvite)
      await PasswordResetTokenModel.findByIdAndUpdate(claimed._id, {
        $set: { usedAt: null },
      });
      throw error;
    }

    await this.clearAuthStateCache(String(claimed.userId));

    await PasswordResetTokenModel.updateMany(
      {
        userId: claimed.userId,
        _id: { $ne: claimed._id },
        usedAt: null,
        revokedAt: null,
      },
      { $set: { revokedAt: now } }
    );

    logger.info('[PasswordService] Password reset completed via token', {
      userId: String(claimed.userId),
      resetId: String(claimed._id),
    });
  }
}
