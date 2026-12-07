// Keyboard + mouse state. The game only cares about a handful of actions, so
// this module keeps raw key state and turns key events into one-shot actions.

const MOVE_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
]);

const ACTION_KEYS = new Set(['Space', 'KeyK', 'KeyX', 'KeyJ', 'ShiftLeft', 'ShiftRight', 'Escape', 'KeyP', 'KeyR', 'Enter']);

export class Input {
  constructor(canvas, onFirstInput) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 640, y: 440, inside: false, moved: false };
    this.click = null;
    this.first = false;
    this.onFirstInput = onFirstInput;

    addEventListener('keydown', (e) => {
      if (MOVE_KEYS.has(e.code) || ACTION_KEYS.has(e.code)) e.preventDefault();
      this.awake();
      this.keys.add(e.code);
      if (!e.repeat) this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    addEventListener('blur', () => {
      this.keys.clear();
      this.pressed.clear();
    });
    canvas.addEventListener('mousemove', (e) => {
      this.setMouse(e);
      this.mouse.inside = true;
      this.mouse.moved = true;
    });
    canvas.addEventListener('mouseleave', () => {
      this.mouse.inside = false;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.awake();
      this.setMouse(e);
      this.click = { x: this.mouse.x, y: this.mouse.y };
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length > 0) {
        this.awake();
        const t = e.touches[0];
        this.setMouse(t);
        this.click = { x: this.mouse.x, y: this.mouse.y, touch: true };
      }
    }, { passive: true });
  }

  awake() {
    if (this.first) return;
    this.first = true;
    this.onFirstInput?.();
  }

  setMouse(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = (e.clientX - r.left) * (this.canvas.width / r.width);
    this.mouse.y = (e.clientY - r.top) * (this.canvas.height / r.height);
  }

  down(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  hit(...codes) {
    return codes.some((c) => this.pressed.has(c));
  }

  // Like hit(), but removes the key so a fixed-timestep frame cannot fire an
  // action (shoot, pass, pause) more than once.
  take(...codes) {
    let found = false;
    for (const c of codes) {
      if (this.pressed.delete(c)) found = true;
    }
    return found;
  }

  consumeClick() {
    const c = this.click;
    this.click = null;
    return c;
  }

  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('KeyA', 'ArrowLeft')) x -= 1;
    if (this.down('KeyD', 'ArrowRight')) x += 1;
    if (this.down('KeyW', 'ArrowUp')) y -= 1;
    if (this.down('KeyS', 'ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  sprinting() {
    return this.down('ShiftLeft', 'ShiftRight');
  }

  endFrame() {
    this.pressed.clear();
    this.click = null;
  }
}