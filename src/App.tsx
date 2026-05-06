import { useState, useRef, useEffect } from 'react';
import { 
  Camera, 
  Upload, 
  Sprout, 
  History, 
  Calendar, 
  BookOpen, 
  CheckCircle2, 
  XCircle, 
  ThumbsUp, 
  Frown,
  Loader2,
  Trash2,
  Plus,
  Leaf,
  MessageSquare,
  Send
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, Type } from '@google/genai';
import { cn } from './lib/utils';
import { PlantDiagnosis, CareTask, DiseaseInfo } from './types';
import Markdown from 'react-markdown';
import { format } from 'date-fns';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const MOCK_DISEASES: DiseaseInfo[] = [
  {
    name: "Hawar Daun (Leaf Blight)",
    symptoms: "Bercak coklat pada daun, tepi daun mengering.",
    treatment: "Semprotkan fungisida berbahan aktif tembaga, kurangi kelembapan.",
    prevention: "Atur jarak tanam, hindari penyiraman sore hari."
  },
  {
    name: "Karat Daun (Leaf Rust)",
    symptoms: "Bercak seperti serbuk jingga/coklat di bawah daun.",
    treatment: "Gunakan belerang atau klorotalonil.",
    prevention: "Gunakan varietas tahan penyakit, buang daun sakit."
  },
  {
    name: "Layu Fusarium",
    symptoms: "Tanaman layu mendadak meskipun air cukup.",
    treatment: "Tidak ada obat efektif, cabut dan bakar tanaman.",
    prevention: "Rotasi tanaman, gunakan tanah steril."
  }
];

