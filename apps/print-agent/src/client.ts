import type { PrintJob } from '@dar/contracts';

export interface AgentConfig {
  readonly apiBaseUrl: string;
  readonly deviceToken: string;
  /** The printer this agent drives. The queue will not hand it any other's work. */
  readonly printerId: string;
}

async function call<T>(
  config: AgentConfig,
  path: string,
  method: 'GET' | 'POST' = 'GET',
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${config.apiBaseUrl}${path}`, {
    method,
    headers: {
      'x-device-token': config.deviceToken,
      'x-printer-id': config.printerId,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`${method} ${path} failed: ${response.status} ${text.slice(0, 200)}`);
  }
  return (await response.json()) as T;
}

/**
 * The queue, from the agent's side. One job at a time: a print agent on a cheap
 * box should never have two tickets in flight, because paper has an order.
 */
export class PrintQueueClient {
  constructor(private readonly config: AgentConfig) {}

  async next(): Promise<PrintJob | null> {
    const result = await call<{ job: PrintJob | null }>(this.config, '/v1/print-jobs/next');
    return result.job;
  }

  async claim(id: string): Promise<PrintJob> {
    return call<PrintJob>(this.config, `/v1/print-jobs/${id}/claim`, 'POST');
  }

  async printed(id: string): Promise<PrintJob> {
    return call<PrintJob>(this.config, `/v1/print-jobs/${id}/printed`, 'POST');
  }

  async failed(id: string, error: string): Promise<PrintJob> {
    return call<PrintJob>(this.config, `/v1/print-jobs/${id}/failed`, 'POST', {
      error: error.slice(0, 400),
    });
  }
}
