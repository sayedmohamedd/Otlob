import { Body, Controller, Headers, Ip, Param, Post, UseGuards } from '@nestjs/common';
import { placeOrderRequestSchema, type PlaceOrderRequest, type PlacedOrder } from '@dar/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { invalid } from '../common/domain-error';
import { type ScopedRequest, SessionGuard } from '../auth/session.guard';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { OrderService } from './order.service';
import { Req } from '@nestjs/common';

@Controller('v1/sessions/:sessionId/orders')
@UseGuards(SessionGuard)
export class OrderController {
  constructor(private readonly orders: OrderService) {}

  /**
   * Submit a round. Prices, availability and modifier rules are all decided
   * here, from the menu, never from the body (design decision 6).
   */
  @Post()
  async placeRound(
    @Param('sessionId') sessionId: string,
    @Body(new ZodValidationPipe(placeOrderRequestSchema)) body: PlaceOrderRequest,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() request: ScopedRequest,
    @Ip() ip: string,
  ): Promise<PlacedOrder> {
    if (request.session?.sessionId !== sessionId) {
      throw invalid('FORBIDDEN', 'This token belongs to another table session');
    }
    if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 120) {
      throw invalid(
        'IDEMPOTENCY_KEY_REQUIRED',
        'An Idempotency-Key header is required on this POST',
      );
    }

    return this.orders.placeRound({
      sessionId,
      lines: body.items,
      idempotencyKey,
      placedBy: 'CUSTOMER',
      placedByUserId: null,
      ip,
    });
  }
}
