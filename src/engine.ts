import type { CelestialEngine as ICelestialEngine, CelestialEngineOptions, EngineMode, EnginePlugin, Particle, TextController } from './types';

const DEFAULTS: Required<Pick<CelestialEngineOptions, 'mode' | 'particleCount' | 'pauseWhenHidden' | 'overlayZIndex'>> = {
  mode: 'embedded',
  particleCount: 700,
  pauseWhenHidden: true,
  overlayZIndex: 1000
};

export class CelestialEngine implements ICelestialEngine {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly particles: Particle[] = [];

  private readonly options: CelestialEngineOptions;
  private plugins: EnginePlugin[] = [];
  private embeddedContainer?: HTMLElement;
  private hostRoot: HTMLElement;
  private overlayRoot?: HTMLElement;
  private resizeObserver?: ResizeObserver;
  private mode: EngineMode;
  private widthValue = 0;
  private heightValue = 0;
  private rafId = 0;
  private maxFPS?: number;
  private frameInterval = 0;
  private lastFrame = 0;
  private lastTick = 0;
  private paused = false;
  private hiddenHandler?: () => void;
  private fullscreenResizeHandler?: () => void;
  private destroyed = false;

  text?: TextController;

  constructor(options: CelestialEngineOptions) {
    this.options = options;
    this.mode = options.mode ?? DEFAULTS.mode;
    this.maxFPS = options.maxFPS;
    this.frameInterval = this.maxFPS ? 1000 / this.maxFPS : 0;

    this.embeddedContainer = options.container;
    if (this.mode === 'embedded' && !this.embeddedContainer) {
      throw new Error('Embedded mode requires a container element.');
    }

    this.hostRoot = document.createElement('div');
    this.hostRoot.style.position = 'relative';
    this.hostRoot.style.width = '100%';
    this.hostRoot.style.height = '100%';
    this.hostRoot.style.overflow = 'hidden';

    this.canvas = document.createElement('canvas');
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.canvas.style.pointerEvents = 'none';

    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('Unable to acquire 2D context');
    }
    this.ctx = context;

    this.hostRoot.appendChild(this.canvas);
    this.mountForMode(this.mode);

    this.seedParticles(options.particleCount ?? DEFAULTS.particleCount);
    this.setupVisibilityPause(options.pauseWhenHidden ?? DEFAULTS.pauseWhenHidden);

    for (const plugin of options.plugins ?? []) {
      this.registerPlugin(plugin);
    }

