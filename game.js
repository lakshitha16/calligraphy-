(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    lastTime: 0,
    grainPattern: null,
  };

  /**
   * Creates an offscreen tileable parchment grain pattern.
   */
  function createParchmentGrain() {
    const tile = document.createElement("canvas");
    tile.width = 160;
    tile.height = 160;
    const tCtx = tile.getContext("2d");

    for (let i = 0; i < 900; i++) {
      const x = Math.random() * tile.width;
      const y = Math.random() * tile.height;
      const alpha = Math.random() * 0.035;
      tCtx.fillStyle = Math.random() > 0.5
        ? `rgba(110, 78, 42, ${alpha})`
        : `rgba(255, 250, 238, ${alpha})`;
      tCtx.fillRect(x, y, 1.5, 1.5);
    }

    return ctx.createPattern(tile, "repeat");
  }

  /**
   * Resizes the canvas to match its CSS box while scaling for devicePixelRatio.
   */
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = rect.width;
    state.height = rect.height;

    canvas.width = Math.round(rect.width * state.dpr);
    canvas.height = Math.round(rect.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  /**
   * Draws the parchment studio background, vignette, and subtle studio framing.
   */
  function drawParchmentBackground() {
    const { width, height } = state;

    // Base warm parchment gradient
    const baseGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      Math.min(width, height) * 0.1,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.75
    );
    baseGrad.addColorStop(0, "#faf3e3");
    baseGrad.addColorStop(0.65, "#f1e4c9");
    baseGrad.addColorStop(1, "#e2cfa9");

    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle paper grain overlay
    if (state.grainPattern) {
      ctx.fillStyle = state.grainPattern;
      ctx.fillRect(0, 0, width, height);
    }

    // Soft studio edge vignette
    const vignette = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.35,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    vignette.addColorStop(0, "rgba(92, 62, 30, 0)");
    vignette.addColorStop(1, "rgba(82, 54, 24, 0.22)");

    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    // Delicate inner studio margin frame
    const margin = 24;
    ctx.strokeStyle = "rgba(116, 84, 48, 0.22)";
    ctx.lineWidth = 1;
    ctx.strokeRect(margin, margin, width - margin * 2, height - margin * 2);
  }

  function update(_dt) {
    // Game state updates will go here.
  }

  function render() {
    ctx.clearRect(0, 0, state.width, state.height);
    drawParchmentBackground();
  }

  function gameLoop(timestamp) {
    const dt = state.lastTime ? (timestamp - state.lastTime) / 1000 : 0;
    state.lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  function init() {
    state.grainPattern = createParchmentGrain();
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    requestAnimationFrame(gameLoop);
  }

  init();
})();
