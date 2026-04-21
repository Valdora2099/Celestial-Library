import { defaultGeometricFont, type Glyph } from '../fonts/geometricFont';
import type { CelestialEngine, EnginePlugin, Particle, TextObjectOptions, TextAnchor } from '../types';

interface CharacterState {
  key: string;
  glyph: Glyph;
  particles: Particle[];
  drawProgress: number;
}

interface DyingCharacter {
  glyph: Glyph;
  particles: Particle[];
  retractProgress: number;
}

interface TextItem {
  options: Required<Omit<TextObjectOptions, 'x' | 'y' | 'anchor'>> & Pick<TextObjectOptions, 'x' | 'y' | 'anchor'>;
  chars: CharacterState[];
  graveyard: DyingCharacter[];
}

export interface TextPluginOptions {
  font?: Record<string, Glyph>;
  drawSpeed?: number;
  retractSpeed?: number;
  wobbleAmount?: number;
  wobbleSpeed?: number;
}

const DEFAULT_DRAW_SPEED = 1.6;
const DEFAULT_RETRACT_SPEED = 2.4;

export class TextPlugin implements EnginePlugin {
  name = 'text-plugin';

  private readonly items = new Map<string, TextItem>();
  private readonly font: Record<string, Glyph>;
  private engine?: CelestialEngine;
  private readonly drawSpeed: number;
  private readonly retractSpeed: number;
  private readonly wobbleAmount: number;
  private readonly wobbleSpeed: number;
  private elapsed = 0;

  constructor(options: TextPluginOptions = {}) {
    this.font = options.font ?? defaultGeometricFont;
    this.drawSpeed = options.drawSpeed ?? DEFAULT_DRAW_SPEED;
    this.retractSpeed = options.retractSpeed ?? DEFAULT_RETRACT_SPEED;
    this.wobbleAmount = options.wobbleAmount ?? 2.4;
    this.wobbleSpeed = options.wobbleSpeed ?? 1.8;
  }

  onInit(engine: CelestialEngine): void {
    this.engine = engine;
    engine.text = {
      create: (options) => this.create(options),
      setText: (id, newText) => this.setText(id, newText),
      remove: (id) => this.remove(id)
    };
  }

  onResize(): void {
    this.layoutAll();
  }

  onUpdate(dt: number): void {
    this.elapsed += dt;
    if (!this.engine) return;

    for (const item of this.items.values()) {
      for (const ch of item.chars) {
        ch.drawProgress = Math.min(1, ch.drawProgress + dt * this.drawSpeed);
      }

      for (let i = item.graveyard.length - 1; i >= 0; i -= 1) {
        const dying = item.graveyard[i];
        dying.retractProgress -= dt * this.retractSpeed;
        if (dying.retractProgress <= 0) {
          this.engine.releaseParticles(dying.particles);
          item.graveyard.splice(i, 1);
        }
      }
    }

    this.layoutAll();
  }

  onRender(ctx: CanvasRenderingContext2D): void {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1;

    for (const item of this.items.values()) {
      for (const dying of item.graveyard) {
        this.drawEdges(ctx, dying.glyph, dying.particles, Math.max(0, dying.retractProgress));
      }

      for (const ch of item.chars) {
        this.drawEdges(ctx, ch.glyph, ch.particles, ch.drawProgress);
      }
    }
  }

  onDestroy(engine: CelestialEngine): void {
    for (const item of this.items.values()) {
      for (const ch of item.chars) {
        engine.releaseParticles(ch.particles);
      }
      for (const dying of item.graveyard) {
        engine.releaseParticles(dying.particles);
      }
    }
    this.items.clear();
    if (engine.text) {
      delete engine.text;
    }
  }

  create(options: TextObjectOptions): void {
    if (!this.engine) return;

    const normalized: TextItem['options'] = {
      id: options.id,
      text: options.text,
      x: options.x,
      y: options.y,
      anchor: options.anchor,
      size: options.size ?? 72,
      align: options.align ?? 'left',
      letterSpacing: options.letterSpacing ?? 10
    };

    this.remove(options.id);

    const chars = this.buildChars(normalized.text);
    const item: TextItem = { options: normalized, chars, graveyard: [] };
    this.items.set(normalized.id, item);
    this.layout(item);
  }

  setText(id: string, newText: string): void {
    if (!this.engine) return;
    const item = this.items.get(id);
    if (!item) return;

    const oldChars = item.chars;
    const merged: CharacterState[] = [];
    const newRaw = Array.from(newText);
    const max = Math.max(oldChars.length, newRaw.length);
    for (let i = 0; i < max; i += 1) {
      const oldChar = oldChars[i];
      const raw = newRaw[i];
      const nextKey = raw?.toUpperCase();

      if (!nextKey && oldChar) {
        item.graveyard.push({ glyph: oldChar.glyph, particles: oldChar.particles, retractProgress: 1 });
        continue;
      }

      if (!oldChar && nextKey) {
        const glyph = this.font[nextKey] ?? this.font['?'];
        const particles = this.engine.acquireParticles(glyph.v.length);
        merged.push({ key: nextKey, glyph, particles, drawProgress: 0 });
        continue;
      }

      if (!oldChar || !nextKey) {
        continue;
      }

      if (oldChar.key === nextKey) {
        merged.push(oldChar);
      } else {
        const glyph = this.font[nextKey] ?? this.font['?'];
        const particles = this.engine.acquireParticles(glyph.v.length);
        item.graveyard.push({ glyph: oldChar.glyph, particles: oldChar.particles, retractProgress: 1 });
        merged.push({ key: nextKey, glyph, particles, drawProgress: 0 });
      }
    }

    item.options.text = newText;
    item.chars = merged;
    this.layout(item);
  }

