import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@WebSocketGateway({
  namespace: '/ws',
  cors: {
    origin: '*',
    credentials: true,
  },
})
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private logger = new Logger(NotificationsGateway.name);

  constructor(
    private jwt: JwtService,
    private config: ConfigService,
    private prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string) ||
        (client.handshake.headers.authorization as string)?.replace('Bearer ', '');
      if (!token) throw new Error('Missing token');
      const payload = await this.jwt.verifyAsync(token, {
        secret:
          this.config.get('JWT_ACCESS_SECRET') ||
          'change-me-smart-civic-access-secret-min-32-chars',
      });
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, role: true, departmentId: true, status: true },
      });
      if (!user || user.status !== 'ACTIVE') throw new Error('Inactive account');

      client.data.userId = user.id;
      client.data.role = user.role;
      client.join(`user:${user.id}`);
      client.join(`role:${user.role}`);
      if (user.departmentId) client.join(`department:${user.departmentId}`);
      this.logger.debug(`Socket connected: ${user.id} (${user.role})`);
    } catch (err) {
      this.logger.warn(`Socket rejected: ${(err as Error).message}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Socket disconnected: ${client.id}`);
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  emitToRole(role: Role, event: string, payload: unknown) {
    this.server?.to(`role:${role}`).emit(event, payload);
  }

  emitToDepartment(departmentId: string, event: string, payload: unknown) {
    this.server?.to(`department:${departmentId}`).emit(event, payload);
  }

  emitGlobal(event: string, payload: unknown) {
    this.server?.emit(event, payload);
  }
}
