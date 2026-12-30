import { createHash } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { MenuLocale, MenuResponse } from '@dar/contracts';
import { toMenuResponse } from './menu.mapper';
// Nest resolves constructor parameters at runtime, so an injected class has to be
// a value import even though only its type appears in this file.
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { MenuRepository } from './menu.repository';

export interface MenuQuery {
  readonly lang: MenuLocale;
  readonly table?: string;
}

export interface MenuResult {
  readonly menu: MenuResponse;
  readonly version: string;
}

@Injectable()
export class MenuService {
  constructor(private readonly repository: MenuRepository) {}

  async getMenu(query: MenuQuery): Promise<MenuResult> {
    const snapshot = query.table
      ? await this.repository.findBranchByQrToken(hashToken(query.table))
      : await this.repository.findDefaultBranch();

    if (!snapshot) {
      throw new NotFoundException(
        query.table
          ? { code: 'TABLE_NOT_FOUND', message: 'That table code is not valid at this branch' }
          : { code: 'BRANCH_NOT_FOUND', message: 'No active branch is configured' },
      );
    }

    const menu = toMenuResponse(snapshot, query.lang);
    return { menu, version: menu.meta.menuVersion };
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
