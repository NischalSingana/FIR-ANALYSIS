"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { 
    FileText, 
    Search, 
    MapPin, 
    Calendar, 
    AlertTriangle, 
    ChevronRight,
    Users,
    Car
} from 'lucide-react';
import { API_BASE_URL } from "@/lib/api";

interface Accident {
    id: number;
    fir_number: string;
    incident_date: string;
    cause: string;
    severity: string;
    address: string;
    city: string;
    victim_count: number;
    vehicle_count: number;
    status: string;
}

export default function AccidentsPage() {
    const [accidents, setAccidents] = useState<Accident[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        fetch(`${API_BASE_URL}/accidents`)
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    setAccidents(data.data);
                }
                setLoading(false);
            })
            .catch(err => {
                console.error(err);
                setLoading(false);
            });
    }, []);

    const filteredAccidents = accidents.filter(acc => 
        acc.fir_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
        acc.cause?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        acc.address?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const getSeverityColor = (severity: string) => {
        switch(severity) {
            case 'Fatal': return 'text-red-400 bg-red-500/10 border-red-500/20';
            case 'Grievous': return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
            case 'Simple': return 'text-blue-400 bg-blue-500/10 border-blue-500/20';
            default: return 'text-slate-400 bg-slate-500/10 border-slate-500/20';
        }
    };

    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
                        Accident Registry
                    </h1>
                    <p className="text-slate-400 mt-2">
                        Comprehensive database of all analyzed FIR documents
                    </p>
                </div>
                
                <div className="relative w-full md:w-96">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={20} />
                    <input 
                        type="text" 
                        placeholder="Search by FIR #, Cause, or Location..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-slate-800/50 border border-slate-700 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-slate-200 placeholder-slate-500"
                    />
                </div>
            </div>

            {/* List */}
            {loading ? (
                 <div className="flex flex-col items-center justify-center py-20">
                    <div className="w-10 h-10 border-4 border-slate-700 border-t-indigo-500 rounded-full animate-spin mb-4"></div>
                    <p className="text-slate-500">Loading registry...</p>
                 </div>
            ) : (
                <div className="grid grid-cols-1 gap-4">
                    {filteredAccidents.length > 0 ? (
                        filteredAccidents.map((accident) => (
                            <Link 
                                href={`/accidents/${accident.id}`} 
                                key={accident.id}
                                className="group block"
                            >
                                <div className="glass p-6 rounded-xl border border-slate-700 hover:border-indigo-500/50 transition-all duration-300 hover:shadow-lg hover:shadow-indigo-500/10 hover:-translate-y-0.5">
                                    <div className="flex flex-col md:flex-row gap-6 md:items-center justify-between">
                                        
                                        {/* Left: Basic Info */}
                                        <div className="flex items-start gap-4">
                                            <div className="p-3 bg-slate-800 rounded-lg group-hover:bg-indigo-500/20 group-hover:text-indigo-400 transition-colors">
                                                <FileText size={24} />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-3 mb-1">
                                                    <h3 className="text-lg font-bold text-white group-hover:text-indigo-300 transition-colors">
                                                        FIR {accident.fir_number}
                                                    </h3>
                                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${getSeverityColor(accident.severity)}`}>
                                                        {accident.severity}
                                                    </span>
                                                </div>
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-sm text-slate-400">
                                                    <div className="flex items-center gap-1.5">
                                                        <MapPin size={14} className="text-slate-500" />
                                                        <span>{accident.address || accident.city || 'Unknown Location'}</span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        <Calendar size={14} className="text-slate-500" />
                                                        <span>{accident.incident_date ? new Date(accident.incident_date).toLocaleDateString() : 'Date Unknown'}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Right: Stats & Arrow */}
                                        <div className="flex items-center gap-6 md:pl-6 md:border-l border-slate-700/50">
                                            <div className="flex flex-col items-center">
                                                <div className="flex items-center gap-1.5 text-slate-300">
                                                    <Users size={16} />
                                                    <span className="font-semibold">{accident.victim_count || 0}</span>
                                                </div>
                                                <span className="text-xs text-slate-500">Victims</span>
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <div className="flex items-center gap-1.5 text-slate-300">
                                                    <Car size={16} />
                                                    <span className="font-semibold">{accident.vehicle_count || 0}</span>
                                                </div>
                                                <span className="text-xs text-slate-500">Vehicles</span>
                                            </div>
                                            
                                            <div className="hidden md:block pl-4">
                                                <ChevronRight className="text-slate-600 group-hover:text-indigo-400 group-hover:translate-x-1 transition-all" />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </Link>
                        ))
                    ) : (
                        <div className="text-center py-20 bg-slate-800/30 rounded-xl border border-slate-700/50">
                            <AlertTriangle className="mx-auto text-slate-600 mb-3" size={32} />
                            <h3 className="text-lg font-semibold text-slate-300">No records found</h3>
                            <p className="text-slate-500">Try adjusting your search terms</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
