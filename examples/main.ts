import { CelestialEngine, TextPlugin } from '../src';

const container = document.getElementById('scene') as HTMLElement;
const toggle = document.getElementById('toggle') as HTMLButtonElement;

const engine = new CelestialEngine({
  container,
  mode: 'embedded',
  particleCount: 900,
  plugins: [new TextPlugin()]
});

engine.text?.create({
  id: 'headline',
  text: 'CELESTIAL',
  anchor: 'center',
  y: 90,
  size: 92,
  align: 'center',
  letterSpacing: 16
});

engine.text?.create({
  id: 'subline',
  text: 'LIBRARY',
  anchor: 'center',
  y: 220,
  size: 58,
  align: 'center',
  letterSpacing: 12
});

let fullscreen = false;
toggle.addEventListener('click', () => {
  fullscreen = !fullscreen;
  if (fullscreen) {
    engine.enterFullscreen();
    toggle.textContent = 'Exit fullscreen';
  } else {
    engine.exitFullscreen();
    toggle.textContent = 'Toggle fullscreen';
  }
});
