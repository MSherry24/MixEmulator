export {};

declare global {
  interface Window {
    fileAPI?: {
      openFile(): Promise<{ content: string; filePath: string } | null>;
      saveFile(content: string, filePath?: string): Promise<string | null>;
    };
  }
}
