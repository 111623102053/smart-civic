import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ComplaintStatus, Priority } from '@prisma/client';

export class CreateComplaintDto {
  @IsString()
  @MinLength(5)
  @MaxLength(160)
  title: string;

  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  description: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  longitude?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  ward?: string;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  imageUrls?: string[];

  @IsOptional()
  @IsIn(['en', 'ta'])
  language?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  voiceTranscript?: string;

  @IsOptional()
  @IsIn(['en', 'ta'])
  voiceLanguage?: string;
}

export class ListComplaintsQuery {
  @IsOptional() @IsEnum(ComplaintStatus) status?: ComplaintStatus;
  @IsOptional() @IsEnum(Priority) priority?: Priority;
  @IsOptional() @IsString() categoryId?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
  @IsOptional() @IsIn(['true', 'false']) overdue?: string;
  @IsOptional() @IsIn(['true', 'false']) unassigned?: string;
  @IsOptional() page?: number;
  @IsOptional() limit?: number;
  @IsOptional() @IsIn(['createdAt', 'priority', 'status', 'dueAt']) sort?: string;
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
}

export class AssignDepartmentDto {
  @IsString()
  departmentId: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @IsOptional()
  @IsISO8601()
  dueAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class AssignWorkerDto {
  @IsString()
  workerId: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class RejectComplaintDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason: string;
}

export class ReviewCompletionDto {
  @IsBoolean()
  approve: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  resolutionNote?: string;
}

export class ProgressDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  note: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  percent: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  imageUrls?: string[];
}

export class CompleteWorkDto {
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  remarks: string;

  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  imageUrls: string[];
}

export class ReopenComplaintDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason: string;
}

export class EscalateComplaintDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason: string;
}

export class HoldComplaintDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class FeedbackDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

export class DuplicateReviewDto {
  @IsIn(['CONFIRM', 'DISMISS'])
  decision: 'CONFIRM' | 'DISMISS';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class GenericStatusDto {
  @IsEnum(ComplaintStatus)
  status: ComplaintStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
