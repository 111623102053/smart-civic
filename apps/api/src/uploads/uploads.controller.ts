import {
  BadRequestException,
  Controller,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { extname, join } from 'path';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';

const imageMimes = ['image/jpeg', 'image/png', 'image/webp'];

function uploadDestination(req: unknown, file: Express.Multer.File, cb: (err: Error | null, dest: string) => void) {
  const dir = join(process.cwd(), process.env.UPLOAD_DIR || 'uploads', 'complaints');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  cb(null, dir);
}

@ApiTags('uploads')
@ApiBearerAuth()
@Controller('uploads')
export class UploadsController {
  constructor(private config: ConfigService) {}

  @Post('images')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FilesInterceptor('files', 6, {
      storage: diskStorage({
        destination: uploadDestination,
        filename: (_req, file, cb) => {
          const ext = extname(file.originalname).toLowerCase() || '.jpg';
          cb(null, `${randomUUID()}${ext}`);
        },
      }),
      limits: { fileSize: Number(process.env.MAX_UPLOAD_MB || 8) * 1024 * 1024, files: 6 },
      fileFilter: (_req, file, cb) => {
        if (!imageMimes.includes(file.mimetype)) {
          return cb(new BadRequestException('Only JPG, PNG and WebP images are allowed'), false);
        }
        cb(null, true);
      },
    }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    if (!files?.length) throw new BadRequestException('Select at least one image');
    const base = (this.config.get('PUBLIC_API_URL') || 'http://localhost:4000').replace(/\/$/, '');
    return {
      files: files.map((file) => ({
        filename: file.filename,
        size: file.size,
        mimetype: file.mimetype,
        path: `/uploads/complaints/${file.filename}`,
        url: `${base}/uploads/complaints/${file.filename}`,
      })),
    };
  }
}
