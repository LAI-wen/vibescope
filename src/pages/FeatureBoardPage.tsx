import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { nanoid } from "nanoid";
import { KanbanColumn } from "../components/features/KanbanColumn";
import { useAppStore } from "../store/useAppStore";
import { getFeaturesByProject, getSessionsByProject, putFeature } from "../lib/db";
import type { Feature, Session, FeatureStatus } from "../types/index";

const columns: FeatureStatus[] = ["todo", "in_progress", "shipped"];

export function FeatureBoardPage() {
  const { activeProjectId } = useAppStore();
  const [features, setFeatures] = useState<Feature[]>([]);
  const [sessionsByFeature, setSessionsByFeature] = useState<Record<string, Session[]>>({});

  useEffect(() => {
    if (!activeProjectId) return;
    Promise.all([
      getFeaturesByProject(activeProjectId),
      getSessionsByProject(activeProjectId),
    ]).then(([feats, sessions]) => {
      setFeatures(feats);
      const map: Record<string, Session[]> = {};
      for (const s of sessions) {
        if (s.featureId) map[s.featureId] = [...(map[s.featureId] ?? []), s];
      }
      setSessionsByFeature(map);
    });
  }, [activeProjectId]);

  async function handleAddFeature() {
    if (!activeProjectId) return;
    const name = prompt("Feature name:");
    if (!name) return;
    const feature: Feature = {
      id: nanoid(),
      projectId: activeProjectId,
      name,
      status: "todo",
      createdAt: new Date().toISOString(),
    };
    await putFeature(feature);
    setFeatures((fs) => [...fs, feature]);
  }

  async function handleDrop(featureId: string, status: FeatureStatus) {
    const feature = features.find((f) => f.id === featureId);
    if (!feature || feature.status === status) return;
    const updated = { ...feature, status };
    await putFeature(updated);
    setFeatures((fs) => fs.map((f) => (f.id === featureId ? updated : f)));
  }

  if (!activeProjectId) {
    return <div className="p-8 text-sm" style={{ color: "#71717a" }}>Select a project first.</div>;
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <h1
          className="text-xl font-bold"
          style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
        >
          Feature Board
        </h1>
        <button
          onClick={handleAddFeature}
          className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium"
          style={{ background: "#00e5cc", color: "#000" }}
        >
          <Plus size={14} />
          Add Feature
        </button>
      </div>
      <div className="flex gap-4">
        {columns.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            features={features.filter((f) => f.status === status)}
            sessionsByFeature={sessionsByFeature}
            onFeatureClick={(f) => console.log("feature:", f.id)}
            onDrop={handleDrop}
          />
        ))}
      </div>
    </div>
  );
}
