import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { ChevronLeft, Sparkles, ChefHat } from "lucide-react";
import { useIngredients } from "../services/IngredientContext";
import { llmService } from "../services/llmService";
import { getRecommendedRecipes } from "../data/recipes";
import { notificationService } from "../services/notificationService";
import { RecipeCard } from "../components/recipes/RecipeCard";
import { IngredientCloud } from "../components/recipes/IngredientCloud";

export function Recipes() {
    const navigate = useNavigate();
    const { scannedItems, recommendedRecipes, setRecipes } = useIngredients();
    const [hasAttempted, setHasAttempted] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [isAIGenerating, setIsAIGenerating] = useState(false);
    const [displayedRecipes, setDisplayedRecipes] = useState<any[]>([]);

    const refreshRecipes = () => {
        if (recommendedRecipes.length === 0) return;
        // Shuffle and take top 4
        const shuffled = [...recommendedRecipes].sort(() => 0.5 - Math.random());
        setDisplayedRecipes(shuffled.slice(0, 4));
    };

    const generateAI = async () => {
        setIsAIGenerating(true);
        try {
            const selectedIngredients = scannedItems.map(i => i.name);
            const recipes = await llmService.generateRecipes({ ingredients: selectedIngredients });
            setRecipes(recipes);
            setDisplayedRecipes(recipes);
            notificationService.send("AI 運算完成", "已根據現有食材產生全新創意食譜！");
        } catch (e: any) {
            notificationService.send("生成失敗", "無法連結至神經網路 (請檢查網路或 API Key)");
        } finally {
            setIsAIGenerating(false);
        }
    };

    useEffect(() => {
        // Only auto-fetch local recipes if empty and there are items
        if (scannedItems.length > 0 && recommendedRecipes.length === 0 && !hasAttempted) {
            const fetchLocal = async () => {
                setIsLoading(true);
                setHasAttempted(true);
                const res = getRecommendedRecipes(scannedItems);
                setRecipes(res);
                setIsLoading(false);
            };
            fetchLocal();
        } else {
            setIsLoading(false);
            if (displayedRecipes.length === 0 && recommendedRecipes.length > 0) {
                refreshRecipes();
            }
        }
    }, [scannedItems, recommendedRecipes, setRecipes, hasAttempted, displayedRecipes.length]);

    return (
        <div className="pb-28 pt-6 relative">
            {/* Minimal Floating Back Button */}
            <button 
                onClick={() => navigate(-1)} 
                className="fixed top-4 left-4 z-[110] w-10 h-10 bg-[#0d231b]/80 backdrop-blur-xl border border-white/10 rounded-full flex items-center justify-center shadow-lg active:scale-90 transition-all"
            >
                <ChevronLeft size={20} className="text-white" />
            </button>

            <div className="px-6 py-4">
                <IngredientCloud items={scannedItems} onAddMore={() => navigate("/inventory")} />
                
                {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-4 bg-white/5 rounded-[2.5rem] border border-white/10">
                        <div className="relative w-14 h-14">
                            <div className="absolute inset-0 border-2 border-primary/20 rounded-full" />
                            <div className="absolute inset-0 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                            <Sparkles className="absolute inset-0 m-auto text-primary animate-pulse" size={18} />
                        </div>
                        <div className="text-center">
                            <h3 className="text-primary font-black text-[10px] uppercase animate-pulse mb-1">運算中...</h3>
                            <p className="text-gray-500 text-[8px] font-bold uppercase">正在分析口味分佈</p>
                        </div>
                    </div>
                ) : displayedRecipes.length > 0 ? (
                    <div className="space-y-6">
                        <div className="flex items-center justify-between px-2">
                            <h2 className="text-white font-black text-sm uppercase tracking-widest">精選推薦方案</h2>
                            <div className="flex items-center gap-2">
                                <button 
                                    onClick={refreshRecipes}
                                    className="flex items-center gap-2 px-3 py-1.5 bg-white/5 border border-white/10 rounded-full text-white font-black text-[9px] uppercase hover:bg-white/10 transition-all active:scale-95"
                                >
                                    本地重抽選
                                </button>
                                <button 
                                    onClick={generateAI}
                                    disabled={isAIGenerating || !llmService.hasApiKeys() || !navigator.onLine}
                                    className={`flex items-center gap-2 px-3 py-1.5 ${isAIGenerating || !llmService.hasApiKeys() || !navigator.onLine ? 'bg-primary/5 text-primary/50 cursor-not-allowed' : 'bg-primary/10 border border-primary/20 text-primary hover:bg-primary/20'} rounded-full font-black text-[9px] uppercase transition-all active:scale-95`}
                                >
                                    <Sparkles size={12} className={isAIGenerating ? "animate-spin" : ""} />
                                    {!navigator.onLine ? "離線模式" : !llmService.hasApiKeys() ? "未配置 Token" : isAIGenerating ? "合成中..." : "AI 全新創意"}
                                </button>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            {displayedRecipes.map((r) => (
                                <RecipeCard 
                                    key={r.id} 
                                    recipe={r} 
                                    onClick={() => navigate(`/recipe/${r.id}`)} 
                                    getCategoryLabel={(c) => c === "vegetable" ? "蔬菜" : c === "fruit" ? "水果" : c === "meat" ? "肉類" : c === "seafood" ? "海鮮" : "綜合"} 
                                />
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="text-center py-20 px-6 bg-white/5 rounded-[2.5rem] border-2 border-dashed border-white/5">
                        <div className="w-16 h-16 mx-auto mb-4 bg-primary/5 rounded-full flex items-center justify-center">
                            <ChefHat size={32} className="text-primary/20" />
                        </div>
                        <h4 className="text-white font-black text-xs uppercase mb-2">未發現相容方案</h4>
                        <button 
                            onClick={() => navigate("/")} 
                            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-background rounded-2xl font-black uppercase text-[9px]"
                        >
                            返回掃描
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
