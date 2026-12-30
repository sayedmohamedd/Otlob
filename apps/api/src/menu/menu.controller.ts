import { Controller, Get, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { MENU_LOCALES, type MenuLocale } from '@dar/contracts';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { MenuService } from './menu.service';

const menuQuerySchema = z.object({
  lang: z.enum(MENU_LOCALES).default('ar'),
  table: z.string().min(1).max(200).optional(),
});

type MenuQueryInput = z.infer<typeof menuQuerySchema>;

@Controller('v1/menu')
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  /**
   * The menu bootstrap. `table` is the QR token printed on the table, hashed and
   * looked up server side; without it the default branch's menu is returned, which
   * is what the print agent and a shared link need.
   */
  @Get()
  async getMenu(
    @Query(new ZodValidationPipe(menuQuerySchema)) query: MenuQueryInput,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    const { menu, version } = await this.menuService.getMenu({
      lang: query.lang as MenuLocale,
      ...(query.table === undefined ? {} : { table: query.table }),
    });

    const etag = `"menu-${version}-${query.lang}"`;
    void reply.header('etag', etag).header('cache-control', 'private, max-age=15');

    if (request.headers['if-none-match'] === etag) {
      void reply.status(304);
      return null;
    }
    return menu;
  }
}
