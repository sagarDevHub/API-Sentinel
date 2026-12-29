export type PasswordStrength = 'weak' | 'medium' | 'strong';

export interface PasswordRequirement {
  minLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumbers: boolean;
  requireSymbols: boolean;
}

export interface PasswordValidationResult {
  success: boolean;
  errors: string[];
  strength: PasswordStrength;
}

const WEAK_PASSWORDS = new Set<string>([
  'password',
  '123456',
  'qwerty',
  'admin',
  'letmein',
  'password123',
  'admin123',
  '123456789',
  'welcome',
]);

const parseBoolEnv = (value: string | undefined, defaultValue: boolean): boolean => {
  if (value === undefined || value === '') return defaultValue;
  return ['true', '1', 'yes'].includes(value.trim().toLowerCase());
};

export class SecurityUtils {
  static readonly PASSWORD_REQUIREMENT: PasswordRequirement = {
    minLength: parseInt(process.env.PASSWORD_MIN_LENGTH || '8', 10),
    requireUppercase: parseBoolEnv(process.env.PASSWORD_REQUIRE_UPPERCASE, true),
    requireLowercase: parseBoolEnv(process.env.PASSWORD_REQUIRE_LOWERCASE, true),
    requireNumbers: parseBoolEnv(process.env.PASSWORD_REQUIRE_NUMBERS, true),
    requireSymbols: parseBoolEnv(process.env.PASSWORD_REQUIRE_SYMBOLS, true),
  };

  /**
   * @param {string} password
   * @returns {{ success: boolean, errors: string[], strength: string }}
   */
  static calculatePasswordStrength(password: string): PasswordStrength {
    if (WEAK_PASSWORDS.has(password.toLowerCase()) || password.length < 8) {
      return 'weak';
    }

    let score = 0;
    if (password.length >= 12) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/[a-z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;

    if (score >= 4) return 'strong';
    if (score >= 3) return 'medium';
    return 'weak';
  }

  static validatePassword(password: unknown): PasswordValidationResult {
    if (typeof password !== 'string' || password.length === 0) {
      return {
        success: false,
        errors: ['Password is required!'],
        strength: 'weak',
      };
    }

    const errors: string[] = [];
    const { minLength, requireUppercase, requireLowercase, requireNumbers, requireSymbols } =
      this.PASSWORD_REQUIREMENT;

    if (password.length < minLength) {
      errors.push(`Password must be at least ${minLength} chars long!`);
    }
    if (requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter!');
    }
    if (requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter!');
    }
    if (requireNumbers && !/[0-9]/.test(password)) {
      errors.push('Password must contain at least one number!');
    }
    if (requireSymbols && !/[^A-Za-z0-9]/.test(password)) {
      errors.push('Password must contain at least one special character!');
    }
    if (WEAK_PASSWORDS.has(password.toLowerCase())) {
      errors.push('Password is too common and easily guessable');
    }

    return {
      success: errors.length === 0,
      errors,
      strength: this.calculatePasswordStrength(password),
    };
  }
}

export default SecurityUtils;
