import { OpenChart } from "@/components/OpenChart";
import { isDemo } from "@/lib/config";

export const metadata = { title: "LuxBoom" };

// Where the app starts: a splash screen while the latest GD Breakout list loads, then straight to its first chart.
export default function OpenPage() {
  return <OpenChart demo={isDemo} />;
}
