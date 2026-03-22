import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from "react";
import { llmService } from "./llmService";
import { yoloService } from "./yoloService";
import { notificationService } from "./notificationService";
import { authService, GoogleUser } from "./authService";
import { driveService, DRIVE_FILES } from "./driveService";

/**
 * 介面 (Interface): 單件掃描食材 (ScannedItem)
 * 用於規範每一個被系統記錄或 YOLO 辨識出來的食材結構。
 */
export interface ScannedItem {
    id: string;
    name: string;
    quantity: number;
    timestamp: number;
    category?: string;
    freshness?: number; // 0-10
    expiryDays?: number; // Days until expiry
    confidence?: number;
    isSpoiled?: boolean;
    box?: number[]; // [x1, y1, x2, y2]
    storageType?: "fridge" | "freezer";
}

export interface WasteRecord {
    date: string;
    amount: number; // in grams or items
    items?: string[]; // 具體浪費的食材名稱清單
}

interface IngredientContextType {
    scannedItems: ScannedItem[];
    recommendedRecipes: any[];
    tempDetections: ScannedItem[];
    selectedIds: string[];
    settings: { 
        notifications: boolean; 
        neuralOptimized: boolean; 
        confidenceThreshold: number; 
        darkMode: boolean;
        dietary: {
            vegetarian: boolean;
            lowCalorie: boolean;
            allergies: string;
        };
        uiScale: number;
        autoScale: boolean;
        customApiKeys: string;
        themeColor: string;
        isModalOpen: boolean;
    };
    wasteHistory: WasteRecord[];
    savedRecipes: any[];
    // Google Auth
    user: GoogleUser | null;
    signIn: () => Promise<void>;
    signOut: () => void;
    isSyncing: boolean;          // Drive 同步中旗標
    lastSyncTime: number | null; // 最後成功同步時間
    addItem: (item: Partial<ScannedItem>, source?: "ai" | "manual") => void;
    updateQuantity: (id: string, delta: number) => void;
    updateItem: (id: string, updates: Partial<ScannedItem>) => void;
    removeItem: (id: string) => void;
    removeIngredient: (id: string) => void;
    toggleSelection: (id: string) => void;
    generateLocalRecipe: () => Promise<void>;
    generateAIRecipe: () => Promise<void>;
    saveRecipe: (recipe: any) => void;
    unsaveRecipe: (recipeId: string) => void;
    clearAll: () => void;
    clearInventory: () => void;
    clearWasteHistory: () => void;
    resetSettings: () => void;
    setRecipes: (recipes: any[]) => void;
    clearTempDetections: () => void;
    updateSettings: (settings: Partial<IngredientContextType['settings']>) => void;
}

import { getRecommendedRecipes as getLocalRecs } from "../data/recipes";

/**
 * 上下文宣告 (Context Context): IngredientContext
 * 用來實現跨元件共享狀態 (Global State)，避免 Props Drilling。
 */
const IngredientContext = createContext<IngredientContextType | undefined>(undefined);

/**
 * 狀態池提供者 (Provider): IngredientProvider
 * 必須包在應用程式的最外層 (如 App.tsx)，它持有並管理所有核心業務資料：
 * 1. 冰箱內所有庫存 (scannedItems)
 * 2. 暫存辨識清單 (tempDetections)
 * 3. 系統全域設定 (settings)
 * 4. 食譜庫 (recommendedRecipes)
 */
