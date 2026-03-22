/**
 * Google Auth 服務 v2 (Google Identity Services - Token Model)
 *
 * 架構說明：
 * - 使用 Google Identity Services (GIS) Token Model 取得 OAuth Access Token。
 * - 同時申請身分 (openid/email/profile) 與 Google Drive 存取權限 (drive.file)。
 * - "drive.file" 範圍僅允許本 App 存取它自己建立的檔案，
 *   不能讀取使用者其他任何 Drive 檔案，最大程度保護隱私。
 * - 完全不需要後端伺服器。所有資料儲存在用戶自己的 Google Drive。
 *
 * 開發者設定 (Developer Setup)：
 * 1. 前往 https://console.cloud.google.com/apis/credentials
 * 2. 建立「OAuth 2.0 用戶端 ID」→ 類型選「網頁應用程式」
 * 3. 授權的 JavaScript 來源 (Authorized JavaScript origins) 加入：
 *    - http://localhost:5173
 *    - https://你的GitHub Pages網址
 * 4. 開啟 Google Drive API：前往「已啟用的 API 和服務」> 啟用「Google Drive API」
 * 5. 複製 Client ID，放入 .env 檔：VITE_GOOGLE_CLIENT_ID=你的ID
 */

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "YOUR_GOOGLE_CLIENT_ID_HERE";

// 申請的 OAuth 權限範圍
const SCOPES = [
    "openid",
    "email",
    "profile",
    "https://www.googleapis.com/auth/drive.file" // 只能存取本 App 建立的 Drive 檔案
].join(" ");

export interface GoogleUser {
    uid: string;        // Google sub (唯一用戶 ID)
    name: string;
    email: string;
    picture: string;
    accessToken: string; // Drive API 存取令牌
    tokenExpiry: number; // 令牌到期時間 (timestamp ms)
}

const USER_STORAGE_KEY = "kitchenai_google_user";

class AuthService {
    private currentUser: GoogleUser | null = null;
    private tokenClient: any = null;
    private listeners: Array<(user: GoogleUser | null) => void> = [];

    constructor() {
        try {
            const stored = localStorage.getItem(USER_STORAGE_KEY);
            if (stored) {
                const parsed: GoogleUser = JSON.parse(stored);
                // 若 token 已到期，清除 token 但保留身分資訊（讓 UI 顯示已登入但需刷新）
                if (Date.now() > parsed.tokenExpiry) {
                    parsed.accessToken = "";
                }
                this.currentUser = parsed;
            }
        } catch (e) {
            this.currentUser = null;
        }
    }

    getUser(): GoogleUser | null {
        return this.currentUser;
    }

    isSignedIn(): boolean {
        return this.currentUser !== null && this.currentUser.accessToken !== "";
    }

    hasValidToken(): boolean {
        return !!(this.currentUser?.accessToken) && Date.now() < (this.currentUser?.tokenExpiry || 0);
    }

    getAccessToken(): string | null {
        return this.hasValidToken() ? (this.currentUser?.accessToken || null) : null;
    }

    onAuthChange(callback: (user: GoogleUser | null) => void): () => void {
        this.listeners.push(callback);
        return () => {
            this.listeners = this.listeners.filter(l => l !== callback);
        };
    }

    private notifyListeners() {
        this.listeners.forEach(l => l(this.currentUser));
    }

