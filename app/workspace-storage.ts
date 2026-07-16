/**
 * Local-first persistence for a Lattice workspace.
 *
 * Workspace JSON and binary attachments intentionally live in separate
 * IndexedDB object stores. This keeps ordinary edits cheap and avoids the
 * browser quota/serialization problems caused by putting data URLs in the
 * workspace document.
 */

export const LATTICE_PORTABLE_FORMAT = "lattice-workspace" as const;
export const LATTICE_JSON_MIME = "application/x-lattice+json";
export const LATTICE_GZIP_MIME = "application/x-lattice+gzip";
export const DEFAULT_DATABASE_NAME = "lattice-workspace";
export const DEFAULT_WORKSPACE_KEY = "active";
export const LEGACY_WORKSPACE_KEY = "lattice-v1-workspace";

const DATABASE_VERSION = 1;
const WORKSPACES_STORE = "workspaces";
const ATTACHMENTS_STORE = "attachments";
const GZIP_MAGIC = [0x1f, 0x8b] as const;

export type WorkspaceMigration<TWorkspace> = {
  from: number;
  to: number;
  migrate: (workspace: unknown) => TWorkspace | Promise<TWorkspace>;
};

export type DatabaseUpgrade = (context: {
  database: IDBDatabase;
  transaction: IDBTransaction;
  oldVersion: number;
  newVersion: number;
}) => void;

export type AttachmentWrite = {
  id: string;
  blob: Blob;
  name?: string;
  mime?: string;
  updatedAt?: string;
};

export type StoredAttachment = {
  id: string;
  blob: Blob;
  name: string;
  mime: string;
  size: number;
  updatedAt: string;
};

export type AttachmentMetadata = Omit<StoredAttachment, "blob">;

export type PortableAttachment = AttachmentMetadata & {
  dataUrl: string;
};

export type PortableWorkspace<TWorkspace> = {
  format: typeof LATTICE_PORTABLE_FORMAT;
  formatVersion: 1;
  schemaVersion: number;
  exportedAt: string;
  workspace: TWorkspace;
  attachments: PortableAttachment[];
};

export type WorkspaceLoadResult<TWorkspace> = {
  workspace: TWorkspace;
  source: "indexeddb" | "legacy-local-storage" | "fallback";
  migrated: boolean;
};

export type PortableImportResult<TWorkspace> = {
  workspace: TWorkspace;
  attachmentCount: number;
  migrated: boolean;
};

export type LegacyWorkspaceExtraction<TWorkspace> = {
  workspace: TWorkspace;
  attachments?: AttachmentWrite[];
};

export type WorkspaceStorageOptions<TWorkspace> = {
  /** Current version of the workspace JSON schema. */
  schemaVersion: number;
  databaseName?: string;
  /** IndexedDB structure version. Increase only when object stores/indexes change. */
  databaseVersion?: number;
  workspaceKey?: string;
  legacyStorageKey?: string;
  migrations?: WorkspaceMigration<TWorkspace>[];
  validate?: (workspace: unknown) => workspace is TWorkspace;
  /**
   * Converts the old localStorage shape and can extract embedded data URLs as
   * Blob attachments during the one-time migration.
   */
  extractLegacyWorkspace?: (
    workspace: unknown,
  ) => LegacyWorkspaceExtraction<TWorkspace> | Promise<LegacyWorkspaceExtraction<TWorkspace>>;
  onDatabaseUpgrade?: DatabaseUpgrade;
  indexedDB?: IDBFactory;
  legacyStorage?: Pick<Storage, "getItem" | "removeItem">;
};

export type ExportPortableOptions<TWorkspace> = {
  /** Export this document instead of loading the last saved document. */
  workspace?: TWorkspace;
  /** Export only these attachment IDs. The default exports every attachment. */
  attachmentIds?: Iterable<string>;
  pretty?: boolean;
};

export type ImportPortableOptions = {
  /** Clear existing attachments before importing. Defaults to true. */
  replaceAttachments?: boolean;
  /** Save the imported workspace and attachments. Defaults to true. */
  persist?: boolean;
};

type WorkspaceRecord = {
  key: string;
  schemaVersion: number;
  updatedAt: string;
  data: unknown;
};

export class WorkspaceStorageError extends Error {
  constructor(
    message: string,
    readonly code:
      | "unavailable"
      | "not-found"
      | "invalid-workspace"
      | "invalid-portable-file"
      | "missing-migration"
      | "database-error",
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "WorkspaceStorageError";
  }
}

