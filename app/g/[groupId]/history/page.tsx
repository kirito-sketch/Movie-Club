import { EmptyTab } from "@/components/group/coming-next";

// Group data loads in the browser after the session is known, so this segment is not instant (D33).
export const instant = false;

export default function Page() {
  return <EmptyTab title="History" body="Every week lands on this shelf after its reveal. Nothing here yet." />;
}
