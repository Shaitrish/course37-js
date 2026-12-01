import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', proxy: 'src/proxy/index.ts' },
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  target: 'es2020',
  splitting: false,
  treeshake: true,
});
