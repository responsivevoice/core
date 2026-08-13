/**
 * Tests for PermissionPopup
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPermissionPopup, PermissionPopup, POPUP_STYLE_ID } from '../../permissions';

describe('PermissionPopup', () => {
  let popup: PermissionPopup;
  let mockOnResponse: ReturnType<typeof vi.fn>;
  let mockOnClickEvent: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockOnResponse = vi.fn();
    mockOnClickEvent = vi.fn();
    popup = new PermissionPopup({
      onResponse: mockOnResponse,
      onClickEvent: mockOnClickEvent,
    });
  });

  afterEach(() => {
    popup.dispose();
    // Clean up any DOM elements
    const styleEl = document.getElementById(POPUP_STYLE_ID);
    if (styleEl) {
      styleEl.remove();
    }
    const notificationEl = document.querySelector('.rvListenPrompt');
    if (notificationEl) {
      notificationEl.remove();
    }
  });

  describe('constructor', () => {
    it('should initialize with default values', () => {
      const p = new PermissionPopup();
      expect(p.speechAllowedByUser).toBeNull();
      expect(p.disablePopup).toBe(false);
      expect(p.allowPopupEverywhere).toBe(false);
      expect(p.scheduledSpeak).toBeNull();
      p.dispose();
    });

    it('should accept config callbacks', () => {
      expect(popup).toBeInstanceOf(PermissionPopup);
    });
  });

  describe('createPermissionPopup factory', () => {
    it('should create a new popup instance', () => {
      const p = createPermissionPopup();
      expect(p).toBeInstanceOf(PermissionPopup);
      p.dispose();
    });

    it('should accept config', () => {
      const callback = vi.fn();
      const p = createPermissionPopup({ onResponse: callback });
      expect(p).toBeInstanceOf(PermissionPopup);
      p.dispose();
    });
  });

  describe('checkSpeechAllowed', () => {
    const basePlatformInfo = {
      isIOS: false,
      isAndroid: false,
      isSafari: false,
      isFallbackMode: false,
      isForcedFallback: false,
      clickEventDetected: false,
    };

    it('should return true when popup is disabled', () => {
      popup.disablePopup = true;
      const result = popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, isIOS: true }
      );
      expect(result).toBe(true);
    });

    it('should return false when user has denied', () => {
      popup.speechAllowedByUser = false;
      const result = popup.checkSpeechAllowed({ gestureGraceMs: 0 }, basePlatformInfo);
      expect(result).toBe(false);
    });

    it('should return true on desktop with click detected', () => {
      const result = popup.checkSpeechAllowed(
        {},
        { ...basePlatformInfo, clickEventDetected: true }
      );
      expect(result).toBe(true);
    });

    it('should show popup on iOS without click event', () => {
      const result = popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, isIOS: true }
      );
      expect(result).toBe(false);
      expect(popup.isShowing()).toBe(true);
    });

    it('should show popup on Android without click event', () => {
      const result = popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, isAndroid: true }
      );
      expect(result).toBe(false);
      expect(popup.isShowing()).toBe(true);
    });

    it('should show popup on Safari with fallback mode', () => {
      const result = popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, isSafari: true, isFallbackMode: true }
      );
      expect(result).toBe(false);
      expect(popup.isShowing()).toBe(true);
    });

    it('should show popup on Safari with forced fallback', () => {
      const result = popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, isSafari: true, isForcedFallback: true }
      );
      expect(result).toBe(false);
      expect(popup.isShowing()).toBe(true);
    });

    it('should show popup when allowPopupEverywhere is true', () => {
      popup.allowPopupEverywhere = true;
      const result = popup.checkSpeechAllowed({ gestureGraceMs: 0 }, basePlatformInfo);
      expect(result).toBe(false);
      expect(popup.isShowing()).toBe(true);
    });

    it('should not show popup on iOS when click event detected', () => {
      const result = popup.checkSpeechAllowed(
        {},
        { ...basePlatformInfo, isIOS: true, clickEventDetected: true }
      );
      expect(result).toBe(true);
      expect(popup.isShowing()).toBe(false);
    });

    it('should limit popup appearances to 2', () => {
      // First appearance
      popup.checkSpeechAllowed({ gestureGraceMs: 0 }, { ...basePlatformInfo, isIOS: true });
      expect(popup.isShowing()).toBe(true);
      popup.hidePopup();

      // Second appearance
      popup.checkSpeechAllowed({ gestureGraceMs: 0 }, { ...basePlatformInfo, isIOS: true });
      expect(popup.isShowing()).toBe(true);
      popup.hidePopup();

      // Third attempt - should not show
      const consoleLog = vi.spyOn(console, 'log').mockImplementation(() => {});
      const result = popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, isIOS: true }
      );
      expect(result).toBe(false);
      expect(popup.isShowing()).toBe(false);
      expect(consoleLog).toHaveBeenCalledWith('ResponsiveVoice: Speech not allowed by user');
      consoleLog.mockRestore();
    });

    it('should show popup when speechSynthesisNotAllowedError is true', () => {
      const result = popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, speechSynthesisNotAllowedError: true }
      );
      expect(result).toBe(false);
      expect(popup.isShowing()).toBe(true);
    });

    it('should allow the replay after the prompt is accepted, despite the sticky error flag', () => {
      // The observed-block flag stays true until speech succeeds, so an explicit
      // allow must open the gate or the replay re-blocks forever.
      popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, speechSynthesisNotAllowedError: true }
      );
      popup.handleResponse(true);

      const replayAllowed = popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, clickEventDetected: true, speechSynthesisNotAllowedError: true }
      );

      expect(replayAllowed).toBe(true);
      expect(popup.isShowing()).toBe(false);
    });

    it('should allow a speak carried by a live gesture, despite the sticky error flag', () => {
      // Clicking any page control that speaks is itself the permission grant;
      // the prompt must not intercept it.
      popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, speechSynthesisNotAllowedError: true }
      );
      expect(popup.isShowing()).toBe(true);

      const allowed = popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        {
          ...basePlatformInfo,
          clickEventDetected: true,
          speechSynthesisNotAllowedError: true,
          transientActivation: true,
        }
      );

      expect(allowed).toBe(true);
    });

    it('should show popup on an observed block even when a click was detected', () => {
      const result = popup.checkSpeechAllowed(
        { gestureGraceMs: 0 },
        { ...basePlatformInfo, clickEventDetected: true, speechSynthesisNotAllowedError: true }
      );
      expect(result).toBe(false);
      expect(popup.isShowing()).toBe(true);
    });
  });

  describe('gesture grace window', () => {
    const iosPlatformInfo = {
      isIOS: true,
      isAndroid: false,
      isSafari: false,
      isFallbackMode: false,
      isForcedFallback: false,
      clickEventDetected: false,
    };

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should not show the prompt immediately', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      expect(popup.isShowing()).toBe(false);
    });

    it('should show the prompt once the window closes', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      vi.advanceTimersByTime(1500);
      expect(popup.isShowing()).toBe(true);
    });

    it('should honour a custom grace duration', () => {
      popup.checkSpeechAllowed({ gestureGraceMs: 400 }, iosPlatformInfo);
      vi.advanceTimersByTime(399);
      expect(popup.isShowing()).toBe(false);
      vi.advanceTimersByTime(1);
      expect(popup.isShowing()).toBe(true);
    });

    it('should never show the prompt when a gesture arrives first', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      document.dispatchEvent(new Event('click'));
      vi.advanceTimersByTime(5000);
      expect(popup.isShowing()).toBe(false);
    });

    it('should retry speech when a gesture arrives first', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      document.dispatchEvent(new Event('click'));
      expect(mockOnResponse).toHaveBeenCalledWith(true);
      expect(popup.speechAllowedByUser).toBe(true);
    });

    it('should replay on a page gesture while the prompt is visible', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      vi.advanceTimersByTime(1500);
      expect(popup.isShowing()).toBe(true);

      document.dispatchEvent(new Event('click'));
      vi.advanceTimersByTime(0);

      expect(mockOnResponse).toHaveBeenCalledWith(true);
      expect(popup.isShowing()).toBe(false);
    });

    it('should defer the retry so page handlers run before the replay decision', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      vi.advanceTimersByTime(1500);

      document.dispatchEvent(new Event('click'));
      // Same tick: nothing yet. A page handler that speaks gets to clear the
      // queue before the retry fires.
      expect(mockOnResponse).not.toHaveBeenCalled();

      vi.advanceTimersByTime(0);
      expect(mockOnResponse).toHaveBeenCalledTimes(1);
    });

    it('should retry exactly once when the prompt itself is clicked', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      vi.advanceTimersByTime(1500);

      document.querySelector<HTMLElement>('.rvListenPrompt')?.click();
      vi.advanceTimersByTime(0);

      expect(mockOnResponse).toHaveBeenCalledTimes(1);
      expect(mockOnResponse).toHaveBeenCalledWith(true);
      expect(popup.isShowing()).toBe(false);
    });

    it('should not start a second window while one is pending', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      vi.advanceTimersByTime(1500);
      expect(document.querySelectorAll('.rvListenPrompt').length).toBe(1);
    });

    it('should not count an appearance that a gesture pre-empted', () => {
      // Three cycles, each cancelled by a gesture before the prompt rendered.
      // None is an appearance, so the budget must be untouched.
      for (let i = 0; i < 3; i++) {
        popup.checkSpeechAllowed({}, iosPlatformInfo);
        document.dispatchEvent(new Event('click'));
        popup.speechAllowedByUser = null;
      }
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      vi.advanceTimersByTime(1500);
      expect(popup.isShowing()).toBe(true);
    });

    it('should not count an appearance for an error path that re-enters the gate', () => {
      // An observed block re-enters checkSpeechAllowed while a window is already
      // pending; that must not consume the budget either.
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      popup.checkSpeechAllowed({}, { ...iosPlatformInfo, speechSynthesisNotAllowedError: true });
      vi.advanceTimersByTime(1500);
      expect(popup.isShowing()).toBe(true);
    });

    it('should still cap prompts the user actually saw', () => {
      const consoleLog = vi.spyOn(console, 'log').mockImplementation(() => {});

      for (let i = 0; i < 2; i++) {
        popup.checkSpeechAllowed({}, iosPlatformInfo);
        vi.advanceTimersByTime(1500);
        expect(popup.isShowing()).toBe(true);
        popup.hidePopup();
      }

      popup.checkSpeechAllowed({}, iosPlatformInfo);
      vi.advanceTimersByTime(1500);

      expect(popup.isShowing()).toBe(false);
      expect(consoleLog).toHaveBeenCalledWith('ResponsiveVoice: Speech not allowed by user');
      consoleLog.mockRestore();
    });

    it('should dismiss a visible prompt when speech starts by another route', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      vi.advanceTimersByTime(1500);
      expect(popup.isShowing()).toBe(true);

      popup.onSpeechStarted();

      expect(popup.isShowing()).toBe(false);
      expect(popup.speechAllowedByUser).toBe(true);
    });

    it('should abandon a pending grace window when speech starts', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      popup.onSpeechStarted();
      vi.advanceTimersByTime(5000);

      expect(popup.isShowing()).toBe(false);
    });

    it('should do nothing when no prompt or window is outstanding', () => {
      popup.onSpeechStarted();
      expect(popup.speechAllowedByUser).toBeNull();
    });

    it('should stop listening for gestures once hidden', () => {
      popup.checkSpeechAllowed({}, iosPlatformInfo);
      popup.hidePopup();
      document.dispatchEvent(new Event('click'));
      expect(mockOnResponse).not.toHaveBeenCalled();
    });
  });

  describe('showPopup', () => {
    it('should create popup element in DOM', () => {
      popup.showPopup();
      const el = document.querySelector('.rvListenPrompt');
      expect(el).not.toBeNull();
    });

    it('should inject styles', () => {
      popup.showPopup();
      const styleEl = document.getElementById(POPUP_STYLE_ID);
      expect(styleEl).not.toBeNull();
    });

    it('should show the default label', () => {
      popup.showPopup();
      const el = document.querySelector('.rvListenPromptText');
      expect(el?.textContent).toBe('Tap to Listen');
    });

    it('should use label when provided', () => {
      popup.showPopup({ label: 'Escuchar' });
      const el = document.querySelector('.rvListenPromptText');
      expect(el?.textContent).toBe('Escuchar');
    });

    it('should fall back to the deprecated allowLabel', () => {
      popup.showPopup({ allowLabel: 'PLAY' });
      const el = document.querySelector('.rvListenPromptText');
      expect(el?.textContent).toBe('PLAY');
    });

    it('should ignore urlOverride, which has no slot in the prompt', () => {
      popup.showPopup({ urlOverride: 'My App' });
      const el = document.querySelector('.rvListenPrompt');
      expect(el?.textContent).not.toContain('My App');
    });

    it('should ignore textOverride, which has no slot in the prompt', () => {
      popup.showPopup({ textOverride: 'needs your permission' });
      const el = document.querySelector('.rvListenPrompt');
      expect(el?.textContent).not.toContain('needs your permission');
    });

    it('should render a single affirmative control with no deny', () => {
      popup.showPopup();
      const el = document.querySelector<HTMLButtonElement>('.rvListenPrompt');
      expect(el?.tagName).toBe('BUTTON');
      expect(document.querySelector('.rvButtonDeny')).toBeNull();
    });

    it('should not create duplicate popups', () => {
      popup.showPopup();
      popup.showPopup();
      const els = document.querySelectorAll('.rvListenPrompt');
      expect(els.length).toBe(1);
    });
  });

  describe('handleResponse', () => {
    it('should set speechAllowedByUser to true when allowed', () => {
      popup.handleResponse(true);
      expect(popup.speechAllowedByUser).toBe(true);
    });

    it('should set speechAllowedByUser to false when denied', () => {
      popup.handleResponse(false);
      expect(popup.speechAllowedByUser).toBe(false);
    });

    it('should call onResponse callback', () => {
      popup.handleResponse(true);
      expect(mockOnResponse).toHaveBeenCalledWith(true);

      popup.handleResponse(false);
      expect(mockOnResponse).toHaveBeenCalledWith(false);
    });

    it('should call onClickEvent when allowed', () => {
      popup.handleResponse(true);
      expect(mockOnClickEvent).toHaveBeenCalled();
    });

    it('should not call onClickEvent when denied', () => {
      popup.handleResponse(false);
      expect(mockOnClickEvent).not.toHaveBeenCalled();
    });

    it('should hide popup', () => {
      popup.showPopup();
      expect(popup.isShowing()).toBe(true);
      popup.handleResponse(true);
      expect(popup.isShowing()).toBe(false);
    });
  });

  describe('hidePopup', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should remove the popup once its fade completes', () => {
      popup.showPopup();
      expect(document.querySelector('.rvListenPrompt')).not.toBeNull();

      popup.hidePopup();
      expect(popup.isShowing()).toBe(false);
      // Still in the DOM while the opacity transition runs.
      expect(document.querySelector('.rvListenPrompt')).not.toBeNull();

      vi.advanceTimersByTime(200);
      expect(document.querySelector('.rvListenPrompt')).toBeNull();
    });

    it('should handle being called when no popup showing', () => {
      expect(() => popup.hidePopup()).not.toThrow();
    });
  });

  describe('collapse', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    const promptEl = () => document.querySelector<HTMLElement>('.rvListenPrompt');

    it('should collapse to icon-only after the default delay', () => {
      popup.showPopup();
      expect(promptEl()?.classList.contains('is-collapsed')).toBe(false);

      vi.advanceTimersByTime(7000);
      expect(promptEl()?.classList.contains('is-collapsed')).toBe(true);
    });

    it('should honour a custom collapse delay', () => {
      popup.showPopup({ collapseAfterMs: 1000 });
      vi.advanceTimersByTime(999);
      expect(promptEl()?.classList.contains('is-collapsed')).toBe(false);
      vi.advanceTimersByTime(1);
      expect(promptEl()?.classList.contains('is-collapsed')).toBe(true);
    });

    it('should never collapse when disabled with null', () => {
      popup.showPopup({ collapseAfterMs: null });
      vi.advanceTimersByTime(60000);
      expect(promptEl()?.classList.contains('is-collapsed')).toBe(false);
    });

    it('should fade out as the icon, not flash the full label (review #4)', () => {
      popup.showPopup();
      vi.advanceTimersByTime(7000);
      expect(promptEl()?.classList.contains('is-collapsed')).toBe(true);

      popup.hidePopup();

      // During the fade the element keeps is-collapsed; un-collapsing here
      // would snap the label back at full opacity since display cannot fade.
      const fading = promptEl();
      expect(fading?.classList.contains('is-collapsed')).toBe(true);
      expect(fading?.classList.contains('is-visible')).toBe(false);

      vi.advanceTimersByTime(200);
      expect(promptEl()).toBeNull();
    });

    it('should show the next prompt full-size, not pre-collapsed', () => {
      popup.showPopup();
      vi.advanceTimersByTime(7000);
      popup.hidePopup();
      vi.advanceTimersByTime(200);

      popup.showPopup();
      expect(promptEl()?.classList.contains('is-collapsed')).toBe(false);
    });
  });

  describe('isShowing', () => {
    it('should return false initially', () => {
      expect(popup.isShowing()).toBe(false);
    });

    it('should return true when popup is showing', () => {
      popup.showPopup();
      expect(popup.isShowing()).toBe(true);
    });

    it('should return false after hiding', () => {
      popup.showPopup();
      popup.hidePopup();
      expect(popup.isShowing()).toBe(false);
    });
  });

  describe('reset', () => {
    it('should reset all state', () => {
      popup.speechAllowedByUser = true;
      popup.scheduledSpeak = { text: 'test' };
      popup.showPopup();

      popup.reset();

      expect(popup.speechAllowedByUser).toBeNull();
      expect(popup.scheduledSpeak).toBeNull();
      expect(popup.isShowing()).toBe(false);
    });
  });

  describe('button click behavior', () => {
    it('should call handleResponse(true) when the prompt is clicked', () => {
      popup.showPopup();
      const promptBtn = document.querySelector('.rvListenPrompt') as HTMLElement;
      promptBtn.click();

      expect(popup.speechAllowedByUser).toBe(true);
      expect(mockOnResponse).toHaveBeenCalledWith(true);
      expect(mockOnClickEvent).toHaveBeenCalled();
    });

    it('should still support a programmatic deny', () => {
      popup.showPopup();
      popup.handleResponse(false);

      expect(popup.speechAllowedByUser).toBe(false);
      expect(mockOnResponse).toHaveBeenCalledWith(false);
      expect(mockOnClickEvent).not.toHaveBeenCalled();
    });
  });

  describe('scheduledSpeak', () => {
    it('should store scheduled speak data', () => {
      const scheduled = {
        text: 'Hello world',
        voiceName: 'UK English Female',
        parameters: { volume: 0.8 },
      };
      popup.scheduledSpeak = scheduled;
      expect(popup.scheduledSpeak).toEqual(scheduled);
    });
  });

  describe('customization', () => {
    it('should use the label option', () => {
      popup.showPopup({ label: 'Yes' });
      expect(document.querySelector('.rvListenPromptText')?.textContent).toBe('Yes');
    });

    it('should use defaultOptions as base', () => {
      popup.defaultOptions = { label: 'OK' };
      popup.showPopup();
      expect(document.querySelector('.rvListenPromptText')?.textContent).toBe('OK');
    });

    it('should let per-call options override defaultOptions', () => {
      popup.defaultOptions = { label: 'OK' };
      popup.showPopup({ label: 'Sure' });
      expect(document.querySelector('.rvListenPromptText')?.textContent).toBe('Sure');
    });

    it('should append to custom container', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      popup.showPopup({ appendTo: container });
      expect(container.querySelector('.rvListenPrompt')).not.toBeNull();
      expect(document.body.children[document.body.children.length - 1]).toBe(container);
      container.remove();
    });

    it('should use custom class prefix', () => {
      popup.showPopup({ classPrefix: 'myapp' });
      expect(document.querySelector('.myappListenPrompt')).not.toBeNull();
      expect(document.querySelector('.myappListenPromptText')).not.toBeNull();
      expect(document.querySelector('.myappListenPromptIcon')).not.toBeNull();
      // Should inject prefixed styles
      const styleEl = document.getElementById('myapp-permission-popup-styles');
      expect(styleEl).not.toBeNull();
      expect(styleEl?.textContent).toContain('.myappListenPrompt');
      styleEl?.remove();
    });

    it('should support top position', () => {
      popup.showPopup({ position: 'top' });
      const el = document.querySelector('.rvListenPrompt');
      expect(el?.getAttribute('data-rv-listen-edge')).toBe('top');
    });

    it('should anchor bottom by default', () => {
      popup.showPopup();
      const el = document.querySelector('.rvListenPrompt');
      expect(el?.getAttribute('data-rv-listen-edge')).toBe('bottom');
    });

    it('should apply offsets as custom properties, not baked into the sheet', () => {
      popup.showPopup({ offset: 80, mobileOffset: 30 });
      const el = document.querySelector<HTMLElement>('.rvListenPrompt');
      expect(el?.style.getPropertyValue('--rv-listen-offset')).toBe('80px');
      expect(el?.style.getPropertyValue('--rv-listen-offset-mobile')).toBe('30px');
    });

    it('should honour a changed offset on a later show (review note n4)', () => {
      popup.showPopup({ offset: 20 });
      popup.hidePopup();
      popup.showPopup({ offset: 80 });
      const el = document.querySelector<HTMLElement>('.rvListenPrompt');
      expect(el?.style.getPropertyValue('--rv-listen-offset')).toBe('80px');
    });

    it('should use custom renderer', () => {
      const renderPopup = (onAllow: () => void, onDeny: () => void) => {
        const el = document.createElement('div');
        el.className = 'custom-popup';
        const allowBtn = document.createElement('button');
        allowBtn.className = 'custom-allow';
        allowBtn.onclick = onAllow;
        const denyBtn = document.createElement('button');
        denyBtn.className = 'custom-deny';
        denyBtn.onclick = onDeny;
        el.appendChild(allowBtn);
        el.appendChild(denyBtn);
        return el;
      };

      popup.showPopup({ renderPopup });
      expect(document.querySelector('.custom-popup')).not.toBeNull();
      expect(popup.isShowing()).toBe(true);

      // Clicking allow should trigger handleResponse
      const allowBtn = document.querySelector('.custom-allow') as HTMLElement;
      allowBtn.click();
      expect(popup.speechAllowedByUser).toBe(true);
      expect(mockOnResponse).toHaveBeenCalledWith(true);
      expect(popup.isShowing()).toBe(false);
    });

    it('should use custom renderer with deny', () => {
      const renderPopup = (_onAllow: () => void, onDeny: () => void) => {
        const el = document.createElement('div');
        el.className = 'custom-popup';
        const denyBtn = document.createElement('button');
        denyBtn.className = 'custom-deny';
        denyBtn.onclick = onDeny;
        el.appendChild(denyBtn);
        return el;
      };

      popup.showPopup({ renderPopup });
      const denyBtn = document.querySelector('.custom-deny') as HTMLElement;
      denyBtn.click();
      expect(popup.speechAllowedByUser).toBe(false);
      expect(mockOnResponse).toHaveBeenCalledWith(false);
    });

    it('should append custom renderer to custom container', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const renderPopup = () => {
        const el = document.createElement('div');
        el.className = 'custom-popup';
        return el;
      };

      popup.showPopup({ renderPopup, appendTo: container });
      expect(container.querySelector('.custom-popup')).not.toBeNull();
      container.remove();
    });
  });
});
