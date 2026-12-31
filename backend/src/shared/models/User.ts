import mongoose, {
  type HydratedDocument,
  type Model,
  type Types,
  type ValidatorProps,
} from 'mongoose';
import bcrypt from 'bcryptjs';
import SecurityUtils from '../utils/SecurityUtils.js';

export type UserRole = 'super_admin' | 'client_admin' | 'client_viewer';

export interface IUserPermissions {
  canCreateApiKeys: boolean;
  canManageUsers: boolean;
  canViewAnalytics: boolean;
  canExportData: boolean;
}

export interface IUser {
  username: string;
  email: string;
  password: string;
  role: UserRole;
  clientId?: Types.ObjectId;
  isActive: boolean;
  permissions: IUserPermissions;
  createdAt?: Date;
  updatedAt?: Date;
  tokenVersion: number;
}

export type UserDocument = HydratedDocument<IUser>;

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, IUserPermissions> = {
  super_admin: {
    canCreateApiKeys: true,
    canManageUsers: true,
    canViewAnalytics: true,
    canExportData: true,
  },
  client_admin: {
    canCreateApiKeys: true,
    canManageUsers: true,
    canViewAnalytics: true,
    canExportData: true,
  },
  client_viewer: {
    canCreateApiKeys: false,
    canManageUsers: false,
    canViewAnalytics: true,
    canExportData: false,
  },
};

export function getDefaultPermissionsForRole(role?: UserRole): IUserPermissions {
  const defaults =
    (role && DEFAULT_ROLE_PERMISSIONS[role]) || DEFAULT_ROLE_PERMISSIONS.client_viewer;
  return { ...defaults };
}

const BCRYPT_HASH_REGEX = /^\$2[abxy]\$\d{2}\$/;

const userSchema = new mongoose.Schema<IUser>(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 3,
      maxlength: 32,
      validate: {
        validator(username: string): boolean {
          return /^[a-zA-Z0-9_-]+$/.test(username);
        },
        message: 'Please enter a valid username',
      },
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator(email: string): boolean {
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        },
        message: 'Please enter a valid email',
      },
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
      select: false,
      validate: {
        validator(this: HydratedDocument<IUser>, password: string): boolean {
          if (!this.isModified('password') || !password) {
            return true;
          }
          if (BCRYPT_HASH_REGEX.test(password)) {
            return true;
          }
          const validation = SecurityUtils.validatePassword(password);
          return validation.success;
        },
        message(props: ValidatorProps): string {
          const val = props.value;
          if (typeof val !== 'string' || !val || BCRYPT_HASH_REGEX.test(val)) {
            return 'Password validation failed';
          }
          const validation = SecurityUtils.validatePassword(val);
          return validation.errors.join('. ');
        },
      },
    },
    role: {
      type: String,
      enum: ['super_admin', 'client_admin', 'client_viewer'],
      default: 'client_admin',
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required(this: HydratedDocument<IUser>): boolean {
        return this.role !== 'super_admin';
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    permissions: {
      canCreateApiKeys: {
        type: Boolean,
        default: false,
      },
      canManageUsers: {
        type: Boolean,
        default: false,
      },
      canViewAnalytics: {
        type: Boolean,
        default: true,
      },
      canExportData: {
        type: Boolean,
        default: false,
      },
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password') || BCRYPT_HASH_REGEX.test(this.password)) {
    return;
  }

  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.index({ clientId: 1, isActive: 1 });
userSchema.index({ role: 1 });

const User: Model<IUser> = mongoose.model<IUser>('User', userSchema);

export default User;
