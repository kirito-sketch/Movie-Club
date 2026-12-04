import type { Metadata } from "next";
import { StartScreen } from "@/components/home/start";

export const metadata: Metadata = { title: "Start a group" };

export default function Page() {
  return <StartScreen />;
}
