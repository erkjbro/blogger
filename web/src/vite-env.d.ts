/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set to "false" to hide the seeded demo-account hint on the login page. */
  readonly VITE_DEMO_HINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
