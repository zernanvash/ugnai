import { PrivatePlaybackViewer } from "./PrivatePlaybackViewer";

export const metadata = {
  title: "UGN.AI · Private Local Playback Inspector",
  description:
    "Private local-only browser viewer for unverified GLB and MP4 signing trials.",
};

export default function PrivatePlaybackPage() {
  return <PrivatePlaybackViewer />;
}
