import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

export function Icon({
  icon,
  size = 16,
  className,
  label,
}: {
  icon: IconSvgElement;
  size?: 12 | 14 | 16 | 18 | 20 | 24;
  className?: string;
  label?: string;
}) {
  return (
    <HugeiconsIcon
      icon={icon}
      size={size}
      strokeWidth={1.5}
      color="currentColor"
      className={className}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    />
  );
}

export {
  Add01Icon,
  AiChat02Icon,
  Alert02Icon,
  AlertDiamondIcon,
  Analytics01Icon,
  ArrowDown01Icon,
  ArrowReloadHorizontalIcon,
  ArrowRight01Icon,
  Book02Icon,
  BubbleChatIcon,
  Calendar03Icon,
  Cancel01Icon,
  ChartLineData01Icon,
  CheckmarkBadge01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  CommandIcon,
  ContainerTruck01Icon,
  CursorPointer01Icon,
  DashboardSquare01Icon,
  Database01Icon,
  DeliveryTruck01Icon,
  DiscordIcon,
  FileExportIcon,
  FileValidationIcon,
  GitBranchIcon,
  GitForkIcon,
  GithubIcon,
  Home01Icon,
  InformationCircleIcon,
  Invoice01Icon,
  Layers01Icon,
  Link01Icon,
  LinkSquare02Icon,
  Loading03Icon,
  LockIcon,
  Logout01Icon,
  Menu01Icon,
  Money03Icon,
  Moon02Icon,
  NewTwitterIcon,
  Package02Icon,
  PackageIcon,
  PencilEdit02Icon,
  PinIcon,
  PlayCircleIcon,
  RefreshIcon,
  Search01Icon,
  SecurityCheckIcon,
  Shield01Icon,
  SidebarLeft01Icon,
  SidebarLeftIcon,
  SidebarRightIcon,
  SlidersHorizontalIcon,
  StopCircleIcon,
  Sun03Icon,
  Task01Icon,
  Tick02Icon,
  TruckDeliveryIcon,
  Undo02Icon,
  UnfoldMoreIcon,
  UserMultipleIcon,
  WarehouseIcon,
  WorkflowSquare01Icon,
} from "@hugeicons/core-free-icons";
