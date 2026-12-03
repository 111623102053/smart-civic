import { Controller, Get, Header, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Role } from '@prisma/client';
import { AnalyticsService } from './analytics.service';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';

@ApiTags('analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private analytics: AnalyticsService) {}

  @Public()
  @Get('public')
  publicDashboard() {
    return this.analytics.publicDashboard();
  }

  @ApiBearerAuth()
  @Get('overview')
  overview(@CurrentUser() user: AuthUser) {
    return this.analytics.overview(user);
  }

  @Public()
  @Get('hotspots')
  hotspots() {
    return this.analytics.hotspots();
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.OFFICER)
  @Get('departments')
  departments(@CurrentUser() user: AuthUser) {
    return this.analytics.departments(user);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.OFFICER)
  @Get('insights')
  insights(@CurrentUser() user: AuthUser, @Query('language') language?: string) {
    return this.analytics.insights(user, language || user.preferredLanguage || 'en');
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.OFFICER)
  @Get('export/complaints')
  async export(@CurrentUser() user: AuthUser, @Res() res: Response) {
    const { filename, csv } = await this.analytics.exportCsv(user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(`\uFEFF${csv}`);
  }
}
