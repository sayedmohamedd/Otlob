import type { FastifyInstance } from 'fastify';

/** Loaded lazily so a failure to load the API is reported instead of thrown. */
const loadApi = (): Promise<typeof import('@dar/api/serverless')> =>
  import('@dar/api/serverless');

function failure(error: unknown): Response {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return Response.json(
    { error: { code: 'API_UNAVAILABLE', message: 'The API could not start', details: message } },
    { status: 503 },
  );
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// The kitchen stream closes itself before this; a plain request is nowhere near it.
export const maxDuration = 60;

/** How often the stream asks the outbox for new rows, and how long it stays open. */
const STREAM_POLL_MS = 1_500;
const STREAM_MAX_MS = 50_000;

/**
 * The whole API, mounted at /v1 on the same origin as the app. Every method and
 * path is handed to the Nest instance in-process, so the API's own routes,
 * guards, validation and error shape are the only ones that exist.
 */
async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/v1/kitchen/stream') return kitchenStream(request);

  let app;
  try {
    const { getApp } = await loadApi();
    app = await getApp();
  } catch (error) {
    return failure(error);
  }
  const fastify: FastifyInstance = app.getHttpAdapter().getInstance();
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const payload = hasBody ? Buffer.from(await request.arrayBuffer()) : undefined;
  const injected = await fastify.inject({
    method: request.method as 'GET',
    url: url.pathname + url.search,
    headers: Object.fromEntries(request.headers.entries()),
    payload,
  });
  const headers = new Headers();
  for (const [key, value] of Object.entries(injected.headers)) {
    if (value === undefined) continue;
    if (key === 'content-length' || key === 'transfer-encoding') continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : String(value));
  }
  return new Response(injected.statusCode === 204 ? null : new Uint8Array(injected.rawPayload), {
    status: injected.statusCode,
    headers,
  });
}

/**
 * The kitchen screen's live feed. A serverless function cannot hold a socket the
 * way the Fastify route did, so this one streams from the outbox table itself:
 * it replays what the screen missed, then sends each new ticket event as it
 * lands, and closes itself after 50s. EventSource reconnects with its
 * Last-Event-ID, so a close costs nothing; if the stream is down the screen
 * falls back to its own 5 second poll and says so.
 */
async function kitchenStream(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const station = url.searchParams.get('station') ?? '';
  const token = url.searchParams.get('token') ?? request.headers.get('x-device-token') ?? '';
  const lastEventId = request.headers.get('last-event-id') ?? url.searchParams.get('lastEventId');

  let services;
  let asKitchenEvent;
  try {
    const api = await loadApi();
    asKitchenEvent = api.asKitchenEvent;
    services = await api.getApiServices();
  } catch (error) {
    return failure(error);
  }
  const { config, outbox, kitchen } = services;
  if (token === '' || token !== config.KDS_DEVICE_TOKEN) {
    return Response.json(
      { error: { code: 'UNAUTHORIZED', message: 'This device is not registered for the kitchen' } },
      { status: 401 },
    );
  }

  let branchId: string;
  try {
    branchId = (await kitchen.stationBranch(station)).branchId;
  } catch (error) {
    return Response.json(
      {
        error: {
          code: 'STATION_NOT_FOUND',
          message: error instanceof Error ? error.message : 'Unknown station',
        },
      },
      { status: 404 },
    );
  }

  const encoder = new TextEncoder();
  let cursor = lastEventId !== null && lastEventId !== '' ? lastEventId : null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let lifetime: ReturnType<typeof setTimeout> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const finish = (): void => {
        if (closed) return;
        closed = true;
        if (timer) clearInterval(timer);
        if (lifetime) clearTimeout(lifetime);
        try {
          controller.close();
        } catch {
          // The client went away first; nothing to close.
        }
      };
      const write = (text: string): void => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          finish();
        }
      };
      const drain = async (): Promise<void> => {
        const events = await outbox.replay(branchId, cursor);
        for (const event of events) {
          cursor = event.id;
          const parsed = asKitchenEvent(event.payload);
          if (!parsed || parsed.stationId !== station) continue;
          write(`id: ${event.id}\nevent: ticket\ndata: ${JSON.stringify(parsed)}\n\n`);
        }
      };

      write(': connected\n\n');
      void drain().catch(finish);
      timer = setInterval(() => void drain().catch(finish), STREAM_POLL_MS);
      lifetime = setTimeout(finish, STREAM_MAX_MS);
      request.signal.addEventListener('abort', finish);
    },
    cancel() {
      if (timer) clearInterval(timer);
      if (lifetime) clearTimeout(lifetime);
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
