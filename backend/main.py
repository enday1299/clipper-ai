import os, uuid, json, shutil, subprocess, re
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen, Request
import yt_dlp, whisper
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from google import genai

load_dotenv()

# --- CONFIG ---
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
FFMPEG_EXE_PATH = "./ffmpeg.exe" 
WHISPER_MODEL = "base" # Bisa diganti 'small' kalau RAM laptop lu gede

app = FastAPI()

# Izinkan Frontend akses API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Folder Setup
BASE_DIR = Path(__file__).resolve().parent
VIDEO_DIR = BASE_DIR / "videos"
AUDIO_DIR = BASE_DIR / "audio"
VIDEO_DIR.mkdir(exist_ok=True); AUDIO_DIR.mkdir(exist_ok=True)

# Mount folder video biar bisa ditonton di browser
app.mount("/outputs", StaticFiles(directory=str(VIDEO_DIR)), name="outputs")

# --- UTILS ---
def slugify(text):
    """Membersihkan nama file dari karakter aneh"""
    text = text.lower()
    text = re.sub(r'[^a-z0-9]+', '_', text).strip('_')
    return text if text else "clip"

# --- SCHEMAS ---
class VideoRequest(BaseModel):
    url: str

class TranscriptRequest(BaseModel):
    transcript: str
    num_clips: int = 3
    duration: int = 60

class ClipRequest(BaseModel):
    url: str
    start: int
    end: int
    title: str

# --- ROUTES ---
@app.get("/")
def home():
    return {"status": "online", "message": "Magic Backend Ready!"}

@app.post("/analyze")
async def analyze_video(data: VideoRequest):
    try:
        params = urlencode({"url": data.url, "format": "json"})
        req = Request(f"https://www.youtube.com/oembed?{params}", headers={"User-Agent": "Mozilla/5.0"})
        with urlopen(req, timeout=10) as response:
            payload = json.loads(response.read().decode("utf-8"))
        return {
            "status": "success", 
            "title": payload.get("title"), 
            "thumbnail": payload.get("thumbnail_url"),
            "author": payload.get("author_name")
        }
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.post("/transcribe")
async def transcribe_video(data: VideoRequest):
    audio_id = str(uuid.uuid4())
    mp3_path = AUDIO_DIR / f"{audio_id}.mp3"
    ydl_opts = {
        'format': 'bestaudio/best',
        'outtmpl': str(AUDIO_DIR / f"{audio_id}.%(ext)s"),
        'ffmpeg_location': FFMPEG_EXE_PATH,
        'postprocessors': [{'key': 'FFmpegExtractAudio','preferredcodec': 'mp3','preferredquality': '192'}],
        'quiet': True,
    }
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([data.url])
        # Proses Whisper
        model = whisper.load_model(WHISPER_MODEL)
        result = model.transcribe(str(mp3_path))
        return {"status": "success", "transcript": result["text"].strip()}
    except Exception as e:
        return {"status": "error", "message": str(e)}
    finally:
        if mp3_path.exists(): os.remove(mp3_path)

@app.post("/find-moments")
async def find_moments(data: TranscriptRequest):
    try:
        client = genai.Client(api_key=GEMINI_API_KEY)
        prompt = f"""
        Analisa transkrip video ini.
        Pilih {data.num_clips} momen viral dengan durasi masing-masing sekitar {data.duration} detik.
        Kembalikan HANYA array JSON: [{{"start": int, "end": int, "title": "string", "reason": "string"}}].
        Transkrip: {data.transcript}
        """
        # Gunakan Gemini 3.1 Flash Lite biar hemat kuota
        response = client.models.generate_content(model="gemini-3-flash-preview", contents=prompt)
        raw_text = response.text.replace("```json", "").replace("```", "").strip()
        return {"status": "success", "moments": json.loads(raw_text)}
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.post("/clip")
async def clip_video(data: ClipRequest):
    clean_title = slugify(data.title)
    short_id = str(uuid.uuid4())[:4]
    original_path = VIDEO_DIR / f"temp_{short_id}.mp4"
    # Nama file fix untuk preview
    clip_name = f"{clean_title}.mp4"
    clip_path = VIDEO_DIR / clip_name
    
    ydl_opts = {
        'format': 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best', 
        'outtmpl': str(original_path), 
        'ffmpeg_location': FFMPEG_EXE_PATH, 
        'quiet': True
    }
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([data.url])
        
        # Eksekusi FFmpeg
        cmd = [
            FFMPEG_EXE_PATH, "-y",
            "-ss", str(data.start),
            "-i", str(original_path),
            "-t", str(data.end - data.start),
            "-c:v", "libx264", "-c:a", "aac",
            str(clip_path)
        ]
        subprocess.run(cmd, check=True)
        return {"status": "success", "file_name": clip_name}
    except Exception as e:
        return {"status": "error", "message": str(e)}
    finally:
        if original_path.exists(): os.remove(original_path)

if __name__ == "__main__":
    import uvicorn
    # Menjalankan server pada IP Network agar bisa diakses
    uvicorn.run(app, host="0.0.0.0", port=8000)