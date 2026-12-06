// ==============================================================================
// Appointly Server — Authentication Service Layer
// ==============================================================================
// Reference: System-Level SDS Section 6 & 7 & Sprint 1 Contracts (F-001)
// Handles authentication, password verification, token issuance, and session revocation.
// ==============================================================================

import { prisma } from '../../shared/database';
import { AppError } from '../../shared/middleware/errorHandler';
import {
  verifyPassword,
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  verifyRefreshToken,
} from '../../shared/utils/security';
import { type LoginInput, type RegisterInput, type ChangePasswordInput } from './validation';
import { AccountStatus, Prisma } from '@prisma/client';
import { hashPassword } from '../../shared/utils/security';

/**
 * A real Argon2id hash nobody knows the password of. Verifying against it when the e-mail is
 * unknown makes that path take as long as a wrong password, so response time does not reveal
 * which accounts exist (AC-F001-02).
 */
let decoyHash: Promise<string> | undefined;
const getDecoyHash = (): Promise<string> => (decoyHash ??= hashPassword(`decoy-${Math.random()}-${Date.now()}`));

export class AuthService {
  /**
   * FR-001: patient self-registration. The role is always PATIENT and the account ACTIVE; the client cannot choose.
   * A duplicate e-mail is a 409 (the e-mail is not secret at registration time, unlike at login).
   */
  async register(input: RegisterInput) {
    const passwordHash = await hashPassword(input.password);
    try {
      return await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: { email: input.email, passwordHash, role: 'PATIENT', accountStatus: AccountStatus.ACTIVE },
        });
        const patient = await tx.patient.create({
          data: { userId: created.userId, fullName: input.fullName, phoneNumber: input.phoneNumber, dateOfBirth: input.dateOfBirth ?? null },
        });
        return { userId: created.userId, patientId: patient.patientId, email: created.email, role: created.role };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw AppError.conflict('An account with this email already exists.', 'EMAIL_ALREADY_EXISTS');
      }
      throw error;
    }
  }

  /**
   * FR-005: change own password. Requires the current password, and revokes the refresh token so other
   * sessions must sign in again with the new password.
   */
  async changePassword(userId: string, input: ChangePasswordInput) {
    const user = await prisma.user.findUnique({ where: { userId } });
    if (!user) throw AppError.unauthorized('Authentication token is required.', 'UNAUTHORIZED');
    if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
      throw AppError.unprocessable('The current password is incorrect.', 'INVALID_CURRENT_PASSWORD');
    }
    if (input.currentPassword === input.newPassword) {
      throw AppError.unprocessable('The new password must differ from the current password.', 'PASSWORD_UNCHANGED');
    }
    await prisma.user.update({
      where: { userId },
      data: { passwordHash: await hashPassword(input.newPassword), refreshTokenHash: null },
    });
  }

  /**
   * Authenticates user credentials, enforces ACTIVE account status,
   * stores hashed refresh token, and issues Access and Refresh tokens.
   */
  async login(input: LoginInput) {
    const normalizedEmail = input.email.toLowerCase().trim();

    // 1. Case-insensitive user lookup
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // 2. Generic invalid credentials check (anti-enumeration)
    if (!user) {
      await verifyPassword(await getDecoyHash(), input.password);
      throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const isMatch = await verifyPassword(user.passwordHash, input.password);
    if (!isMatch) {
      throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    // 3. Account status gate
    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new AppError(
        403,
        'ACCOUNT_INACTIVE',
        'Account is inactive. Please contact your clinic administrator.'
      );
    }

    // 4. Token generation & session persistence
    const userPayload = {
      userId: user.userId,
      email: user.email,
      role: user.role,
    };

    const accessToken = generateAccessToken(userPayload);
    const refreshToken = generateRefreshToken(userPayload);
    const refreshTokenHash = hashRefreshToken(refreshToken);

    await prisma.user.update({
      where: { userId: user.userId },
      data: { refreshTokenHash },
    });

    return {
      user: userPayload,
      accessToken,
      refreshToken,
    };
  }

  /**
   * Validates refresh token against User.refresh_token_hash and rotates tokens.
   */
  async rotateRefreshToken(refreshToken: string) {
    if (!refreshToken) {
      throw AppError.unauthorized('Refresh token is required.', 'REFRESH_TOKEN_REQUIRED');
    }

    // 1. Verify token signature & expiry
    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw AppError.unauthorized('Invalid or expired refresh token.', 'INVALID_REFRESH_TOKEN');
    }

    // 2. Retrieve user and verify DB session hash
    const user = await prisma.user.findUnique({
      where: { userId: payload.userId },
    });

    if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
      throw AppError.unauthorized('User account not found or inactive.', 'INVALID_REFRESH_TOKEN');
    }

    const incomingHash = hashRefreshToken(refreshToken);
    if (!user.refreshTokenHash || user.refreshTokenHash !== incomingHash) {
      // Possible token reuse or revoked session: revoke active token
      await prisma.user.update({
        where: { userId: user.userId },
        data: { refreshTokenHash: null },
      });
      throw AppError.unauthorized('Refresh token has been revoked or expired.', 'INVALID_REFRESH_TOKEN');
    }

    // 3. Issue rotated tokens
    const userPayload = {
      userId: user.userId,
      email: user.email,
      role: user.role,
    };

    const newAccessToken = generateAccessToken(userPayload);
    const newRefreshToken = generateRefreshToken(userPayload);
    const newRefreshTokenHash = hashRefreshToken(newRefreshToken);

    await prisma.user.update({
      where: { userId: user.userId },
      data: { refreshTokenHash: newRefreshTokenHash },
    });

    return {
      user: userPayload,
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  /**
   * Clears refresh token in DB to revoke active session.
   */
  async logout(userId?: string, refreshToken?: string) {
    if (userId) {
      await prisma.user.update({
        where: { userId },
        data: { refreshTokenHash: null },
      });
      return;
    }

    if (refreshToken) {
      try {
        const payload = verifyRefreshToken(refreshToken);
        await prisma.user.update({
          where: { userId: payload.userId },
          data: { refreshTokenHash: null },
        });
      } catch {
        // Token was already expired or malformed; cookies will still be cleared
      }
    }
  }

  /**
   * Retrieves authenticated user identity, role, and profile details from database.
   */
  async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { userId },
      include: {
        patient: true,
        doctor: true,
      },
    });

    if (!user || user.accountStatus !== AccountStatus.ACTIVE || !user.refreshTokenHash) {
      throw AppError.unauthorized('User account not found, inactive, or session revoked.', 'UNAUTHORIZED');
    }

    let fullName: string | undefined = undefined;
    let profileId: string | undefined = undefined;

    if (user.role === 'PATIENT' && user.patient) {
      fullName = user.patient.fullName;
      profileId = user.patient.patientId;
    } else if (user.role === 'DOCTOR' && user.doctor) {
      fullName = user.doctor.fullName;
      profileId = user.doctor.doctorId;
    } else if (user.role === 'ADMIN') {
      fullName = 'Clinic Administrator';
      profileId = user.userId;
    }

    return {
      userId: user.userId,
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus,
      profileId,
      fullName,
    };
  }
}

export const authService = new AuthService();

