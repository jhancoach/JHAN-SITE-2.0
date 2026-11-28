
import React, { useState, useEffect } from 'react';
import { MAPS_DATA, AERIAL_LINKS, SHEETS, EXTRA_CHARACTERS } from '../constants';
import { GARENA_CHARACTERS } from '../src/data/garenaCharacters';
import { parseCSV, findValue } from '../utils';
import { Download, ExternalLink, User, Eye, Search, X, Heart, Target, Star, ArrowRight, Check, CheckCircle2, Image as ImageIcon, Sparkles, Palette, Trophy, Medal, Award, Calendar, Flame, Shield } from 'lucide-react';
import { db } from '../firebase';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { Resource } from '../types';
import { useBrandTheme } from '../context/BrandThemeContext';

export const FirestoreGridGalleryPage: React.FC<{ 
    title: string, 
    collectionName: string,
    staticItems?: { name: string; imageUrl: string; category?: string }[] 
}> = ({ title, collectionName, staticItems = [] }) => {
    const [dynamicItems, setDynamicItems] = useState<Resource[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState('Todos');
    const [loading, setLoading] = useState(true);
    const [activatedToast, setActivatedToast] = useState<string | null>(null);

    const { 
        brandProfile, 
        setActiveLogo, 
        autoDetectBrandFromTeam, 
        openLogoManager, 
        openColorManager 
    } = useBrandTheme();

    const isTeamLogoPage = collectionName === 'teamLogos' || title.toLowerCase().includes('logo');

    useEffect(() => {
        const q = query(collection(db, collectionName), orderBy('createdAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Resource));
            setDynamicItems(data);
            setLoading(false);
        }, (err) => {
            console.warn('FirestoreGridGallery snapshot error:', err);
            setLoading(false);
        });
        return () => unsubscribe();
    }, [collectionName]);

    const allItems = [...staticItems, ...dynamicItems];
    
    // Deduplicate by name + imageUrl
    const uniqueItems: Resource[] = React.useMemo(() => {
        const seen = new Set<string>();
        const res: Resource[] = [];
        for (const item of allItems) {
            const key = `${(item.name || '').toLowerCase().trim()}_${(item.imageUrl || '').trim()}`;
            if (!seen.has(key)) {
                seen.add(key);
                res.push(item);
            }
        }
        return res;
    }, [allItems]);

    const categories = ['Todos', ...Array.from(new Set(uniqueItems.map(item => item.category).filter(Boolean)))];

    const displayItems = uniqueItems.filter(item => {
        const matchesFilter = activeFilter === 'Todos' || item.category === activeFilter;
        const matchesSearch = (item.name || '').toLowerCase().includes(searchTerm.toLowerCase());
        return matchesFilter && matchesSearch;
    });

    const handleSelectAsActiveLogo = (item: Resource) => {
        setActiveLogo(item.imageUrl);
        autoDetectBrandFromTeam(item.name);
        setActivatedToast(`Logo "${item.name}" definido como padrão da equipe!`);
        setTimeout(() => setActivatedToast(null), 3000);
    };

    return (
        <div className="section-spacing space-y-12">
            {/* Header & Controls */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
                <div>
                    <div className="flex items-center gap-3">
                        <h2 className="text-4xl md:text-5xl font-display font-bold">{title}</h2>
                        {isTeamLogoPage && (
                            <span className="bg-loud-500/10 text-loud-500 border border-loud-500/20 text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider">
                                {uniqueItems.length} Times
                            </span>
                        )}
                    </div>
                    {isTeamLogoPage && (
                        <p className="text-premium-muted text-sm mt-1 max-w-xl">
                            Galeria oficial de escudos e logos das equipes de Free Fire (LBFF, Pro League, FFWS e Emulador). Clique em <strong>"Usar como Logo"</strong> para aplicar instantaneamente na sua equipe e relatórios.
                        </p>
                    )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
                    {isTeamLogoPage && (
                        <div className="flex items-center gap-2">
                            <button
                                onClick={openLogoManager}
                                className="flex items-center justify-center gap-2 bg-loud-500 hover:bg-loud-600 text-graphite-950 font-black px-4 py-2.5 rounded-full text-xs uppercase tracking-wider shadow-lg shadow-loud-500/20 transition-all cursor-pointer whitespace-nowrap"
                            >
                                <ImageIcon size={16} />
                                <span>Gerenciar Logos</span>
                            </button>
                            <button
                                onClick={openColorManager}
                                className="flex items-center justify-center gap-2 bg-graphite-800 hover:bg-graphite-700 text-white font-bold px-3 py-2.5 rounded-full text-xs uppercase tracking-wider border border-white/10 transition-all cursor-pointer whitespace-nowrap"
                                title="Ajustar cores da equipe"
                            >
                                <Palette size={16} className="text-loud-500" />
                                <span className="hidden sm:inline">Cores</span>
                            </button>
                        </div>
                    )}

                    <div className="relative w-full sm:w-72">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-premium-muted" size={18} />
                        <input 
                            type="text" 
                            placeholder="Buscar por time..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-graphite-800 border border-white/10 rounded-full py-2.5 pl-11 pr-4 text-xs font-bold focus:outline-none focus:border-loud-500 transition-all text-premium-text"
                        />
                        {searchTerm && (
                            <button 
                                onClick={() => setSearchTerm('')}
                                className="absolute right-4 top-1/2 -translate-y-1/2 text-premium-muted hover:text-white cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Category Filter Pills */}
            {categories.length > 1 && (
                <div className="flex flex-wrap gap-1.5 bg-graphite-800/80 p-1.5 rounded-2xl border border-white/10 self-start max-w-full">
                    {categories.map(f => (
                        <button 
                            key={f}
                            onClick={() => setActiveFilter(f as string)}
                            className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                                activeFilter === f 
                                ? 'bg-loud-500 text-graphite-950 shadow-md scale-105' 
                                : 'text-gray-400 hover:text-white hover:bg-white/5'
                            }`}
                        >
                            {f}
                        </button>
                    ))}
                </div>
            )}

            {/* Toast feedback */}
            {activatedToast && (
                <div className="fixed bottom-6 right-6 z-50 bg-emerald-500 text-graphite-950 px-5 py-3 rounded-2xl font-black text-xs uppercase tracking-wider shadow-2xl flex items-center gap-3 animate-fade-in-up border border-white/20">
                    <CheckCircle2 size={18} />
                    <span>{activatedToast}</span>
                </div>
            )}

            {loading ? (
                 <div className="flex flex-col items-center justify-center py-32 space-y-4">
                    <div className="w-12 h-12 border-4 border-loud-500/20 border-t-loud-500 rounded-full animate-spin"></div>
                    <p className="text-premium-muted font-display uppercase tracking-widest text-sm">Carregando logos...</p>
                 </div>
            ) : displayItems.length === 0 ? (
                <div className="text-center py-32 text-premium-muted bg-graphite-800 rounded-[40px] border border-white/5">
                    <Search size={64} className="mx-auto mb-6 opacity-10" />
                    <p className="text-xl font-display font-bold">Nenhum time encontrado para "{searchTerm}".</p>
                </div>
            ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5 animate-fade-in">
                    {displayItems.map((item, idx) => {
                        const isActive = brandProfile.activeLogoUrl === item.imageUrl;
                        return (
                            <div 
                                key={item.id || idx} 
                                className={`card-premium group flex flex-col p-4 rounded-3xl transition-all duration-300 relative ${
                                    isActive ? 'ring-2 ring-loud-500 bg-graphite-800/90 shadow-loud-500/10 shadow-xl' : 'hover:border-white/20'
                                }`}
                            >
                                {isActive && (
                                    <div className="absolute top-3 right-3 z-20 bg-loud-500 text-graphite-950 p-1 rounded-full shadow-lg" title="Logo ativo no site">
                                        <Check size={12} strokeWidth={3} />
                                    </div>
                                )}

                                <div className="relative aspect-square rounded-2xl overflow-hidden bg-graphite-950 mb-3 border border-white/5 flex items-center justify-center p-3">
                                    <img 
                                        src={item.imageUrl} 
                                        alt={item.name} 
                                        className="w-full h-full object-contain transition-transform duration-500 group-hover:scale-110" 
                                        loading="lazy" 
                                        referrerPolicy="no-referrer" 
                                    />
                                    <div className="absolute inset-0 bg-graphite-950/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 backdrop-blur-xs">
                                        <a 
                                            href={item.imageUrl} 
                                            target="_blank" 
                                            rel="noopener noreferrer" 
                                            className="bg-white/10 hover:bg-white/20 text-white p-2 rounded-full border border-white/10"
                                            title="Visualizar em tamanho original"
                                        >
                                            <Eye size={16}/>
                                        </a>
                                        <a 
                                            href={item.imageUrl} 
                                            download={`${item.name.replace(/\s+/g, '_')}_logo.png`} 
                                            className="bg-loud-500 hover:bg-loud-600 text-graphite-900 p-2 rounded-full shadow-lg"
                                            title="Baixar imagem"
                                        >
                                            <Download size={16}/>
                                        </a>
                                    </div>
                                </div>

                                <div className="flex-1 flex flex-col items-center mb-3 text-center">
                                    <p className="font-display font-black text-xs sm:text-sm truncate w-full text-white uppercase tracking-tight" title={item.name}>
                                        {item.name}
                                    </p>
                                    {item.category && (
                                        <p className="text-[9px] text-loud-500 font-bold uppercase tracking-wider truncate w-full mt-0.5">
                                            {item.category}
                                        </p>
                                    )}
                                </div>

                                {isTeamLogoPage ? (
                                    <div className="flex flex-col gap-1.5 w-full">
                                        <button 
                                            onClick={() => handleSelectAsActiveLogo(item)}
                                            className={`flex items-center justify-center gap-1.5 w-full py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                                isActive
                                                ? 'bg-loud-500 text-graphite-950 shadow-md'
                                                : 'bg-graphite-900 text-gray-200 hover:bg-loud-500 hover:text-graphite-950 border border-white/10'
                                            }`}
                                        >
                                            {isActive ? <Check size={12} strokeWidth={3} /> : <Sparkles size={12} />}
                                            <span>{isActive ? 'Logo Ativo' : 'Usar como Logo'}</span>
                                        </button>
                                        <a 
                                            href={item.imageUrl} 
                                            download={`${item.name.replace(/\s+/g, '_')}_logo.png`} 
                                            className="flex items-center justify-center gap-1.5 w-full bg-graphite-950 hover:bg-graphite-900 text-gray-400 hover:text-white py-1.5 rounded-xl text-[9px] font-bold uppercase tracking-wider transition-all"
                                        >
                                            <Download size={11} /> Baixar PNG
                                        </a>
                                    </div>
                                ) : (
                                    <a 
                                        href={item.imageUrl} 
                                        download 
                                        className="flex items-center justify-center gap-2 w-full bg-graphite-900 text-loud-500 hover:bg-loud-500 hover:text-graphite-900 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-all"
                                    >
                                        <Download size={14} /> Baixar
                                    </a>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export const About: React.FC = () => (
  <div className="max-w-4xl mx-auto space-y-12 animate-fade-in py-12">
    <div className="text-center space-y-4">
      <h1 className="text-5xl font-display font-bold text-loud-500">Sobre Jhan Medeiros</h1>
      <p className="italic text-premium-muted text-xl max-w-2xl mx-auto">"Os dados nos mostram claramente as áreas em que precisamos focar para melhorar."</p>
    </div>

    <div className="bg-graphite-800 p-10 rounded-[32px] border border-white/5 space-y-12 text-premium-text leading-relaxed shadow-2xl">
      <p className="text-lg">
        Olá meu nome é <strong className="text-loud-500">Jansey Medeiros</strong> mais conhecido como Jhan, sou analista de dados e mapas e atualmente faço parte da <strong className="text-loud-500">Loud</strong> como Analista de Free Fire desempenho e mapa.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          <div className="space-y-4">
            <h3 className="text-2xl font-display font-bold text-loud-500 flex items-center gap-2">
              <Target size={24} /> Formação
            </h3>
            <ul className="space-y-3">
              <li className="flex items-center gap-3 p-4 bg-graphite-900/50 rounded-2xl border border-white/5">
                <div className="w-1.5 h-1.5 rounded-full bg-loud-500"></div>
                FORMAÇÃO EM ANÁLISE DE DADOS - CFAD – XPERIUN
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="text-2xl font-display font-bold text-loud-500 flex items-center gap-2">
              <Star size={24} /> Histórico Profissional
            </h3>
            <ul className="space-y-3">
              {[
                { title: "ANALISTA DE DESEMPENHO E MAPA", company: "LOUD SNICKERS (EM ANDAMENTO)", highlight: true },
                { title: "ANALISTA DE DESEMPENHO E SCOUT", company: "TEAM SOLID 2025/2026" },
                { title: "ANALISTA DE DESEMPENHO", company: "ALFA 34 2024" },
                { title: "ANALISTA DE DESEMPENHO", company: "E1 LBFF 2023/2024" },
                { title: "ANALISTA DE DADOS GERAIS", company: "MUNDIAL 2023 (FURIOUS GAMING)" },
              ].map((job, i) => (
                <li key={i} className={`p-4 rounded-2xl border border-white/5 ${job.highlight ? 'bg-loud-500/10 border-loud-500/20' : 'bg-graphite-900/50'}`}>
                  <div className={`font-bold ${job.highlight ? 'text-loud-500' : 'text-premium-text'}`}>{job.title}</div>
                  <div className="text-xs text-premium-muted uppercase tracking-widest mt-1">{job.company}</div>
                </li>
              ))}
            </ul>
          </div>
      </div>

      {/* Conquistas & Campeonatos Section with Detailed Years & Counts */}
      <div className="space-y-8 pt-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-loud-400 mb-1">
              <Trophy size={16} className="text-amber-400" />
              <span>Palmarés & Histórico de Resultados</span>
            </div>
            <h3 className="text-2xl sm:text-3xl font-display font-bold text-white">
              Conquistas & <span className="text-loud-500">Campeonatos</span>
            </h3>
          </div>
          <div className="flex items-center gap-2 text-xs bg-graphite-900/80 px-3.5 py-1.5 rounded-full border border-white/10 text-gray-300 font-semibold self-start sm:self-auto">
            <Flame size={14} className="text-amber-400" />
            <span><strong>11 Pódios</strong> (Top 1, 2 e 3) • 16 Campanhas em Finais</span>
          </div>
        </div>

        {/* Quantidades TOP 1, TOP 2, TOP 3 e TOP 4/5 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Card TOP 1 */}
          <div className="bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent border border-amber-500/30 rounded-2xl p-4 sm:p-5 relative overflow-hidden group hover:border-amber-400/50 transition-all shadow-lg">
            <div className="absolute top-2 right-2 text-amber-500/10 group-hover:text-amber-500/20 transition-colors pointer-events-none">
              <Trophy size={64} />
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Ouro / Campeão
              </span>
              <Trophy size={18} className="text-amber-400" />
            </div>
            <div className="text-3xl sm:text-4xl font-display font-black text-amber-400 tracking-tight">
              2<span className="text-base sm:text-lg text-amber-300/80 font-bold ml-1">x</span>
            </div>
            <div className="text-xs font-bold text-white mt-1 uppercase tracking-wide">TOP 1 (Títulos)</div>
            <p className="text-[11px] text-gray-400 mt-0.5 line-clamp-1">Invicto CS WB & Rumo ao Mundial</p>
          </div>

          {/* Card TOP 2 */}
          <div className="bg-gradient-to-br from-slate-300/15 via-slate-300/5 to-transparent border border-slate-300/30 rounded-2xl p-4 sm:p-5 relative overflow-hidden group hover:border-slate-200/50 transition-all shadow-lg">
            <div className="absolute top-2 right-2 text-slate-300/10 group-hover:text-slate-300/20 transition-colors pointer-events-none">
              <Medal size={64} />
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-300/20 text-slate-200 border border-slate-300/30">
                Prata / Vice
              </span>
              <Medal size={18} className="text-slate-200" />
            </div>
            <div className="text-3xl sm:text-4xl font-display font-black text-slate-100 tracking-tight">
              5<span className="text-base sm:text-lg text-slate-300/80 font-bold ml-1">x</span>
            </div>
            <div className="text-xs font-bold text-white mt-1 uppercase tracking-wide">TOP 2 (Vices)</div>
            <p className="text-[11px] text-gray-400 mt-0.5 line-clamp-1">Finais WB, Copa FF & 4x4</p>
          </div>

          {/* Card TOP 3 */}
          <div className="bg-gradient-to-br from-orange-600/15 via-orange-600/5 to-transparent border border-orange-500/30 rounded-2xl p-4 sm:p-5 relative overflow-hidden group hover:border-orange-400/50 transition-all shadow-lg">
            <div className="absolute top-2 right-2 text-orange-500/10 group-hover:text-orange-500/20 transition-colors pointer-events-none">
              <Award size={64} />
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-orange-600/20 text-orange-300 border border-orange-500/30">
                Bronze / Pódio
              </span>
              <Award size={18} className="text-orange-400" />
            </div>
            <div className="text-3xl sm:text-4xl font-display font-black text-orange-400 tracking-tight">
              4<span className="text-base sm:text-lg text-orange-300/80 font-bold ml-1">x</span>
            </div>
            <div className="text-xs font-bold text-white mt-1 uppercase tracking-wide">TOP 3 (Pódios)</div>
            <p className="text-[11px] text-gray-400 mt-0.5 line-clamp-1">FFWS & EWC Mundial, Copa FF</p>
          </div>

          {/* Card TOP 4 & 5 */}
          <div className="bg-gradient-to-br from-loud-500/15 via-loud-500/5 to-transparent border border-loud-500/30 rounded-2xl p-4 sm:p-5 relative overflow-hidden group hover:border-loud-400/50 transition-all shadow-lg">
            <div className="absolute top-2 right-2 text-loud-500/10 group-hover:text-loud-500/20 transition-colors pointer-events-none">
              <Target size={64} />
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-loud-500/20 text-loud-400 border border-loud-500/30">
                Finais & Mundial
              </span>
              <Target size={18} className="text-loud-400" />
            </div>
            <div className="text-3xl sm:text-4xl font-display font-black text-loud-400 tracking-tight">
              5<span className="text-base sm:text-lg text-loud-300/80 font-bold ml-1">x</span>
            </div>
            <div className="text-xs font-bold text-white mt-1 uppercase tracking-wide">TOP 4 & TOP 5</div>
            <p className="text-[11px] text-gray-400 mt-0.5 line-clamp-1">Mundial FFWS, LBFF & WB</p>
          </div>
        </div>

        {/* Timeline e Conquistas Detalhadas por Ano */}
        <div className="space-y-6 pt-2">
          {/* Anos em destaque */}
          {[
            {
              year: 2026,
              teamLabel: 'LOUD & TEAM SOLID',
              teamBadgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
              items: [
                {
                  rank: 'TOP 1',
                  title: 'FASE RUMO AO MUNDIAL WB 2026 SPLIT 2',
                  team: 'LOUD',
                  teamClass: 'bg-[#00FF44]/15 text-[#00FF44] border-[#00FF44]/30',
                  highlight: true,
                },
                {
                  rank: 'TOP 1',
                  title: 'CAMPEÃO INVICTO CS SQUAD WB 2026 SPLIT 1',
                  team: 'LOUD',
                  teamClass: 'bg-[#00FF44]/15 text-[#00FF44] border-[#00FF44]/30',
                  highlight: true,
                },
                {
                  rank: 'TOP 2',
                  title: 'FINAL WB 2026 SPLIT 2',
                  team: 'LOUD',
                  teamClass: 'bg-[#00FF44]/15 text-[#00FF44] border-[#00FF44]/30',
                  highlight: true,
                },
                {
                  rank: 'TOP 3',
                  title: 'FINAL MUNDIAL 2026 (FFWS) BANGKOK',
                  team: 'LOUD',
                  teamClass: 'bg-[#00FF44]/15 text-[#00FF44] border-[#00FF44]/30',
                  highlight: true,
                },
                {
                  rank: 'TOP 3',
                  title: 'EWC 2026 (ESPORTS WORLD CUP)',
                  team: 'LOUD',
                  teamClass: 'bg-[#00FF44]/15 text-[#00FF44] border-[#00FF44]/30',
                  highlight: true,
                },
                {
                  rank: 'TOP 3',
                  title: 'FINAL COPA FF 2026',
                  team: 'TEAM SOLID',
                  teamClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
                },
                {
                  rank: 'TOP 5',
                  title: 'FINAL WB 2026 SPLIT 1',
                  team: 'TEAM SOLID',
                  teamClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
                },
              ]
            },
            {
              year: 2025,
              teamLabel: 'TEAM SOLID',
              teamBadgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
              items: [
                {
                  rank: 'TOP 2',
                  title: 'FINAL WB 2025 SPLIT 2',
                  team: 'TEAM SOLID',
                  teamClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
                },
                {
                  rank: 'TOP 2',
                  title: 'FASE CLASSIFICATÓRIA WB 2025 SPLIT 2',
                  team: 'TEAM SOLID',
                  teamClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
                },
                {
                  rank: 'TOP 2',
                  title: 'CS SQUAD 4X4 WB 2025',
                  team: 'TEAM SOLID',
                  teamClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
                },
                {
                  rank: 'TOP 4',
                  title: 'FASE CLASSIFICATÓRIA WB 2025 SPLIT 1',
                  team: 'TEAM SOLID',
                  teamClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
                },
                {
                  rank: 'TOP 4',
                  title: 'COPA FF 2025',
                  team: 'TEAM SOLID',
                  teamClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
                },
                {
                  rank: 'TOP 5',
                  title: 'MUNDIAL 2025 (FFWS)',
                  team: 'TEAM SOLID',
                  teamClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
                },
              ]
            },
            {
              year: 2024,
              teamLabel: 'E1 & ALFA 34',
              teamBadgeClass: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
              items: [
                {
                  rank: 'TOP 2',
                  title: 'COPA FF – 2024',
                  team: 'E1',
                  teamClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
                },
                {
                  rank: 'TOP 3',
                  title: 'COPA NOBRU 2024',
                  team: 'ALFA34',
                  teamClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
                },
              ]
            },
            {
              year: 2023,
              teamLabel: 'E1 ESPORTS',
              teamBadgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
              items: [
                {
                  rank: 'TOP 4',
                  title: 'FINALISTA E COMISSÃO TÉCNICA LBFF 2023',
                  team: 'E1',
                  teamClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
                },
              ]
            }
          ].map((yearGroup) => (
            <div key={yearGroup.year} className="bg-graphite-900/60 rounded-2xl border border-white/5 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-loud-500/20 text-loud-400 border border-loud-500/30 text-sm font-black font-mono">
                    <Calendar size={14} />
                    <span>{yearGroup.year}</span>
                  </div>
                  <span className="text-xs text-gray-400 font-bold uppercase tracking-wider">
                    {yearGroup.items.length} {yearGroup.items.length === 1 ? 'Conquista' : 'Conquistas'}
                  </span>
                </div>
                <span className={`text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg border ${yearGroup.teamBadgeClass}`}>
                  {yearGroup.teamLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {yearGroup.items.map((ach, idx) => {
                  const isTop1 = ach.rank === 'TOP 1';
                  const isTop2 = ach.rank === 'TOP 2';
                  const isTop3 = ach.rank === 'TOP 3';

                  const rankColorClass = isTop1 
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm shadow-amber-500/10'
                    : isTop2
                    ? 'bg-slate-300/20 text-slate-200 border-slate-300/40 shadow-sm shadow-slate-300/10'
                    : isTop3
                    ? 'bg-orange-600/20 text-orange-300 border-orange-500/40 shadow-sm shadow-orange-500/10'
                    : 'bg-loud-500/15 text-loud-400 border-loud-500/30';

                  const rankIcon = isTop1 
                    ? <Trophy size={14} className="text-amber-400" />
                    : isTop2
                    ? <Medal size={14} className="text-slate-200" />
                    : isTop3
                    ? <Award size={14} className="text-orange-400" />
                    : <Target size={14} className="text-loud-400" />;

                  return (
                    <div 
                      key={idx} 
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-all ${
                        ach.highlight 
                          ? 'bg-graphite-800/90 border-loud-500/30 hover:border-loud-500/60 shadow-md' 
                          : 'bg-graphite-800/50 border-white/5 hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`flex-shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-black tracking-wider ${rankColorClass}`}>
                          {rankIcon}
                          <span>{ach.rank}</span>
                        </div>
                        <span className="text-xs sm:text-sm font-bold text-gray-200 truncate" title={ach.title}>
                          {ach.title}
                        </span>
                      </div>
                      <span className={`flex-shrink-0 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded border ${ach.teamClass}`}>
                        {ach.team}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-6">
        <h3 className="text-2xl font-display font-bold text-loud-500 border-b border-white/10 pb-4">O que faço</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {[
            "Planejamento de Jogo",
            "Organização Tática e Estratégica",
            "Detalhes e Nuances Estratégicas",
            "Análise de Videos",
            "Cultura e Mentalidade Vencedora",
            "Montagem de Elenco e Scout",
            "Criação de Plataformas de Estudos"
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-4 p-4 bg-graphite-900/30 rounded-2xl border border-white/5 hover:border-loud-500/30 transition-colors">
              <div className="w-2 h-2 rounded-full bg-loud-500"></div>
              <span className="font-medium">{item}</span>
            </div>
          ))}
        </div>
      </div>

      {/* MVV Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-12 mt-12 border-t border-white/10">
          <div className="bg-graphite-900 p-8 rounded-3xl text-center hover:border-loud-500/30 border border-white/5 transition-all group">
              <div className="w-16 h-16 mx-auto bg-loud-500/10 text-loud-500 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <Target size={32} />
              </div>
              <h4 className="font-display font-bold text-xl mb-3 uppercase tracking-widest">Missão</h4>
              <p className="text-premium-muted text-sm leading-relaxed">Tocar vidas através da minha vida com Cristo.</p>
          </div>

          <div className="bg-graphite-900 p-8 rounded-3xl text-center hover:border-loud-500/30 border border-white/5 transition-all group">
              <div className="w-16 h-16 mx-auto bg-loud-500/10 text-loud-500 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <Eye size={32} />
              </div>
              <h4 className="font-display font-bold text-xl mb-3 uppercase tracking-widest">Visão</h4>
              <p className="text-premium-muted text-sm leading-relaxed">Inspirar as pessoas a serem suas melhores versões não apenas no jogo mas como na vida.</p>
          </div>

          <div className="bg-graphite-900 p-8 rounded-3xl text-center hover:border-loud-500/30 border border-white/5 transition-all group">
              <div className="w-16 h-16 mx-auto bg-loud-500/10 text-loud-500 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <Heart size={32} />
              </div>
              <h4 className="font-display font-bold text-xl mb-3 uppercase tracking-widest">Valores</h4>
              <p className="text-premium-muted text-sm leading-relaxed">Agir com transparência, honestidade, fazer sempre o que é certo.</p>
          </div>
      </div>
    </div>
  </div>
);

export const MapsPage: React.FC = () => (
  <div className="section-spacing space-y-12">
    <div className="space-y-4">
      <h2 className="text-4xl md:text-5xl font-display font-bold">Mapas <span className="text-loud-500">Oficiais</span></h2>
      <p className="text-premium-muted text-lg">Clique no card para fazer o download do mapa em alta resolução.</p>
    </div>
    
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
      {MAPS_DATA.map((map) => (
        <div key={map.name} className="group relative rounded-[32px] overflow-hidden shadow-2xl border border-white/10 bg-graphite-800 transition-all hover:-translate-y-2">
           <div className="aspect-video relative">
             <img src={map.imageUrl} alt={map.name} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
             <div className="absolute inset-0 bg-graphite-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 backdrop-blur-sm">
                 <a 
                   href={map.imageUrl} 
                   target="_blank" 
                   rel="noopener noreferrer"
                   className="bg-white/10 hover:bg-white/20 text-white p-4 rounded-full transition-all border border-white/20 hover:scale-110"
                   title="Visualizar"
                 >
                   <Eye size={24} />
                 </a>
                 <a 
                   href={map.imageUrl} 
                   download
                   className="bg-loud-500 hover:bg-loud-600 text-graphite-900 p-4 rounded-full transition-all shadow-xl hover:scale-110"
                   title="Baixar"
                 >
                   <Download size={24} />
                 </a>
             </div>
             <div className="absolute bottom-6 left-6">
                <div className="bg-graphite-900/80 backdrop-blur-md px-4 py-2 rounded-xl border border-white/10">
                  <span className="text-white font-display font-bold text-xl uppercase tracking-widest">{map.name}</span>
                </div>
             </div>
           </div>
        </div>
      ))}
    </div>
  </div>
);

export const AerialView: React.FC = () => (
  <div className="section-spacing space-y-12">
    <div className="space-y-4">
      <h2 className="text-4xl md:text-5xl font-display font-bold">Visões <span className="text-loud-500">Aéreas</span></h2>
      <p className="text-premium-muted text-lg">Acesse pastas completas com imagens aéreas para estudo tático.</p>
    </div>
    
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {AERIAL_LINKS.map((link) => (
        <a 
          key={link.name} 
          href={link.url} 
          target="_blank"
          className="flex items-center justify-between p-8 bg-graphite-800 rounded-[32px] border border-white/5 hover:border-loud-500/50 transition-all shadow-xl group"
        >
          <div className="flex items-center gap-6">
             <div className="p-4 bg-loud-500/10 text-loud-500 rounded-2xl group-hover:scale-110 transition-transform">
               <ExternalLink size={32} />
             </div>
             <span className="font-display font-bold text-2xl">{link.name}</span>
          </div>
          <div className="flex items-center gap-2 text-loud-500 font-bold text-sm uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-all translate-x-4 group-hover:translate-x-0">
            Acessar <ArrowRight size={18} />
          </div>
        </a>
      ))}
    </div>
  </div>
);

// Reusable component for Static Grid Gallery (Manual Items)
export const StaticGridGalleryPage: React.FC<{ 
    title: string, 
    items: { name: string; imageUrl: string }[]
}> = ({ title, items }) => {
    const [searchTerm, setSearchTerm] = useState('');

    const displayItems = items.filter(item => 
        item.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="section-spacing space-y-12">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
                <h2 className="text-4xl md:text-5xl font-display font-bold">{title}</h2>
                <div className="relative w-full sm:w-80">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-premium-muted" size={20} />
                    <input 
                        type="text" 
                        placeholder="Buscar nome..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-graphite-800 border border-white/10 rounded-full py-4 pl-12 pr-4 text-sm focus:outline-none focus:border-loud-500 transition-all text-premium-text"
                    />
                    {searchTerm && (
                        <button 
                            onClick={() => setSearchTerm('')}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-premium-muted hover:text-white"
                        >
                            <X size={16} />
                        </button>
                    )}
                </div>
            </div>

            {displayItems.length === 0 ? (
                <div className="text-center py-32 text-premium-muted bg-graphite-800 rounded-[40px] border border-white/5">
                    <Search size={64} className="mx-auto mb-6 opacity-10" />
                    <p className="text-xl font-display">Nenhum item encontrado.</p>
                </div>
            ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6 animate-fade-in">
                    {displayItems.map((item, idx) => (
                        <div key={idx} className="card-premium group flex flex-col p-4">
                            <div className="relative aspect-square rounded-2xl overflow-hidden bg-graphite-900 mb-4 border border-white/5">
                                <img src={item.imageUrl} alt={item.name} className="w-full h-full object-contain p-4 transition-transform duration-500 group-hover:scale-110" loading="lazy" />
                                {/* Overlay */}
                                <div className="absolute inset-0 bg-graphite-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 backdrop-blur-sm">
                                    <a href={item.imageUrl} target="_blank" rel="noopener noreferrer" className="bg-white/10 hover:bg-white/20 text-white p-2 rounded-full border border-white/10"><Eye size={18}/></a>
                                    <a href={item.imageUrl} download className="bg-loud-500 hover:bg-loud-600 text-graphite-900 p-2 rounded-full shadow-lg"><Download size={18}/></a>
                                </div>
                            </div>
                            <div className="flex-1 flex flex-col items-center mb-4">
                                <p className="font-display font-bold text-center text-sm truncate w-full text-graphite-900" title={item.name}>{item.name}</p>
                            </div>
                            <a href={item.imageUrl} download className="flex items-center justify-center gap-2 w-full bg-graphite-900 text-loud-500 hover:bg-loud-500 hover:text-graphite-900 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-all"><Download size={14} /> Baixar</a>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

// Reusable component for Pets and Characters gallery logic
export const GridGalleryPage: React.FC<{ 
    sheetUrl: string, 
    title: string, 
    filterType?: boolean,
    imageFit?: 'cover' | 'contain'
}> = ({ sheetUrl, title, filterType, imageFit = 'cover' }) => {
    const [items, setItems] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeFilter, setActiveFilter] = useState<'Todos' | 'Ativo' | 'Passivo'>('Todos');
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        setLoading(true);
        parseCSV(sheetUrl).then(data => {
            const mapped = data.map((row: any) => {
                const name = findValue(row, ['NOME', 'Nome', 'Name', 'Pet', 'Personagem', 'Title', 'Titulo'], false) || 'Desconhecido';
                const image = findValue(row, ['IMAGEM', 'Imagem', 'Image', 'Foto', 'Url', 'Link', 'Icon', 'Icone'], true);
                
                let typeRaw = findValue(row, ['TIPO', 'Tipo', 'Type', 'Categoria'], false) || 'Geral';
                let type = 'Geral';
                
                if (typeRaw.toLowerCase().includes('ativ')) {
                    type = 'Ativo';
                } else if (typeRaw.toLowerCase().includes('passiv')) {
                    type = 'Passivo';
                } else {
                    type = typeRaw;
                }

                const description = findValue(row, ['DESCRIÇÃO', 'Descricao', 'Descrição', 'Habilidade', 'Skill', 'Info'], false) || '';
                
                return { name, image, type, description };
            }).filter(i => i.image);
            
            if (title === 'Personagens') {
                const garenaList = GARENA_CHARACTERS.map(c => ({
                    name: c.name,
                    image: c.cover_img || c.head_icon,
                    skillIcon: c.skill_icon,
                    type: c.type,
                    description: `${c.ability}: ${c.ability_introduction}`
                }));

                const garenaNames = new Set(garenaList.map(g => g.name.toLowerCase().trim()));
                const extraChars = mapped.filter(m => !garenaNames.has(m.name.toLowerCase().trim()));
                setItems([...garenaList, ...extraChars]);
            } else {
                setItems(mapped);
            }
            setLoading(false);
        });
    }, [sheetUrl, title]);

    const displayItems = items.filter(item => {
        const matchesFilter = activeFilter === 'Todos' || item.type === activeFilter;
        const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
        return matchesFilter && matchesSearch;
    });

    return (
        <div className="section-spacing space-y-12">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
                <h2 className="text-4xl md:text-5xl font-display font-bold">{title}</h2>
                
                <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto">
                    {/* Search Input */}
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-premium-muted" size={20} />
                        <input 
                            type="text" 
                            placeholder="Buscar nome..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-graphite-800 border border-white/10 rounded-full py-3 pl-12 pr-4 text-sm focus:outline-none focus:border-loud-500 transition-all text-premium-text"
                        />
                    </div>

                    {/* Filter Buttons */}
                    {filterType && (
                        <div className="flex gap-1 bg-graphite-800 p-1 rounded-full border border-white/10 self-start sm:self-auto">
                            {['Todos', 'Ativo', 'Passivo'].map(f => (
                                <button 
                                    key={f}
                                    onClick={() => setActiveFilter(f as any)}
                                    className={`px-6 py-2 rounded-full text-xs font-bold uppercase tracking-widest transition-all ${
                                        activeFilter === f 
                                        ? 'bg-loud-500 text-graphite-900 shadow-lg' 
                                        : 'text-premium-muted hover:text-white'
                                    }`}
                                >
                                    {f}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-32 space-y-4">
                <div className="w-12 h-12 border-4 border-loud-500/20 border-t-loud-500 rounded-full animate-spin"></div>
                <p className="text-premium-muted font-display uppercase tracking-widest text-sm">Carregando dados...</p>
              </div>
            ) : (
                 displayItems.length === 0 ? (
                    <div className="text-center py-32 text-premium-muted bg-graphite-800 rounded-[40px] border border-white/5">
                        <Search size={64} className="mx-auto mb-6 opacity-10" />
                        <p className="text-xl font-display">Nenhum item encontrado.</p>
                    </div>
                 ) : (
                 <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6 animate-fade-in">
                    {displayItems.map((item, idx) => (
                        <div 
                            key={idx}
                            className="card-premium group flex flex-col p-4"
                        >
                            <div className="relative aspect-square rounded-2xl overflow-hidden bg-graphite-900 mb-4 border border-white/5">
                                <img 
                                    src={item.image} 
                                    alt={item.name} 
                                    className={`w-full h-full transition-transform duration-500 group-hover:scale-110 ${imageFit === 'contain' ? 'object-contain p-4' : 'object-cover object-top'}`}
                                    loading="lazy"
                                />
                                {/* Overlay with buttons */}
                                <div className="absolute inset-0 bg-graphite-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 backdrop-blur-sm">
                                     <a 
                                        href={item.image} 
                                        target="_blank" 
                                        rel="noopener noreferrer"
                                        className="bg-white/10 hover:bg-white/20 text-white p-2 rounded-full border border-white/10 transition-all"
                                        title="Visualizar"
                                     >
                                         <Eye size={18} />
                                     </a>
                                     <a 
                                        href={item.image} 
                                        download
                                        className="bg-loud-500 hover:bg-loud-600 text-graphite-900 p-2 rounded-full shadow-xl transition-all"
                                        title="Baixar"
                                     >
                                         <Download size={18} />
                                     </a>
                                </div>
                                {/* Badge for Type */}
                                {filterType && item.type !== 'Geral' && (
                                    <div className={`absolute bottom-2 right-2 text-[10px] px-2 py-1 rounded-lg font-bold uppercase shadow-lg ${
                                        item.type === 'Ativo' ? 'bg-orange-500 text-white' : 'bg-blue-500 text-white'
                                    }`}>
                                        {item.type}
                                    </div>
                                )}
                            </div>
                            
                            <div className="flex-1 flex flex-col items-center mb-4">
                                <p className="font-display font-bold text-center text-sm truncate w-full text-graphite-900" title={item.name}>{item.name}</p>
                                
                                {item.description && (
                                    <p className="text-[10px] text-center text-graphite-600 line-clamp-2 leading-tight mt-1" title={item.description}>
                                        {item.description}
                                    </p>
                                )}
                            </div>

                            <a 
                                href={item.image} 
                                download 
                                className="flex items-center justify-center gap-2 w-full bg-graphite-900 text-loud-500 hover:bg-loud-500 hover:text-graphite-900 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-all"
                            >
                                <Download size={14} /> Baixar
                            </a>
                        </div>
                    ))}
                 </div>
                 )
            )}
        </div>
    );
}
