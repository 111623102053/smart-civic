import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { WorkerService } from './worker.service';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { UpdateLocationDto } from './dto/worker.dto';

@ApiTags('worker')
@ApiBearerAuth()
@Controller('worker')
export class WorkerController {
  constructor(private worker: WorkerService) {}

  @Roles(Role.WORKER)
  @Post('location')
  updateLocation(@CurrentUser() user: AuthUser, @Body() dto: UpdateLocationDto) {
    return this.worker.updateLocation(user, dto);
  }

  @Roles(Role.WORKER)
  @Get('location/me')
  myLocations(@CurrentUser() user: AuthUser) {
    return this.worker.myLocations(user);
  }

  @Roles(Role.ADMIN, Role.OFFICER)
  @Get('location/:workerId')
  workerLocations(@CurrentUser() user: AuthUser, @Param('workerId') workerId: string) {
    return this.worker.workerLocations(user, workerId);
  }
}
