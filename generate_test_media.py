import os
import sys
import math
import struct
import wave
from PIL import Image, ImageDraw

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")


BASE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "البينات للتجربه")

# Subdirectories
DIRS = {
    "images": os.path.join(BASE_DIR, "01_الصور_PNG"),
    "audio": os.path.join(BASE_DIR, "02_الصوت_WAV"),
    "video": os.path.join(BASE_DIR, "03_الفيديو_AVI"),
    "text": os.path.join(BASE_DIR, "04_النصوص_TXT"),
    "payloads": os.path.join(BASE_DIR, "05_ملفات_الحمولة_Payloads"),
}

for d in DIRS.values():
    os.makedirs(d, exist_ok=True)

print("Creating directories done.")

# ==========================================
# 1. IMAGES (PNG) - RGB 8-bit
# ==========================================
print("\n--- Generating PNG Images ---")
image_configs = [
    ("01_tiny_100x100.png", 100, 100, "صغير جداً (Tiny)"),
    ("02_small_400x400.png", 400, 400, "صغير (Small)"),
    ("03_medium_800x800.png", 800, 800, "متوسط (Medium)"),
    ("04_large_1920x1080.png", 1920, 1080, "كبير FHD (Large)"),
    ("05_xlarge_3840x2160.png", 3840, 2160, "كبير جداً 4K (X-Large)"),
]

