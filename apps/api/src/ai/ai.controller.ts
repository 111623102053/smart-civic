import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { AiService } from './ai.service';
import { AnalyzeDto, ChatDto } from './dto/ai.dto';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

const imageFilter = (_req: unknown, file: Express.Multer.File, cb: (err: Error | null, ok: boolean) => void) => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.mimetype)) return cb(new BadRequestException('Only JPG, PNG or WebP images are allowed'), false);
  cb(null, true);
};

@ApiTags('ai')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(
    private ai: AiService,
    private prisma: PrismaService,
  ) {}

  @Post('analyze')
  analyze(@Body() dto: AnalyzeDto) {
    return this.ai.analyzeText(dto);
  }

  @Post('classify-image')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: imageFilter,
    }),
  )
  async classifyImage(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('language') language?: string,
    @Body('complaintId') complaintId?: string,
  ) {
    if (!file) throw new BadRequestException('Upload an image to classify');
    const result = await this.ai.classifyImage(file.buffer, file.mimetype, file.originalname, language || 'en');
    await this.prisma.aiPrediction.create({
      data: {
        complaintId: complaintId || null,
        type: 'IMAGE_CLASSIFICATION',
        label: result.label || result.category,
        confidence: result.confidence,
        metadata: { filename: file.originalname, labels: result.labels },
        model: result.model,
      },
    });
    return result;
  }

  @Post('chat')
  async chat(@CurrentUser() user: AuthUser, @Body() dto: ChatDto) {
    const language = dto.language || user.preferredLanguage || 'en';
    let session = dto.sessionId
      ? await this.prisma.aiChatSession.findFirst({
          where: { id: dto.sessionId, userId: user.id },
          include: { messages: { orderBy: { createdAt: 'asc' }, take: 12 } },
        })
      : null;

    const history = session?.messages.map((m) => ({ role: m.role, content: m.content })) || [];
    const result = await this.ai.chat(dto.message, language, history);

    if (!session) {
      session = await this.prisma.aiChatSession.create({
        data: {
          userId: user.id,
          language,
          title: dto.message.slice(0, 60),
        },
        include: { messages: true },
      });
    }

    await this.prisma.$transaction([
      this.prisma.aiChatMessage.create({
        data: { sessionId: session.id, role: 'user', content: dto.message },
      }),
      this.prisma.aiChatMessage.create({
        data: {
          sessionId: session.id,
          role: 'assistant',
          content: result.reply,
          metadata: { model: result.model || 'smart-civic-ai' },
        },
      }),
      this.prisma.aiChatSession.update({
        where: { id: session.id },
        data: { updatedAt: new Date(), language },
      }),
    ]);

    return {
      sessionId: session.id,
      reply: result.reply,
      model: result.model || 'smart-civic-ai',
    };
  }

  @Get('chat/sessions')
  async sessions(@CurrentUser() user: AuthUser) {
    return this.prisma.aiChatSession.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      take: 30,
      include: { _count: { select: { messages: true } } },
    });
  }

  @Get('chat/sessions/:id')
  async session(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.prisma.aiChatSession.findFirst({
      where: { id, userId: user.id },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
  }

  @Post('transcribe')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('audio', {
      storage: memoryStorage(),
      limits: { fileSize: 25 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!file.mimetype.startsWith('audio/') && !file.mimetype.includes('webm') && !file.mimetype.includes('ogg')) {
          return cb(new BadRequestException('Upload a valid audio recording'), false);
        }
        cb(null, true);
      },
    }),
  )
  async transcribe(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('language') language?: string,
  ) {
    if (!file) throw new BadRequestException('No audio file was uploaded');
    const lang = language || user.preferredLanguage || 'en';
    const result = await this.ai.transcribe(file.buffer, file.mimetype, file.originalname, lang);
    if (!result) {
      throw new BadRequestException(
        'Voice transcription is not available right now. Use your browser speech recognition or type the complaint.',
      );
    }
    const saved = await this.prisma.voiceTranscription.create({
      data: {
        userId: user.id,
        text: result.text,
        language: result.language || lang,
        confidence: result.confidence,
        provider: result.provider,
      },
    });
    return { ...result, id: saved.id };
  }

  @Post('hotspots')
  hotspots(@Body('points') points: Array<{ lat: number; lng: number }>) {
    return this.ai.hotspots(points || []);
  }

  @Post('narrative')
  narrative(@Body('stats') stats: unknown, @Body('language') language: string) {
    return this.ai.narrative(stats, language);
  }
}
