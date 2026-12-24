import { MotionCaptureLab } from "./MotionCaptureLab";

export const metadata = {
  title: "UGN.AI · Private Zero-Blender Motion Capture Lab",
  description:
    "Shared MediaPipe hand, pose, and facial extraction driving the 3D Schoolboy avatar locally.",
};

export default function MotionCapturePage() {
  return <MotionCaptureLab />;
}
