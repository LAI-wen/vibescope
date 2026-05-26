import { FilePlus2, FilePen, FileX2, Files } from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import type { ChangedFile } from "../../types/session";

const changeIcon = {
  created: <FilePlus2 size={13} className="text-emerald-400 shrink-0" />,
  modified: <FilePen size={13} className="text-amber-400 shrink-0" />,
  deleted: <FileX2 size={13} className="text-red-400 shrink-0" />,
};

const changeLabel = {
  created: "new",
  modified: "mod",
  deleted: "del",
};

const changeLabelColor = {
  created: "text-emerald-500",
  modified: "text-amber-500",
  deleted: "text-red-500",
};

type ChangedFilesCardProps = {
  files: ChangedFile[];
};

export function ChangedFilesCard({ files }: ChangedFilesCardProps) {
  return (
    <Card>
      <div className="flex items-center gap-2 mb-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 border border-amber-500/20">
          <Files size={13} className="text-amber-400" />
        </div>
        <h2
          className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500"
          style={{ fontFamily: "Syne, sans-serif" }}
        >
          Changed Files
        </h2>
        <span className="ml-auto text-[10px] font-mono text-zinc-600">
          {files.length} files
        </span>
      </div>

      <ul className="space-y-1.5">
        {files.map((file) => (
          <li
            key={file.path}
            className="group flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.05] border border-white/[0.05] px-3 py-2 transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              {changeIcon[file.changeType]}
              <span
                className="truncate text-[12px] text-zinc-400 group-hover:text-zinc-300 transition-colors"
                style={{ fontFamily: "JetBrains Mono, monospace" }}
              >
                {file.path}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`text-[10px] font-mono font-semibold ${changeLabelColor[file.changeType]}`}
              >
                {changeLabel[file.changeType]}
              </span>
              <Badge level={file.riskLevel} dot />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
