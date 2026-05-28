import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      lib: { entry: "electron/main.ts" },
      rollupOptions: { output: { entryFileNames: "index.js", format: "cjs" } },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      lib: { entry: "electron/preload.ts" },
      rollupOptions: { output: { entryFileNames: "index.js", format: "cjs" } },
    },
  },
  renderer: {
    root: ".",
    server: {
      port: 5173,
      strictPort: true,
    },
    build: {
      rollupOptions: {
        input: { index: "index.html" },
      },
    },
    plugins: [react()],
  },
});
