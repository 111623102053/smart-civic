import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { UpdateLocationDto } from './dto/worker.dto';

@Injectable()
export class WorkerService {
  constructor(private prisma: PrismaService) {}

  async updateLocation(actor: AuthUser, dto: UpdateLocationDto) {
    if (actor.role !== Role.WORKER) throw new ForbiddenException('Only field workers share field location');
    const location = await this.prisma.workerLocation.create({
      data: {
        workerId: actor.id,
        latitude: dto.latitude,
        longitude: dto.longitude,
        accuracy: dto.accuracy,
      },
    });
    return { success: true, location };
  }

  async myLocations(actor: AuthUser) {
    return this.prisma.workerLocation.findMany({
      where: { workerId: actor.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async workerLocations(actor: AuthUser, workerId: string) {
    if (!([Role.ADMIN, Role.OFFICER] as Role[]).includes(actor.role as Role)) {
      throw new ForbiddenException('Not allowed');
    }
    const worker = await this.prisma.user.findUnique({
      where: { id: workerId },
      select: { id: true, name: true, departmentId: true, role: true },
    });
    if (!worker || worker.role !== Role.WORKER) throw new ForbiddenException('Worker not found');
    if (actor.role === Role.OFFICER && worker.departmentId !== actor.departmentId) {
      throw new ForbiddenException('This worker belongs to another department');
    }
    const locations = await this.prisma.workerLocation.findMany({
      where: { workerId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { worker, locations };
  }
}
