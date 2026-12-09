// Where uploaded files live. Today a local folder; later (stage 10) it may be
// cloud storage, so the rest of the app only sees this interface.
//
// Files are addressed by the material ID, never by the original file name.
export interface FileStorage {
  // Fails if a file with this ID already exists.
  save(id: string, data: Uint8Array): Promise<void>;
  // Streams the file instead of loading it whole into memory. A web
  // ReadableStream goes straight into a Response body. Throws
  // FileNotFoundError (before any byte is sent) if there is no such file.
  read(id: string): Promise<ReadableStream<Uint8Array>>;
  // Does nothing if the file does not exist, so cleanup can always call it.
  delete(id: string): Promise<void>;
}

export class FileNotFoundError extends Error {
  constructor(id: string) {
    super(`Arquivo não encontrado: ${id}`);
    this.name = "FileNotFoundError";
  }
}

export class HardLinksNotSupportedError extends Error {
  constructor(dir: string) {
    super(
      `O sistema de arquivos da pasta "${dir}" não suporta hard links, que o ` +
        "Salvaí usa para gravar arquivos com segurança. Use uma pasta num " +
        "disco com ext4, btrfs, XFS, APFS ou NTFS (FAT e exFAT, comuns em " +
        "pendrives, não servem) e ajuste DATA_DIR no .env.",
    );
    this.name = "HardLinksNotSupportedError";
  }
}
