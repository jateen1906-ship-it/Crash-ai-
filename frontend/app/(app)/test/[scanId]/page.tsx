import type { Metadata } from "next";
import { ScanProgressClient } from "./ScanProgressClient";

export const metadata: Metadata = {
  title: "Scan in progress",
  robots: { index: false },
};

export default async function ScanProgressPage({ params }: { params: Promise<{ scanId: string }> }) {
  const { scanId } = await params;
  return <ScanProgressClient scanId={scanId} />;
}
