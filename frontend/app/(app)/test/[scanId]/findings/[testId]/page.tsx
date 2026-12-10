import type { Metadata } from "next";
import { FindingDetailClient } from "./FindingDetailClient";

export const metadata: Metadata = {
  title: "Test details",
  robots: { index: false },
};

export default async function FindingDetailPage({ params }: { params: Promise<{ scanId: string; testId: string }> }) {
  const { scanId, testId } = await params;
  let decoded = testId;
  try {
    decoded = decodeURIComponent(testId);
  } catch {
    // Malformed escape sequence: use the raw segment.
  }
  return <FindingDetailClient scanId={scanId} testId={decoded} />;
}
