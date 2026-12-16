export class UI {
  constructor(handlers) {
    this.handlers = handlers;

    this.app = document.getElementById('app');
    this.loading = document.getElementById('loading');
    this.errorFallback = document.getElementById('errorFallback');

    this.playBtn = document.getElementById('playBtn');
    this.slider = document.getElementById('timeSlider');
    this.clockTime = document.getElementById('clockTime');
    this.clockPhase = document.getElementById('clockPhase');
    this.clockPhaseEn = document.getElementById('clockPhaseEn');
    this.dayCount = document.getElementById('dayCount');

    this.speedButtons = Array.from(document.querySelectorAll('#speedGroup button'));
    this.presetButtons = Array.from(document.querySelectorAll('.chip[data-preset]'));
    this.autoRotateBtn = document.getElementById('autoRotateBtn');
    this.hideUiBtn = document.getElementById('hideUiBtn');
    this.uiRestoreBtn = document.getElementById('uiRestore');

    this.scrubbing = false;
    this._lastMinute = -1;
    this._lastPhaseKey = '';
    this._lastMood = '';

    this._bindEvents();
    this.setPlaying(true);
  }

  _bindEvents() {
    // Release focus after pointer clicks so the Space shortcut keeps controlling playback,
    // while keyboard-activated buttons keep their natural focus + Space behavior.
    const releasePointerFocus = (event) => {
      if (event.detail > 0 && event.currentTarget instanceof HTMLElement) {
        event.currentTarget.blur();
      }
    };

    this.playBtn.addEventListener('click', (event) => {
      releasePointerFocus(event);
      this.handlers.onTogglePlay();
    });

    this.slider.addEventListener('pointerdown', () => {
      this.scrubbing = true;
    });
    const stopScrub = () => {
      this.scrubbing = false;
    };
    window.addEventListener('pointerup', stopScrub);
    window.addEventListener('pointercancel', stopScrub);
    window.addEventListener('blur', stopScrub);

    this.slider.addEventListener('input', () => {
      this.handlers.onTimeInput(parseFloat(this.slider.value));
    });

    this.slider.addEventListener('keydown', (event) => {
      if (event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') {
        this.scrubbing = false;
      }
    });

    for (const btn of this.speedButtons) {
      btn.addEventListener('click', (event) => {
        releasePointerFocus(event);
        this.handlers.onSpeedChange(Number(btn.dataset.speed));
      });
    }

    for (const btn of this.presetButtons) {
      btn.addEventListener('click', (event) => {
        releasePointerFocus(event);
        this.handlers.onPreset(btn.dataset.preset);
      });
    }

    this.autoRotateBtn.addEventListener('click', (event) => {
      releasePointerFocus(event);
      const next = !this.autoRotateBtn.classList.contains('active');
      this.handlers.onToggleAutoRotate(next);
    });

    this.hideUiBtn.addEventListener('click', () => {
      this.hideUiBtn.blur();
      this.setUIHidden(true);
    });

    this.uiRestoreBtn.addEventListener('click', () => {
      this.uiRestoreBtn.blur();
      this.setUIHidden(false);
    });
  }

  setPlaying(playing) {
    this.playBtn.dataset.playing = playing ? 'true' : 'false';
    this.playBtn.setAttribute('aria-label', playing ? '暂停昼夜流转' : '继续昼夜流转');
  }

  setSpeed(index) {
    this.speedButtons.forEach((btn, i) => {
      const active = i === index;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  setPresetActive(key) {
    this.presetButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === key);
    });
  }

  setAutoRotate(on) {
    this.autoRotateBtn.classList.toggle('active', on);
    this.autoRotateBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  setUIHidden(hidden) {
    this.app.classList.toggle('ui-hidden', hidden);
  }

  toggleUIHidden() {
    this.setUIHidden(!this.app.classList.contains('ui-hidden'));
  }

  setMood(mood) {
    if (mood === this._lastMood) return;
    this._lastMood = mood;
    this.app.dataset.mood = mood;
  }

  setDay(day) {
    if (this.dayCount) this.dayCount.textContent = String(day).padStart(2, '0');
  }

  updateTime(time, phase, mood) {
    const totalMinutes = Math.floor(time * 60 + 0.0001) % 1440;
    if (totalMinutes !== this._lastMinute) {
      this._lastMinute = totalMinutes;
      const hh = Math.floor(totalMinutes / 60);
      const mm = totalMinutes % 60;
      const text = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      this.clockTime.textContent = text;
      this.slider.setAttribute('aria-valuetext', text);
    }

    if (phase.zh !== this._lastPhaseKey) {
      this._lastPhaseKey = phase.zh;
      this.clockPhase.textContent = phase.zh;
      this.clockPhaseEn.textContent = phase.en;
    }

    this.setMood(mood);

    if (!this.scrubbing) {
      const value = time.toFixed(2);
      if (this.slider.value !== value) this.slider.value = value;
    }
  }

  setReady() {
    if (!this.loading) return;
    this.loading.classList.add('done');
    window.setTimeout(() => {
      if (this.loading && this.loading.parentNode) this.loading.parentNode.removeChild(this.loading);
      this.loading = null;
    }, 1100);
  }

  showError() {
    if (this.errorFallback) this.errorFallback.hidden = false;
    if (this.loading) {
      this.loading.classList.add('done');
    }
  }
}
