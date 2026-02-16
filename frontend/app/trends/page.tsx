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
    BarChart, 
    Bar, 
    Cell,
    Legend
} from 'recharts';
import { 
    TrendingUp, 
    Calendar, 
    BarChart2, 
    Layers, 
    ArrowUp, 
    ArrowDown, 
    Minus
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';

interface TrendsData {
    monthly: { name: string; count: number }[];
    day_of_week: { name: string; count: number }[];
    severity_monthly: { 
        label: string; 
        Fatal: number; 
        Grievous: number; 
        Simple: number; 
    }[];
}

export default function TrendsPage() {
    const [data, setData] = useState<TrendsData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch(`${API_BASE_URL}/trends`)
            .then(res => res.json())
            .then(result => {
                setData(result);
                setLoading(false);
            })
            .catch(err => {
                console.error(err);
                setLoading(false);
            });
    }, []);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="w-12 h-12 border-4 border-slate-700 border-t-indigo-500 rounded-full animate-spin" />
            </div>
        );
    }

    if (!data) return null;

    // Compute month-over-month trend
    const monthlyData = data.monthly || [];
    const currentMonth = monthlyData.length > 0 ? monthlyData[monthlyData.length - 1]?.count : 0;
    const previousMonth = monthlyData.length > 1 ? monthlyData[monthlyData.length - 2]?.count : 0;
    const trend = previousMonth > 0 ? ((currentMonth - previousMonth) / previousMonth * 100).toFixed(1) : '0';
    const trendDirection = currentMonth > previousMonth ? 'up' : currentMonth < previousMonth ? 'down' : 'flat';

    // Find most dangerous day
    const dayData = data.day_of_week || [];
    const peakDay = dayData.length > 0 
        ? dayData.reduce((max, d) => d.count > max.count ? d : max, dayData[0]) 
        : null;

    // Find safest day
    const safestDay = dayData.length > 0
        ? dayData.reduce((min, d) => d.count < min.count ? d : min, dayData[0])
        : null;

    const DAY_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899'];

    return (
        <div className="space-y-8">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400 flex items-center gap-3">
                    <TrendingUp className="text-indigo-500" /> Trend Analysis
                </h1>
                <p className="text-slate-400 mt-1">Comprehensive time-based accident pattern analysis</p>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Month-over-Month Trend */}
                <div className="bg-slate-900/50 backdrop-blur-md p-5 rounded-2xl border border-slate-800 shadow-xl">
                    <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Monthly Trend</p>
                        {trendDirection === 'up' ? (
                            <ArrowUp size={16} className="text-red-400" />
                        ) : trendDirection === 'down' ? (
                            <ArrowDown size={16} className="text-emerald-400" />
                        ) : (
                            <Minus size={16} className="text-slate-400" />
                        )}
                    </div>
                    <p className={`text-2xl font-bold ${
                        trendDirection === 'up' ? 'text-red-400' : 
                        trendDirection === 'down' ? 'text-emerald-400' : 'text-white'
                    }`}>
                        {parseFloat(trend) > 0 ? '+' : ''}{trend}%
                    </p>
                    <p className="text-xs text-slate-500 mt-1">vs previous month</p>
                </div>

                {/* Peak Day */}
                <div className="bg-slate-900/50 backdrop-blur-md p-5 rounded-2xl border border-slate-800 shadow-xl">
                    <p className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">Most Dangerous Day</p>
                    <p className="text-2xl font-bold text-amber-400">{peakDay?.name || '—'}</p>
                    <p className="text-xs text-slate-500 mt-1">{peakDay?.count || 0} accidents recorded</p>
                </div>

                {/* Safest Day */}
                <div className="bg-slate-900/50 backdrop-blur-md p-5 rounded-2xl border border-slate-800 shadow-xl">
                    <p className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">Safest Day</p>
                    <p className="text-2xl font-bold text-emerald-400">{safestDay?.name || '—'}</p>
                    <p className="text-xs text-slate-500 mt-1">{safestDay?.count || 0} accidents recorded</p>
                </div>
            </div>

            {/* Monthly Trend Area Chart */}
            <div className="bg-slate-900/50 backdrop-blur-md p-6 rounded-2xl border border-slate-800 shadow-xl">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                            <Calendar size={18} className="text-indigo-400" />
                            Monthly Accident Trend
                        </h2>
                        <p className="text-sm text-slate-500">Incidents per month over time</p>
                    </div>
                </div>
                <div className="h-[350px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={monthlyData}>
                            <defs>
                                <linearGradient id="monthGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4}/>
                                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                            <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                            <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                            <RechartsTooltip 
                                contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px' }}
                                itemStyle={{ color: '#e2e8f0' }}
                            />
                            <Area 
                                type="monotone" 
                                dataKey="count" 
                                stroke="#6366f1" 
                                strokeWidth={3} 
                                fillOpacity={1} 
                                fill="url(#monthGradient)" 
                                name="Accidents"
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Row: Day of Week + Severity Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Day of Week */}
                <div className="bg-slate-900/50 backdrop-blur-md p-6 rounded-2xl border border-slate-800 shadow-xl">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                                <BarChart2 size={18} className="text-purple-400" />
                                Day of Week
                            </h2>
                            <p className="text-sm text-slate-500">Which days see the most accidents</p>
                        </div>
                    </div>
                    <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={dayData}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                                <RechartsTooltip 
                                    contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px' }}
                                    itemStyle={{ color: '#e2e8f0' }}
                                />
                                <Bar dataKey="count" name="Accidents" barSize={36} radius={[6, 6, 0, 0]}>
                                    {dayData.map((_entry, index) => (
                                        <Cell 
                                            key={`bar-${index}`}
                                            fill={DAY_COLORS[index % DAY_COLORS.length]}
                                        />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Severity Monthly Stacked */}
                <div className="bg-slate-900/50 backdrop-blur-md p-6 rounded-2xl border border-slate-800 shadow-xl">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                                <Layers size={18} className="text-amber-400" />
                                Severity Over Time
                            </h2>
                            <p className="text-sm text-slate-500">Monthly severity breakdown</p>
                        </div>
                    </div>
                    <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.severity_monthly || []}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                                <RechartsTooltip 
                                    contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px' }}
                                    itemStyle={{ color: '#e2e8f0' }}
                                />
                                <Legend iconType="circle" />
                                <Bar dataKey="Fatal" stackId="a" fill="#ef4444" radius={[0, 0, 0, 0]} />
                                <Bar dataKey="Grievous" stackId="a" fill="#f59e0b" />
                                <Bar dataKey="Simple" stackId="a" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>
        </div>
    );
}
