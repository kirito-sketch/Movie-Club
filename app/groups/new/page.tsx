import type { Metadata } from "next";
import { CreateGroup } from "@/components/group/create-group";

export const metadata: Metadata = { title: "Create group" };

export default function Page() {
  return <CreateGroup />;
}
