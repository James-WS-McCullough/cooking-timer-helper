<script setup lang="ts">
// Christmas snow (see lib/festive.ts): a fixed layer behind the whole page, so it drifts
// past the gaps between cards and never over a button. Pure CSS: each flake falls (outer)
// and sways (inner) on the compositor. Hidden for anyone who prefers reduced motion.

const FLAKES = 28
const random = (min: number, max: number) => min + Math.random() * (max - min)
const flakes = Array.from({ length: FLAKES }, () => {
  const fall = random(10, 20)
  return {
    left: `${random(0, 100)}%`,
    size: `${random(3, 7)}px`,
    opacity: random(0.35, 0.85).toFixed(2),
    fall: `${fall}s`,
    delay: `${-random(0, fall)}s`, // already mid-fall, so the screen isn't empty at first
    sway: `${random(3, 6)}s`,
  }
})
</script>

<template>
  <div class="snow" aria-hidden="true">
    <span
      v-for="(f, i) in flakes"
      :key="i"
      class="flake"
      :style="{ left: f.left, animationDuration: f.fall, animationDelay: f.delay }"
    >
      <span
        class="dot"
        :style="{ width: f.size, height: f.size, opacity: f.opacity, animationDuration: f.sway }"
      />
    </span>
  </div>
</template>

<style scoped>
.snow {
  position: fixed;
  inset: 0;
  z-index: -1; /* above the page's background, beneath everything on it */
  overflow: hidden;
  pointer-events: none;
}

.flake {
  position: absolute;
  top: 0;
  animation: fall linear infinite;
  will-change: transform;
}

.dot {
  display: block;
  border-radius: 50%;
  background: #fff;
  animation: sway ease-in-out infinite alternate;
}

/* White on cream would vanish: a faint rim gives each flake an edge. */
:root[data-theme='light'] .dot {
  box-shadow: 0 0 0 1px var(--border);
}

@keyframes fall {
  from {
    transform: translateY(-10px);
  }
  to {
    transform: translateY(calc(100vh + 10px));
  }
}

@keyframes sway {
  from {
    transform: translateX(-12px);
  }
  to {
    transform: translateX(12px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .snow {
    display: none;
  }
}
</style>
