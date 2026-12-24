const getSeededRandom = (seed: number) => {
  return () => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };
};

/**
 * A story's own pastel gradient, seeded by its id so it is the same on every
 * screen. Shown in place of a missing or broken cover.
 */
export const generateUniqueGradient = (id: string | undefined) => {
  let hash = 0;
  for (let i = 0; i < (id?.length ?? 0); i++) {
    hash = id!.charCodeAt(i) + ((hash << 5) - hash);
  }

  const random = getSeededRandom(hash);

  const hue1 = Math.floor(random() * 360);
  const hue2 = (hue1 + 30 + Math.floor(random() * 60)) % 360;

  // Pastel, relaxing colors: high lightness, medium saturation
  const s1 = 60 + Math.floor(random() * 30);
  const s2 = 60 + Math.floor(random() * 30);
  const l1 = 80 + Math.floor(random() * 10);
  const l2 = 80 + Math.floor(random() * 10);

  const angle = 100 + Math.floor(random() * 80);

  return `linear-gradient(${angle}deg, hsl(${hue1}, ${s1}%, ${l1}%), hsl(${hue2}, ${s2}%, ${l2}%))`;
};
