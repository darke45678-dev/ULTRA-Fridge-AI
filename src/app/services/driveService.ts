/**
 * Google Drive 資料同步服務 (driveService.ts)
 *
 * 架構說明：
 * - 所有使用者資料以 JSON 檔案形式儲存在用戶自己的 Google Drive，
 *   位於一個名為「Kitchen AI」的專用資料夾中。
 * - 使用的 OAuth 範圍為 drive.file，App 只能存取它自己建立的檔案，
 *   完全無法讀取用戶其他 Drive 內容。
 * - 開發者（App 擁有者）無法看到任何用戶資料。
 *
 * Drive 資料夾結構：
 * Google Drive/
 * └── Kitchen AI Data/          ← App 專用資料夾
 *     ├── inventory.json        ← 食材庫存
 *     ├── waste_history.json    ← 浪費統計
 *     ├── settings.json         ← 個人設定
 *     └── saved_recipes.json    ← 收藏食譜
 */

import { authService } from "./authService";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";
const APP_FOLDER_NAME = "Kitchen AI Data";

// 快取資料夾 ID，避免每次都重新查詢
let cachedFolderId: string | null = null;
// 快取各檔案的 ID
const fileIdCache: Record<string, string> = {};

class DriveService {

    /**
     * 取得有效的 Access Token（自動刷新）
     */
    private async getToken(): Promise<string> {
        const token = await authService.getValidAccessToken();
        if (!token) throw new Error("尚未登入或授權已過期，請重新連結 Google 帳戶。");
        return token;
    }

    /**
     * 呼叫 Drive API 的通用方法
     */
    private async driveRequest(url: string, options: RequestInit = {}): Promise<any> {
        const token = await this.getToken();
        const response = await fetch(url, {
            ...options,
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
                ...((options.headers as any) || {})
            }
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err?.error?.message || `Drive API 錯誤 ${response.status}`);
        }

        // 204 No Content
        if (response.status === 204) return null;
        return response.json();
    }

    /**
     * 取得或建立 App 專用資料夾
     */
    async getOrCreateFolder(): Promise<string> {
        if (cachedFolderId) return cachedFolderId;

        // 查詢是否已存在
        const query = `name='${APP_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
        const listResult = await this.driveRequest(
            `${DRIVE_API}/files?q=${encodeURIComponent(query)}&fields=files(id,name)&spaces=drive`
        );

        if (listResult.files && listResult.files.length > 0) {
            cachedFolderId = listResult.files[0].id;
            return cachedFolderId!;
        }

        // 不存在則建立
        const createResult = await this.driveRequest(`${DRIVE_API}/files`, {
            method: "POST",
            body: JSON.stringify({
                name: APP_FOLDER_NAME,
                mimeType: "application/vnd.google-apps.folder"
            })
        });

        cachedFolderId = createResult.id;
        return cachedFolderId!;
    }

    /**
     * 查詢資料夾中的特定檔案 ID
     */
    private async findFileId(folderId: string, fileName: string): Promise<string | null> {
        if (fileIdCache[fileName]) return fileIdCache[fileName];

        const query = `name='${fileName}' and '${folderId}' in parents and trashed=false`;
        const result = await this.driveRequest(
            `${DRIVE_API}/files?q=${encodeURIComponent(query)}&fields=files(id,name)&spaces=drive`
        );

        if (result.files && result.files.length > 0) {
            fileIdCache[fileName] = result.files[0].id;
            return result.files[0].id;
        }
        return null;
    }

    /**
     * 寫入資料到 Drive（若檔案不存在則建立，否則更新）
     */
    async writeFile(fileName: string, data: any): Promise<void> {
        const token = await this.getToken();
        const folderId = await this.getOrCreateFolder();
        const existingId = await this.findFileId(folderId, fileName);
        const content = JSON.stringify(data, null, 2);
        const blob = new Blob([content], { type: "application/json" });

        if (existingId) {
            // 更新現有檔案（PATCH）
            const form = new FormData();
            form.append("metadata", new Blob([JSON.stringify({ name: fileName })], { type: "application/json" }));
            form.append("file", blob);

            await fetch(`${UPLOAD_API}/files/${existingId}?uploadType=multipart`, {
                method: "PATCH",
                headers: { Authorization: `Bearer ${token}` },
                body: form
            });
        } else {
            // 建立新檔案（POST）
            const form = new FormData();
            form.append("metadata", new Blob([JSON.stringify({
                name: fileName,
                parents: [folderId]
            })], { type: "application/json" }));
            form.append("file", blob);

            const result = await fetch(`${UPLOAD_API}/files?uploadType=multipart`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: form
            });
            const resultJson = await result.json();
            if (resultJson.id) {
                fileIdCache[fileName] = resultJson.id;
            }
        }
    }

    /**
     * 從 Drive 讀取資料
     */
    async readFile<T>(fileName: string): Promise<T | null> {
        try {
            const folderId = await this.getOrCreateFolder();
            const fileId = await this.findFileId(folderId, fileName);
            if (!fileId) return null;

            const token = await this.getToken();
            const response = await fetch(`${DRIVE_API}/files/${fileId}?alt=media`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (!response.ok) return null;
            return await response.json() as T;
        } catch (e) {
            console.warn(`[Drive] 讀取 ${fileName} 失敗:`, e);
            return null;
        }
    }

    /**
     * 一次載入所有 App 資料（登入後第一次同步）
     */
    async loadAllData(): Promise<{
        inventory: any[] | null;
        wasteHistory: any[] | null;
        settings: any | null;
        savedRecipes: any[] | null;
    }> {
        const [inventory, wasteHistory, settings, savedRecipes] = await Promise.all([
            this.readFile<any[]>("inventory.json"),
            this.readFile<any[]>("waste_history.json"),
            this.readFile<any>("settings.json"),
            this.readFile<any[]>("saved_recipes.json")
        ]);

        return { inventory, wasteHistory, settings, savedRecipes };
    }

    /**
     * 清除快取（登出時呼叫）
     */
    clearCache(): void {
        cachedFolderId = null;
        Object.keys(fileIdCache).forEach(k => delete fileIdCache[k]);
    }
}

export const driveService = new DriveService();

// 各資料對應的 Drive 檔名
export const DRIVE_FILES = {
    INVENTORY: "inventory.json",
    WASTE: "waste_history.json",
    SETTINGS: "settings.json",
    SAVED_RECIPES: "saved_recipes.json"
} as const;
