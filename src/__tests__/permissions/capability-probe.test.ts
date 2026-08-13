import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  gestureWouldHelp,
  probeAudioPlayback,
  probeSpeechSynthesis,
} from '../../permissions/capability-probe';

type UtteranceLike = {
  volume: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
};

describe('probeSpeechSynthesis', () => {
  let created: UtteranceLike[];
  let cancel: ReturnType<typeof vi.fn>;
  let speak: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    created = [];
    cancel = vi.fn();
    speak = vi.fn();
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        volume = 1;
        onstart = null;
        onend = null;
        onerror = null;
        constructor(public text: string) {
          created.push(this as unknown as UtteranceLike);
        }
      }
    );
    vi.stubGlobal('speechSynthesis', { speak, cancel });
    window.speechSynthesis = globalThis.speechSynthesis;
    vi.stubGlobal('navigator', { ...navigator, userActivation: { hasBeenActive: true } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('should report allowed when the utterance starts', async () => {
    const promise = probeSpeechSynthesis();
    created[0].onstart?.();
    await expect(promise).resolves.toBe('allowed');
  });

  it('should report blocked on a not-allowed error', async () => {
    const promise = probeSpeechSynthesis();
    created[0].onerror?.({ error: 'not-allowed' });
    await expect(promise).resolves.toBe('blocked');
  });

  it('should report unknown on any other error', async () => {
    const promise = probeSpeechSynthesis();
    created[0].onerror?.({ error: 'synthesis-failed' });
    await expect(promise).resolves.toBe('unknown');
  });

  it('should report unusable when the utterance never starts', async () => {
    vi.useFakeTimers();
    const promise = probeSpeechSynthesis(1200);
    vi.advanceTimersByTime(1200);
    await expect(promise).resolves.toBe('unusable');
  });

  it('should never cancel globally, which would kill speech already playing', async () => {
    vi.useFakeTimers();
    const promise = probeSpeechSynthesis(1200);
    vi.advanceTimersByTime(1200);
    await promise;
    expect(cancel).not.toHaveBeenCalled();
  });

  it('should probe silently so a permitted browser makes no sound', () => {
    probeSpeechSynthesis();
    expect(created[0].volume).toBe(0);
  });

  it('should not enqueue without user activation, which poisons some queues', async () => {
    vi.stubGlobal('navigator', { ...navigator, userActivation: { hasBeenActive: false } });
    await expect(probeSpeechSynthesis()).resolves.toBe('unknown');
    expect(speak).not.toHaveBeenCalled();
    expect(created).toHaveLength(0);
  });

  it('should not enqueue when userActivation is unsupported', async () => {
    vi.stubGlobal('navigator', { ...navigator, userActivation: undefined });
    await expect(probeSpeechSynthesis()).resolves.toBe('unknown');
    expect(speak).not.toHaveBeenCalled();
  });

  it('should settle once even if several events fire', async () => {
    const promise = probeSpeechSynthesis();
    created[0].onstart?.();
    created[0].onerror?.({ error: 'not-allowed' });
    await expect(promise).resolves.toBe('allowed');
  });
});

describe('probeAudioPlayback', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const stubAudio = (play: () => Promise<void>) => {
    vi.stubGlobal(
      'Audio',
      class {
        volume = 1;
        play = play;
        pause = vi.fn();
      }
    );
  };

  it('should report allowed when play resolves', async () => {
    stubAudio(() => Promise.resolve());
    await expect(probeAudioPlayback()).resolves.toBe('allowed');
  });

  it('should report blocked on NotAllowedError', async () => {
    const err = new Error('blocked');
    err.name = 'NotAllowedError';
    stubAudio(() => Promise.reject(err));
    await expect(probeAudioPlayback()).resolves.toBe('blocked');
  });

  it('should report unknown on any other rejection', async () => {
    const err = new Error('decode failure');
    err.name = 'NotSupportedError';
    stubAudio(() => Promise.reject(err));
    await expect(probeAudioPlayback()).resolves.toBe('unknown');
  });

  it('should prefer getAutoplayPolicy when the browser exposes it', async () => {
    const play = vi.fn(() => Promise.resolve());
    stubAudio(play);
    vi.stubGlobal('navigator', {
      ...navigator,
      getAutoplayPolicy: () => 'disallowed',
    });
    await expect(probeAudioPlayback()).resolves.toBe('blocked');
    expect(play).not.toHaveBeenCalled();
  });

  it('should treat allowed-muted as blocked, since muted audio is inaudible', async () => {
    stubAudio(() => Promise.resolve());
    vi.stubGlobal('navigator', {
      ...navigator,
      getAutoplayPolicy: () => 'allowed-muted',
    });
    await expect(probeAudioPlayback()).resolves.toBe('blocked');
  });
});

describe('gestureWouldHelp', () => {
  it('should assume a gesture helps while the probes are unresolved', () => {
    expect(gestureWouldHelp(null)).toBe(true);
  });

  it('should be true when speech is blocked', () => {
    expect(gestureWouldHelp({ speech: 'blocked', audio: 'allowed' })).toBe(true);
  });

  it('should be true when audio is blocked', () => {
    expect(gestureWouldHelp({ speech: 'allowed', audio: 'blocked' })).toBe(true);
  });

  it('should be false when both paths are already permitted', () => {
    expect(gestureWouldHelp({ speech: 'allowed', audio: 'allowed' })).toBe(false);
  });

  it('should be false when speech is unusable, since a gesture cannot fix capability', () => {
    expect(gestureWouldHelp({ speech: 'unusable', audio: 'allowed' })).toBe(false);
  });
});
