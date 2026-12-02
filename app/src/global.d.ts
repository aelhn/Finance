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
    quotes: (ticker: string, range: '1mo' | '1y' | '5y' | '10y' | 'max', interval: '1d' | '1mo') => Promise<{ source: string; currency: string | null; points: [string, number][] }>
    onExternalChange: (cb: (text: string) => void) => () => void
  }
}