    /**
     * 主要登入流程：
     * Step 1 - 用 GIS One Tap / popup 取得 ID Token（用於識別身分）
     * Step 2 - 用 Token Client 取得 Access Token（用於存取 Drive）
     */
    async signIn(): Promise<GoogleUser> {
        if (GOOGLE_CLIENT_ID === "YOUR_GOOGLE_CLIENT_ID_HERE") {
            throw new Error("SETUP_REQUIRED");
        }

        await this.loadGoogleScripts();

        return new Promise((resolve, reject) => {
            const google = (window as any).google;

            // Step 1: 取得身分資訊 (ID Token via One Tap)
            const getIdentity = (): Promise<{ uid: string; name: string; email: string; picture: string }> => {
                return new Promise((res, rej) => {
                    google.accounts.id.initialize({
                        client_id: GOOGLE_CLIENT_ID,
                        callback: (response: any) => {
                            try {
                                const payload = this.decodeJwt(response.credential);
                                res({
                                    uid: payload.sub,
                                    name: payload.name,
                                    email: payload.email,
                                    picture: payload.picture
                                });
                            } catch (e) {
                                rej(new Error("無法解析 Google 身分憑證"));
                            }
                        },
                        auto_select: false,
                    });
                    google.accounts.id.prompt((notification: any) => {
                        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
                            rej(new Error("用戶取消或瀏覽器封鎖了 One Tap，請嘗試在 HTTPS 環境下使用。"));
                        }
                        if (notification.isDismissedMoment()) {
                            rej(new Error("用戶取消登入"));
                        }
                    });
                });
            };

            // Step 2: 取得 Drive Access Token
            const getAccessToken = (identity: { uid: string; name: string; email: string; picture: string }): Promise<GoogleUser> => {
                return new Promise((res, rej) => {
                    this.tokenClient = google.accounts.oauth2.initTokenClient({
                        client_id: GOOGLE_CLIENT_ID,
                        scope: SCOPES,
                        hint: identity.email,
                        callback: (tokenResponse: any) => {
                            if (tokenResponse.error) {
                                rej(new Error(tokenResponse.error_description || "無法取得 Drive 授權"));
                                return;
                            }
                            const user: GoogleUser = {
                                ...identity,
                                accessToken: tokenResponse.access_token,
                                // Google Access Token 標準有效期為 3600 秒（1小時）
                                tokenExpiry: Date.now() + (tokenResponse.expires_in || 3600) * 1000
                            };
                            this.currentUser = user;
                            localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
                            this.notifyListeners();
                            res(user);
                        }
                    });
                    this.tokenClient.requestAccessToken({ prompt: "consent" });
                });
            };

            getIdentity()
                .then(getAccessToken)
                .then(resolve)
                .catch(reject);
        });
    }

    /**
     * 刷新 Access Token（Token 有效期 1 小時，需要靜默重新申請）
     */
    async refreshToken(): Promise<string | null> {
        if (!this.currentUser || !this.tokenClient) return null;

        return new Promise((resolve) => {
            this.tokenClient.callback = (tokenResponse: any) => {
                if (tokenResponse.error || !tokenResponse.access_token) {
                    resolve(null);
                    return;
                }
                if (this.currentUser) {
                    this.currentUser.accessToken = tokenResponse.access_token;
                    this.currentUser.tokenExpiry = Date.now() + (tokenResponse.expires_in || 3600) * 1000;
                    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(this.currentUser));
                }
                resolve(tokenResponse.access_token);
            };
            // 靜默刷新（不彈窗）
            this.tokenClient.requestAccessToken({ prompt: "" });
        });
    }

    /**
     * 取得有效的 Access Token（若快到期則自動刷新）
     */
    async getValidAccessToken(): Promise<string | null> {
        if (!this.currentUser) return null;

        // 若距離到期還有 5 分鐘以上，直接回傳
        if (Date.now() < this.currentUser.tokenExpiry - 300000) {
            return this.currentUser.accessToken;
        }

        // Token 即將到期，嘗試靜默刷新
        return await this.refreshToken();
    }

    signOut(): void {
        const google = (window as any).google;
        if (google?.accounts?.id) {
            google.accounts.id.disableAutoSelect();
        }
        if (google?.accounts?.oauth2 && this.currentUser?.accessToken) {
            google.accounts.oauth2.revoke(this.currentUser.accessToken, () => {});
        }
        this.currentUser = null;
        this.tokenClient = null;
        localStorage.removeItem(USER_STORAGE_KEY);
        this.notifyListeners();
    }

    private loadGoogleScripts(): Promise<void> {
        if ((window as any).google?.accounts?.id && (window as any).google?.accounts?.oauth2) {
            return Promise.resolve();
        }
        return new Promise((resolve, reject) => {
            if (document.getElementById("google-gsi-script")) {
                const check = setInterval(() => {
                    if ((window as any).google?.accounts?.id && (window as any).google?.accounts?.oauth2) {
                        clearInterval(check);
                        resolve();
                    }
                }, 100);
                setTimeout(() => { clearInterval(check); reject(new Error("Google Script 載入超時")); }, 10000);
                return;
            }
            const script = document.createElement("script");
            script.id = "google-gsi-script";
            script.src = "https://accounts.google.com/gsi/client";
            script.async = true;
            script.defer = true;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("無法載入 Google Identity Services Script，請確認網路連線。"));
            document.head.appendChild(script);
        });
    }

    private decodeJwt(token: string): any {
        const base64Url = token.split(".")[1];
        const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
        return JSON.parse(decodeURIComponent(
            atob(base64).split("").map(c =>
                "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)
            ).join("")
        ));
    }
}

export const authService = new AuthService();
