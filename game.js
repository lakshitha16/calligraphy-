(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const INK_PALETTE = {
    sumi: { name: "Sumi", element: "Earth", color: "#1e1a17", glow: "rgba(30, 26, 23, 0.22)" },
    vermilion: { name: "Vermilion", element: "Fire", color: "#a83226", glow: "rgba(168, 50, 38, 0.26)" },
    indigo: { name: "Indigo", element: "Water", color: "#25415e", glow: "rgba(37, 65, 94, 0.26)" },
    verdigris: { name: "Verdigris", element: "Air", color: "#2b6e58", glow: "rgba(43, 110, 88, 0.26)" },
    ochre: { name: "Ochre", element: "Aether", color: "#c49234", glow: "rgba(196, 146, 52, 0.28)" },
  };

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    lastTime: 0,
    time: 0,
    grainPattern: null,
    activeInk: "sumi",
    calibrationPulse: 0,
  };

  function createParchmentGrain() {
    const tile = document.createElement("canvas");
    tile.width = 160;
    tile.height = 160;
    const tCtx = tile.getContext("2d");

    for (let i = 0; i < 950; i++) {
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
   * Draws the scroll parchment background with wooden scroll rods and ruled guidelines.
   */
  function drawScrollParchment() {
    const { width, height } = state;

    const baseGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      Math.min(width, height) * 0.12,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    baseGrad.addColorStop(0, "#faf3e3");
    baseGrad.addColorStop(0.65, "#f1e4c9");
    baseGrad.addColorStop(1, "#dfc89e");

    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, width, height);

    if (state.grainPattern) {
      ctx.fillStyle = state.grainPattern;
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle calligraphy guide lines
    ctx.strokeStyle = "rgba(92, 61, 36, 0.08)";
    ctx.lineWidth = 1;
    const step = 48;
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(width - 36, y);
      ctx.stroke();
    }

    // Left & right scroll rods
    const rodWidth = 14;
    [0, width - rodWidth].forEach((x) => {
      const rodGrad = ctx.createLinearGradient(x, 0, x + rodWidth, 0);
      rodGrad.addColorStop(0, "#3b2818");
      rodGrad.addColorStop(0.5, "#6b4a2b");
      rodGrad.addColorStop(1, "#2a1b10");
      ctx.fillStyle = rodGrad;
      ctx.fillRect(x, 0, rodWidth, height);

      // Brass end-caps
      ctx.fillStyle = "#b89146";
      ctx.fillRect(x - 1, 8, rodWidth + 2, 10);
      ctx.fillRect(x - 1, height - 18, rodWidth + 2, 10);
    });

    // Inner studio frame
    ctx.strokeStyle = "rgba(92, 61, 36, 0.25)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(28, 16, width - 56, height - 32);
  }

  /**
   * Draws the central brass-and-prism spectroscope machine and spectral beam.
   */
  function drawSpectroscopeMachine() {
    const cx = state.width * 0.5;
    const cy = state.height * 0.46;
    const active = INK_PALETTE[state.activeInk];
    const pulse = 1 + Math.sin(state.time * 2.4) * 0.03 + state.calibrationPulse * 0.08;

    // Spectral refraction rays
    const rayColors = [
      INK_PALETTE.vermilion.color,
      INK_PALETTE.ochre.color,
      INK_PALETTE.verdigris.color,
      INK_PALETTE.indigo.color,
    ];
    rayColors.forEach((col, i) => {
      const angle = -0.35 + i * 0.23;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      const beamGrad = ctx.createLinearGradient(0, 0, 170 * pulse, 0);
      beamGrad.addColorStop(0, col);
      beamGrad.addColorStop(1, "rgba(250, 243, 227, 0)");
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(26, 0);
      ctx.lineTo(175 * pulse, 0);
      ctx.stroke();
      ctx.restore();
    });

    // Outer brass dial ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = "#8a682e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.stroke();

    // Calibration ticks
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const inner = i % 3 === 0 ? 58 : 62;
      ctx.strokeStyle = "rgba(92, 61, 36, 0.55)";
      ctx.lineWidth = i % 3 === 0 ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * 68, Math.sin(a) * 68);
      ctx.stroke();
    }

    // Optical prism housing
    ctx.fillStyle = active.glow;
    ctx.beginPath();
    ctx.arc(0, 0, 44 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 252, 245, 0.78)";
    ctx.strokeStyle = active.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(28, 22);
    ctx.lineTo(-28, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rotating spectroscope needle
    const needleAngle = Math.sin(state.time * 1.1) * 0.45 - Math.PI / 2;
    ctx.strokeStyle = INK_PALETTE.vermilion.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(needleAngle) * 52, Math.sin(needleAngle) * 52);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draws elemental calligraphy symbols around the spectroscope.
   */
  function drawElementalSymbols() {
    const cx = state.width * 0.5;
    const cy = state.height * 0.46;
    const radius = Math.min(state.width, state.height) * 0.34;

    const elements = [
      { key: "vermilion", label: "FIRE", angle: -Math.PI * 0.75 },
      { key: "indigo", label: "WATER", angle: -Math.PI * 0.25 },
      { key: "verdigris", label: "AIR", angle: Math.PI * 0.25 },
      { key: "sumi", label: "EARTH", angle: Math.PI * 0.75 },
    ];

    elements.forEach((el) => {
      const x = cx + Math.cos(el.angle) * radius;
      const y = cy + Math.sin(el.angle) * radius * 0.75;
      const ink = INK_PALETTE[el.key];
      const isSelected = state.activeInk === el.key;

      ctx.save();
      ctx.translate(x, y);

      ctx.fillStyle = isSelected ? ink.glow : "rgba(250, 243, 227, 0.7)";
      ctx.strokeStyle = ink.color;
      ctx.lineWidth = isSelected ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Elemental alchemical triangle
      ctx.beginPath();
      if (el.label === "FIRE" || el.label === "AIR") {
        ctx.moveTo(0, -11);
        ctx.lineTo(10, 8);
        ctx.lineTo(-10, 8);
      } else {
        ctx.moveTo(0, 11);
        ctx.lineTo(10, -8);
        ctx.lineTo(-10, -8);
      }
      ctx.closePath();
      ctx.stroke();

      if (el.label === "AIR" || el.label === "EARTH") {
        ctx.beginPath();
        ctx.moveTo(-9, 1);
        ctx.lineTo(9, 1);
        ctx.stroke();
      }

      ctx.fillStyle = ink.color;
      ctx.font = "bold 10px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText(el.label, 0, 40);

      ctx.restore();
    });
  }

  function update(dt) {
    state.time += dt;
    if (state.calibrationPulse > 0) {
      state.calibrationPulse = Math.max(0, state.calibrationPulse - dt * 1.8);
    }
  }

  function render() {
    ctx.clearRect(0, 0, state.width, state.height);
    drawScrollParchment();
    drawElementalSymbols();
    drawSpectroscopeMachine();
  }

  function gameLoop(timestamp) {
    const dt = state.lastTime ? (timestamp - state.lastTime) / 1000 : 0;
    state.lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(gameLoop);
  }

  function bindUI() {
    const swatches = document.querySelectorAll(".ink-swatch");
    const spectrumValue = document.getElementById("spectrumValue");
    const resonanceValue = document.getElementById("resonanceValue");
    const calibrateBtn = document.getElementById("calibrateBtn");
    const resetBtn = document.getElementById("resetBtn");

    swatches.forEach((btn) => {
      btn.addEventListener("click", () => {
        swatches.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.activeInk = btn.dataset.element;
        spectrumValue.textContent = INK_PALETTE[state.activeInk].name;
      });
    });

    calibrateBtn.addEventListener("click", () => {
      state.calibrationPulse = 1;
      resonanceValue.textContent = `${Math.floor(82 + Math.random() * 17)}%`;
    });

    resetBtn.addEventListener("click", () => {
      state.activeInk = "sumi";
      state.calibrationPulse = 0;
      swatches.forEach((b) => b.classList.toggle("active", b.dataset.element === "sumi"));
      spectrumValue.textContent = INK_PALETTE.sumi.name;
      resonanceValue.textContent = "84%";
    });
  }

  function init() {
    state.grainPattern = createParchmentGrain();
    resizeCanvas();
    bindUI();
    window.addEventListener("resize", resizeCanvas);
    requestAnimationFrame(gameLoop);
  }

  init();
})();
