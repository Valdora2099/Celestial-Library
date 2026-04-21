export type EngineMode = 'embedded' | 'fullscreen';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  assigned: boolean;
  targetX: number;
  targetY: number;
}

export interface EnginePlugin {
  name?: string;
  onInit?(engine: CelestialEngine): void;
  onResize?(engine: CelestialEngine): void;
  onUpdate?(dt: number, engine: CelestialEngine): void;
  onRender?(ctx: CanvasRenderingContext2D, engine: CelestialEngine): void;
  onDestroy?(engine: CelestialEngine): void;
}

export interface CelestialEngineOptions {
  container?: HTMLElement;
  mode?: EngineMode;
  particleCount?: number;
  maxFPS?: number;
  pauseWhenHidden?: boolean;
  plugins?: EnginePlugin[];
  overlayZIndex?: number;
}

export type TextAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface TextObjectOptions {
  id: string;
  text: string;
  x?: number;
  y?: number;
  anchor?: TextAnchor;
  size?: number;
  align?: CanvasTextAlign;
  letterSpacing?: number;
}

export interface TextController {
  create(options: TextObjectOptions): void;
  setText(id: string, newText: string): void;
  remove(id: string): void;
}

export interface CelestialEngine {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly particles: Particle[];
  text?: TextController;
  registerPlugin(plugin: EnginePlugin): void;
  setMode(mode: EngineMode): void;
  enterFullscreen(): void;
  exitFullscreen(): void;
  acquireParticles(count: number): Particle[];
  releaseParticles(particles: Particle[]): void;
  destroy(): void;
}
