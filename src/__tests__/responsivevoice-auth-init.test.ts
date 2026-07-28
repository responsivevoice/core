import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPlatformInfo } from '../platform';
import { ResponsiveVoice, resetResponsiveVoice } from '../responsivevoice';

const callLog: string[] = [];
// Records the token that each WebSocket connect() resolved via getAuthToken().
const wsConnectTokens: (string | undefined)[] = [];

/**
 * How the mocked `/v2/config` handshake behaves: `ok` returns a token,
 * `no-auth` returns a valid body without one (free tier / untrusted origin),
 * `reject` fails validation the way a schema-drifted response does.
 */
type HandshakeBehavior = 'ok' | 'no-auth' | 'reject';
const handshake: { behavior: HandshakeBehavior } = { behavior: 'ok' };

/** Core supplies this hook asynchronously; awaiting it is what reveals the bearer. */
type AuthHeadersHook = () => Promise<Record<string, string>> | Record<string, string>;

vi.mock('@responsivevoice/api-client', () => {
  return {
    WebSocketConnection: class MockWebSocketConnection {
      private readonly getAuthToken?: () => Promise<string | undefined>;
      constructor(config: { getAuthToken?: () => Promise<string | undefined> }) {
        this.getAuthToken = config.getAuthToken;
      }
      async connect(): Promise<void> {
        wsConnectTokens.push(await this.getAuthToken?.());
      }
      close(): void {}
    },
    ResponsiveVoiceAPIClient: class MockAPIClient {
      authHeaders: AuthHeadersHook | undefined;

      constructor(opts: { authHeaders?: AuthHeadersHook }) {
        this.authHeaders = opts.authHeaders;
      }

      async getCachedVoiceData() {
        return null;
      }

      async getBrowserVoiceHash() {
        return null;
      }

      async reportVoices() {
        callLog.push(`reportVoices(bearer=${await this.bearerIfPresent()})`);
        return { voices: [], systemVoices: [] };
      }

      async getVoices() {
        callLog.push(`getVoices(bearer=${await this.bearerIfPresent()})`);
        return { voices: [], systemVoices: [] };
      }

      async getConfig() {
        callLog.push(`getConfig(bearer=${await this.bearerIfPresent()})`);
        if (handshake.behavior === 'reject') {
          throw new Error('Invalid config response received from API');
        }
        const exp = Math.floor(Date.now() / 1000) + 3600;
        const off = { enabled: false, text: null };
        const onOff = { enabled: false };
        return {
          features: {
            welcomeMessage: off,
            speakSelectedText: onOff,
            speakLinks: onOff,
            speakInactivity: off,
            speakEndPage: off,
            exitIntent: off,
            accessibilityNavigation: onOff,
            paragraphNavigation: onOff,
            webPlayer: {
              enabled: false,
              selector: 'article',
              paragraphSelector: 'p',
              position: 'before',
              theme: 'neutral',
              controls: {
                progress: true,
                time: true,
                skip: true,
                speed: true,
                brand: true,
              },
              navigation: { paragraphHighlight: true, paragraphClick: true },
              layout: { mode: 'shrink', display: 'block' },
              miniPlayer: { enabled: true, position: 'bottom-left', animation: 'slide' },
              sanitize: { enabled: true, exclude: [] },
            },
            welcomeMessageOnce: false,
          },
          voice: { name: 'UK English Female', pitch: 1, rate: 1, volume: 1 },
          analytics: { enabled: false },
          ...(handshake.behavior === 'ok' && { auth: { token: 'test-jwt-token', exp } }),
        };
      }

      private async bearerIfPresent(): Promise<string> {
        const headers = (await this.authHeaders?.()) ?? {};
        const auth = headers.Authorization;
        if (!auth) return 'none';
        return auth.replace(/^Bearer /, '').slice(0, 20);
      }
    },
  };
});

