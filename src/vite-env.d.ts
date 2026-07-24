/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 백엔드(Railway) 절대 URL. 로컬 dev는 비워두면 vite proxy 사용. */
  readonly VITE_API_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
