import type { Metadata } from "next";
import { DevicePage } from "@/components/join/device-page";

export const metadata: Metadata = { title: "I'm already a member" };

export default function Page() {
  return <DevicePage />;
}
