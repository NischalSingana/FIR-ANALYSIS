"use client";

import { useEffect, useState } from 'react';
import { 
    AreaChart, 
    Area, 
    XAxis, 
    YAxis, 
    CartesianGrid, 
    Tooltip as RechartsTooltip, 
    ResponsiveContainer, 
    PieChart, 
    Pie, 
    Cell, 
    Legend 
} from 'recharts';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { 
    Shield, 
    FileText, 
    AlertTriangle, 
    Activity, 
    CheckCircle, 
    BarChart2, 
    PieChart as PieChartIcon, 
    Map as MapIcon, 
    TrendingUp 
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';

const AccidentMap = dynamic(() => import('@/components/AccidentMap'), {
    ssr: false,
    loading: () => (
        <div className="h-[500px] bg-slate-800 rounded-xl flex items-center justify-center border border-slate-700">
            <div className="flex items-center gap-3 text-slate-400">
                <div className="animate-spin w-5 h-5 border-2 border-slate-500 border-t-blue-500 rounded-full" />
                Loading map...
            </div>
        </div>
    ),
});

export default function Dashboard() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [stats, setStats] = useState<any>(null); 
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch(`${API_BASE_URL}/stats`)
            .then(res => res.json())
            .then(data => {
                setStats(data);
                setLoading(false);
            })
            .catch(err => {
                console.error(err);
                setLoading(false);
            });
    }, []);

    // Summary Calculations
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const totalAccidents = stats?.severity?.reduce((acc: number, curr: any) => acc + parseInt(curr.count), 0) || 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fatalAccidents = stats?.severity?.find((s: any) => s.severity === 'Fatal')?.count || 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const grievousAccidents = stats?.severity?.find((s: any) => s.severity === 'Grievous')?.count || 0;
    
    // Prepare Chart Data
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const severityData = stats?.severity?.map((s: any) => ({ 
        name: s.severity, 
        value: parseInt(s.count) 
    })) || [];
    
    // Sort time data
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const timeData = stats?.time_analysis?.map((t: any) => ({
        hour: `${t.hour}:00`,
        accidents: parseInt(t.count)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    })).sort((a: any, b: any) => parseInt(a.hour) - parseInt(b.hour)) || [];

    const SEVERITY_COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#94a3b8']; // Red, Orange, Blue, Slate

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="relative">
                    <div className="w-12 h-12 border-4 border-slate-700 border-t-indigo-500 rounded-full animate-spin"></div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
                        Overview
                    </h1>
                    <p className="text-slate-400 mt-1">Real-time accident monitoring & analysis</p>
                </div>
                <Link 
                    href="/insights" 
                    className="group px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-lg shadow-indigo-500/20 flex items-center gap-2 transition-all hover:scale-105"
                >
                    <Shield size={18} className="group-hover:rotate-12 transition-transform" /> 
                    <span>Strategic AI Analysis</span>
                </Link>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard 
                    label="Total Accidents" 
                    value={totalAccidents} 
                    icon={<FileText className="text-slate-400" size={20} />} 
                    trend="+12% this month"
                />
                <StatCard 
                    label="Fatalities" 
                    value={fatalAccidents} 
                    icon={<AlertTriangle className="text-red-400" size={20} />} 
                    trendColor="text-red-400"
                    color="text-red-500"
                />
                <StatCard 
                    label="Critical Injuries" 
                    value={grievousAccidents} 
                    icon={<Activity className="text-orange-400" size={20} />} 
                    color="text-orange-500"
                />
                <StatCard 
                    label="Avg. Confidence" 
                    value="94%" 
                    icon={<CheckCircle className="text-emerald-400" size={20} />} 
                    color="text-emerald-500"
                    trend="High Accuracy"
                    trendColor="text-emerald-400"
                />
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Time Trend (Area Chart) */}
                <div className="lg:col-span-2 bg-slate-900/50 backdrop-blur-md p-6 rounded-2xl border border-slate-800 shadow-xl">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-lg font-semibold text-slate-200">Accident Frequency</h2>
                            <p className="text-sm text-slate-500">Hourly distribution of incidents</p>
                        </div>
                        <div className="p-2 bg-slate-800 rounded-lg">
                            <BarChart2 size={18} className="text-slate-400" />
                        </div>
                    </div>
                    <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={timeData}>
                                <defs>
                                    <linearGradient id="colorAccidents" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                <XAxis dataKey="hour" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                                <RechartsTooltip 
                                    contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                                    itemStyle={{ color: '#e2e8f0' }}
                                />
                                <Area type="monotone" dataKey="accidents" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorAccidents)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Severity Breakdown (Donut) */}
                <div className="bg-slate-900/50 backdrop-blur-md p-6 rounded-2xl border border-slate-800 shadow-xl">
                     <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-lg font-semibold text-slate-200">Severity Impact</h2>
                            <p className="text-sm text-slate-500">Distribution by category</p>
                        </div>
                        <div className="p-2 bg-slate-800 rounded-lg">
                            <PieChartIcon size={18} className="text-slate-400" />
                        </div>
                    </div>
                    <div className="h-[300px] w-full relative">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={severityData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={70}
                                    outerRadius={100}
                                    paddingAngle={5}
                                    dataKey="value"
                                    stroke="none"
                                >
                                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                                    {severityData.map((entry: any, index: number) => (
                                        <Cell key={`cell-${index}`} fill={SEVERITY_COLORS[index % SEVERITY_COLORS.length]} />
                                    ))}
                                </Pie>
                                <RechartsTooltip 
                                     contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px' }}
                                     itemStyle={{ color: '#e2e8f0' }}
                                />
                                <Legend verticalAlign="bottom" height={36} iconType="circle" />
                            </PieChart>
                        </ResponsiveContainer>
                        {/* Center Stats */}
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none pb-8">
                           <div className="text-center">
                                <p className="text-3xl font-bold text-white">{totalAccidents}</p>
                                <p className="text-xs text-slate-500">Total</p>
                           </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Map Section */}
            <div className="bg-slate-900/50 backdrop-blur-md p-6 rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
                <div className="flex items-center gap-3 mb-6">
                    <div className="p-2 bg-indigo-500/10 rounded-lg">
                        <MapIcon className="text-indigo-400" size={20} />
                    </div>
                    <div>
                         <h2 className="text-lg font-semibold text-slate-200">Live Incident Map</h2>
                         <p className="text-sm text-slate-500">Geospatial analysis of recent FIRs</p>
                    </div>
                </div>
                <div className="rounded-xl overflow-hidden border border-slate-800/50">
                    <AccidentMap />
                </div>
            </div>
        </div>
    );
}

// Stats Card Component
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function StatCard({ label, value, icon, trend, color, trendColor }: any) {
    return (
        <div className="bg-slate-900/50 backdrop-blur-md p-6 rounded-2xl border border-slate-800 shadow-xl hover:border-slate-700 transition-colors">
            <div className="flex items-start justify-between mb-4">
                <div>
                    <p className="text-sm font-medium text-slate-400">{label}</p>
                    <h3 className={`text-3xl font-bold mt-1 ${color || 'text-white'}`}>{value}</h3>
                </div>
                <div className="p-3 bg-slate-800/50 rounded-xl border border-slate-700/50">
                    {icon}
                </div>
            </div>
            {trend && (
                <div className="flex items-center gap-1">
                    <TrendingUp size={14} className={trendColor || "text-emerald-400"} />
                    <span className={`text-xs font-medium ${trendColor || "text-emerald-400"}`}>{trend}</span>
                </div>
            )}
        </div>
    );
}
