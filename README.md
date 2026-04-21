# Celestial Library

Framework-agnostic starfield animation engine for production web apps.

## Features

- TypeScript npm package with ESM + CJS + type declarations
- Safe embedding by default (no global CSS/body mutations)
- Embedded and fullscreen canvas modes
- Plugin architecture with lifecycle hooks
- Built-in `TextPlugin` with multi-text API, edge draw animation, and retract-on-delete graveyard behavior

## Install

```bash
npm install @valdora2099/celestial-library
```

## Usage (embedded)

```ts
import { CelestialEngine, TextPlugin } from '@valdora2099/celestial-library';

const engine = new CelestialEngine({
  container: document.getElementById('hero')!,
  mode: 'embedded',
  particleCount: 800,
  plugins: [new TextPlugin()]
});

engine.text?.create({
  id: 'title',
  text: 'HELLO',
  anchor: 'center',
  size: 96,
  align: 'center'
});
```

## Usage (fullscreen)

```ts
engine.enterFullscreen();
// ...
engine.exitFullscreen();
```

## Multiple simultaneous texts

```ts
engine.text?.create({ id: 'a', text: 'TOP', anchor: 'top-center', size: 56, align: 'center' });
engine.text?.create({ id: 'b', text: 'BOTTOM', anchor: 'bottom-center', size: 48, align: 'center' });
engine.text?.setText('b', 'READY');
engine.text?.remove('a');
```

## Plugin registration

```ts
const plugin = {
  onUpdate(dt, engine) {
    // custom behavior
  }
};

engine.registerPlugin(plugin);
```

Plugin hooks:

- `onInit(engine)`
- `onResize(engine)`
- `onUpdate(dt, engine)`
- `onRender(ctx, engine)`
- `onDestroy(engine)`

## Text API

- `engine.text.create({ id, text, x/y or anchor, size, align, letterSpacing })`
- `engine.text.setText(id, newText)`
- `engine.text.remove(id)`

The default geometric font map is based on vector glyph concepts from the provided mock font data and can be replaced via `new TextPlugin({ font })`.

## Local demo

```bash
npm install
npm run dev
```

Then open the URL printed by Vite (default `http://localhost:5173`).

## Cleanup

```ts
engine.destroy();
```

`destroy()` removes observers/listeners, stops animation, releases particles, and removes managed DOM roots.
