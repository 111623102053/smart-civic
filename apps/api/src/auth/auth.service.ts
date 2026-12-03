import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { ChangePasswordDto, LoginDto, RegisterDto, UpdateProfileDto } from './dto/auth.dto';
import { publicUserSelect } from '../common/utils';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
    private notifications: NotificationsService,
    private audit: AuditService,
  ) {}

  private tokenHash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async issueTokens(user: { id: string; email: string; role: Role }) {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, role: user.role },
      {
        secret: this.config.get('JWT_ACCESS_SECRET') || 'change-me-smart-civic-access-secret-min-32-chars',
        expiresIn: this.config.get('JWT_ACCESS_TTL') || '15m',
      },
    );
    const refreshToken = randomBytes(48).toString('hex');
    const days = Number(this.config.get('JWT_REFRESH_TTL_DAYS') || 7);
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.tokenHash(refreshToken),
        expiresAt,
      },
    });
    return { accessToken, refreshToken, expiresAt };
  }

  private async getFullUser(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: publicUserSelect(),
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async register(role: Role, dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('An account with this email already exists');

    if (role === Role.ADMIN && dto.inviteCode) {
      const expected = this.config.get('ADMIN_INVITE_CODE');
      if (!expected || dto.inviteCode !== expected) {
        throw new BadRequestException('The administrator invitation code is invalid');
      }
    }

    let departmentId: string | null = null;
    if (role === Role.OFFICER) {
      if (!dto.departmentId) throw new BadRequestException('Select the department you belong to');
      const dept = await this.prisma.department.findFirst({
        where: { id: dto.departmentId, active: true },
      });
      if (!dept) throw new BadRequestException('The selected department is not available');
      departmentId = dept.id;
    }

    const inviteValid =
      role === Role.ADMIN &&
      !!dto.inviteCode &&
      dto.inviteCode === this.config.get('ADMIN_INVITE_CODE');

    const status =
      role === Role.CITIZEN || inviteValid ? UserStatus.ACTIVE : UserStatus.PENDING;
    const passwordHash = await bcrypt.hash(dto.password, 12);

    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        phone: dto.phone,
        passwordHash,
        role,
        status,
        preferredLanguage: dto.preferredLanguage || 'en',
        departmentId,
        employeeId: role === Role.CITIZEN ? undefined : dto.employeeId || undefined,
        zone: dto.zone,
        skills: dto.skills || [],
        approvedAt: status === UserStatus.ACTIVE ? new Date() : null,
        profile:
          role === Role.CITIZEN
            ? {
                create: {
                  address: dto.address,
                  city: dto.city,
                },
              }
            : undefined,
      },
      select: publicUserSelect(),
    });

    await this.audit.log({
      actorId: user.id,
      action: 'REGISTER',
      entity: 'User',
      entityId: user.id,
      metadata: { role, status },
    });

    if (status === UserStatus.PENDING) {
      await this.notifications.notifyRole(Role.ADMIN, {
        title: 'New access request',
        body: `${dto.name} (${role.toLowerCase()}) has requested access to SMART CIVIC.`,
        type: 'APPROVAL',
        link: '/admin/users?status=PENDING',
      });
      await this.notifications.create(user.id, {
        title: 'Registration received',
        body:
          role === Role.ADMIN
            ? 'Your administrator request is awaiting super-administrator approval. You will be notified once reviewed.'
            : 'Your registration is awaiting administrator approval. You can sign in once your account is activated.',
        type: 'INFO',
      });
      return {
        requiresApproval: true,
        message:
          'Registration received. An administrator must approve your account before you can sign in.',
        user,
      };
    }

    const tokens = await this.issueTokens(user);
    if (role === Role.ADMIN && inviteValid) {
      await this.notifications.notifyRole(Role.ADMIN, {
        title: 'New administrator invited',
        body: `${user.name} joined using an invitation code.`,
        type: 'INFO',
        link: '/admin/users',
      });
    }
    return { requiresApproval: false, user, ...tokens };
  }

  async login(dto: LoginDto, ip?: string, userAgent?: string) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException('Invalid email or password');

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid email or password');

    if (user.role !== dto.role) {
      throw new ForbiddenException(
        `This account is registered as ${user.role.toLowerCase()}. Please use the correct sign-in page.`,
      );
    }
    if (user.status === UserStatus.PENDING) {
      throw new ForbiddenException(
        'Your account is pending approval. An administrator will review your request shortly.',
      );
    }
    if (user.status === UserStatus.REJECTED) {
      throw new ForbiddenException(
        `Your registration was not approved${user.rejectionReason ? `: ${user.rejectionReason}` : '.'}`,
      );
    }
    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException('Your account has been suspended. Please contact the administrator.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.audit.log({
      actorId: user.id,
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      ip,
      userAgent,
      metadata: { role: user.role },
    });

    const tokens = await this.issueTokens(user);
    return {
      user: await this.getFullUser(user.id),
      ...tokens,
    };
  }

  async refresh(rawToken: string) {
    const hash = this.tokenHash(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hash },
      include: { user: { select: { id: true, email: true, role: true, status: true } } },
    });
    if (!stored) throw new UnauthorizedException('Invalid refresh token');

    if (stored.revokedAt) {
      // Token reuse: revoke every session for this user.
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token has already been used. Please sign in again.');
    }
    if (stored.expiresAt < new Date()) throw new UnauthorizedException('Refresh token expired');
    if (stored.user.status !== UserStatus.ACTIVE) throw new UnauthorizedException('Account is not active');

    const days = Number(this.config.get('JWT_REFRESH_TTL_DAYS') || 7);
    const newRaw = randomBytes(48).toString('hex');
    const newStored = await this.prisma.refreshToken.create({
      data: {
        userId: stored.userId,
        tokenHash: this.tokenHash(newRaw),
        expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
      },
    });
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date(), replacedBy: newStored.id },
    });

    const accessToken = await this.jwt.signAsync(
      { sub: stored.user.id, email: stored.user.email, role: stored.user.role },
      {
        secret: this.config.get('JWT_ACCESS_SECRET') || 'change-me-smart-civic-access-secret-min-32-chars',
        expiresIn: this.config.get('JWT_ACCESS_TTL') || '15m',
      },
    );
    return {
      accessToken,
      refreshToken: newRaw,
      expiresAt: newStored.expiresAt,
      user: await this.getFullUser(stored.userId),
    };
  }

  async logout(rawToken: string) {
    if (!rawToken) return { success: true };
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.tokenHash(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  async me(userId: string) {
    return this.getFullUser(userId);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const { address, city, ward, bio, avatarUrl, ...userData } = dto;
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: userData,
      });
      if (address !== undefined || city !== undefined || ward !== undefined || bio !== undefined || avatarUrl !== undefined) {
        await tx.userProfile.upsert({
          where: { userId },
          update: { address, city, ward, bio, avatarUrl },
          create: { userId, address, city, ward, bio, avatarUrl },
        });
      }
    });
    await this.audit.log({
      actorId: userId,
      action: 'UPDATE_PROFILE',
      entity: 'User',
      entityId: userId,
    });
    return this.getFullUser(userId);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) throw new BadRequestException('Current password is incorrect');
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, 12) },
    });
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: true, message: 'Password updated. Please sign in again on other devices.' };
  }
}
