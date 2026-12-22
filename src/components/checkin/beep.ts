/** Short beeps so the desk knows the result without looking. */
export function beep(ok: boolean) {
  try {
    const ctx = new AudioContext();
    const notes = ok ? [880, 1320] : [220, 180];
    notes.forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      o.type = ok ? "sine" : "square";
      g.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.12 + 0.11);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.12);
      o.stop(ctx.currentTime + i * 0.12 + 0.12);
    });
    setTimeout(() => ctx.close(), 600);
  } catch {
    /* audio not available */
  }
}