    this.startLoop();
  }

  get width(): number {
    return this.widthValue;
  }

  get height(): number {
    return this.heightValue;
  }

  registerPlugin(plugin: EnginePlugin): void {
    this.plugins.push(plugin);
    plugin.onInit?.(this);
    plugin.onResize?.(this);
  }

  setMode(mode: EngineMode): void {
    if (this.mode === mode || this.destroyed) return;
    this.unmountModeBindings();
    this.mode = mode;
    this.mountForMode(mode);
    this.notifyResize();
  }

  enterFullscreen(): void {
    this.setMode('fullscreen');
  }

  exitFullscreen(): void {
    if (!this.embeddedContainer) {
      throw new Error('Cannot exit fullscreen without an embedded container.');
    }
    this.setMode('embedded');
  }

  acquireParticles(count: number): Particle[] {
    if (count <= 0 || this.particles.length === 0) {
      return [];
    }

    const picked: Particle[] = [];
    for (let i = 0; i < this.particles.length && picked.length < count; i += 1) {
      const particle = this.particles[i];
      if (!particle.assigned) {
        particle.assigned = true;
        picked.push(particle);
      }
    }

    while (picked.length < count) {
      const fallback = this.particles[(Math.random() * this.particles.length) | 0];
      if (!picked.includes(fallback)) {
        fallback.assigned = true;
        picked.push(fallback);
      }
    }

    return picked;
  }

  releaseParticles(particles: Particle[]): void {
    for (const particle of particles) {
      particle.assigned = false;
      particle.targetX = particle.x;
      particle.targetY = particle.y;
      particle.vx = (Math.random() - 0.5) * 30;
      particle.vy = (Math.random() - 0.5) * 30;
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    cancelAnimationFrame(this.rafId);
    this.unmountModeBindings();

    if (this.hiddenHandler) {
      document.removeEventListener('visibilitychange', this.hiddenHandler);
      this.hiddenHandler = undefined;
    }

    for (const plugin of this.plugins) {
      plugin.onDestroy?.(this);
    }
    this.plugins = [];

    this.overlayRoot?.remove();
    this.overlayRoot = undefined;
    this.hostRoot.remove();
  }

  private startLoop(): void {
    this.lastTick = performance.now();
    this.lastFrame = this.lastTick;

    const tick = (now: number): void => {
      if (this.destroyed) return;

      this.rafId = requestAnimationFrame(tick);
      if (this.paused) {
        this.lastTick = now;
        this.lastFrame = now;
        return;
      }

      if (this.frameInterval && now - this.lastFrame < this.frameInterval) {
        return;
      }

      const dt = Math.min(0.1, (now - this.lastTick) / 1000);
      this.lastTick = now;
      this.lastFrame = now;

      this.updateParticles(dt);
      for (const plugin of this.plugins) {
        plugin.onUpdate?.(dt, this);
      }

      this.ctx.clearRect(0, 0, this.widthValue, this.heightValue);
      this.renderParticles();
      for (const plugin of this.plugins) {
        plugin.onRender?.(this.ctx, this);
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private setupVisibilityPause(enabled: boolean): void {
    if (!enabled) return;
    this.hiddenHandler = () => {
      this.paused = document.hidden;
      if (!document.hidden) {
        this.lastTick = performance.now();
        this.lastFrame = this.lastTick;
      }
    };
    document.addEventListener('visibilitychange', this.hiddenHandler);
  }

  private mountForMode(mode: EngineMode): void {
    if (mode === 'fullscreen') {
      const overlay = document.createElement('div');
      overlay.style.position = 'fixed';
      overlay.style.inset = '0';
      overlay.style.pointerEvents = 'none';
      overlay.style.zIndex = String(this.options.overlayZIndex ?? DEFAULTS.overlayZIndex);
      overlay.appendChild(this.hostRoot);
      document.body.appendChild(overlay);
      this.overlayRoot = overlay;

      this.fullscreenResizeHandler = () => this.notifyResize();
      window.addEventListener('resize', this.fullscreenResizeHandler);
      this.notifyResize();
      return;
    }

    if (!this.embeddedContainer) {
      throw new Error('Embedded mode requires a container element.');
    }

    this.embeddedContainer.appendChild(this.hostRoot);
    this.resizeObserver = new ResizeObserver(() => this.notifyResize());
    this.resizeObserver.observe(this.embeddedContainer);
    this.notifyResize();
  }

  private unmountModeBindings(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;

    if (this.fullscreenResizeHandler) {
      window.removeEventListener('resize', this.fullscreenResizeHandler);
      this.fullscreenResizeHandler = undefined;
    }

    this.overlayRoot?.remove();
    this.overlayRoot = undefined;
    this.hostRoot.remove();
  }

  private notifyResize(): void {
    if (this.mode === 'fullscreen') {
      this.widthValue = Math.max(1, Math.floor(window.innerWidth));
      this.heightValue = Math.max(1, Math.floor(window.innerHeight));
    } else {
      const rect = this.embeddedContainer?.getBoundingClientRect();
      this.widthValue = Math.max(1, Math.floor(rect?.width ?? 1));
      this.heightValue = Math.max(1, Math.floor(rect?.height ?? 1));
    }

    this.canvas.width = this.widthValue;
    this.canvas.height = this.heightValue;

    for (const plugin of this.plugins) {
      plugin.onResize?.(this);
    }
  }

  private seedParticles(count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        x: Math.random() * Math.max(1, this.widthValue || 1),
        y: Math.random() * Math.max(1, this.heightValue || 1),
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        radius: Math.random() * 1.2 + 0.4,
        assigned: false,
        targetX: 0,
        targetY: 0
      });
    }
  }

  private updateParticles(dt: number): void {
    const w = this.widthValue;
    const h = this.heightValue;

    for (const particle of this.particles) {
      if (particle.assigned) {
        particle.vx += (particle.targetX - particle.x) * 12 * dt;
        particle.vy += (particle.targetY - particle.y) * 12 * dt;
        particle.vx *= 0.85;
        particle.vy *= 0.85;
      }

      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;

      if (!particle.assigned) {
        if (particle.x < 0 || particle.x > w) particle.vx *= -1;
        if (particle.y < 0 || particle.y > h) particle.vy *= -1;
        particle.x = Math.max(0, Math.min(w, particle.x));
        particle.y = Math.max(0, Math.min(h, particle.y));
      }
    }
  }

  private renderParticles(): void {
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    for (const particle of this.particles) {
      this.ctx.globalAlpha = particle.assigned ? 1 : 0.45;
      this.ctx.beginPath();
      this.ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.globalAlpha = 1;
  }
}
