import { FileNotFoundError, type FileStorage } from "../../src/storage/file-storage";

// FileStorage in memory, for tests that do not care about the disk.
export class MemoryStorage implements FileStorage {
  readonly files = new Map<string, Uint8Array>();

  async save(id: string, data: Uint8Array) {
    if (this.files.has(id)) throw new Error(`exists: ${id}`);
    this.files.set(id, data);
  }

  async read(id: string) {
    const data = this.files.get(id);
    if (!data) throw new FileNotFoundError(id);
    return new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(data.slice(0, 2));
        controller.enqueue(data.slice(2));
        controller.close();
      },
    });
  }

  async delete(id: string) {
    this.files.delete(id);
  }
}
