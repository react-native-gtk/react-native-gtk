// The screenshot tests' references, which the home page and the API reference show.
const screenshots = import.meta.glob<{default: ImageMetadata}>('../assets/screenshots/*.png', {
  eager: true,
});

export function screenshot(name: string): ImageMetadata {
  const image = screenshots[`../assets/screenshots/${name}.png`];
  if (image == null) {
    throw new Error(`No screenshot test named ${name}`);
  }
  return image.default;
}
