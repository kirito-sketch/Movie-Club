import { MembersPage } from "@/components/group/members-page";

// Group data loads in the browser after the session is known, so this segment is not instant (D33).
export const instant = false;

export default function Page() {
  return <MembersPage />;
}
