import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CreateCategoryDto,
  CreateDepartmentDto,
  UpdateCategoryDto,
  UpdateDepartmentDto,
} from './dto/catalog.dto';

@Injectable()
export class CatalogService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async listDepartments(includeInactive = false) {
    return this.prisma.department.findMany({
      where: includeInactive ? {} : { active: true },
      include: {
        categories: {
          where: includeInactive ? {} : { active: true },
          orderBy: { name: 'asc' },
        },
        _count: { select: { users: true, complaints: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async getDepartment(id: string) {
    const department = await this.prisma.department.findUnique({
      where: { id },
      include: { categories: true, _count: { select: { users: true, complaints: true } } },
    });
    if (!department) throw new NotFoundException('Department not found');
    return department;
  }

  async createDepartment(actorId: string, dto: CreateDepartmentDto) {
    const department = await this.prisma.department.create({
      data: { ...dto, code: dto.code.toUpperCase() },
    });
    await this.audit.log({
      actorId,
      action: 'CREATE_DEPARTMENT',
      entity: 'Department',
      entityId: department.id,
      metadata: { name: department.name },
    });
    return department;
  }

  async updateDepartment(actorId: string, id: string, dto: UpdateDepartmentDto) {
    await this.getDepartment(id);
    const department = await this.prisma.department.update({
      where: { id },
      data: { ...dto, ...(dto.code ? { code: dto.code.toUpperCase() } : {}) },
    });
    await this.audit.log({
      actorId,
      action: 'UPDATE_DEPARTMENT',
      entity: 'Department',
      entityId: id,
      metadata: dto as Prisma.InputJsonValue,
    });
    return department;
  }

  async removeDepartment(actorId: string, id: string) {
    const dept = await this.getDepartment(id);
    if (dept._count.complaints > 0) {
      throw new BadRequestException('This department has complaints and cannot be deleted. Deactivate it instead.');
    }
    if (dept._count.users > 0) {
      throw new BadRequestException('This department has assigned staff. Reassign them before deletion.');
    }
    await this.prisma.complaintCategory.deleteMany({ where: { departmentId: id } });
    await this.prisma.department.delete({ where: { id } });
    await this.audit.log({
      actorId,
      action: 'DELETE_DEPARTMENT',
      entity: 'Department',
      entityId: id,
    });
    return { success: true };
  }

  async listCategories(includeInactive = false) {
    return this.prisma.complaintCategory.findMany({
      where: includeInactive ? {} : { active: true },
      include: { department: { select: { id: true, name: true, nameTa: true, code: true } } },
      orderBy: [{ department: { name: 'asc' } }, { name: 'asc' }],
    });
  }

  async createCategory(actorId: string, dto: CreateCategoryDto) {
    const department = await this.prisma.department.findUnique({ where: { id: dto.departmentId } });
    if (!department) throw new BadRequestException('Department not found');
    const category = await this.prisma.complaintCategory.create({
      data: { ...dto, code: dto.code.toLowerCase() },
    });
    await this.audit.log({
      actorId,
      action: 'CREATE_CATEGORY',
      entity: 'ComplaintCategory',
      entityId: category.id,
      metadata: { name: category.name },
    });
    return category;
  }

  async updateCategory(actorId: string, id: string, dto: UpdateCategoryDto) {
    const exists = await this.prisma.complaintCategory.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('Category not found');
    const category = await this.prisma.complaintCategory.update({
      where: { id },
      data: { ...dto, ...(dto.code ? { code: dto.code.toLowerCase() } : {}) },
    });
    await this.audit.log({
      actorId,
      action: 'UPDATE_CATEGORY',
      entity: 'ComplaintCategory',
      entityId: id,
      metadata: dto as Prisma.InputJsonValue,
    });
    return category;
  }

  async removeCategory(actorId: string, id: string) {
    const category = await this.prisma.complaintCategory.findUnique({
      where: { id },
      include: { _count: { select: { complaints: true } } },
    });
    if (!category) throw new NotFoundException('Category not found');
    if (category._count.complaints > 0) {
      throw new BadRequestException('This category is in use. Deactivate it instead of deleting it.');
    }
    await this.prisma.complaintCategory.delete({ where: { id } });
    await this.audit.log({ actorId, action: 'DELETE_CATEGORY', entity: 'ComplaintCategory', entityId: id });
    return { success: true };
  }
}
