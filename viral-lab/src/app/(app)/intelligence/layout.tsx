import { Tabs } from "@/components/intelligence/tabs";

const TABS = [
  { href: "/intelligence", label: "Resumen" }, { href: "/intelligence/updates", label: "Algorithm Updates" }, { href: "/intelligence/trending", label: "Trending Now" },
  { href: "/intelligence/rising", label: "Rising Trends" }, { href: "/intelligence/audio", label: "Audio Radar" }, { href: "/intelligence/hooks", label: "Hook Radar" },
  { href: "/intelligence/editing", label: "Editing Radar" }, { href: "/intelligence/niches", label: "Niche Intelligence" }, { href: "/intelligence/opportunities", label: "Opportunity Finder" },
  { href: "/intelligence/report", label: "Weekly Report" },
];

export default function IntelligenceLayout({ children }: { children: React.ReactNode }) {
  return <><Tabs items={TABS} label="Viral Intelligence" keep={["market"]} />{children}</>;
}