for filename, w, h, label in image_configs:
    filepath = os.path.join(DIRS["images"], filename)
    img = Image.new("RGB", (w, h))
    draw = ImageDraw.Draw(img)
    
    # Create smooth gradient background with geometric visual patterns
    for y in range(0, h, max(1, h // 256)):
        r = int(15 + 180 * (y / h))
        g = int(76 + 100 * math.sin(y / h * math.pi))
        b = int(92 + 150 * (1 - y / h))
        draw.rectangle([0, y, w, min(h, y + max(1, h // 256))], fill=(r, g, b))
    
    # Add concentric patterns / contrast elements to make SSIM realistic
    cx, cy = w // 2, h // 2
    max_radius = min(w, h) // 3
    for r in range(max_radius, 0, -max(1, max_radius // 8)):
        color = (int(230 * (r / max_radius)), 187, int(92 * (1 - r / max_radius)))
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=color, width=max(1, w // 200))
    
    img.save(filepath, format="PNG", optimize=False)
    size_kb = os.path.getsize(filepath) / 1024
    # Calculate carrier capacity: (w * h * 3) / 8 - 40 bytes overhead
    cap = (w * h * 3) // 8 - 40
    print(f"Created {filename} ({w}x{h}) - {size_kb:.1f} KB - Capacity: ~{cap:,} bytes ({label})")

# ==========================================
# 2. AUDIO (WAV) - PCM 16-bit Signed
# ==========================================
print("\n--- Generating WAV Audio Files ---")
audio_configs = [
    ("01_tiny_1sec_mono.wav", 1, 1, 22050, 440.0, "صغير جداً - 1 ثانية مونو"),
    ("02_small_3sec_stereo.wav", 3, 2, 44100, 523.25, "صغير - 3 ثوانٍ ستيريو"),
    ("03_medium_10sec_stereo.wav", 10, 2, 44100, 392.0, "متوسط - 10 ثوانٍ ستيريو"),
    ("04_large_30sec_stereo.wav", 30, 2, 44100, 329.63, "كبير - 30 ثانية ستيريو"),
    ("05_xlarge_60sec_stereo.wav", 60, 2, 44100, 261.63, "كبير جداً - 60 ثانية ستيريو"),
]

for filename, duration_sec, channels, sample_rate, base_freq, label in audio_configs:
    filepath = os.path.join(DIRS["audio"], filename)
    num_samples = duration_sec * sample_rate
    
    with wave.open(filepath, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)  # 16-bit PCM (crucial for Al-Haris)
        wf.setframerate(sample_rate)
        
        frames = bytearray()
        for i in range(num_samples):
            t = float(i) / sample_rate
            # Harmonic polyphonic tone with envelope
            envelope = min(1.0, t / 0.1) * min(1.0, (duration_sec - t) / 0.1) if duration_sec > 0.5 else 1.0
            val_left = int(16000 * envelope * (0.6 * math.sin(2 * math.pi * base_freq * t) + 
                                               0.3 * math.sin(2 * math.pi * (base_freq * 1.5) * t) + 
                                               0.1 * math.sin(2 * math.pi * (base_freq * 2.0) * t)))
            
            if channels == 1:
                frames.extend(struct.pack("<h", max(-32768, min(32767, val_left))))
            else:
                val_right = int(16000 * envelope * (0.6 * math.cos(2 * math.pi * (base_freq * 1.25) * t) + 
                                                    0.4 * math.sin(2 * math.pi * base_freq * t)))
                frames.extend(struct.pack("<hh", max(-32768, min(32767, val_left)), max(-32768, min(32767, val_right))))
        
        wf.writeframes(frames)
    
    size_kb = os.path.getsize(filepath) / 1024
    total_samples = num_samples * channels
    cap = (total_samples // 8) - 40
    print(f"Created {filename} ({duration_sec}s, {channels}ch, {sample_rate}Hz) - {size_kb:.1f} KB - Capacity: ~{cap:,} bytes ({label})")

# ==========================================
# 3. VIDEO (AVI) - RIFF AVI Raw DIB 24-bit 00db
# ==========================================
print("\n--- Generating AVI Video Files ---")

def le32(v):
    return struct.pack("<I", v)

def le16(v):
    return struct.pack("<H", v)

def chunk(cid, data):
    pad = b"\x00" if len(data) % 2 == 1 else b""
    return cid + le32(len(data)) + data + pad

def list_chunk(list_type, data):
    return chunk(b"LIST", list_type + data)

def create_raw_avi(filepath, width, height, num_frames, fps=30):
    # Calculate row stride aligned to 4 bytes for 24-bit RGB
    stride = ((width * 3) + 3) // 4 * 4
    frame_len = stride * height
    
    # Main AVI Header (avih) - 56 bytes
    # microsec_per_frame = 1000000 / fps
    us_per_frame = int(1000000 / fps)
    avih = (
        le32(us_per_frame) +  # dwMicroSecPerFrame
        le32(frame_len * fps) +  # dwMaxBytesPerSec
        le32(0) +  # dwPaddingGranularity
        le32(0x10) +  # dwFlags (AVIF_HASINDEX)
        le32(num_frames) +  # dwTotalFrames
        le32(0) +  # dwInitialFrames
        le32(1) +  # dwStreams
        le32(frame_len) +  # dwSuggestedBufferSize
        le32(width) +  # dwWidth
        le32(height) +  # dwHeight
        b"\x00" * 16  # dwReserved
    )
    
    # Stream Header (strh) - 56 bytes
    strh = (
        b"vids" +  # fccType
        b"DIB " +  # fccHandler
        le32(0) +  # dwFlags
        le16(0) + le16(0) +  # wPriority, wLanguage
        le32(0) +  # dwInitialFrames
        le32(1) +  # dwScale
        le32(fps) +  # dwRate
        le32(0) +  # dwStart
        le32(num_frames) +  # dwLength
        le32(frame_len) +  # dwSuggestedBufferSize
        le32(0) +  # dwQuality
        le32(0) +  # dwSampleSize
        le16(0) + le16(0) + le16(width) + le16(height)  # rcFrame
    )
    strh = strh.ljust(56, b"\x00")
    
    # Stream Format (strf) - BITMAPINFOHEADER 40 bytes
    strf = (
        le32(40) +  # biSize
        le32(width) +  # biWidth
        le32(height) +  # biHeight (positive = bottom-up)
        le16(1) +  # biPlanes
        le16(24) +  # biBitCount (24-bit RGB)
        le32(0) +  # biCompression (BI_RGB)
        le32(frame_len) +  # biSizeImage
        le32(0) +  # biXPelsPerMeter
        le32(0) +  # biYPelsPerMeter
        le32(0) +  # biClrUsed
        le32(0)    # biClrImportant
    )
    
    strl = chunk(b"strh", strh) + chunk(b"strf", strf)
    hdrl = list_chunk(b"hdrl", chunk(b"avih", avih) + list_chunk(b"strl", strl))
    
    # Frames in movi chunk
    movi_data = bytearray()
    for n in range(num_frames):
        # Generate dynamic moving colored pattern frame
        frame = bytearray(frame_len)
        cx = int((width // 2) + (width // 4) * math.sin(2 * math.pi * n / num_frames))
        cy = int((height // 2) + (height // 4) * math.cos(2 * math.pi * n / num_frames))
        r_sq = (min(width, height) // 6) ** 2
        
        for y in range(height):
            row_start = y * stride
            dy_sq = (y - cy) ** 2
            for x in range(width):
                px = row_start + x * 3
                dist = (x - cx) ** 2 + dy_sq
                if dist < r_sq:
                    frame[px] = 240      # B
                    frame[px + 1] = 180  # G
                    frame[px + 2] = 40   # R
                else:
                    frame[px] = (x * 255 // max(1, width)) % 256
                    frame[px + 1] = (y * 255 // max(1, height)) % 256
                    frame[px + 2] = (n * 255 // max(1, num_frames)) % 256
                    
        movi_data.extend(chunk(b"00db", frame))
    
    movi = list_chunk(b"movi", movi_data)
    
    avi_body = b"AVI " + hdrl + movi
    riff = chunk(b"RIFF", avi_body)
    
    with open(filepath, "wb") as f:
        f.write(riff)

video_configs = [
    ("01_tiny_64x64_15frames.avi", 64, 64, 15, "صغير جداً (Tiny)"),
    ("02_small_160x120_30frames.avi", 160, 120, 30, "صغير (Small)"),
    ("03_medium_320x240_30frames.avi", 320, 240, 30, "متوسط (Medium)"),
    ("04_large_320x240_60frames.avi", 320, 240, 60, "كبير (Large)"),
    ("05_xlarge_640x480_30frames.avi", 640, 480, 30, "كبير جداً (X-Large)"),
]

for filename, w, h, frames_count, label in video_configs:
    filepath = os.path.join(DIRS["video"], filename)
    create_raw_avi(filepath, w, h, frames_count, fps=30)
    size_kb = os.path.getsize(filepath) / 1024
    stride = ((w * 3) + 3) // 4 * 4
    total_frame_bytes = stride * h * frames_count
    cap = (total_frame_bytes // 8) - 40
    print(f"Created {filename} ({w}x{h}, {frames_count} frames) - {size_kb / 1024:.2f} MB - Capacity: ~{cap:,} bytes ({label})")

# ==========================================
# 4. TEXT (TXT) - UTF-8 Rich Arabic & English
# ==========================================
print("\n--- Generating TXT Text Files ---")

base_arabic_para = (
    "نظام الحارس هو منصة أمنية متكاملة للتراسل المشفر وإخفاء البيانات وحماية الملفات الرقمية. "
    "يقوم النظام على هندسة برمجية متقدمة تضمن أعلى معايير الخصوصية والأمان السيبراني، حيث تعتمد "
    "كافة العمليات التشفيرية على معالجة محلية داخلية دون الحاجة إلى خوادم وسيطة أو تسجيل أي بيانات "
    "بيانات تعريفية. يشمل النظام خوارزميات التشفير المتناظر AES-256-GCM واشتقاق المفاتيح PBKDF2 والتوقيع "
    "الرقمي RSA-PSS، بالإضافة إلى تقنيات إخفاء متطورة تعتمد على LSB في الصور والصوتيات والفيديو، "
    "ومحارف الفراغ الصفري في النصوص.\n\n"
)

base_english_para = (
    "Al-Haris is an advanced decentralized cybersecurity system designed for zero-trust encrypted "
    "messaging, multi-carrier steganography, and secure container management. All cryptographic "
    "primitives execute entirely locally on device memory, ensuring absolute confidentiality without "
    "relying on centralized servers or exposing telemetric logs. By implementing authenticated encryption "
    "schemes and strict bit-level LSB embedding algorithms, Al-Haris establishes state-of-the-art "
    "information hiding resilience and integrity validation across multiple media formats.\n\n"
)

text_configs = [
    ("01_micro_paragraph.txt", 500, "فقرة موجزة (Micro)"),
    ("02_short_article.txt", 5 * 1024, "مقال قصير (Short Article)"),
    ("03_medium_report.txt", 25 * 1024, "تقرير مفصل (Medium Report)"),
    ("04_large_document.txt", 100 * 1024, "وثيقة شاملة (Large Document)"),
    ("05_xlarge_corpus.txt", 500 * 1024, "مدونة نصية ضخمة (X-Large Corpus)"),
]

for filename, target_bytes, label in text_configs:
    filepath = os.path.join(DIRS["text"], filename)
    content = ""
    chunk = base_arabic_para + base_english_para
    while len(content.encode("utf-8")) < target_bytes:
        content += chunk
    
    # Trim to approximate target
    encoded = content.encode("utf-8")[:target_bytes]
    # Decode safely with replacement if edge cut
    final_text = encoded.decode("utf-8", errors="ignore")
    
    with open(filepath, "w", encoding="utf-8") as f:
        f.write(final_text)
        
    actual_size = os.path.getsize(filepath)
    print(f"Created {filename} - {actual_size / 1024:.2f} KB ({label})")

# ==========================================
# 5. PAYLOADS (FOR EMBEDDING & ENCRYPTION TESTS)
# ==========================================
print("\n--- Generating Test Payloads ---")

# Payload 1: Secret Text
p1_path = os.path.join(DIRS["payloads"], "01_secret_note.txt")
with open(p1_path, "w", encoding="utf-8") as f:
    f.write("سري للغاية: كلمة السر الخاصة بالخزنة هي HARIS-SECURE-2026-KEY.")

# Payload 2: CSV Data
p2_path = os.path.join(DIRS["payloads"], "02_confidential_records.csv")
with open(p2_path, "w", encoding="utf-8") as f:
    f.write("ID,Employee,Role,Clearance,Code\n1,Ahmed,Security Officer,TopSecret,ALH-01\n2,Sara,Cryptographer,Level5,ALH-02\n")

# Payload 3: Small Badge Image (PNG)
p3_path = os.path.join(DIRS["payloads"], "03_secret_badge.png")
badge = Image.new("RGB", (64, 64), color=(15, 76, 92))
b_draw = ImageDraw.Draw(badge)
b_draw.ellipse([8, 8, 56, 56], fill=(230, 187, 92), outline=(255, 255, 255))
badge.save(p3_path, format="PNG")

# Payload 4: Fake PDF header
p4_path = os.path.join(DIRS["payloads"], "04_mission_briefing.pdf")
with open(p4_path, "wb") as f:
    f.write(b"%PDF-1.5\n% Al-Haris Confidential Test Payload\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n")

# Payload 5: Folder with files to test folder stego / containers
p5_dir = os.path.join(DIRS["payloads"], "05_secret_folder")
os.makedirs(p5_dir, exist_ok=True)
with open(os.path.join(p5_dir, "plan.txt"), "w", encoding="utf-8") as f:
    f.write("خطة العمليات الميدانية رقم 402 - تصنيف سري.")
with open(os.path.join(p5_dir, "target.json"), "w", encoding="utf-8") as f:
    f.write('{"mission": "Al-Haris Verification", "status": "active"}')

print("Created 5 test payloads in 05_ملفات_الحمولة_Payloads.")
print("\nAll files generated successfully!")
