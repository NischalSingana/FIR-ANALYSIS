import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Sidebar from "@/components/Sidebar";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FIR Analysis Dashboard",
  description: "AI-Powered Road Accident FIR Analysis",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-slate-900 text-slate-100 min-h-screen`}
      >
        <Sidebar />
        <main className="ml-0 lg:ml-64 min-h-screen bg-slate-950 px-6 py-8 relative">
          {/* Subtle global gradient glow */}
          <div className="fixed top-0 left-0 w-[500px] h-[500px] bg-indigo-500/10 blur-[120px] rounded-full pointer-events-none -z-10 translate-x-[-50%] translate-y-[-50%]" />
          
          <div className="max-w-7xl mx-auto">
            {children}
            
            <footer className="mt-12 py-6 text-center text-slate-500 text-sm border-t border-slate-800">
              <p>
                Developed by{' '}
                <a 
                  href="https://www.linkedin.com/in/singananischal/" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-indigo-400 hover:text-indigo-300 transition-colors"
                >
                  Nischal Singana
                </a>
              </p>
            </footer>
          </div>
        </main>
      </body>
    </html>
  );
}
