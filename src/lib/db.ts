import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Project, Feature, Session, ErrorItem } from "../types/index";

interface VibescopeDB extends DBSchema {
  projects: { key: string; value: Project };
  features: {
    key: string;
    value: Feature;
    indexes: { "by-project": string };
  };
  sessions: {
    key: string;
    value: Session;
    indexes: { "by-project": string; "by-feature": string };
  };
  errors: {
    key: string;
    value: ErrorItem;
    indexes: { "by-project": string };
  };
}

let dbPromise: Promise<IDBPDatabase<VibescopeDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<VibescopeDB>("vibescope", 3, {
      async upgrade(db, oldVersion, _newVersion, transaction) {
        if (oldVersion < 1) {
          db.createObjectStore("projects", { keyPath: "id" });
          const featureStore = db.createObjectStore("features", { keyPath: "id" });
          featureStore.createIndex("by-project", "projectId");
          const sessionStore = db.createObjectStore("sessions", { keyPath: "id" });
          sessionStore.createIndex("by-project", "projectId");
          sessionStore.createIndex("by-feature", "featureId");
          const errorStore = db.createObjectStore("errors", { keyPath: "id" });
          errorStore.createIndex("by-project", "projectId");
        }
        if (oldVersion < 2) {
          // Strip orphaned feature.tasks field left over from an earlier data model
          const store = transaction.objectStore("features");
          const all = await store.getAll();
          await Promise.all(
            all
              .filter((f) => "tasks" in (f as Record<string, unknown>))
              .map((f) => {
                const { tasks: _removed, ...clean } = f as Record<string, unknown>;
                return store.put(clean as Feature);
              })
          );
        }
        if (oldVersion < 3) {
          // Backfill stackDetected: false for all existing projects
          const store = transaction.objectStore("projects");
          const all = await store.getAll();
          await Promise.all(
            all
              .filter((p) => !("stackDetected" in p))
              .map((p) => store.put({ ...p, stackDetected: false }))
          );
        }
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export type DbStore = "projects" | "features" | "sessions" | "errors";

let _pendingStores: Set<DbStore> | null = null;
function notifyChange(store: DbStore) {
  if (!_pendingStores) {
    _pendingStores = new Set();
    queueMicrotask(() => {
      const stores = _pendingStores!;
      _pendingStores = null;
      for (const s of stores) {
        window.dispatchEvent(new CustomEvent("vs-db-changed", { detail: { store: s } }));
      }
    });
  }
  _pendingStores.add(store);
}

export async function getAllProjects(): Promise<Project[]> {
  const db = await getDb();
  return db.getAll("projects");
}
export async function getProject(id: string): Promise<Project | undefined> {
  const db = await getDb();
  return db.get("projects", id);
}
export async function putProject(project: Project): Promise<void> {
  const db = await getDb();
  await db.put("projects", project);
  notifyChange("projects");
}
export async function deleteProject(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(["projects", "features", "sessions", "errors"], "readwrite");
  const [features, sessions, errors] = await Promise.all([
    tx.objectStore("features").index("by-project").getAll(id),
    tx.objectStore("sessions").index("by-project").getAll(id),
    tx.objectStore("errors").index("by-project").getAll(id),
  ]);
  await Promise.all([
    tx.objectStore("projects").delete(id),
    ...features.map((f) => tx.objectStore("features").delete(f.id)),
    ...sessions.map((s) => tx.objectStore("sessions").delete(s.id)),
    ...errors.map((e) => tx.objectStore("errors").delete(e.id)),
    tx.done,
  ]);
  notifyChange("projects");
  notifyChange("features");
  notifyChange("sessions");
  notifyChange("errors");
}

export async function getFeaturesByProject(projectId: string): Promise<Feature[]> {
  const db = await getDb();
  return db.getAllFromIndex("features", "by-project", projectId);
}
export async function putFeature(feature: Feature): Promise<void> {
  const db = await getDb();
  await db.put("features", feature);
  notifyChange("features");
}
export async function deleteFeature(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("features", id);
  notifyChange("features");
}

export async function deleteFeatureWithSessions(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(["features", "sessions"], "readwrite");
  const toUnassign = await tx.objectStore("sessions").index("by-feature").getAll(id);
  await Promise.all([
    tx.objectStore("features").delete(id),
    ...toUnassign.map((s) => tx.objectStore("sessions").put({ ...s, featureId: undefined })),
    tx.done,
  ]);
  notifyChange("features");
  if (toUnassign.length > 0) notifyChange("sessions");
}

export async function getSessionsByProject(projectId: string): Promise<Session[]> {
  const db = await getDb();
  const sessions = await db.getAllFromIndex("sessions", "by-project", projectId);
  return sessions.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}
export async function getSession(id: string): Promise<Session | undefined> {
  const db = await getDb();
  return db.get("sessions", id);
}
export async function putSession(session: Session): Promise<void> {
  const db = await getDb();
  await db.put("sessions", session);
  notifyChange("sessions");
}
export async function deleteSession(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("sessions", id);
  notifyChange("sessions");
}

export async function getAllSessions(): Promise<Session[]> {
  const db = await getDb();
  return db.getAll("sessions");
}
export async function getAllFeatures(): Promise<Feature[]> {
  const db = await getDb();
  return db.getAll("features");
}
export async function getAllErrors(): Promise<ErrorItem[]> {
  const db = await getDb();
  return db.getAll("errors");
}

export async function getErrorsByProject(projectId: string): Promise<ErrorItem[]> {
  const db = await getDb();
  const errors = await db.getAllFromIndex("errors", "by-project", projectId);
  return errors.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}
export async function putError(error: ErrorItem): Promise<void> {
  const db = await getDb();
  await db.put("errors", error);
  notifyChange("errors");
}
export async function deleteError(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("errors", id);
  notifyChange("errors");
}
