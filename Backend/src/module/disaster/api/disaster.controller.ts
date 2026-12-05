import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { DisasterService } from './disaster.service';
import { DisasterResponseDto } from './dto/disaster-response.dto';
import { ListDisastersQueryDto } from './dto/list-disasters-query.dto';

@ApiTags('disasters')
@ApiExtraModels(ListDisastersQueryDto)
@Controller({
  path: 'disasters',
  version: '1',
})
export class DisasterController {
  constructor(
    @Inject(DisasterService) private readonly disasters: DisasterService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List approved disasters for the public feed' })
  @ApiOkResponse({ type: [DisasterResponseDto] })
  list(@Query() query: ListDisastersQueryDto) {
    return this.disasters.listPublic(query);
  }
}
