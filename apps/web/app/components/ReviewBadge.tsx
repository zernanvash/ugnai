"use client";

import {
  AlertCircle,
  Clock,
  Info,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";

export function ReviewBadge({ status }: { status: string }) {
  const normalized = status.trim();
  let Icon = Info;
  let tone = "neutral";

  if (normalized === "Expert Validated") {
    Icon = ShieldCheck;
    tone = "validated";
  } else if (normalized === "Under Review") {
    Icon = Clock;
    tone = "review";
  } else if (normalized === "Community Submitted") {
    Icon = Users;
    tone = "submitted";
  } else if (normalized === "Needs Correction") {
    Icon = AlertCircle;
    tone = "correction";
  } else if (normalized === "Rejected") {
    Icon = XCircle;
    tone = "rejected";
  }

  return (
    <span className="status-badge" data-tone={tone}>
      <Icon size={15} aria-hidden="true" />
      <span>{normalized}</span>
    </span>
  );
}
