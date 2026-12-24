import { notFound } from "next/navigation";
import { isLabLibraryEnabled } from "../../../lib/signLibrary";
import Studio from "./Studio";

export const metadata = { title: "Recognition Studio | UGN.AI", robots: { index: false } };

export default function RecognitionPage() {
  if (!isLabLibraryEnabled()) notFound();
  return <Studio />;
}
