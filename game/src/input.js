// Keyboard input: arrows and WASD to drive, R to restart, P to pause, M to mute,
// Enter to start. The game also listens for the first key or click so the audio
// engine can start inside a user gesture.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.unlocked = false;
    this.attract = null; // { up, down, steer } while a staged scene drives itself
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.keys.add(e.key.toLowerCase());
      this.pressed.add(e.key.toLowerCase());
      this.unlocked = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('pointerdown', () => { this.unlocked = true; });
    window.addEventListener('blur', () => this.keys.clear());
  }

  get up() { return this.attract ? this.attract.up : (this.keys.has('arrowup') || this.keys.has('w')); }
  get down() { return this.attract ? this.attract.down : (this.keys.has('arrowdown') || this.keys.has('s')); }
  get left() { return this.attract ? this.attract.steer < -0.08 : (this.keys.has('arrowleft') || this.keys.has('a')); }
  get right() { return this.attract ? this.attract.steer > 0.08 : (this.keys.has('arrowright') || this.keys.has('d')); }
  get steer() { return (this.right ? 1 : 0) - (this.left ? 1 : 0); }

  // True once for the frame the key went down.
  wasPressed(key) {
    return this.pressed.has(key.toLowerCase());
  }

  endFrame() {
    this.pressed.clear();
  }
}
