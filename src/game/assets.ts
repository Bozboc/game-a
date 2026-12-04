/** Every SVG in assets-src is bundled and rasterised by Phaser at ASSET_SCALE× so zoomed-in art stays sharp. */
const modules = import.meta.glob('/assets-src/{props,ui,tokens}/*.svg', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export const ASSET_SCALE = 3;

export const SVG_ASSETS: readonly { key: string; url: string }[] = Object.entries(modules).map(([path, url]) => ({
  key: (path.split('/').pop() ?? path).replace(/\.svg$/, ''),
  url,
}));