export type WorkspaceStorage<TWorkspace> = ReturnType<typeof createWorkspaceStorage<TWorkspace>>;

const requestResult = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });

const transactionComplete = (transaction: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed"));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction was aborted"));
  });

const cloneWorkspace = <T>(workspace: T): T => {
  if (typeof structuredClone === "function") return structuredClone(workspace);
  return JSON.parse(JSON.stringify(workspace)) as T;
};

const defaultIndexedDB = (): IDBFactory | undefined =>
  typeof globalThis !== "undefined" ? globalThis.indexedDB : undefined;

const defaultLegacyStorage = (): Pick<Storage, "getItem" | "removeItem"> | undefined => {
  if (typeof globalThis === "undefined" || !("localStorage" in globalThis)) return undefined;
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
};

const normalizeAttachment = (attachment: AttachmentWrite): StoredAttachment => ({
  id: attachment.id,
  blob: attachment.blob,
  name: attachment.name ?? attachment.id,
  mime: attachment.mime || attachment.blob.type || "application/octet-stream",
  size: attachment.blob.size,
  updatedAt: attachment.updatedAt ?? new Date().toISOString(),
});

const attachmentMetadata = (attachment: StoredAttachment): AttachmentMetadata => ({
  id: attachment.id,
  name: attachment.name,
  mime: attachment.mime,
  size: attachment.size,
  updatedAt: attachment.updatedAt,
});

const assertAttachmentId = (id: string) => {
  if (!id.trim()) throw new WorkspaceStorageError("Attachment IDs cannot be empty", "database-error");
};

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return `data:${blob.type || "application/octet-stream"};base64,${btoa(binary)}`;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;,]*)(;base64)?,([\s\S]*)$/.exec(dataUrl);
  if (!match) throw new WorkspaceStorageError("Attachment contains an invalid data URL", "invalid-portable-file");

  const mime = match[1] || "application/octet-stream";
  try {
    if (match[2]) {
      const binary = atob(match[3].replace(/\s/g, ""));
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(match[3])], { type: mime });
  } catch (error) {
    throw new WorkspaceStorageError("Attachment data URL could not be decoded", "invalid-portable-file", {
      cause: error,
    });
  }
}

export function isPortableWorkspace(value: unknown): value is PortableWorkspace<unknown> {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<PortableWorkspace<unknown>>;
  return (
    candidate.format === LATTICE_PORTABLE_FORMAT &&
    candidate.formatVersion === 1 &&
    Number.isInteger(candidate.schemaVersion) &&
    typeof candidate.exportedAt === "string" &&
    "workspace" in candidate &&
    Array.isArray(candidate.attachments) &&
    candidate.attachments.every(
      (attachment) =>
        attachment &&
        typeof attachment.id === "string" &&
        typeof attachment.name === "string" &&
        typeof attachment.mime === "string" &&
        typeof attachment.dataUrl === "string",
    )
  );
}

const isGzip = (bytes: Uint8Array): boolean =>
  bytes.length >= GZIP_MAGIC.length && GZIP_MAGIC.every((byte, index) => bytes[index] === byte);

const gzipText = async (text: string): Promise<Blob> => {
  if (typeof CompressionStream === "undefined") {
    return new Blob([text], { type: LATTICE_JSON_MIME });
  }
  const compressed = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Blob([await new Response(compressed).arrayBuffer()], { type: LATTICE_GZIP_MIME });
};

