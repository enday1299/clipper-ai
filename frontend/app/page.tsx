"use client";

import { useState } from "react";

export default function App() {
  // GANTI IP INI JIKA LAPTOP LU BERUBAH IP-NYA
  const API_BASE = "http://172.16.1.85:8000";

  const [url, setUrl] = useState("");
  const [numClips, setNumClips] = useState(3);
  const [targetDuration, setTargetDuration] = useState(60);
  
  const [status, setStatus] = useState("Siap Beraksi");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  
  const [analyzeData, setAnalyzeData] = useState<any>(null);
  const [moments, setMoments] = useState<any[]>([]);
  const [finishedClips, setFinishedClips] = useState<string[]>([]);

  const apiCall = async (endpoint: string, body: object) => {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (data.status === "error") throw new Error(data.message);
    return data;
  };

  const handleMagic = async () => {
    if (!url) return setError("Link YouTube wajib diisi, Bre!");
    
    setLoading(true);
    setError("");
    setProgress(0);
    setMoments([]);
    setFinishedClips([]);
    setAnalyzeData(null);

    try {
      // 1. ANALYZE (0 - 10%)
      setStatus("Tahap 1: Menganalisa Video...");
      setProgress(5);
      const aData = await apiCall("/analyze", { url });
      setAnalyzeData(aData);
      setProgress(10);

      // 2. TRANSCRIBE (10 - 50%) - Ini proses paling lama
      setStatus("Tahap 2: Menyimak Audio (Transcribe)...");
      const tData = await apiCall("/transcribe", { url });
      setTranscript(tData.transcript); // State internal ga perlu ditampilin
      setProgress(50);

      // 3. AI MOMENTS (50 - 70%)
      setStatus("Tahap 3: AI Mencari Momen Viral...");
      const mData = await apiCall("/find-moments", { 
        transcript: tData.transcript, 
        num_clips: numClips, 
        duration: targetDuration 
      });
      setMoments(mData.moments);
      setProgress(70);

      // 4. CLIPPING (70 - 100%)
      setStatus("Tahap 4: Memotong Video...");
      const stepSize = 30 / mData.moments.length;
      
      for (let i = 0; i < mData.moments.length; i++) {
        const m = mData.moments[i];
        setStatus(`Sedang Memotong: ${m.title}`);
        const cData = await apiCall("/clip", { 
          url, 
          start: m.start, 
          end: m.end, 
          title: m.title 
        });
        setFinishedClips((prev) => [...prev, cData.file_name]);
        setProgress((prev) => Math.min(prev + stepSize, 99));
      }

      setProgress(100);
      setStatus("SEMUA PROSES SELESAI! Selamat Ngonten!");
    } catch (err: any) {
      setError(err.message);
      setStatus("Terjadi Kesalahan!");
    } finally {
      setLoading(false);
    }
  };

  // Helper untuk reset transkrip di memory (ga perlu state display)
  const setTranscript = (val: string) => {}; 

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-12 font-sans text-slate-900">
      <div className="mx-auto max-w-5xl">
        <header className="text-center mb-10">
          <h1 className="text-5xl font-black mb-3 bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
            CLIPPER PRO MAGIC 🪄
          </h1>
          <p className="text-slate-400 font-medium">Satu Klik Jadi Konten Viral</p>
        </header>

        {/* Form Utama */}
        <div className="bg-white p-8 rounded-[2.5rem] shadow-2xl border border-slate-100 mb-10">
          <div className="mb-6">
            <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Link YouTube</label>
            <input 
              className="w-full border-2 border-slate-50 p-5 rounded-2xl outline-none focus:border-indigo-500 text-lg bg-slate-50 transition-all font-medium"
              placeholder="https://youtube.com/watch?v=..." 
              value={url} onChange={(e) => setUrl(e.target.value)} 
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
              <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Jumlah Klip</label>
              <div className="flex items-center gap-4">
                <input 
                  type="range" min="1" max="10" className="flex-1 accent-indigo-600"
                  value={numClips} onChange={(e) => setNumClips(Number(e.target.value))}
                />
                <span className="text-2xl font-black text-indigo-600 w-8">{numClips}</span>
              </div>
            </div>
            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
              <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Target Durasi (Detik)</label>
              <div className="flex items-center gap-4">
                <input 
                  type="range" min="15" max="180" step="15" className="flex-1 accent-pink-600"
                  value={targetDuration} onChange={(e) => setTargetDuration(Number(e.target.value))}
                />
                <span className="text-2xl font-black text-pink-600 w-12">{targetDuration}</span>
              </div>
            </div>
          </div>

          <button 
            onClick={handleMagic}
            disabled={loading}
            className="w-full bg-slate-900 text-white p-6 rounded-2xl font-black text-xl shadow-xl hover:bg-black active:scale-95 transition-all disabled:opacity-50 disabled:grayscale"
          >
            {loading ? "SIHIR SEDANG BERJALAN... ✨" : "MULAI PROSES MAGIC (1-CLICK) 🚀"}
          </button>
        </div>

        {/* Progress Section */}
        {(loading || progress > 0) && (
          <div className="mb-10 animate-in fade-in slide-in-from-top-4 duration-500">
            <div className="flex justify-between items-end mb-3">
              <span className="font-black text-indigo-600 uppercase tracking-tighter text-sm italic">{status}</span>
              <span className="font-mono font-black text-2xl text-slate-300">{Math.round(progress)}%</span>
            </div>
            <div className="w-full h-4 bg-slate-200 rounded-full overflow-hidden shadow-inner">
              <div 
                className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 transition-all duration-500 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {error && <div className="bg-red-500 text-white p-5 rounded-2xl mb-10 font-bold shadow-lg text-center animate-bounce">⚠️ {error}</div>}

        {/* Detail Video Section */}
        {analyzeData && (
          <div className="bg-white p-6 rounded-[2rem] shadow-lg border border-slate-100 flex flex-col md:flex-row gap-6 items-center mb-10 animate-in zoom-in duration-300">
            <div className="relative w-full md:w-64 aspect-video rounded-2xl overflow-hidden shadow-md">
                <img src={analyzeData.thumbnail} className="w-full h-full object-cover" alt="thumb" />
                <div className="absolute inset-0 bg-black/20" />
            </div>
            <div className="flex-1 text-center md:text-left">
              <p className="text-[10px] font-black text-indigo-500 uppercase tracking-[0.2em] mb-1">Menganalisa Video:</p>
              <h2 className="text-xl font-bold text-slate-800 leading-tight mb-2">{analyzeData.title}</h2>
              <p className="text-sm text-slate-400 font-medium">Oleh: {analyzeData.author}</p>
            </div>
          </div>
        )}

        {/* Results Grid */}
        {moments.length > 0 && (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {moments.map((m, i) => {
              const cleanTitle = m.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').trim().replace(/^_+|_+$/g, '');
              const fileName = `${cleanTitle}.mp4`;
              const isReady = finishedClips.includes(fileName);

              return (
                <div key={i} className="bg-white p-6 rounded-[2rem] shadow-md border border-slate-100 flex flex-col h-full hover:shadow-xl transition-shadow">
                  <div className="flex justify-between items-center mb-4">
                    <span className="bg-pink-100 text-pink-600 text-[10px] font-black px-3 py-1 rounded-full uppercase">
                      {m.start}s - {m.end}s
                    </span>
                    <div className={`h-2 w-2 rounded-full ${isReady ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-slate-200 animate-pulse'}`} />
                  </div>
                  
                  <h3 className="font-bold text-slate-800 mb-4 leading-tight h-12 line-clamp-2">{m.title}</h3>
                  
                  <div className="aspect-video bg-slate-50 rounded-2xl overflow-hidden mb-5 flex items-center justify-center border-2 border-dashed border-slate-200 relative group">
                    {isReady ? (
                      <video key={fileName} controls className="w-full h-full object-cover">
                        <source src={`${API_BASE}/outputs/${fileName}`} type="video/mp4" />
                      </video>
                    ) : (
                      <div className="text-center px-4">
                        <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                        <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest">Antre Dipotong...</p>
                      </div>
                    )}
                  </div>
                  
                  <div className="bg-slate-50 p-4 rounded-xl flex-1">
                    <p className="text-[11px] text-slate-400 font-bold uppercase mb-1">AI Reason:</p>
                    <p className="text-[11px] text-slate-600 italic leading-relaxed">"{m.reason}"</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}