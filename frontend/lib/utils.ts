import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatScore(score: number): string {
  return Number.isInteger(score) ? score.toFixed(0) : score.toFixed(1);
}

export function getScoreColor(score: number): {
  text: string;
  border: string;
  bg: string;
  hex: string;
} {
  if (score >= 90) {
    return {
      text: "text-emerald-400",
      border: "border-emerald-500/40",
      bg: "bg-emerald-500/10",
      hex: "#10b981",
    };
  }
  if (score >= 75) {
    return {
      text: "text-amber-400",
      border: "border-amber-500/40",
      bg: "bg-amber-500/10",
      hex: "#f59e0b",
    };
  }
  if (score >= 50) {
    return {
      text: "text-orange-400",
      border: "border-orange-500/40",
      bg: "bg-orange-500/10",
      hex: "#f97316",
    };
  }
  return {
    text: "text-red-400",
    border: "border-red-500/40",
    bg: "bg-red-500/10",
    hex: "#ef4444",
  };
}

export function formatDate(dateString: string): string {
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(date);
  } catch {
    return dateString;
  }
}
