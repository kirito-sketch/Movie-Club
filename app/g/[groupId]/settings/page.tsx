import { SettingsPage } from "@/components/group/settings-page";

// Group data loads in the browser after the session is known, so this segment is not instant (D33).
export const instant = false;

export default function Page() {
  return <SettingsPage />;
}