export default function App() {
  const [activeTab, setActiveTab] = useState<'scan' | 'tracker' | 'encyclopedia' | 'chat'>('scan');
  const [messages, setMessages] = useState<{role: 'user' | 'model', content: string}[]>(() => {
    const saved = localStorage.getItem('agroscan_chat');
    return saved ? JSON.parse(saved) : [{ role: 'model', content: 'Halo! Saya Sobat Agro. Ada yang bisa saya bantu terkait tanaman atau kebun Anda hari ini?' }];
  });
  const [chatInput, setChatInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [diagnoses, setDiagnoses] = useState<PlantDiagnosis[]>(() => {
    const saved = localStorage.getItem('agroscan_diagnoses');
    return saved ? JSON.parse(saved) : [];
  });
  const [tasks, setTasks] = useState<CareTask[]>(() => {
    const saved = localStorage.getItem('agroscan_tasks');
    return saved ? JSON.parse(saved) : [];
  });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem('agroscan_diagnoses', JSON.stringify(diagnoses));
  }, [diagnoses]);

  useEffect(() => {
    localStorage.setItem('agroscan_tasks', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem('agroscan_chat', JSON.stringify(messages));
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setSelectedImage(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const analyzePlant = async () => {
    if (!selectedImage) return;

    setIsAnalyzing(true);
    try {
      const base64Data = selectedImage.split(',')[1];
      const model = ai.getGenerativeModel({ 
        model: 'gemini-3-flash-preview',
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isHealthy: { type: Type.BOOLEAN },
              healthPercentage: { type: Type.NUMBER },
              diseaseName: { type: Type.STRING },
              recommendations: { type: Type.STRING }
            },
            required: ["isHealthy", "healthPercentage", "recommendations"]
          }
        }
      });
      
      const response = await model.generateContent([
        { text: "Analisis foto tanaman ini. Berikan hasil dalam format JSON: { 'isHealthy': boolean, 'healthPercentage': number (0-100), 'diseaseName': string (kosongkan jika sehat), 'recommendations': string (saran dalam Bahasa Indonesia) }" },
        { inlineData: { mimeType: "image/jpeg", data: base64Data } }
      ]);

      const result = JSON.parse(response.response.text() || '{}');
      
      const newDiagnosis: PlantDiagnosis = {
        id: crypto.randomUUID(),
        image: selectedImage,
        timestamp: Date.now(),
        isHealthy: result.isHealthy,
        healthPercentage: result.healthPercentage,
        diseaseName: result.diseaseName,
        recommendations: result.recommendations,
        analysisRaw: response.text || ""
      };

      setDiagnoses([newDiagnosis, ...diagnoses]);
      setSelectedImage(null);
      // Optional: scroll to results
    } catch (error) {
      console.error("Diagnosis error:", error);
      alert("Maaf, terjadi kesalahan saat menganalisis. Silakan coba lagi.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const addTask = () => {
    const title = prompt("Apa kegiatan perawatan hari ini?");
    if (title) {
      const newTask: CareTask = {
        id: crypto.randomUUID(),
        title,
        date: new Date().toISOString(),
        completed: false,
        type: 'other'
      };
      setTasks([newTask, ...tasks]);
    }
  };

  const toggleTask = (id: string) => {
    setTasks(tasks.map(t => t.id === id ? { ...t, completed: !t.completed } : t));
  };

  const deleteTask = (id: string) => {
    setTasks(tasks.filter(t => t.id !== id));
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isTyping) return;

    const userMsg = chatInput;
    setChatInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setIsTyping(true);

    try {
      const chat = ai.getGenerativeModel({ model: 'gemini-3-flash-preview' }).startChat({
        history: messages.slice(1).map(m => ({
          role: m.role,
          parts: [{ text: m.content }]
        }))
      });

      const result = await chat.sendMessage(`Anda adalah "Sobat Agro", asisten ahli pertanian untuk petani Indonesia. Jawablah pertanyaan berikut dengan bahasa yang mudah dimengerti, praktis, dan informatif: ${userMsg}`);
      const responseText = result.response.text();
      
      setMessages(prev => [...prev, { role: 'model', content: responseText }]);
    } catch (error) {
      console.error("Chat error:", error);
      setMessages(prev => [...prev, { role: 'model', content: "Maaf, Sobat Agro sedang kurang enak badan. Bisa ulangi pertanyaannya nanti?" }]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FDFCFB] text-[#2D3436] font-sans">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-[#E6E6E6] px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-[#2ECC71] rounded-xl flex items-center justify-center text-white shadow-lg shadow-green-200">
              <Leaf size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#1E272E]">Agroscan</h1>
              <p className="text-[10px] uppercase tracking-widest text-[#8E9299] font-semibold">Sahabat Petani Modern</p>
            </div>
          </div>
          
          <nav className="flex gap-1 bg-[#F5F5F5] p-1 rounded-full border border-[#E6E6E6] overflow-x-auto no-scrollbar max-w-full">
            {[
              { id: 'scan', icon: Camera, label: 'Cek' },
              { id: 'chat', icon: MessageSquare, label: 'Tanya' },
              { id: 'tracker', icon: Calendar, label: 'Jadwal' },
              { id: 'encyclopedia', icon: BookOpen, label: 'Info' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all duration-200",
                  activeTab === tab.id 
                    ? "bg-white text-[#2ECC71] shadow-sm ring-1 ring-black/5" 
                    : "text-[#8E9299] hover:text-[#2D3436]"
                )}
              >
                <tab.icon size={16} />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-6">
        <AnimatePresence mode="wait">
          {activeTab === 'scan' && (
            <motion.div
              key="scan"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-12"
            >
              {/* Hero / Upload Section */}
              <section className="bg-white rounded-[32px] p-8 border border-[#E6E6E6] shadow-sm space-y-8">
                <div className="text-center space-y-2">
                  <h2 className="text-3xl font-bold text-[#1E272E]">Cek Kesehatan Tanamanmu</h2>
                  <p className="text-[#636E72] max-w-md mx-auto">
                    Gunakan kamera atau upload foto daun tanaman untuk deteksi otomatis oleh AI kami.
                  </p>
                </div>

                <div className="flex flex-col items-center gap-6">
                  {selectedImage ? (
                    <div className="relative group">
                      <img 
                        src={selectedImage} 
                        alt="Preview" 
                        className="w-full max-w-sm aspect-square object-cover rounded-2xl shadow-xl ring-4 ring-white"
                      />
                      <button 
                        onClick={() => setSelectedImage(null)}
                        className="absolute -top-3 -right-3 w-8 h-8 bg-red-500 text-white rounded-full flex items-center justify-center shadow-lg hover:bg-red-600 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-4 w-full max-w-md">
                      <button 
                        onClick={() => cameraInputRef.current?.click()}
                        className="flex-1 aspect-square bg-[#F5F5F5] rounded-2xl border-2 border-dashed border-[#D1D1D1] hover:border-[#2ECC71] hover:bg-green-50 transition-all flex flex-col items-center justify-center gap-3 group"
                      >
                        <Camera size={32} className="text-[#8E9299] group-hover:text-[#2ECC71] transition-colors" />
                        <span className="text-sm font-semibold text-[#8E9299] group-hover:text-[#2ECC71]">Ambil Foto</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          capture="environment" 
                          className="hidden" 
                          ref={cameraInputRef}
                          onChange={handleImageSelect}
                        />
                      </button>
                      
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="flex-1 aspect-square bg-[#F5F5F5] rounded-2xl border-2 border-dashed border-[#D1D1D1] hover:border-[#2ECC71] hover:bg-green-50 transition-all flex flex-col items-center justify-center gap-3 group"
                      >
                        <Upload size={32} className="text-[#8E9299] group-hover:text-[#2ECC71] transition-colors" />
                        <span className="text-sm font-semibold text-[#8E9299] group-hover:text-[#2ECC71]">Upload Galeri</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          className="hidden" 
                          ref={fileInputRef}
                          onChange={handleImageSelect}
                        />
                      </button>
                    </div>
                  )}

                  <button
                    disabled={!selectedImage || isAnalyzing}
                    onClick={analyzePlant}
                    className={cn(
                      "w-full max-w-xs py-4 rounded-xl font-bold text-white transition-all shadow-lg flex items-center justify-center gap-2",
                      selectedImage && !isAnalyzing 
                        ? "bg-[#2ECC71] hover:bg-[#27AE60] active:scale-95 shadow-green-200" 
                        : "bg-[#D1D1D1] cursor-not-allowed"
                    )}
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 size={20} className="animate-spin" />
                        Menganalisis...
                      </>
                    ) : (
                      <>
                        <Sprout size={20} />
                        Deteksi Tanaman Sekarang!
                      </>
                    )}
                  </button>
                </div>
              </section>

              {/* Discovery Section */}
              <section className="space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <History size={20} className="text-[#2ECC71]" />
                    Hasil Deteksi Terbaru
                  </h3>
                  <span className="text-xs font-mono text-[#8E9299] uppercase tracking-wider">{diagnoses.length} Hasil</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {diagnoses.length > 0 ? (
                    diagnoses.map((item) => (
                      <motion.div
                        layout
                        key={item.id}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-white rounded-3xl border border-[#E6E6E6] overflow-hidden shadow-sm hover:shadow-md transition-shadow"
                      >
                        <div className="relative h-48">
                          <img src={item.image} className="w-full h-full object-cover" />
                          <div className={cn(
                            "absolute top-4 right-4 px-3 py-1.5 rounded-full flex items-center gap-1.5 font-bold text-xs shadow-lg",
                            item.isHealthy ? "bg-green-500 text-white" : "bg-red-500 text-white"
                          )}>
                            {item.isHealthy ? <ThumbsUp size={12} /> : <XCircle size={12} />}
                            {item.healthPercentage}% {item.isHealthy ? "Sehat" : "Sakit"}
                          </div>
                        </div>
                        <div className="p-6 space-y-4">
                          <div className="flex items-center gap-3">
                            <span className="text-2xl">{item.isHealthy ? "👍" : "😟"}</span>
                            <div>
                              <h4 className="font-bold text-[#1E272E]">
                                {item.isHealthy ? "Tanaman Sehat!" : item.diseaseName || "Penyakit Terdeteksi"}
                              </h4>
                              <p className="text-[10px] text-[#8E9299] uppercase tracking-wider font-semibold">
                                {format(item.timestamp, 'dd MMM yyyy, HH:mm')}
                              </p>
                            </div>
                          </div>
                          
                          <div className="bg-[#F8F9FA] rounded-xl p-4 border border-[#E6E6E6]">
                            <p className="text-xs font-semibold text-[#8E9299] uppercase tracking-wide mb-2">Saran Ahli:</p>
                            <div className="text-sm text-[#2D3436] leading-relaxed">
                              <Markdown>{item.recommendations}</Markdown>
                            </div>
                          </div>

                          <button 
                            onClick={() => setDiagnoses(diagnoses.filter(d => d.id !== item.id))}
                            className="text-[10px] font-bold text-red-500 hover:text-red-600 flex items-center gap-1 uppercase tracking-wider"
                          >
                            <Trash2 size={10} /> hapus data
                          </button>
                        </div>
                      </motion.div>
                    ))
                  ) : (
                    <div className="col-span-full py-20 text-center bg-[#F5F5F5] rounded-[32px] border-2 border-dashed border-[#D1D1D1]">
                      <Sprout size={48} className="mx-auto text-[#D1D1D1] mb-4" />
                      <p className="text-[#8E9299] font-medium">Belum ada tanaman yang dideteksi.</p>
                      <p className="text-xs text-[#8E9299]/70 mt-1">Hasil deteksi kamu akan muncul di sini.</p>
                    </div>
                  )}
                </div>
              </section>
            </motion.div>
          )}

          {activeTab === 'chat' && (
            <motion.div
              key="chat"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="flex flex-col h-[calc(100vh-200px)] bg-white rounded-[32px] border border-[#E6E6E6] shadow-sm overflow-hidden"
            >
              <div className="p-6 border-b border-[#E6E6E6] bg-green-50/50 flex items-center gap-3">
                <div className="w-10 h-10 bg-[#2ECC71] rounded-full flex items-center justify-center text-white">
                  <MessageSquare size={20} />
                </div>
                <div>
                  <h2 className="font-bold text-[#1E272E]">Sobat Agro</h2>
                  <p className="text-[10px] text-[#2ECC71] font-bold uppercase tracking-wider">Online • Asisten AI Pertanian</p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {messages.map((msg, i) => (
                  <div key={i} className={cn(
                    "flex flex-col max-w-[85%]",
                    msg.role === 'user' ? "ml-auto items-end" : "mr-auto items-start"
                  )}>
                    <div className={cn(
                      "px-4 py-3 rounded-2xl text-sm leading-relaxed",
                      msg.role === 'user' 
                        ? "bg-[#2ECC71] text-white rounded-tr-none shadow-md shadow-green-100" 
                        : "bg-[#F5F5F5] text-[#2D3436] rounded-tl-none border border-[#E6E6E6]"
                    )}>
                      <Markdown>{msg.content}</Markdown>
                    </div>
                  </div>
                ))}
                {isTyping && (
                  <div className="flex items-center gap-2 text-[#8E9299]">
                    <Loader2 size={14} className="animate-spin" />
                    <span className="text-[10px] font-bold uppercase tracking-widest">Sobat Agro sedang berpikir...</span>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={sendMessage} className="p-4 bg-[#FDFCFB] border-t border-[#E6E6E6] flex gap-2">
                <input 
                  type="text" 
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Tanya harga pupuk, cara tanam padi..."
                  className="flex-1 bg-white border border-[#D1D1D1] rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2ECC71]/20 focus:border-[#2ECC71] transition-all"
                />
                <button 
                  type="submit"
                  disabled={!chatInput.trim() || isTyping}
                  className="bg-[#2ECC71] text-white p-3 rounded-xl hover:bg-[#27AE60] disabled:opacity-50 transition-all shadow-lg active:scale-90"
                >
                  <Send size={20} />
                </button>
              </form>
            </motion.div>
          )}

          {activeTab === 'tracker' && (
            <motion.div
              key="tracker"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">Jadwal Perawatan</h2>
                  <p className="text-sm text-[#8E9299]">Kelola rutinitas kebunmu agar selalu subur.</p>
                </div>
                <button 
                  onClick={addTask}
                  className="w-12 h-12 bg-[#2ECC71] text-white rounded-full flex items-center justify-center shadow-lg hover:shadow-green-200 active:scale-90 transition-all"
                >
                  <Plus />
                </button>
              </div>

              <div className="space-y-4">
                {tasks.length > 0 ? (
                  tasks.map(task => (
                    <motion.div
                      layout
                      key={task.id}
                      className={cn(
                        "flex items-center justify-between p-5 rounded-[24px] border transition-all",
                        task.completed 
                          ? "bg-[#F5F5F5] border-[#E6E6E6] opacity-60" 
                          : "bg-white border-[#E6E6E6] shadow-sm hover:border-green-200"
                      )}
                    >
                      <div className="flex items-center gap-4">
                        <button 
                          onClick={() => toggleTask(task.id)}
                          className={cn(
                            "w-8 h-8 rounded-full border-2 flex items-center justify-center transition-colors",
                            task.completed ? "bg-green-500 border-green-500 text-white" : "border-[#D1D1D1] hover:border-green-500"
                          )}
                        >
                          {task.completed && <CheckCircle2 size={16} />}
                        </button>
                        <div>
                          <p className={cn("font-bold text-lg", task.completed && "line-through text-[#636E72]")}>{task.title}</p>
                          <p className="text-xs text-[#8E9299]">{format(new Date(task.date), 'eeee, dd MMMM yyyy')}</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => deleteTask(task.id)}
                        className="text-[#8E9299] hover:text-red-500 transition-colors p-2"
                      >
                        <Trash2 size={20} />
                      </button>
                    </motion.div>
                  ))
                ) : (
                  <div className="text-center py-20 bg-[#F5F5F5] rounded-[32px] border-2 border-dashed border-[#D1D1D1]">
                    <Calendar size={48} className="mx-auto text-[#D1D1D1] mb-4" />
                    <p className="text-[#8E9299] font-medium">Jadwal masih kosong.</p>
                    <button onClick={addTask} className="text-[#2ECC71] text-sm font-bold mt-2">Masukan kegiatan pertama</button>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'encyclopedia' && (
            <motion.div
              key="encyclopedia"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div>
                <h2 className="text-2xl font-bold">Ensiklopedia Penyakit</h2>
                <p className="text-sm text-[#8E9299]">Cari tahu tentang penyakit tanaman dan cara mengatasinya.</p>
              </div>

              <div className="grid gap-6">
                {MOCK_DISEASES.map((disease, i) => (
                  <div key={i} className="bg-white rounded-[32px] p-8 border border-[#E6E6E6] shadow-sm space-y-6">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center flex-shrink-0">
                        <BookOpen size={24} />
                      </div>
                      <h3 className="text-xl font-bold text-[#1E272E]">{disease.name}</h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-2">
                        <p className="text-[10px] uppercase font-bold tracking-widest text-red-400">Gejala</p>
                        <p className="text-sm text-[#636E72] leading-relaxed">{disease.symptoms}</p>
                      </div>
                      <div className="space-y-2">
                        <p className="text-[10px] uppercase font-bold tracking-widest text-[#2ECC71]">Pengobatan</p>
                        <p className="text-sm text-[#636E72] leading-relaxed">{disease.treatment}</p>
                      </div>
                      <div className="space-y-2">
                        <p className="text-[10px] uppercase font-bold tracking-widest text-blue-400">Pencegahan</p>
                        <p className="text-sm text-[#636E72] leading-relaxed">{disease.prevention}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-green-50 p-8 rounded-[32px] border border-green-100">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-green-500 text-white rounded-full flex items-center justify-center flex-shrink-0">
                    <Sprout size={20} />
                  </div>
                  <div>
                    <h4 className="font-bold text-[#1E272E] mb-2">Tips Petani Pintar</h4>
                    <p className="text-sm text-green-800 leading-relaxed italic">
                      "Mencegah lebih baik daripada mengobati. Selalu pastikan sirkulasi udara di sekitar tanaman terjaga dengan baik dan hindari menyiram daun di sore hari untuk mencegah jamur."
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="max-w-4xl mx-auto p-12 text-center border-t border-[#E6E6E6] mt-20">
        <div className="flex items-center justify-center gap-2 mb-4">
          <Leaf size={20} className="text-[#2ECC71]" />
          <span className="font-bold text-lg tracking-tight">Agroscan</span>
        </div>
        <p className="text-xs text-[#8E9299]">© 2026 Agroscan Digital Agriculture. Semua Hak Dilindungi.</p>
      </footer>
    </div>
  );
}
