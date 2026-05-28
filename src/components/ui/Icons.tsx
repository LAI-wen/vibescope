import type { CSSProperties } from "react";

type IconProps = {
  size?: number;
  fill?: string;
  stroke?: string;
  sw?: number;
  style?: CSSProperties;
  children?: React.ReactNode;
};

function Icon({
  d,
  size = 14,
  fill = "none",
  stroke = "currentColor",
  sw = 1.5,
  children,
  style,
}: IconProps & { d?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={stroke}
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      {d ? <path d={d} /> : children}
    </svg>
  );
}

export const Logo = ({ size = 14 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="white"
    strokeWidth="2.4"
    strokeLinecap="round"
  >
    <path d="M5 14 L9 18 L19 7" />
  </svg>
);

export const Plus = (p: IconProps) => <Icon {...p} d="M12 5v14M5 12h14" />;

export const Chevron = (p: IconProps) => <Icon {...p} d="M6 9l6 6 6-6" />;

export const ChevronRight = (p: IconProps) => (
  <Icon {...p} d="M9 6l6 6-6 6" />
);

export const Layout = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 9h18M9 21V9" />
  </Icon>
);

export const Trello = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M7 7v10M13 7v6" />
  </Icon>
);

export const Bug = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 2v4M8 6l-2-3M16 6l2-3M5 12H2M22 12h-3M5 19l-2 2M19 19l2 2M12 22v-4" />
    <rect x="6" y="6" width="12" height="14" rx="6" />
  </Icon>
);

export const Settings = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </Icon>
);

export const Search = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="M21 21l-4.3-4.3" />
  </Icon>
);

export const Sun = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </Icon>
);

export const Moon = (p: IconProps) => (
  <Icon {...p} d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
);

export const PanelRight = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M15 3v18" />
  </Icon>
);

export const PanelLeft = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M9 3v18" />
  </Icon>
);

export const Sidebar = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M9 3v18" />
  </Icon>
);

export const FilePlus = (p: IconProps) => (
  <Icon {...p}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6M12 18v-6M9 15h6" />
  </Icon>
);

export const FileEdit = (p: IconProps) => (
  <Icon {...p}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" />
  </Icon>
);

export const FileMinus = (p: IconProps) => (
  <Icon {...p}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6M9 15h6" />
  </Icon>
);

export const Sparkle = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
  </Icon>
);

export const Brain = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9.5 2a2.5 2.5 0 0 0-2.5 2.5v.5a2.5 2.5 0 0 0-2 4.5 2.5 2.5 0 0 0 0 5 2.5 2.5 0 0 0 2 4.5v.5A2.5 2.5 0 0 0 12 22a2.5 2.5 0 0 0 2.5-2.5v-.5a2.5 2.5 0 0 0 2-4.5 2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 0-2-4.5v-.5A2.5 2.5 0 0 0 12 2 2.5 2.5 0 0 0 9.5 2z" />
  </Icon>
);

export const AlertTri = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01" />
  </Icon>
);

export const Wrench = (p: IconProps) => (
  <Icon
    {...p}
    d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"
  />
);

export const Lightbulb = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.74V17h8v-2.26A7 7 0 0 0 12 2z" />
  </Icon>
);

export const Code = (p: IconProps) => (
  <Icon {...p} d="M16 18l6-6-6-6M8 6l-6 6 6 6" />
);

export const Check = (p: IconProps) => (
  <Icon {...p} d="M20 6L9 17l-5-5" />
);

export const Copy = (p: IconProps) => (
  <Icon {...p}>
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </Icon>
);

export const ExternalLink = (p: IconProps) => (
  <Icon {...p}>
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3" />
  </Icon>
);

export const Folder = (p: IconProps) => (
  <Icon
    {...p}
    d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"
  />
);

export const Filter = (p: IconProps) => (
  <Icon {...p} d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
);

export const Clock = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v6l4 2" />
  </Icon>
);

export const GitBranch = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="6" cy="3" r="2" />
    <circle cx="6" cy="18" r="2" />
    <circle cx="18" cy="6" r="2" />
    <path d="M6 5v8a4 4 0 0 0 4 4h0a4 4 0 0 0 4-4V8" />
  </Icon>
);

export const More = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="5" cy="12" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="19" cy="12" r="1.6" />
  </Icon>
);

export const Edit = (p: IconProps) => (
  <Icon {...p} d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
);

export const Trash = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14M10 11v6M14 11v6" />
  </Icon>
);

export const Keyboard = (p: IconProps) => (
  <Icon {...p}>
    <rect x="2" y="6" width="20" height="12" rx="2" />
    <path d="M6 10v.01M10 10v.01M14 10v.01M18 10v.01M6 14h12" />
  </Icon>
);

type StatusIconProps = { status: string; size?: number };

export function StatusIcon({ status, size = 7 }: StatusIconProps) {
  if (status === "analyzing") {
    return (
      <span
        className="status-icon"
        data-status="analyzing"
        style={{ width: size + 4, height: size + 4 }}
      >
        <span
          className="status-spinner"
          style={{ width: size + 2, height: size + 2 }}
        ></span>
      </span>
    );
  }
  return (
    <span
      className="status-icon"
      data-status={status}
      style={{ width: size + 4, height: size + 4 }}
    >
      <svg viewBox="0 0 10 10" width={size + 2} height={size + 2}>
        {status === "done" && (
          <path
            d="M2.5 5L4 6.5L7.5 3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}
        {status === "error" && (
          <>
            <line
              x1="5"
              y1="2.5"
              x2="5"
              y2="5.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <circle cx="5" cy="7.5" r="0.85" fill="currentColor" />
          </>
        )}
        {(!status || status === "pending") && (
          <circle cx="5" cy="5" r="2" fill="currentColor" />
        )}
      </svg>
    </span>
  );
}

const Icons = {
  Logo,
  Plus,
  Chevron,
  ChevronRight,
  Layout,
  Trello,
  Bug,
  Settings,
  Search,
  Sun,
  Moon,
  PanelRight,
  PanelLeft,
  Sidebar,
  FilePlus,
  FileEdit,
  FileMinus,
  Sparkle,
  Brain,
  AlertTri,
  Wrench,
  Lightbulb,
  Code,
  Check,
  Copy,
  ExternalLink,
  Folder,
  Filter,
  Clock,
  GitBranch,
  More,
  Edit,
  Trash,
  Keyboard,
};

export default Icons;
