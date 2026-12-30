import { Bus, GraduationCap, LayoutDashboard, MapPinned, Route, UserCheck } from "lucide-react";

const ICONS = {
  Overview: LayoutDashboard,
  "Live Map": MapPinned,
  Buses: Bus,
  "Routes & Stops": Route,
  Drivers: UserCheck,
  Students: GraduationCap,
};

export default function Icon({ name, size = 18 }) {
  const Component = ICONS[name];
  if (!Component) return null;
  return <Component size={size} strokeWidth={1.85} aria-hidden="true" />;
}
