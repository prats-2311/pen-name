import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  ShieldCheck, 
  Lock, 
  Terminal, 
  ArrowRight, 
  BookOpen, 
  Layers, 
  Cpu
} from 'lucide-react';
import { sampleDocuments } from './data/sampleDocuments';
import { SampleDocument } from './types/document';
import { LandingPage } from './components/LandingPage';
import { StudioView } from './components/StudioView';
import { DisputePacketModal } from './components/DisputePacketModal';
import { McpConsoleDrawer } from './components/McpConsoleDrawer';
import { webMcpService } from './services/webMcpService';
import { detectChromeBuiltInAI } from './services/vaultEngine';

export function App() {
  const [currentTab, setCurrentTab] = useState<'STORY' | 'STUDIO'>('STORY');
  const [selectedDoc, setSelectedDoc] = useState<SampleDocument>(sampleDocuments[0]);
  const [isShieldActive, setIsShieldActive] = useState<boolean>(true);
  const [isDisputeOpen, setIsDisputeOpen] = useState<boolean>(false);
  const [isMcpConsoleOpen, setIsMcpConsoleOpen] = useState<boolean>(false);
  const [engineType, setEngineType] = useState<string>('Detecting engine...');

  useEffect(() => {
    webMcpService.setCurrentDocument(selectedDoc, isShieldActive);
  }, [selectedDoc, isShieldActive]);

  useEffect(() => {
    detectChromeBuiltInAI().then((engine) => {
      setEngineType(
        engine === 'CHROME_BUILTIN_PROMPT_API'
          ? 'Chrome Prompt API (Gemini Nano Hardware)'
          : 'In-Browser WASM Engine (Nano Emulator)'
      );
    });
  }, []);

  const handleLaunchStudio = (docId?: string) => {
    if (docId) {
      const found = sampleDocuments.find(d => d.id === docId);
      if (found) setSelectedDoc(found);
    }
    setCurrentTab('STUDIO');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#0c1017] text-slate-100 font-sans antialiased selection:bg-blue-500 selection:text-white flex flex-col">
      
      {/* 1. Global Navigation Bar */}
      <header className="border-b border-slate-800/80 bg-[#10141f]/90 backdrop-blur sticky top-0 z-40 px-4 sm:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          
          {/* Logo with Google Colors */}
          <div 
            onClick={() => setCurrentTab('STORY')}
            className="flex items-center gap-3 cursor-pointer group"
          >
            <div className="h-9 w-9 rounded-2xl bg-gradient-to-tr from-blue-500 via-indigo-500 to-purple-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 group-hover:scale-105 transition">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base tracking-tight text-white flex items-center gap-1">
                  VaultScan
                </span>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-mono">
                  Google Firebase AI
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Zero-Knowledge Document & Contract Intelligence
              </p>
            </div>
          </div>

          {/* Center Navigation Tabs (Story vs Live Studio) */}
          <div className="hidden md:flex items-center p-1 bg-slate-950 rounded-2xl border border-slate-800 text-xs font-medium">
            <button
              onClick={() => setCurrentTab('STORY')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition ${
                currentTab === 'STORY'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold shadow-md shadow-blue-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>The Story & Problem</span>
            </button>

            <button
              onClick={() => setCurrentTab('STUDIO')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition ${
                currentTab === 'STUDIO'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold shadow-md shadow-blue-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Live Document Studio</span>
            </button>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2.5">
            
            {/* Real Hardware Model Status */}
            <div className="hidden xl:flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs text-slate-300 font-mono">
              <Cpu className="h-3.5 w-3.5 text-emerald-400" />
              <span>{engineType}</span>
            </div>

            {/* App Check Verified */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-xs text-blue-300 font-medium">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
              <span>App Check Verified</span>
            </div>

            {/* Web MCP Console Button */}
            <button
              onClick={() => setIsMcpConsoleOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-950/70 hover:bg-purple-900/80 border border-purple-500/40 text-xs font-mono text-purple-200 transition shadow-sm"
            >
              <Terminal className="h-3.5 w-3.5 text-purple-400" />
              <span className="font-bold hidden sm:inline">Web MCP Console</span>
              <span className="font-bold sm:hidden">MCP</span>
            </button>

            {/* Launch Studio CTA in Story Mode */}
            {currentTab === 'STORY' && (
              <button
                onClick={() => handleLaunchStudio()}
                className="hidden sm:flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-400 hover:to-indigo-500 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition transform active:scale-95"
              >
                <span>Launch Studio</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}

          </div>

        </div>

        {/* Mobile Tab Bar */}
        <div className="flex md:hidden items-center justify-center p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs font-medium mt-2">
          <button
            onClick={() => setCurrentTab('STORY')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition ${
              currentTab === 'STORY' ? 'bg-blue-600 text-white font-bold' : 'text-slate-400'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Story</span>
          </button>
          <button
            onClick={() => setCurrentTab('STUDIO')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition ${
              currentTab === 'STUDIO' ? 'bg-blue-600 text-white font-bold' : 'text-slate-400'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Live Studio</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {currentTab === 'STORY' ? (
          <LandingPage
            onLaunchStudio={handleLaunchStudio}
            onOpenMcpConsole={() => setIsMcpConsoleOpen(true)}
          />
        ) : (
          <StudioView
            documents={sampleDocuments}
            selectedDoc={selectedDoc}
            onSelectDoc={setSelectedDoc}
            isShieldActive={isShieldActive}
            onToggleShield={setIsShieldActive}
            onOpenDisputeModal={() => setIsDisputeOpen(true)}
            onOpenMcpConsole={() => setIsMcpConsoleOpen(true)}
          />
        )}
      </main>

      {/* Re-Hydrated Dispute Packet Modal */}
      <DisputePacketModal
        document={selectedDoc}
        isOpen={isDisputeOpen}
        onClose={() => setIsDisputeOpen(false)}
      />

      {/* Web MCP Console Drawer */}
      <McpConsoleDrawer
        isOpen={isMcpConsoleOpen}
        onClose={() => setIsMcpConsoleOpen(false)}
      />

      {/* Google-Style Clean Footer */}
      <footer className="border-t border-slate-800/80 bg-[#0a0e14] py-8 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-white">VaultScan</span>
            <span>•</span>
            <span>Google Firebase AI Logic Hybrid Architecture</span>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono">
            <button 
              onClick={() => setCurrentTab('STORY')} 
              className="hover:text-blue-400 transition"
            >
              The Story
            </button>
            <span>•</span>
            <button 
              onClick={() => setCurrentTab('STUDIO')} 
              className="hover:text-blue-400 transition"
            >
              Document Studio
            </button>
            <span>•</span>
            <button 
              onClick={() => setIsMcpConsoleOpen(true)} 
              className="hover:text-purple-400 transition"
            >
              Web MCP Console
            </button>
            <span>•</span>
            <span>Apache 2.0</span>
          </div>
        </div>
      </footer>

    </div>
  );
}

export default App;
