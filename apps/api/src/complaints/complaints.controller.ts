import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ComplaintsService } from './complaints.service';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import {
  AssignDepartmentDto,
  AssignWorkerDto,
  CompleteWorkDto,
  CreateComplaintDto,
  DuplicateReviewDto,
  EscalateComplaintDto,
  FeedbackDto,
  GenericStatusDto,
  HoldComplaintDto,
  ListComplaintsQuery,
  ProgressDto,
  ReopenComplaintDto,
  RejectComplaintDto,
  ReviewCompletionDto,
} from './dto/complaints.dto';

@ApiTags('complaints')
@Controller('complaints')
export class ComplaintsController {
  constructor(private complaints: ComplaintsService) {}

  @ApiBearerAuth()
  @Roles(Role.CITIZEN)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateComplaintDto) {
    return this.complaints.create(user, dto);
  }

  @ApiBearerAuth()
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListComplaintsQuery) {
    return this.complaints.list(user, query);
  }

  @Public()
  @Get('track/:trackingId')
  track(@Param('trackingId') trackingId: string) {
    return this.complaints.track(trackingId);
  }

  @Public()
  @Get('nearby')
  nearby(
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Query('radius') radius?: string,
    @Query('limit') limit?: string,
  ) {
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new BadRequestException('Valid lat and lng query parameters are required');
    }
    return this.complaints.nearby(
      latitude,
      longitude,
      Math.min(50, Math.max(0.2, Number(radius) || 5)),
      Math.min(300, Number(limit) || 120),
    );
  }

  @ApiBearerAuth()
  @Get(':id')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.complaints.findOne(user, id);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch(':id/verify')
  verify(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body('note') note?: string) {
    return this.complaints.verify(user, id, note);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch(':id/reject')
  reject(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: RejectComplaintDto) {
    return this.complaints.reject(user, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch(':id/assign-department')
  assignDepartment(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: AssignDepartmentDto) {
    return this.complaints.assignDepartment(user, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.OFFICER)
  @Patch(':id/assign-worker')
  assignWorker(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: AssignWorkerDto) {
    return this.complaints.assignWorker(user, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.WORKER)
  @Patch(':id/accept')
  accept(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.complaints.accept(user, id);
  }

  @ApiBearerAuth()
  @Roles(Role.WORKER)
  @Patch(':id/start')
  start(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.complaints.start(user, id);
  }

  @ApiBearerAuth()
  @Roles(Role.WORKER)
  @Post(':id/progress')
  progress(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ProgressDto) {
    return this.complaints.addProgress(user, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.WORKER)
  @Post(':id/complete')
  complete(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CompleteWorkDto) {
    return this.complaints.complete(user, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.OFFICER)
  @Patch(':id/review')
  review(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ReviewCompletionDto) {
    return this.complaints.reviewCompletion(user, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.CITIZEN)
  @Patch(':id/reopen')
  reopen(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ReopenComplaintDto) {
    return this.complaints.reopen(user, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.OFFICER)
  @Patch(':id/escalate')
  escalate(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: EscalateComplaintDto) {
    return this.complaints.escalate(user, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.OFFICER)
  @Patch(':id/hold')
  hold(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: HoldComplaintDto) {
    return this.complaints.hold(user, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.CITIZEN)
  @Post(':id/feedback')
  feedback(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: FeedbackDto) {
    return this.complaints.feedback(user, id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch(':id/duplicates/:duplicateId/review')
  reviewDuplicate(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('duplicateId') duplicateId: string,
    @Body() dto: DuplicateReviewDto,
  ) {
    return this.complaints.reviewDuplicate(user, id, duplicateId, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch(':id/status')
  advanceStatus(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: GenericStatusDto) {
    return this.complaints.advanceStatus(user, id, dto);
  }
}
