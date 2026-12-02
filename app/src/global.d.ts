// API exposée par electron/preload.cjs (absente dans un simple navigateur).
interface Window {
  finance?: {
    load: () => Promise<{ path: string; text: string | null }>
    save: (text: string) => Promise<void>
    openPath: (p: string) => Promise<string>
    backups: () => Promise<{ dir: string; files: string[] }>
    backupNow: () => Promise<string | null>
    restore: (name: string) => Promise<boolean>
    addPiece: (name: string, bytes: Uint8Array) => Promise<string> // copie dans pieces, renvoie le nom retenu
    openPiece: (name: string) => Promise<string>
    onExternalChange: (cb: (text: string) => void) => () => void
  }
}