  remove(id: string): void {
    if (!this.engine) return;
    const existing = this.items.get(id);
    if (!existing) return;

    for (const ch of existing.chars) {
      this.engine.releaseParticles(ch.particles);
    }
    for (const dying of existing.graveyard) {
      this.engine.releaseParticles(dying.particles);
    }

    this.items.delete(id);
  }

  private buildChars(text: string): CharacterState[] {
    if (!this.engine) return [];
    const chars: CharacterState[] = [];

    for (const raw of text) {
      const key = raw.toUpperCase();
      const glyph = this.font[key] ?? this.font['?'];
      const particles = this.engine.acquireParticles(glyph.v.length);
      chars.push({ key, glyph, particles, drawProgress: 0 });
    }

    return chars;
  }

  private layoutAll(): void {
    for (const item of this.items.values()) {
      this.layout(item);
    }
  }

  private layout(item: TextItem): void {
    if (!this.engine) return;

    const size = item.options.size;
    const charWidth = size * 0.68;
    const charHeight = size;
    const spacing = item.options.letterSpacing;
    const totalWidth = Math.max(0, item.chars.length * charWidth + Math.max(0, item.chars.length - 1) * spacing);

    const anchored = this.resolveAnchor(item.options.anchor, totalWidth, charHeight);
    let startX = item.options.x ?? anchored.x;
    const startY = item.options.y ?? anchored.y;

    if (item.options.align === 'center') {
      startX -= totalWidth / 2;
    } else if (item.options.align === 'right') {
      startX -= totalWidth;
    }

    for (let i = 0; i < item.chars.length; i += 1) {
      const ch = item.chars[i];
      const charX = startX + i * (charWidth + spacing);

      for (let vi = 0; vi < ch.glyph.v.length; vi += 1) {
        const particle = ch.particles[vi];
        const [vx, vy] = ch.glyph.v[vi];
        const wobbleX = Math.sin(this.elapsed * this.wobbleSpeed + vi * 0.7 + i) * this.wobbleAmount;
        const wobbleY = Math.cos(this.elapsed * this.wobbleSpeed * 1.1 + vi * 0.5 + i * 0.3) * this.wobbleAmount;
        particle.targetX = charX + vx * charWidth + wobbleX;
        particle.targetY = startY + vy * charHeight + wobbleY;
      }
    }
  }

  private resolveAnchor(anchor: TextAnchor | undefined, totalWidth: number, charHeight: number): { x: number; y: number } {
    if (!this.engine) return { x: 0, y: 0 };

    const width = this.engine.width;
    const height = this.engine.height;

    switch (anchor) {
      case 'top-left':
        return { x: 24, y: 24 };
      case 'top-center':
        return { x: width / 2 - totalWidth / 2, y: 24 };
      case 'top-right':
        return { x: width - totalWidth - 24, y: 24 };
      case 'center-left':
        return { x: 24, y: (height - charHeight) / 2 };
      case 'center':
        return { x: width / 2 - totalWidth / 2, y: (height - charHeight) / 2 };
      case 'center-right':
        return { x: width - totalWidth - 24, y: (height - charHeight) / 2 };
      case 'bottom-left':
        return { x: 24, y: height - charHeight - 24 };
      case 'bottom-center':
        return { x: width / 2 - totalWidth / 2, y: height - charHeight - 24 };
      case 'bottom-right':
        return { x: width - totalWidth - 24, y: height - charHeight - 24 };
      default:
        return { x: 24, y: Math.max(24, (height - charHeight) / 2) };
    }
  }

  private drawEdges(ctx: CanvasRenderingContext2D, glyph: Glyph, particles: Particle[], progress: number): void {
    if (glyph.e.length === 0 || particles.length === 0 || progress <= 0) return;

    const clamped = Math.min(1, progress);
    const edgeLimit = clamped * glyph.e.length;

    for (let index = 0; index < glyph.e.length; index += 1) {
      if (index >= edgeLimit) break;
      const [aIndex, bIndex] = glyph.e[index];
      const a = particles[aIndex];
      const b = particles[bIndex];
      if (!a || !b) continue;

      const partial = Math.min(1, edgeLimit - index);
      const tx = a.x + (b.x - a.x) * partial;
      const ty = a.y + (b.y - a.y) * partial;

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
  }
}
