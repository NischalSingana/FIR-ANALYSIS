import Link from 'next/link';
import { 
  FileText, 
  MapPin, 
  BarChart2, 
  ArrowRight 
} from 'lucide-react';

export default function Home() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[85vh] text-center space-y-12 relative overflow-hidden">
        {/* Background Gradients */}
        <div className="absolute top-0 -left-20 w-72 h-72 bg-indigo-500/20 rounded-full blur-[100px] pointer-events-none" />
        <div className="absolute bottom-0 -right-20 w-80 h-80 bg-emerald-500/10 rounded-full blur-[120px] pointer-events-none" />

        <div className="relative z-10 space-y-6 max-w-4xl px-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/50 border border-slate-700 text-sm text-slate-300 mb-4">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                System Operational v1.2
            </div>
            
            <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight text-white leading-tight">
                Next-Gen <br /> 
                <span className="bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 animate-gradient-x">
                    FIR Analysis System
                </span>
            </h1>
            
            <p className="max-w-2xl mx-auto text-lg text-slate-400 leading-relaxed">
                Transform raw PDF FIRs into actionable intelligence. 
                Our AI engine extracts critical data, analyzes severity trends, and maps geometric hotspots automatically.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center mt-8">
                <Link 
                    href="/dashboard" 
                    className="group px-8 py-3.5 bg-white text-slate-900 rounded-xl font-bold hover:bg-slate-100 transition-transform active:scale-95 flex items-center justify-center gap-2"
                >
                    View Dashboard <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </Link>
                <Link 
                    href="/upload" 
                    className="px-8 py-3.5 bg-slate-800 text-white rounded-xl font-semibold border border-slate-700 hover:bg-slate-700 hover:border-slate-600 transition-colors flex items-center justify-center"
                >
                    Upload New FIR
                </Link>
            </div>
        </div>

        {/* Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full max-w-5xl px-4 mt-16 pb-20">
            <FeatureCard 
                href="/upload"
                icon={<FileText size={32} className="text-indigo-400" />}
                title="AI Extraction"
                desc="OCR & NLP processing for Typed/Handwritten FIRs in English & Telugu."
                color="border-indigo-500/30 hover:border-indigo-500/60 bg-indigo-500/5"
            />
            <FeatureCard 
                href="/dashboard"
                icon={<BarChart2 size={32} className="text-emerald-400" />}
                title="Advanced Analytics"
                desc="Visualize crash patterns, severity distribution, and temporal trends."
                color="border-emerald-500/30 hover:border-emerald-500/60 bg-emerald-500/5"
            />
            <FeatureCard 
                href="/hotspots"
                icon={<MapPin size={32} className="text-amber-400" />}
                title="Hotspot Mapping"
                desc="Geospatial visualization of high-risk zones and black spots."
                color="border-amber-500/30 hover:border-amber-500/60 bg-amber-500/5"
            />
        </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function FeatureCard({ href, icon, title, desc, color }: any) {
    return (
        <Link 
            href={href} 
            className={`group p-8 rounded-2xl border transition-all duration-300 hover:shadow-2xl hover:-translate-y-1 relative overflow-hidden backdrop-blur-sm ${color}`}
        >
            <div className="mb-4 p-4 rounded-xl bg-slate-900/50 w-fit group-hover:scale-110 transition-transform duration-300">
                {icon}
            </div>
            <h3 className="text-xl font-bold text-white mb-2">{title}</h3>
            <p className="text-sm text-slate-400 leading-relaxed group-hover:text-slate-300 transition-colors">
                {desc}
            </p>
            <div className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity transform translate-x-2 group-hover:translate-x-0">
                <ArrowRight size={20} className="text-slate-500" />
            </div>
        </Link>
    );
}
