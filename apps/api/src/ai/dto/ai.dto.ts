import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class AnalyzeDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title: string;

  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  description: string;

  @IsOptional()
  @IsIn(['en', 'ta'])
  language?: string;
}

export class ChatDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  message: string;

  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsIn(['en', 'ta'])
  language?: string;
}
