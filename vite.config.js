import { defineConfig } from 'vite';

// 部署到 GitHub Pages 的 Project Page（https://<user>.github.io/<repo>/）需要將所有資源路徑
// 加上 `/<repo>/` 前綴，否則 CSS / JS 會 404。這個 repo 名稱由 GitHub Actions 在建置時
// 透過 VITE_REPO_NAME 環境變數帶入（見 .github/workflows/deploy.yml），本機開發／建置
// 未設定該變數時則維持根路徑 `/`，不影響 `npm run dev` 與本機 `npm run build`。
// 若 repo 名稱本身是 User/Organization Page（例如 yourname.github.io），則不需要子路徑，維持 `/`。
const repoName = process.env.VITE_REPO_NAME || '';
const isUserOrOrgPage = repoName.endsWith('.github.io');
const base = repoName && !isUserOrOrgPage ? `/${repoName}/` : '/';

export default defineConfig({
  base,
});
