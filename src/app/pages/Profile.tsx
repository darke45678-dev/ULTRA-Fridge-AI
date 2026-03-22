import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import { User, Sparkles, ChefHat, Moon, Settings, Bell, HelpCircle, ChevronRight, LogOut, ChevronLeft, Link2, Unlink, CheckCircle2 } from "lucide-react";
import { useIngredients } from "../services/IngredientContext";
import { llmService } from "../services/llmService";
import { SettingsModal } from "../components/profile/SettingsModal";

export function Profile() {
    const { settings, updateSettings, clearAll, clearInventory, clearWasteHistory, resetSettings, user, signIn, signOut, isSyncing, lastSyncTime } = useIngredients();
    const nav = useNavigate();
    const [apiStatus, setApiStatus] = useState<{ status: 'online' | 'offline' | 'no_key', model: string, keyCount: number } | null>(null);
    const [activeModal, setActiveModal] = useState<string | null>(null);
    const [isConnecting, setIsConnecting] = useState(false);
    const [connectPhase, setConnectPhase] = useState(0);
    const [connectError, setConnectError] = useState<string | null>(null);

    useEffect(() => {
        const check = async () => {
            const status = await llmService.testConnection();
            setApiStatus(status);
        };
        check();
    }, []);

    const connectPhrases = [
        "初始化神經節點...",
        "驗證 Google 身分憑證...",
        "掛載專屬食譜庫...",
        "同步本地資料...",
        "連線完成 ✓"
    ];

    const handleGoogleSignIn = async () => {
        setIsConnecting(true);
        setConnectError(null);
        setConnectPhase(0);

        // 動畫走場 (模擬進度)
        const phaseInterval = setInterval(() => {
            setConnectPhase(p => {
                if (p >= connectPhrases.length - 2) {
                    clearInterval(phaseInterval);
                    return p;
                }
                return p + 1;
            });
        }, 600);

        try {
            await signIn();
            setConnectPhase(connectPhrases.length - 1); // "連線完成"
            await new Promise(r => setTimeout(r, 1200));
        } catch (err: any) {
            clearInterval(phaseInterval);
            if (err.message === "SETUP_REQUIRED") {
                setConnectError("尚未設定 Google Client ID。\n請在 .env 檔案中加入 VITE_GOOGLE_CLIENT_ID，\n並在 Google Cloud Console 開啟 OAuth 授權。");
            } else {
                setConnectError(err.message || "連線失敗，請再試一次。");
            }
        } finally {
            setIsConnecting(false);
        }
    };

    const settingsGrid = [
        { id: 'api', label: "神經節點", desc: "API & Model", icon: Sparkles, color: "text-purple-400", bg: "bg-purple-500/10" },
        { id: 'dietary', label: "飲食偏好", desc: "Preferences", icon: ChefHat, color: "text-primary", bg: "bg-primary/10" },
        { id: 'theme', label: "介面風格", desc: "Dark / Light Mode", icon: Moon, color: "text-rose-400", bg: "bg-rose-500/10" },
        { id: 'display', label: "介面縮放", desc: "UI Scaling", icon: Settings, color: "text-blue-400", bg: "bg-blue-500/10" },
        { id: 'system', label: "系統設定", desc: "System", icon: Bell, color: "text-amber-400", bg: "bg-amber-500/10" },
        { id: 'data', label: "數據管理", desc: "Data Core", icon: LogOut, color: "text-red-400", bg: "bg-red-500/10" },
    ];

    return (
        <div className="pb-28 px-6 pt-6 relative min-h-screen">
            <button onClick={() => nav(-1)} className="fixed top-[1rem] left-[1rem] z-[110] w-[2.5rem] h-[2.5rem] bg-[#0d231b]/80 backdrop-blur-xl border border-white/10 rounded-full flex items-center justify-center shadow-lg text-white">
                <ChevronLeft style={{ width: '1.25rem', height: '1.25rem' }} />
            </button>
            <h2 className="text-center text-[0.5rem] font-black text-white/10 uppercase tracking-[0.4em] mb-6">Neural Core Interface</h2>
            
            {/* ====== 頭像與身分區 ====== */}
            <div className="flex flex-col items-center mb-8">
                <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative mb-4">
                    {user ? (
                        /* 已登入：顯示 Google 頭像 */
                        <div className="relative">
                            <img
                                src={user.picture}
                                alt={user.name}
                                className="w-20 h-20 rounded-[2rem] border-4 border-primary/40 shadow-[0_20px_50px_rgba(0,255,136,0.25)] object-cover"
                            />
                            <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-primary rounded-full flex items-center justify-center shadow-lg">
                                <CheckCircle2 size={14} className="text-black" strokeWidth={3} />
                            </div>
                        </div>
                    ) : (
                        /* 訪客模式：顯示預設圖示 */
                        <div className="w-20 h-20 rounded-[2rem] bg-[#1a4d3d] border-4 border-primary/20 flex items-center justify-center shadow-[0_20px_50px_rgba(0,255,136,0.15)] relative group">
                            <div className="absolute inset-0 bg-primary/5 rounded-[2rem] animate-pulse group-hover:bg-primary/10 transition-all" />
                            <User size={40} className="text-primary relative z-10" strokeWidth={1} />
                        </div>
                    )}
                </motion.div>

                {user ? (
                    <div className="flex flex-col items-center gap-2">
                        <h2 className="text-2xl font-black text-white uppercase tracking-tighter">{user.name.split(" ")[0]}</h2>
                        <div className="text-[0.5rem] font-bold text-gray-500 uppercase tracking-widest">{user.email}</div>
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-primary/10 border border-primary/20 rounded-full">
                            <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                            <span className="text-[0.63rem] font-black text-primary uppercase tracking-widest">Google 帳戶已連結</span>
                        </div>
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/5 border border-white/10 rounded-full">
                            {isSyncing ? (
                                <>
                                    <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} className="w-2.5 h-2.5 border border-primary border-t-transparent rounded-full" />
                                    <span className="text-[0.5rem] font-bold text-primary/60 uppercase">同步中...</span>
                                </>
                            ) : lastSyncTime ? (
                                <>
                                    <div className="w-2.5 h-2.5 rounded-full bg-primary/60" />
                                    <span className="text-[0.5rem] font-bold text-gray-500 uppercase">上次同步 {new Date(lastSyncTime).toLocaleTimeString(undefined, { hour:'2-digit', minute:'2-digit' })}</span>
                                </>
                            ) : (
                                <>
                                    <div className="w-2.5 h-2.5 rounded-full bg-gray-600" />
                                    <span className="text-[0.5rem] font-bold text-gray-600 uppercase">等待首次同步</span>
                                </>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center gap-2">
                        <h2 className="text-2xl font-black text-white uppercase tracking-tighter">管理中心</h2>
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/5 border border-white/10 rounded-full">
                            <div className="w-1.5 h-1.5 rounded-full bg-gray-500" />
                            <span className="text-[0.63rem] font-black text-gray-500 uppercase tracking-widest">訪客模式</span>
                        </div>
                    </div>
                )}
            </div>

            {/* ====== Google 帳戶綁定按鈕 ====== */}
            {user ? (
                <button
                    onClick={signOut}
                    className="w-full flex items-center justify-between p-4 bg-red-500/5 border border-red-500/15 rounded-3xl hover:bg-red-500/10 transition-all mb-6 group"
                >
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-red-500/10 flex items-center justify-center border border-red-500/20">
                            <Unlink size={18} className="text-red-400" />
                        </div>
                        <div className="text-left">
                            <div className="text-xs font-black text-white uppercase tracking-wider">解除 Google 帳戶連結</div>
                            <div className="text-[0.5rem] font-bold text-gray-500 uppercase tracking-widest mt-0.5">切換回訪客模式，資料保留在本地</div>
                        </div>
                    </div>
                    <Unlink size={16} className="text-red-400/50 group-hover:text-red-400 transition-all" />
                </button>
            ) : (
                <button
                    onClick={handleGoogleSignIn}
                    className="w-full flex items-center justify-between p-4 bg-white/5 border border-white/10 rounded-3xl hover:bg-white/10 transition-all mb-6 group"
                >
                    <div className="flex items-center gap-3">
                        {/* Google Logo SVG */}
                        <div className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center shadow-md flex-shrink-0">
                            <svg viewBox="0 0 24 24" className="w-5 h-5">
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                            </svg>
                        </div>
                        <div className="text-left">
                            <div className="text-xs font-black text-white uppercase tracking-wider">以 Google 帳戶登入</div>
                            <div className="text-[0.5rem] font-bold text-gray-500 uppercase tracking-widest mt-0.5">資料儲存於本地，僅識別身分</div>
                        </div>
                    </div>
                    <Link2 size={16} className="text-gray-600 group-hover:text-primary transition-all" />
                </button>
            )}

            <div 
                className="grid gap-3 mb-8"
                style={{ 
                    gridTemplateColumns: `repeat(auto-fit, minmax(calc(120px * var(--zoom-factor, 1)), 1fr))` 
                }}
            >
                {settingsGrid.map((item) => (
                    <motion.button 
                        key={item.id} 
                        whileHover={{ scale: 1.02, y: -2 }} 
                        whileTap={{ scale: 0.98 }} 
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => {
                            setActiveModal(item.id);
                            updateSettings({ isModalOpen: true });
                        }} 
                        className="p-4 rounded-[2rem] bg-[#0d231b]/60 backdrop-blur-xl border border-white/5 flex flex-col items-center text-center shadow-xl group transition-all relative z-10 gap-3"
                    >
                        <div className={`w-12 h-12 ${item.bg} rounded-2xl flex items-center justify-center border border-white/5 group-hover:border-primary/50 transition-all shrink-0`}>
                            <item.icon style={{ width: '1.4rem', height: '1.4rem' }} className={item.color} />
                        </div>
                        <div className="min-w-0">
                            <div className="text-[0.63rem] font-black text-white uppercase tracking-wider truncate">{item.label}</div>
                            <div className="text-[0.44rem] font-bold text-gray-500 uppercase tracking-widest mt-0.5 truncate">{item.desc}</div>
                        </div>
                    </motion.button>
                ))}
            </div>

            <button onClick={() => nav("/saved")} className="w-full flex items-center justify-between p-5 bg-white/5 rounded-3xl border border-white/5 hover:bg-white/10 transition-all mb-4 group">
                <div className="flex items-center gap-4"><div className="w-12 h-12 rounded-2xl bg-amber-400/10 flex items-center justify-center border border-amber-400/20"><HelpCircle size={24} className="text-amber-400" /></div><div><div className="text-xs font-black text-white uppercase tracking-wider">耗損數據分析</div><div className="text-[0.5rem] font-bold text-gray-500 uppercase tracking-widest mt-0.5">Neural Consumption Dashboard</div></div></div>
                <ChevronRight size={20} className="text-gray-600 group-hover:text-white transition-all" />
            </button>

            <AnimatePresence>{activeModal && (<SettingsModal type={activeModal} onClose={() => {
                setActiveModal(null);
                updateSettings({ isModalOpen: false });
            }} settings={settings} updateSettings={updateSettings} apiStatus={apiStatus} onClearInventory={clearInventory} onClearWaste={clearWasteHistory} onResetSettings={resetSettings} onClearAll={clearAll} />)}</AnimatePresence>
            <div className="text-center mt-12 opacity-20"><div className="text-[0.5rem] font-black text-white uppercase tracking-[0.5em]">KITCHEN AI v1.6.0 / ELITE CORE</div></div>

            {/* ====== 正在連接智慧食譜過渡動畫 ====== */}
            <AnimatePresence>
                {isConnecting && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[500] bg-[#060f0b]/95 backdrop-blur-3xl flex flex-col items-center justify-center gap-8"
                    >
                        {/* 神經網路圓形動畫 */}
                        <div className="relative w-32 h-32">
                            <div className="absolute inset-0 border-2 border-primary/10 rounded-full" />
                            <motion.div
                                className="absolute inset-0 border-2 border-primary border-t-transparent rounded-full"
                                animate={{ rotate: 360 }}
                                transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
                            />
                            <motion.div
                                className="absolute inset-4 border border-primary/30 border-b-transparent rounded-full"
                                animate={{ rotate: -360 }}
                                transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                            />
                            {/* Google Logo 在中間 */}
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-2xl">
                                    <svg viewBox="0 0 24 24" className="w-7 h-7">
                                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                                    </svg>
                                </div>
                            </div>
                        </div>

                        {/* 連線進度文字 */}
                        <div className="text-center">
                            <h3 className="text-white font-black text-sm uppercase tracking-[0.2em] mb-3">
                                正在連接智慧食譜...
                            </h3>
                            <AnimatePresence mode="wait">
                                <motion.p
                                    key={connectPhase}
                                    initial={{ opacity: 0, y: 8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -8 }}
                                    className="text-primary/60 text-[0.6rem] font-bold uppercase tracking-widest"
                                >
                                    {connectPhrases[connectPhase]}
                                </motion.p>
                            </AnimatePresence>
                            {/* 進度條 */}
                            <div className="mt-4 w-48 h-0.5 bg-white/5 rounded-full overflow-hidden">
                                <motion.div
                                    className="h-full bg-primary rounded-full"
                                    initial={{ width: "0%" }}
                                    animate={{ width: `${((connectPhase + 1) / connectPhrases.length) * 100}%` }}
                                    transition={{ duration: 0.5 }}
                                />
                            </div>
                        </div>

                        {/* 錯誤訊息 */}
                        {connectError && (
                            <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="max-w-xs bg-red-500/10 border border-red-500/30 rounded-2xl p-4 text-center"
                            >
                                <p className="text-red-400 text-xs font-bold leading-relaxed whitespace-pre-line">{connectError}</p>
                                <button 
                                    onClick={() => { setIsConnecting(false); setConnectError(null); }}
                                    className="mt-3 px-4 py-2 bg-white/10 rounded-xl text-white text-[10px] font-black uppercase"
                                >
                                    關閉
                                </button>
                            </motion.div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
