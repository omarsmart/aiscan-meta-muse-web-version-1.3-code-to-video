import {
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronsLeft,
  ClipboardList,
  Database,
  FileText,
  FlaskConical,
  Folder,
  GitBranch,
  History,
  Keyboard,
  Layers,
  LayoutGrid,
  List,
  Package,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SquareCheckBig,
  Terminal,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import React from "react";

export type IconName =
  | "play"
  | "bot"
  | "folder"
  | "search"
  | "database"
  | "check-square"
  | "file-text"
  | "shield"
  | "book"
  | "history"
  | "git-branch"
  | "package"
  | "grid"
  | "settings"
  | "sliders"
  | "chevrons-left"
  | "chevron-down"
  | "keyboard"
  | "list"
  | "plus"
  | "trash"
  | "flask"
  | "clipboard"
  | "terminal"
  | "refresh"
  | "sparkles"
  | "layers"
  | "check";

const icons: Record<IconName, LucideIcon> = {
  play: Play,
  bot: Bot,
  folder: Folder,
  search: Search,
  database: Database,
  "check-square": SquareCheckBig,
  "file-text": FileText,
  shield: ShieldCheck,
  book: BookOpen,
  history: History,
  "git-branch": GitBranch,
  package: Package,
  grid: LayoutGrid,
  settings: Settings,
  sliders: SlidersHorizontal,
  "chevrons-left": ChevronsLeft,
  "chevron-down": ChevronDown,
  keyboard: Keyboard,
  list: List,
  plus: Plus,
  trash: Trash2,
  flask: FlaskConical,
  clipboard: ClipboardList,
  terminal: Terminal,
  refresh: RefreshCw,
  sparkles: Sparkles,
  layers: Layers,
  check: Check,
};

export const Icon: React.FC<{
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}> = ({ name, size = 22, color = "currentColor", strokeWidth = 2 }) => {
  const Cmp = icons[name];
  return (
    <Cmp
      size={size}
      color={color}
      strokeWidth={strokeWidth}
      style={{ flexShrink: 0, display: "block" }}
    />
  );
};
