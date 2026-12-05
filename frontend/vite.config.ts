import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [
    VitePWA({
      registerType: "prompt",
      injectRegister: "auto",
      devOptions: {
        enabled: true,
      },
      includeAssets: [
        "icons/favicon.ico",
        "icons/favicon-32x32.png",
        "icons/favicon-16x16.png",
        "icons/apple-touch-icon.png",
      ],
      manifest: {
        id: "/",
        name: "Finance Control",
        short_name: "Finance",
        description: "Controle financeiro pessoal",
        lang: "pt-BR",
        background_color: "#070a09",
        theme_color: "#2dbe67",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        icons: [
          {
            src: "/icons/icon-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icons/icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icons/maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    watch: {
      usePolling: process.env.VITE_USE_POLLING === "true",
    },
  },
});