const decodePortableBytes = async (bytes: Uint8Array): Promise<string> => {
  if (!isGzip(bytes)) return new TextDecoder().decode(bytes);
  if (typeof DecompressionStream === "undefined") {
    throw new WorkspaceStorageError(
      "This browser cannot open compressed Lattice workspaces",
      "invalid-portable-file",
    );
  }
  try {
    const decompressed = new Blob([new Uint8Array(bytes).buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    return await new Response(decompressed).text();
  } catch (error) {
    throw new WorkspaceStorageError("The compressed workspace could not be opened", "invalid-portable-file", {
      cause: error,
    });
  }
};

export function createWorkspaceStorage<TWorkspace>(options: WorkspaceStorageOptions<TWorkspace>) {
  if (!Number.isInteger(options.schemaVersion) || options.schemaVersion < 1) {
    throw new WorkspaceStorageError("schemaVersion must be a positive integer", "invalid-workspace");
  }
  if (options.databaseVersion !== undefined && (!Number.isInteger(options.databaseVersion) || options.databaseVersion < 1)) {
    throw new WorkspaceStorageError("databaseVersion must be a positive integer", "database-error");
  }

  const databaseName = options.databaseName ?? DEFAULT_DATABASE_NAME;
  const databaseVersion = options.databaseVersion ?? DATABASE_VERSION;
  const workspaceKey = options.workspaceKey ?? DEFAULT_WORKSPACE_KEY;
  const legacyStorageKey = options.legacyStorageKey ?? LEGACY_WORKSPACE_KEY;
  const migrations = [...(options.migrations ?? [])].sort((a, b) => a.from - b.from);
  let databasePromise: Promise<IDBDatabase> | undefined;

  const validate = (workspace: unknown): TWorkspace => {
    if (options.validate && !options.validate(workspace)) {
      throw new WorkspaceStorageError("Workspace data failed validation", "invalid-workspace");
    }
    return workspace as TWorkspace;
  };

  const migrate = async (workspace: unknown, sourceVersion: number) => {
    if (!Number.isInteger(sourceVersion) || sourceVersion < 1 || sourceVersion > options.schemaVersion) {
      throw new WorkspaceStorageError(
        `Workspace schema version ${sourceVersion} is not supported`,
        "missing-migration",
      );
    }

    let data = workspace;
    let version = sourceVersion;
    while (version < options.schemaVersion) {
      const migration = migrations.find((candidate) => candidate.from === version);
      if (!migration || migration.to <= version || migration.to > options.schemaVersion) {
        throw new WorkspaceStorageError(
          `No migration is registered from workspace schema version ${version}`,
          "missing-migration",
        );
      }
      data = await migration.migrate(data);
      version = migration.to;
    }
    return { workspace: validate(data), migrated: version !== sourceVersion };
  };

  const openDatabase = (): Promise<IDBDatabase> => {
    if (databasePromise) return databasePromise;
    const indexedDB = options.indexedDB ?? defaultIndexedDB();
    if (!indexedDB) {
      throw new WorkspaceStorageError("IndexedDB is not available in this environment", "unavailable");
    }

    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, databaseVersion);
      request.onupgradeneeded = (event) => {
        const database = request.result;
        if (!database.objectStoreNames.contains(WORKSPACES_STORE)) {
          database.createObjectStore(WORKSPACES_STORE, { keyPath: "key" });
        }
        if (!database.objectStoreNames.contains(ATTACHMENTS_STORE)) {
          database.createObjectStore(ATTACHMENTS_STORE, { keyPath: "id" });
        }
        options.onDatabaseUpgrade?.({
          database,
          transaction: request.transaction!,
          oldVersion: event.oldVersion,
          newVersion: event.newVersion ?? databaseVersion,
        });
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = undefined;
        };
        resolve(database);
      };
      request.onerror = () => {
        databasePromise = undefined;
        reject(
          new WorkspaceStorageError("Could not open the workspace database", "database-error", {
            cause: request.error,
          }),
        );
      };
      request.onblocked = () => {
        databasePromise = undefined;
        reject(new WorkspaceStorageError("A previous version of the workspace database is still open", "database-error"));
      };
    });
    return databasePromise;
  };

  const saveRecord = async (workspace: TWorkspace, attachments?: AttachmentWrite[]) => {
    const database = await openDatabase();
    const storeNames = attachments?.length
      ? [WORKSPACES_STORE, ATTACHMENTS_STORE]
      : [WORKSPACES_STORE];
    const transaction = database.transaction(storeNames, "readwrite");
    transaction.objectStore(WORKSPACES_STORE).put({
      key: workspaceKey,
      schemaVersion: options.schemaVersion,
      updatedAt: new Date().toISOString(),
      data: cloneWorkspace(validate(workspace)),
    } satisfies WorkspaceRecord);
    attachments?.forEach((attachment) => {
      assertAttachmentId(attachment.id);
      transaction.objectStore(ATTACHMENTS_STORE).put(normalizeAttachment(attachment));
    });
    await transactionComplete(transaction);
  };

  const saveWorkspace = async (workspace: TWorkspace): Promise<void> => saveRecord(workspace);

  const getStoredRecord = async (): Promise<WorkspaceRecord | undefined> => {
    const database = await openDatabase();
    const transaction = database.transaction(WORKSPACES_STORE, "readonly");
    const result = await requestResult(
      transaction.objectStore(WORKSPACES_STORE).get(workspaceKey) as IDBRequest<WorkspaceRecord | undefined>,
    );
    await transactionComplete(transaction);
    return result;
  };

  const loadWorkspace = async (fallback: TWorkspace): Promise<WorkspaceLoadResult<TWorkspace>> => {
    const stored = await getStoredRecord();
    if (stored) {
      const result = await migrate(stored.data, stored.schemaVersion);
      if (result.migrated) await saveWorkspace(result.workspace);
      return { ...result, source: "indexeddb" };
    }

    const legacyStorage = options.legacyStorage ?? defaultLegacyStorage();
    let legacyJson: string | null = null;
    try {
      legacyJson = legacyStorage?.getItem(legacyStorageKey) ?? null;
    } catch {
      // Storage can be disabled independently of IndexedDB; fall back safely.
    }

    if (legacyJson) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(legacyJson);
      } catch (error) {
        throw new WorkspaceStorageError("The legacy workspace contains invalid JSON", "invalid-workspace", {
          cause: error,
        });
      }

      const extracted = options.extractLegacyWorkspace
        ? await options.extractLegacyWorkspace(parsed)
        : { workspace: validate(parsed) };
      await saveRecord(extracted.workspace, extracted.attachments);
      try {
        legacyStorage?.removeItem(legacyStorageKey);
      } catch {
        // The durable copy is already committed; stale legacy data is harmless.
      }
      return { workspace: extracted.workspace, source: "legacy-local-storage", migrated: true };
    }

    return { workspace: cloneWorkspace(validate(fallback)), source: "fallback", migrated: false };
  };

  const putAttachment = async (attachment: AttachmentWrite): Promise<AttachmentMetadata> => {
    assertAttachmentId(attachment.id);
    const record = normalizeAttachment(attachment);
    const database = await openDatabase();
    const transaction = database.transaction(ATTACHMENTS_STORE, "readwrite");
    transaction.objectStore(ATTACHMENTS_STORE).put(record);
    await transactionComplete(transaction);
    return attachmentMetadata(record);
  };

  const getAttachment = async (id: string): Promise<StoredAttachment | undefined> => {
    assertAttachmentId(id);
    const database = await openDatabase();
    const transaction = database.transaction(ATTACHMENTS_STORE, "readonly");
    const result = await requestResult(
      transaction.objectStore(ATTACHMENTS_STORE).get(id) as IDBRequest<StoredAttachment | undefined>,
    );
    await transactionComplete(transaction);
    return result;
  };

  const listAttachments = async (): Promise<AttachmentMetadata[]> => {
    const database = await openDatabase();
    const transaction = database.transaction(ATTACHMENTS_STORE, "readonly");
    const records = await requestResult(
      transaction.objectStore(ATTACHMENTS_STORE).getAll() as IDBRequest<StoredAttachment[]>,
    );
    await transactionComplete(transaction);
    return records.map(attachmentMetadata);
  };

  const deleteAttachment = async (id: string): Promise<void> => {
    assertAttachmentId(id);
    const database = await openDatabase();
    const transaction = database.transaction(ATTACHMENTS_STORE, "readwrite");
    transaction.objectStore(ATTACHMENTS_STORE).delete(id);
    await transactionComplete(transaction);
  };

  const clearAttachments = async (): Promise<void> => {
    const database = await openDatabase();
    const transaction = database.transaction(ATTACHMENTS_STORE, "readwrite");
    transaction.objectStore(ATTACHMENTS_STORE).clear();
    await transactionComplete(transaction);
  };

  const clearWorkspace = async (includeAttachments = false): Promise<void> => {
    const database = await openDatabase();
    const stores = includeAttachments ? [WORKSPACES_STORE, ATTACHMENTS_STORE] : [WORKSPACES_STORE];
    const transaction = database.transaction(stores, "readwrite");
    transaction.objectStore(WORKSPACES_STORE).delete(workspaceKey);
    if (includeAttachments) transaction.objectStore(ATTACHMENTS_STORE).clear();
    await transactionComplete(transaction);
  };

  const collectAttachments = async (ids?: Iterable<string>): Promise<StoredAttachment[]> => {
    if (!ids) {
      const database = await openDatabase();
      const transaction = database.transaction(ATTACHMENTS_STORE, "readonly");
      const records = await requestResult(
        transaction.objectStore(ATTACHMENTS_STORE).getAll() as IDBRequest<StoredAttachment[]>,
      );
      await transactionComplete(transaction);
      return records;
    }
    const requested = [...new Set(ids)];
    const records = await Promise.all(requested.map((id) => getAttachment(id)));
    return records.filter((record): record is StoredAttachment => Boolean(record));
  };

  const serializePortable = async (exportOptions: ExportPortableOptions<TWorkspace> = {}): Promise<string> => {
    let workspace = exportOptions.workspace;
    if (!workspace) {
      const stored = await getStoredRecord();
      if (!stored) throw new WorkspaceStorageError("There is no saved workspace to export", "not-found");
      workspace = (await migrate(stored.data, stored.schemaVersion)).workspace;
    }

    const attachments = await Promise.all(
      (await collectAttachments(exportOptions.attachmentIds)).map(async ({ blob, ...metadata }) => ({
        ...metadata,
        dataUrl: await blobToDataUrl(blob),
      })),
    );
    const portable: PortableWorkspace<TWorkspace> = {
      format: LATTICE_PORTABLE_FORMAT,
      formatVersion: 1,
      schemaVersion: options.schemaVersion,
      exportedAt: new Date().toISOString(),
      workspace: cloneWorkspace(validate(workspace)),
      attachments,
    };
    return JSON.stringify(portable, null, exportOptions.pretty === false ? undefined : 2);
  };

  const exportPortable = async (exportOptions: ExportPortableOptions<TWorkspace> = {}): Promise<Blob> =>
    gzipText(await serializePortable({ ...exportOptions, pretty: exportOptions.pretty ?? false }));

  const parsePortableSource = async (source: string | Blob | ArrayBuffer): Promise<unknown> => {
    let text: string;
    if (typeof source === "string") text = source;
    else {
      const bytes = new Uint8Array(source instanceof Blob ? await source.arrayBuffer() : source);
      text = await decodePortableBytes(bytes);
    }
    try {
      return JSON.parse(text);
    } catch (error) {
      throw new WorkspaceStorageError("The selected file is not valid JSON", "invalid-portable-file", {
        cause: error,
      });
    }
  };

  const importPortable = async (
    source: string | Blob | ArrayBuffer,
    importOptions: ImportPortableOptions = {},
  ): Promise<PortableImportResult<TWorkspace>> => {
    const parsed = await parsePortableSource(source);
    if (!isPortableWorkspace(parsed)) {
      throw new WorkspaceStorageError("The selected file is not a Lattice workspace", "invalid-portable-file");
    }
    const migrated = await migrate(parsed.workspace, parsed.schemaVersion);
    const attachments = parsed.attachments.map((attachment) => ({
      id: attachment.id,
      name: attachment.name,
      mime: attachment.mime,
      updatedAt: attachment.updatedAt,
      blob: dataUrlToBlob(attachment.dataUrl),
    }));

    if (importOptions.persist !== false) {
      const database = await openDatabase();
      const transaction = database.transaction([WORKSPACES_STORE, ATTACHMENTS_STORE], "readwrite");
      const attachmentStore = transaction.objectStore(ATTACHMENTS_STORE);
      if (importOptions.replaceAttachments !== false) attachmentStore.clear();
      attachments.forEach((attachment) => attachmentStore.put(normalizeAttachment(attachment)));
      transaction.objectStore(WORKSPACES_STORE).put({
        key: workspaceKey,
        schemaVersion: options.schemaVersion,
        updatedAt: new Date().toISOString(),
        data: cloneWorkspace(migrated.workspace),
      } satisfies WorkspaceRecord);
      await transactionComplete(transaction);
    }

    return {
      workspace: migrated.workspace,
      attachmentCount: attachments.length,
      migrated: migrated.migrated,
    };
  };

  const close = () => {
    databasePromise?.then((database) => database.close()).catch(() => undefined);
    databasePromise = undefined;
  };

  return {
    loadWorkspace,
    saveWorkspace,
    clearWorkspace,
    putAttachment,
    getAttachment,
    listAttachments,
    deleteAttachment,
    clearAttachments,
    serializePortable,
    exportPortable,
    importPortable,
    close,
  };
}
