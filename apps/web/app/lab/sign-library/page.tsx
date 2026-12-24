import { isLabLibraryEnabled } from "../../../lib/signLibrary";
import { SignLibraryGallery } from "./SignLibraryGallery";

export const metadata = {
  title: "UGN.AI · Private Habi Sign Library Gallery",
  description:
    "Development-only review gallery for evaluating converted FSL reference signs on Habi.",
};

export default function SignLibraryPage() {
  if (!isLabLibraryEnabled()) {
    return (
      <main style={{ maxWidth: 720, margin: "48px auto", padding: "0 16px" }}>
        <h1>Private development gallery unavailable</h1>
        <p>
          The Habi sign conversion review gallery is restricted to local development mode and is
          disabled in production builds until rights, animation fidelity, and Deaf FSL expert
          reviews are complete.
        </p>
      </main>
    );
  }

  return <SignLibraryGallery />;
}