describe('init auth sequence', () => {
  let rv: ResponsiveVoice | null = null;

  beforeEach(() => {
    callLog.length = 0;
    wsConnectTokens.length = 0;
    handshake.behavior = 'ok';
    resetPlatformInfo();
    resetResponsiveVoice();
    rv = new ResponsiveVoice({ apiKey: 'test-key' });
  });

  afterEach(() => {
    if (rv) {
      rv.dispose();
      rv = null;
    }
    resetResponsiveVoice();
    vi.clearAllMocks();
  });

  it('calls getConfig before reportVoices and getVoices', async () => {
    await rv!.init();

    const getConfigIdx = callLog.findIndex((c) => c.startsWith('getConfig'));
    const reportIdx = callLog.findIndex((c) => c.startsWith('reportVoices'));
    expect(getConfigIdx).toBeGreaterThanOrEqual(0);
    if (reportIdx >= 0) {
      expect(getConfigIdx).toBeLessThan(reportIdx);
    }
  });

  it('stores the handshake token so subsequent api-client calls would carry the bearer', async () => {
    await rv!.init();

    const apiClient = (
      rv as unknown as {
        apiClient: { authHeaders?: () => Promise<Record<string, string>> | Record<string, string> };
      }
    ).apiClient;
    const headers = (await apiClient.authHeaders?.()) ?? {};
    expect(headers.Authorization).toBe('Bearer test-jwt-token');
  });

  it('does not send a bearer on the getConfig handshake call itself', async () => {
    await rv!.init();

    const getConfigCall = callLog.find((c) => c.startsWith('getConfig'));
    expect(getConfigCall).toBe('getConfig(bearer=none)');
  });

  it('opens the autoConnect WebSocket with the handshake token already seeded', async () => {
    await rv!.init({ transport: 'websocket', autoConnect: true });
    // Let any eager connect() microtasks settle.
    await new Promise((r) => setTimeout(r, 0));

    expect(wsConnectTokens[0]).toBe('test-jwt-token');
  });

  describe('bearer propagation across the transport matrix', () => {
    /** Every transport × autoConnect combination the public API accepts. */
    const MATRIX = [
      { transport: 'chunks', autoConnect: false },
      { transport: 'chunks', autoConnect: true },
      { transport: 'stream', autoConnect: false },
      { transport: 'stream', autoConnect: true },
      { transport: 'websocket', autoConnect: false },
      { transport: 'websocket', autoConnect: true },
    ] as const;

    /** Let eager connect() microtasks settle. */
    const settle = () => new Promise((r) => setTimeout(r, 0));

    async function bearerHeaders(): Promise<Record<string, string>> {
      const { apiClient } = rv as unknown as {
        apiClient: { authHeaders?: () => Promise<Record<string, string>> | Record<string, string> };
      };
      return (await apiClient.authHeaders?.()) ?? {};
    }

    it.each(MATRIX)(
      'carries the handshake bearer with transport=$transport autoConnect=$autoConnect',
      async ({ transport, autoConnect }) => {
        await rv!.init({ transport, autoConnect });
        await settle();

        expect(await bearerHeaders()).toEqual({ Authorization: 'Bearer test-jwt-token' });

        const postHandshake = callLog.filter((c) => !c.startsWith('getConfig'));
        expect(postHandshake.length).toBeGreaterThan(0);
        for (const call of postHandshake) {
          expect(call).toContain('bearer=test-jwt-token');
        }
      }
    );

    it.each(MATRIX)(
      'holds no bearer when the handshake is rejected: transport=$transport autoConnect=$autoConnect',
      async ({ transport, autoConnect }) => {
        handshake.behavior = 'reject';
        const onError = vi.fn();
        rv!.addEventListener('OnError', onError);

        await rv!.init({ transport, autoConnect });
        await settle();

        expect(await bearerHeaders()).toEqual({});
        expect(onError).toHaveBeenCalled();
      }
    );

    it.each(MATRIX)(
      'holds no bearer when the handshake omits auth: transport=$transport autoConnect=$autoConnect',
      async ({ transport, autoConnect }) => {
        handshake.behavior = 'no-auth';

        await rv!.init({ transport, autoConnect });
        await settle();

        expect(await bearerHeaders()).toEqual({});
      }
    );

    it('does not open a WebSocket eagerly when autoConnect is false', async () => {
      await rv!.init({ transport: 'websocket', autoConnect: false });
      await settle();

      expect(wsConnectTokens).toEqual([]);
    });

    it.each(['chunks', 'stream'] as const)(
      'opens no WebSocket for transport=%s even with autoConnect',
      async (transport) => {
        await rv!.init({ transport, autoConnect: true });
        await settle();

        expect(wsConnectTokens).toEqual([]);
      }
    );

    it('opens the autoConnect WebSocket without a token when the handshake failed', async () => {
      handshake.behavior = 'reject';

      await rv!.init({ transport: 'websocket', autoConnect: true });
      await settle();

      expect(wsConnectTokens).toEqual([undefined]);
    });
  });
});
