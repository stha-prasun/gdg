import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { SUBSCRIBE_RESPONSE_MESSAGE } from './constants/subscriber.constants';
import { SubscribeDto } from './dto/subscribe.dto';
import { SubscriberService } from './subscriber.service';

@ApiTags('subscribers')
@Controller({
  path: 'subscribers',
  version: '1',
})
export class SubscriberController {
  constructor(
    @Inject(SubscriberService)
    private readonly subscriberService: SubscriberService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ login: true })
  @Throttle({ subscribe: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Subscribe to disaster alerts (double opt-in)' })
  @ApiBody({ type: SubscribeDto })
  @ApiAcceptedResponse({
    description: SUBSCRIBE_RESPONSE_MESSAGE,
    schema: {
      type: 'object',
      properties: { message: { type: 'string' } },
    },
  })
  @ApiBadRequestResponse({ description: 'Invalid email address' })
  @ApiTooManyRequestsResponse({ description: 'Too many subscribe attempts' })
  async subscribe(@Body() dto: SubscribeDto) {
    await this.subscriberService.subscribe(dto);

    return { message: SUBSCRIBE_RESPONSE_MESSAGE };
  }

  @Get('confirm')
  @ApiOperation({ summary: 'Confirm a subscription by token' })
  @ApiQuery({ name: 'token', required: true })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { message: { type: 'string' } },
    },
  })
  confirm(@Query('token') token: string) {
    return this.subscriberService.confirm(token);
  }

  @Get('unsubscribe')
  @ApiOperation({ summary: 'Unsubscribe from disaster alerts by token' })
  @ApiQuery({ name: 'token', required: true })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { message: { type: 'string' } },
    },
  })
  unsubscribe(@Query('token') token: string) {
    return this.subscriberService.unsubscribe(token);
  }
}
