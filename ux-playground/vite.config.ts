import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  envPrefix: ['VITE_', 'OPENROUTER_', 'ANTHROPIC_', 'OPENAI_', 'AZURE_', 'GOOGLE_', 'DEEPSEEK_'],
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
  },
})
