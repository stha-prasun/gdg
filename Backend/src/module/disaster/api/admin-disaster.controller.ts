import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  type MessageEvent,
  Param,
  Post,
  Query,
  Sse,
  UseGuards,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiExtraModels,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Observable } from 'rxjs';
import {
  type AuthContext,
  CSRF_HEADER_NAME,
  CsrfGuard,
  CurrentUser,
  SessionAuthGuard,
} from '../../../common';
import { Roles } from '../../auth/api/decorators/roles.decorator';
import { RolesGuard } from '../../auth/api/guards/roles.guard';
import { DisasterService } from './disaster.service';
import { DisasterEventsService } from './disaster-events.service';
import { DecisionDto } from './dto/decision.dto';
import { DisasterResponseDto } from './dto/disaster-response.dto';
import { AdminListDisastersQueryDto } from './dto/list-disasters-query.dto';

@ApiTags('disasters-admin')
@ApiCookieAuth()
@ApiExtraModels(AdminListDisastersQueryDto)
@Controller({
  path: 'disasters/admin',
  version: '1',
})
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminDisasterController {
  constructor(
    @Inject(DisasterService) private readonly disasters: DisasterService,
    @Inject(DisasterEventsService)
    private readonly events: DisasterEventsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List disasters for admin review' })
  @ApiOkResponse({ type: [DisasterResponseDto] })
  list(@Query() query: AdminListDisastersQueryDto) {
    return this.disasters.listAdmin(query);
  }

  @Post('pipeline/run')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(CsrfGuard)
  @ApiHeader({ name: CSRF_HEADER_NAME, required: true })
  @ApiOperation({ summary: 'Trigger the disaster pipeline manually' })
  @ApiAcceptedResponse({ description: 'Pipeline job queued' })
  run() {
    return this.disasters.runPipeline();
  }

  @Sse('stream')
  @ApiProduces('text/event-stream')
  @ApiOperation({ summary: 'Stream live disaster updates for the admin queue' })
  stream(): Observable<MessageEvent> {
    return this.events.stream();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a disaster by id' })
  @ApiOkResponse({ type: DisasterResponseDto })
  @ApiNotFoundResponse({ description: 'Disaster not found' })
  get(@Param('id') id: string) {
    return this.disasters.getAdmin(id);
  }

  @Post(':id/decision')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @ApiHeader({ name: CSRF_HEADER_NAME, required: true })
  @ApiOperation({ summary: 'Approve, hold or restore a disaster' })
  @ApiBody({ type: DecisionDto })
  @ApiOkResponse({ type: DisasterResponseDto })
  @ApiConflictResponse({ description: 'Invalid state transition' })
  decide(
    @Param('id') id: string,
    @Body() dto: DecisionDto,
    @CurrentUser() auth: AuthContext,
  ) {
    return this.disasters.decide(id, dto, auth.session.userId);
  }

  @Get(':id/dispatches')
  @ApiOperation({ summary: 'List alert email dispatches for a disaster' })
  dispatches(@Param('id') id: string) {
    return this.disasters.listDispatches(id);
  }
}
