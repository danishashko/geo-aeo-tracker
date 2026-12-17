import { SovereignDashboard } from "@/components/sovereign-dashboard";

export const metadata = {
  title: "Free Prompt Tracker Demo | GEO/AEO Tracker",
  description: "Explore 107 sample answers. See which AI engines mention a brand, compare citations and track competitors. Try the demo without an API key.",
};

export default function DemoPage() {
  return <SovereignDashboard demoMode />;
}
