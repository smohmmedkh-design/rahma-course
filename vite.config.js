import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  build: {
    rolldownOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        verify: fileURLToPath(new URL('./verify.html', import.meta.url)),
        register: fileURLToPath(new URL('./register.html', import.meta.url)),
        invitationPreview: fileURLToPath(new URL('./invitation-preview.html', import.meta.url))
      }
    }
  }
});
