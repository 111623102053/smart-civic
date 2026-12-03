import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CatalogService } from './catalog.service';
import {
  CreateCategoryDto,
  CreateDepartmentDto,
  UpdateCategoryDto,
  UpdateDepartmentDto,
} from './dto/catalog.dto';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';

@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(private catalog: CatalogService) {}

  @Public()
  @Get('departments')
  departments(@Query('includeInactive') includeInactive?: string) {
    return this.catalog.listDepartments(includeInactive === 'true');
  }

  @Public()
  @Get('departments/:id')
  department(@Param('id') id: string) {
    return this.catalog.getDepartment(id);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Post('departments')
  createDepartment(@CurrentUser() user: AuthUser, @Body() dto: CreateDepartmentDto) {
    return this.catalog.createDepartment(user.id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch('departments/:id')
  updateDepartment(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateDepartmentDto) {
    return this.catalog.updateDepartment(user.id, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Delete('departments/:id')
  removeDepartment(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.catalog.removeDepartment(user.id, id);
  }

  @Public()
  @Get('categories')
  categories(@Query('includeInactive') includeInactive?: string) {
    return this.catalog.listCategories(includeInactive === 'true');
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Post('categories')
  createCategory(@CurrentUser() user: AuthUser, @Body() dto: CreateCategoryDto) {
    return this.catalog.createCategory(user.id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch('categories/:id')
  updateCategory(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.catalog.updateCategory(user.id, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Delete('categories/:id')
  removeCategory(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.catalog.removeCategory(user.id, id);
  }
}