export function IngredientProvider({ children }: { children: ReactNode }) {
    const [scannedItems, setScannedItems] = useState<ScannedItem[]>([]);
    const [recommendedRecipes, setRecommendedRecipes] = useState<any[]>([]);
    const [tempDetections, setTempDetections] = useState<ScannedItem[]>([]);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [settings, setSettings] = useState({ 
        notifications: true, 
        neuralOptimized: true, 
        confidenceThreshold: 0.25, 
        darkMode: true,
        dietary: {
            vegetarian: false,
            lowCalorie: false,
            allergies: ""
        },
        uiScale: 1.0,
        autoScale: true,
        customApiKeys: "",
        themeColor: "#00ff88",
        isModalOpen: false
    });
    const [savedRecipes, setSavedRecipes] = useState<any[]>([]);
    const [wasteHistory, setWasteHistory] = useState<WasteRecord[]>([]);

    // ====== Google Auth State ======
    const [user, setUser] = useState<GoogleUser | null>(() => authService.getUser());
    const [isSyncing, setIsSyncing] = useState(false);
    const [lastSyncTime, setLastSyncTime] = useState<number | null>(null);

    // Drive 節流計時器
    const driveWriteTimer = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

    /** 動態產生本地儲存 Key (訪客 vs 登入用戶) */
    const storageKey = useCallback((base: string) => {
        const prefix = user ? `uid-${user.uid}-` : "";
        return `${prefix}${base}`;
    }, [user]);

    // ====== 從 localStorage 載入資料 (依用戶 Key 動態載入) ======
    const loadUserData = useCallback((uid?: string) => {
        const prefix = uid ? `uid-${uid}-` : "";
        const saved = localStorage.getItem(`${prefix}scannedIngredients`);
        const savedRecs = localStorage.getItem(`${prefix}recommendedRecipes`);
        const savedSettings = localStorage.getItem(`${prefix}appSettings`);
        const savedBookmarked = localStorage.getItem(`${prefix}savedRecipes`);
        const savedWaste = localStorage.getItem(`${prefix}wasteHistory`);

        if (saved) try { setScannedItems(JSON.parse(saved)); } catch (e) { setScannedItems([]); }
        else setScannedItems([]);
        if (savedRecs) try { setRecommendedRecipes(JSON.parse(savedRecs)); } catch (e) { setRecommendedRecipes([]); }
        else setRecommendedRecipes([]);
        if (savedSettings) {
            try {
                const parsed = JSON.parse(savedSettings);
                if (!parsed.dietary) parsed.dietary = { vegetarian: false, lowCalorie: false, allergies: "" };
                if (parsed.uiScale === undefined) parsed.uiScale = 1.0;
                if (parsed.autoScale === undefined) parsed.autoScale = true;
                if (parsed.customApiKeys === undefined) parsed.customApiKeys = "";
                // 強制覆寫舊有的主題顏色為綠色，因為目前的 UI 沒有提供選色面板
                parsed.themeColor = "#00ff88";
                setSettings(parsed);
            } catch (e) {}
        }
        if (savedBookmarked) try { setSavedRecipes(JSON.parse(savedBookmarked)); } catch (e) { setSavedRecipes([]); }
        else setSavedRecipes([]);
        if (savedWaste) {
            try {
                const parsed = JSON.parse(savedWaste);
                setWasteHistory(Array.isArray(parsed) && parsed.length > 0 ? parsed : []);
            } catch (e) { setWasteHistory([]); }
        } else setWasteHistory([]);
    }, []);

    // Load from localStorage on mount & Pre-warm YOLO
    useEffect(() => {
        yoloService.prewarm();
        loadUserData(user?.uid);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // ====== Google Sign In / Sign Out (含 Drive 同步) ======
    const signIn = async () => {
        // 登入前備份訪客資料
        const guestInventory = localStorage.getItem("scannedIngredients");
        const guestSettings = localStorage.getItem("appSettings");
        const guestWaste = localStorage.getItem("wasteHistory");

        const newUser = await authService.signIn();
        setUser(newUser);

        const prefix = `uid-${newUser.uid}-`;

        // 優先從 Google Drive 拉取該用戶的最新資料
        setIsSyncing(true);
        try {
            const driveData = await driveService.loadAllData();

            if (driveData.inventory !== null) {
                // Drive 有資料 → 以 Drive 為準
                setScannedItems(driveData.inventory);
                localStorage.setItem(`${prefix}scannedIngredients`, JSON.stringify(driveData.inventory));
            } else if (!localStorage.getItem(`${prefix}scannedIngredients`) && guestInventory) {
                // Drive 無資料且本地也無 → 遷移訪客資料
                const items = JSON.parse(guestInventory);
                setScannedItems(items);
                localStorage.setItem(`${prefix}scannedIngredients`, guestInventory);
                await driveService.writeFile(DRIVE_FILES.INVENTORY, items);
            } else {
                loadUserData(newUser.uid);
            }

            if (driveData.wasteHistory !== null) {
                setWasteHistory(driveData.wasteHistory);
                localStorage.setItem(`${prefix}wasteHistory`, JSON.stringify(driveData.wasteHistory));
            } else if (!localStorage.getItem(`${prefix}wasteHistory`) && guestWaste) {
                const waste = JSON.parse(guestWaste);
                setWasteHistory(waste);
                localStorage.setItem(`${prefix}wasteHistory`, guestWaste);
            }

            if (driveData.settings !== null) {
                const s = driveData.settings as any;
                s.themeColor = "#00ff88"; // 鎖死避免舊有紫色設計殘留
                setSettings(s);
                localStorage.setItem(`${prefix}appSettings`, JSON.stringify(s));
            } else if (!localStorage.getItem(`${prefix}appSettings`) && guestSettings) {
                const s = JSON.parse(guestSettings);
                s.themeColor = "#00ff88"; // 鎖死
                setSettings(s);
                localStorage.setItem(`${prefix}appSettings`, JSON.stringify(s));
            }

            if (driveData.savedRecipes !== null) {
                setSavedRecipes(driveData.savedRecipes);
            }

            setLastSyncTime(Date.now());
            notificationService.send("☁️ 雲端同步完成", `${newUser.name} 的 Google Drive 資料已載入。`);
        } catch (e) {
            console.warn("[Drive] 同步失敗，退回本地資料:", e);
            loadUserData(newUser.uid);
            notificationService.send("⚠️ 已連結帳戶", `歡迎，${newUser.name}！（使用本地資料，Drive 同步稍後再試）`);
        } finally {
            setIsSyncing(false);
        }
    };

    const signOut = () => {
        authService.signOut();
        driveService.clearCache();
        setUser(null);
        setLastSyncTime(null);
        loadUserData(undefined);
        notificationService.send("👋 已登出", "已切換回訪客模式，資料保留在本地。");
    };

    /**
     * 節流寫入 Drive（避免每次 keystroke 都觸發 API）
     * 預設 3 秒後才真正寫入，若 3 秒內再次觸發則重置計時
     */
    const scheduleDriveWrite = useCallback((fileName: string, data: any, delay = 3000) => {
        if (!authService.isSignedIn()) return;
        if (driveWriteTimer.current[fileName]) {
            clearTimeout(driveWriteTimer.current[fileName]);
        }
        driveWriteTimer.current[fileName] = setTimeout(async () => {
            try {
                await driveService.writeFile(fileName, data);
                setLastSyncTime(Date.now());
                console.log(`[Drive] ✓ 已同步 ${fileName}`);
            } catch (e) {
                console.warn(`[Drive] 寫入 ${fileName} 失敗:`, e);
            }
        }, delay);
    }, []);

    // Notification check effect
    useEffect(() => {
        if (settings.notifications && scannedItems.length > 0) {
            // 延遲一點執行，避免剛載入時太突兀
            const timer = setTimeout(() => {
                notificationService.checkAndNotify(scannedItems, settings);
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [scannedItems, settings.notifications]);

    // Sync custom API keys to LLM service
    useEffect(() => {
        if (settings.customApiKeys !== undefined) {
            llmService.setCustomApiKeys(settings.customApiKeys);
        }
    }, [settings.customApiKeys]);

    /** 同步狀態至本地 localStorage，並對 Drive 進行節流寫入（已登入時） */
    useEffect(() => {
        localStorage.setItem(storageKey("scannedIngredients"), JSON.stringify(scannedItems));
        if (user) scheduleDriveWrite(DRIVE_FILES.INVENTORY, scannedItems);
    }, [scannedItems, storageKey, user, scheduleDriveWrite]);

    useEffect(() => {
        localStorage.setItem(storageKey("recommendedRecipes"), JSON.stringify(recommendedRecipes));
    }, [recommendedRecipes, storageKey]);

    useEffect(() => {
        localStorage.setItem(storageKey("appSettings"), JSON.stringify(settings));
        if (user) scheduleDriveWrite(DRIVE_FILES.SETTINGS, settings);
    }, [settings, storageKey, user, scheduleDriveWrite]);

    useEffect(() => {
        localStorage.setItem(storageKey("savedRecipes"), JSON.stringify(savedRecipes));
    }, [savedRecipes, storageKey]);

    useEffect(() => {
        localStorage.setItem(storageKey("wasteHistory"), JSON.stringify(wasteHistory));
    }, [wasteHistory, storageKey]);

    /**
     * 新增單一食材進入庫存
     * 實施「智慧批次合併邏輯」：
     * 1. 只有當食材名稱、儲存位置相同，且登錄時間相差在 1 小時內時，才會進行合併。
     * 2. 超過 1 小時的新增將視為「新採購批次」，獨立顯示以確保食品安全。
     */
    const addItem = (item: Partial<ScannedItem>, source: "ai" | "manual" = "ai") => {
        const now = Date.now();
        const BATCH_THRESHOLD = 3600000; // 1 小時 (毫秒)
        const uniqueId = item.id || `${now}-${Math.random().toString(36).substr(2, 9)}`;
        
        const newItem: ScannedItem = {
            id: uniqueId,
            name: item.name || "未知食材",
            quantity: item.quantity || 1,
            timestamp: item.timestamp || now,
            category: item.category || "其他",
            storageType: item.storageType || "fridge",
            expiryDays: item.expiryDays !== undefined ? item.expiryDays : 7,
            ...item
        };

        setScannedItems(prev => {
            // 尋找符合合併條件的既存項目：名稱相同、品質相同、位置相同、且時間在一小時內
            const existing = prev.find(i => 
                i.name.toLowerCase() === newItem.name.toLowerCase() && 
                i.isSpoiled === newItem.isSpoiled && 
                i.storageType === newItem.storageType &&
                Math.abs(now - (i.timestamp || now)) < BATCH_THRESHOLD
            );

            if (existing) {
                return prev.map(i =>
                    i.id === existing.id
                        ? { ...i, quantity: i.quantity + newItem.quantity, timestamp: now } // 更新數量並刷新時間（同批次）
                        : i
                );
            }
            return [...prev, newItem]; // 不同批次，獨立新增
        });

        // 同步更新暫存辨識清單 (僅限 AI 模式)
        if (source === "ai") {
            setTempDetections(prev => {
                const existing = prev.find(i => 
                    i.name.toLowerCase() === newItem.name.toLowerCase() && 
                    i.isSpoiled === newItem.isSpoiled && 
                    i.storageType === newItem.storageType &&
                    Math.abs(now - (i.timestamp || now)) < BATCH_THRESHOLD
                );
                
                if (existing) {
                    return prev.map(i =>
                        i.id === existing.id
                            ? { ...i, quantity: i.quantity + newItem.quantity, timestamp: now }
                            : i
                    );
                }
                return [...prev, newItem];
            });
        }

        // Auto-select ONLY IF NOT SPOILED
        if (!newItem.isSpoiled) {
            setSelectedIds(prev => {
                const existingItem = scannedItems.find(i => i.name.toLowerCase() === newItem.name.toLowerCase() && i.isSpoiled === newItem.isSpoiled && i.storageType === newItem.storageType);
                const targetId = existingItem ? existingItem.id : uniqueId;
                return prev.includes(targetId) ? prev : [...prev, targetId];
            });
        }
    };

    const clearTempDetections = () => setTempDetections([]);

    const updateQuantity = (id: string, delta: number) => {
        const updater = (prev: ScannedItem[]) =>
            prev.map(item =>
                item.id === id ? { ...item, quantity: Math.max(0, item.quantity + delta) } : item
            ).filter(item => item.quantity > 0);

        setScannedItems(updater);
        setTempDetections(updater);
    };

    const updateItem = (id: string, updates: Partial<ScannedItem>) => {
        setScannedItems(prev => prev.map(item => item.id === id ? { ...item, ...updates } : item));
        setTempDetections(prev => prev.map(item => item.id === id ? { ...item, ...updates } : item));
    };

    const removeItem = (id: string) => {
        if (!id) return;
        
        const itemToRemove = scannedItems.find(i => i.id === id);
        
        if (itemToRemove) {
            const now = Date.now();
            const daysPassed = Math.floor((now - (itemToRemove.timestamp || now)) / (1000 * 60 * 60 * 24));
            const expiryDays = itemToRemove.expiryDays !== undefined ? itemToRemove.expiryDays : 7;
            const daysLeft = expiryDays - daysPassed;
            
            // 判定條件：已標記損壞、天數到期、或手動設為 0
            const isWaste = itemToRemove.isSpoiled || daysLeft <= 0 || expiryDays <= 0;
            
            if (isWaste) {
                // 發送即時通知，告知數據已錄入
                notificationService.send("📊 數據統計更新", `已將 "${itemToRemove.name}" 計入今日浪費數據`);

                setWasteHistory(prev => {
                    const today = new Date();
                    // 格式：YYYY-MM-DD (精確到本地日期)
                    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                    
                    const newHistory = [...prev];
                    const existingIdx = newHistory.findIndex(h => h.date === dateStr);
                    
                    if (existingIdx !== -1) {
                        const existing = newHistory[existingIdx];
                        newHistory[existingIdx] = {
                            ...existing,
                            amount: (Number(existing.amount) || 0) + 1,
                            items: Array.from(new Set([...(existing.items || []), itemToRemove.name]))
                        };
                    } else {
                        newHistory.push({
                            date: dateStr,
                            amount: 1,
                            items: [itemToRemove.name]
                        });
                        newHistory.sort((a, b) => a.date.localeCompare(b.date));
                    }
                    return newHistory;
                });
            }
        }

        setScannedItems(prev => prev.filter(item => item.id !== id));
        setTempDetections(prev => prev.filter(item => item.id !== id));
        setSelectedIds(prev => prev.filter(selectedId => selectedId !== id));
    };

    const removeIngredient = removeItem;

    const generateAIRecipe = async () => {
        const selectedIngredients = scannedItems
            .filter(item => selectedIds.includes(item.id) && !item.isSpoiled)
            .map(item => item.name);

        if (selectedIngredients.length === 0) {
            throw new Error("請選擇有效的食材進行合成（損壞食材將自動排除）");
        }

        const recipes = await llmService.generateRecipes({ 
            ingredients: selectedIngredients,
            preferences: JSON.stringify(settings.dietary) 
        });
        setRecommendedRecipes(recipes);
    };

    const generateLocalRecipe = async () => {
        const selectedIngredients = scannedItems
            .filter(item => selectedIds.includes(item.id) && !item.isSpoiled);

        if (selectedIngredients.length === 0) {
            throw new Error("請選擇有效的食材進行配對");
        }

        const recipes = getLocalRecs(selectedIngredients);
        setRecommendedRecipes(recipes);
        
        if (recipes.length === 0) {
            notificationService.send("本地搜尋結果", "未能在食譜庫中找到完全符合的項目，建議嘗試 AI 生成。");
        }
    };

    const toggleSelection = (id: string) => {
        const item = scannedItems.find(i => i.id === id);
        if (item?.isSpoiled) return; // Cannot select spoiled items
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    const clearAll = () => {
        localStorage.clear();
        setScannedItems([]);
        setRecommendedRecipes([]);
        setTempDetections([]);
        setSavedRecipes([]);
        setWasteHistory([]);
        setSelectedIds([]);
        window.location.reload();
    };

    const clearInventory = () => {
        localStorage.removeItem("scannedIngredients");
        localStorage.removeItem("tempDetections");
        setScannedItems([]);
        setTempDetections([]);
        notificationService.send("🧹 系統清理", "已清空所有庫存資料");
    };

    const clearWasteHistory = () => {
        localStorage.removeItem("wasteHistory");
        setWasteHistory([]);
        notificationService.send("🧹 系統清理", "已清空所有浪費統計數據");
    };

    const resetSettings = () => {
        const defaults = { 
            notifications: true, 
            neuralOptimized: true, 
            confidenceThreshold: 0.25, 
            darkMode: true,
            dietary: { vegetarian: false, lowCalorie: false, allergies: "" },
            uiScale: 1.0,
            autoScale: true,
            customApiKeys: settings.customApiKeys, // 保留當前金鑰，避免用戶重複輸入
            themeColor: "#00ff88",
            isModalOpen: false
        };
        setSettings(defaults);
        localStorage.setItem("appSettings", JSON.stringify(defaults));
        notificationService.send("⚙️ 系統還原", "已將設定還原為初始狀態 (金鑰已保留)");
    };

    const updateSettings = (newSettings: Partial<IngredientContextType['settings']>) => {
        setSettings(prev => ({ ...prev, ...newSettings }));
    };

    const saveRecipe = (recipe: any) => {
        setSavedRecipes(prev => {
            if (prev.find(r => r.id === recipe.id)) return prev;
            return [...prev, recipe];
        });
    };

    const unsaveRecipe = (recipeId: string) => {
        setSavedRecipes(prev => prev.filter(r => r.id !== recipeId));
    };

    return (
        <IngredientContext.Provider value={{
            scannedItems,
            recommendedRecipes,
            tempDetections,
            selectedIds,
            settings,
            wasteHistory,
            user,
            signIn,
            signOut,
            isSyncing,
            lastSyncTime,
            addItem,
            updateQuantity,
            updateItem,
            removeItem,
            removeIngredient,
            toggleSelection,
            generateLocalRecipe,
            generateAIRecipe,
            saveRecipe,
            unsaveRecipe,
            savedRecipes,
            clearAll,
            clearInventory,
            clearWasteHistory,
            resetSettings,
            setRecipes: setRecommendedRecipes,
            clearTempDetections,
            updateSettings
        }}>
            {children}
        </IngredientContext.Provider>
    );
}

export function useIngredients() {
    const context = useContext(IngredientContext);
    if (context === undefined) {
        throw new Error("useIngredients must be used within an IngredientProvider");
    }
    return context;
}
