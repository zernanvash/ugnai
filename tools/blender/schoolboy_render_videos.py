"""Step 8: Render playable 24 fps H.264 MP4 video previews of THANK_YOU (1-75) and HELLO (76-150)."""
from pathlib import Path
import bpy

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "output/blender/schoolboy"
FINAL_BLEND = OUT_DIR / "UGNAI-Schoolboy.blend"

bpy.ops.wm.open_mainfile(filepath=str(FINAL_BLEND))
scene = bpy.context.scene
rig = bpy.data.objects["Armature"]
rig.data.pose_position = "POSE"

scene.render.engine = "CYCLES"
scene.cycles.samples = 6
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = False
scene.render.resolution_x = 640
scene.render.resolution_y = 640
scene.render.resolution_percentage = 100
scene.render.fps = 24
scene.view_settings.view_transform = "Standard"

# Configure built-in Blender FFmpeg MP4 output (H.264, widely playable on desktop & mobile)
scene.render.image_settings.media_type = "VIDEO"
scene.render.ffmpeg.format = "MPEG4"
scene.render.ffmpeg.codec = "H264"
scene.render.ffmpeg.constant_rate_factor = "MEDIUM"
scene.render.ffmpeg.ffmpeg_preset = "GOOD"
scene.render.ffmpeg.audio_codec = "NONE"

for name, start, end in (
    ("schoolboy_thank_you.mp4", 1, 75),
    ("schoolboy_hello.mp4", 76, 150),
):
    scene.frame_start = start
    scene.frame_end = end
    out_path = OUT_DIR / name
    scene.render.filepath = str(out_path)
    bpy.ops.render.render(animation=True)
    assert out_path.exists() and out_path.stat().st_size > 10000, f"Failed to render {out_path}"
    print(f"Rendered {out_path} ({out_path.stat().st_size} bytes)")
