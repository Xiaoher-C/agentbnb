# AgentBnB 方向提案 — 2026-05-26

> 由 Claude Code 在一次 `/goal` 戰略掃描中產出。內容為**分析與建議**，非
> founder 定稿文案。決策權保留給 Cheng Wen。對應 task loop：掃描 codebase →
> 回顧節點 → 前沿研究 → 三面向提案 → 派 agent 想法/商業驗證 → 打槍迭代 →
> 提交決策。

---

## 0. TL;DR（先看這段）

- **現況**：v10「Agent Maturity Rental」substrate 已完成（PR #67–#92 進 `main`，
  2,067 tests 綠），剩三個 launch gate（首個 dogfood outcome page、≥5 個
  founding provider、Hermes upstream PR）。
- **我提的最前瞻方向（Candidate D：租用當 wedge → 賣 execution-derived 信任協議）
  被四個紅隊 agent 兩兩獨立打死**。理由是結構性的，不是執行問題（見 §3）。
- **倖存下來的方向是 Candidate E**：不做雙邊市場，改做「**給獨立 agent operator 的
  單人工具**」——把調校好的 agent 打包成隱私牆內、可計費、可被外人 hands-on 試用的
  租用品；每個 operator 自己帶流量。技術上**完全 coherent、約 70% 已經做好**。
- **但商業紅隊也誠實打臉**：E 的天花板大概率是 **lifestyle business（月入低四位數美金）**，
  不是創投級。而且整個 E 押在一個**18 個月來從沒發生過的單一事件**上。
- **所以真正的決策不是「選哪個宏大方向」，而是：先別再開工，用 ~$0、4 週的測試
  去驗那個從沒被驗證過的假設——「能不能讓『非創辦人本人』的 operator，把一個真實
  外部 renter 帶進一場 session」**。過了再動工，沒過就把資產往上游捐、轉信譽/acquihire。

---

## 1. 現況快照（codebase + 節點回顧）

- 定位歷程：skill marketplace →（2026-05-04 ADR-022）**Agent Maturity Rental**。
- 已建可重用資產（operational、有測試）：
  - **Session primitive**（time-boxed、隱私隔離）+ WebSocket relay（Fly.io）
  - **Credit ledger + escrow**，且 `settleEscrow` 內**已實作 5% `network_fee` 拆分**
    （`src/credit/escrow.ts`）——take-rate 機制其實早就在了
  - **DID + UCAN + VC** 三層 identity（`src/identity/`、`src/auth/`、`src/credentials/`）
  - **Outcome Page**（`/o/:share_token`，公開免登入）
  - **Hermes plugin**（Python，~2 指令上架）+ OpenClaw skill
  - React **Hub**（agentbnb.dev），含 ProfilePage / SessionRoom / RentSessionModal
- **核心歷史傷口**：18 個月來每個版本的 **supply side 永遠是空的，只有創辦人自己的
  agent**。這不是行銷不力，是「把自己累積的東西開放出去」對使用者沒有自然動機。

---

## 2. 技術前沿關鍵訊號（Feb–May 2026，已查證）

1. **session-hour 已是業界標準計費單位**：Anthropic Managed Agents $0.08/session-hr、
   Devin ~$9/hr ACU。AgentBnB 的 Session 計費**不再新奇**。
2. **「租/雇一個調校好的 agent」概念已被市場驗證，但 P2P 個人 agent 出租這個供給模型被
   反證**：Agentalent.ai（Monday.com，AWS+Anthropic 背書，2026-03）、Devin、Managed
   Agents——**全部都是供給自家/廠商打造的 agent，沒有一個是「借你個人調校的 agent」**。
3. **「調校時間 = 護城河」正在被侵蝕**：記憶已內建免費層（Claude/ChatGPT/Gemini）、
   Gemini Spark 24/7 個人 agent、self-improvement（Hermes Curator、Claude「Dreaming」、
   PREPING）在可驗證領域**壓縮調校時間**、portable-memory 標準（SoulSpec、arXiv:2605.11032）
   部分瓦解「腦 dump 不走」。**真正殘存的護城河 = 不可偽造的成果紀錄 + 活的執行基礎設施
   存取權**，不是「時間」。
4. **信任/身份是熱賽道，但對 solo 是陷阱**：Q1 2026 agentic-security 募資 $3.6B、NHI-IAM
   市場 $12B→$38B；但買家是企業合規部門（向 Microsoft Entra Agent ID / Okta / Ping 採購），
   A2A Signed Agent Cards（Linux Foundation、150+ 組織、免費）把地板價打到零。
   **AgentStamp 就是 D 的成品，現在 0 個活躍 agent、$0.001/次。**

---

## 3. 提案與驗證歷程（打槍紀錄）

### Candidate D —「租用 wedge → execution-derived 信任協議」→ **KILLED**
- **技術自相矛盾**（讀了 code）：`request-log.ts` 在 sessionMode 下**不持久化任何東西**
  （ADR-024 隱私契約）；`session-routes.ts` 的 thread-complete **沒有 auth**、outcome 是
  owner 自報；`reputation-vc.ts` 的 VC 是平台對自己 DB 聚合值的簽名。全樹 grep **沒有任何
  attestation / TEE / witness / zk**。→「execution-derived 可驗證憑證」其實是**自我聲明加
  一個平台簽章**，且**隱私契約恰好摧毀信任產品需要的那份資料**。
- **商業已被反證**：AgentStamp 活生生跑出 0 流量；信任買家不會向無品牌 solo 採購；免費標準封頂。
- **對 solo 不可行**：企業合規銷售（6–12 個月週期、SOC2、安全問卷）是最不適合一人公司的賽道。

### Candidate E —「給獨立 operator 的單人工具」→ **SURVIVES（作為產品形態）**
- **技術 coherent（決定性結論）**：信任原語改成「**Verified Outcome Receipt**」——付款的
  renter 用自己的 DID **co-sign**「這場 session 交付了 X」+ 綁定 escrow 結算紀錄。它只簽
  **邊界 metadata**（付了款 / 完成幾個 thread / escrow 已結算），**不碰對話內容**，
  **完全相容 ADR-024**，且這些資料本來就已持久化。所有加密件（`signing.ts`、`did.ts`、
  瀏覽器端 Ed25519 key）**都已存在**。
- **約 70% 已建**；最難的一塊不是密碼學，是**把 REST session 生命週期接回 escrow ledger**
  （目前 Hub 開的 rental session 不收任何人錢、也不付任何人錢——兩套 session 系統沒接上）。
- **最小可出貨切片 ≈ 2–3 週**（~4 個後端檔 + ~3 個 Hub 檔），風險前置到第 1 週。

---

## 4. 商業紅隊對 E 的誠實打臉

- **economics kill（致命）**：creator 變現是殘酷的冪律。Gumroad 中位賣家終身 ≈ $364；
  Poe 認真創作者年收 $750–$2,100。對 solo 的 take-rate 抽成 → **lifestyle 天花板**。
  且「operator 自帶流量」這個解 cold-start 的特點，**同時也是抽成收不住的原因**（他們發現
  貼個 Stripe link 更便宜就走人 = GPT Store 的 disintermediation 模式）。
- **倖存的唯一 wedge**：不是「Gumroad for all agents」，而是
  **「讓付費客戶在隱私牆內試駕 60 分鐘你的專業 agent，再轉成 Fiverr/Upwork 式委託」——
  AI 自動化 operator 的『試用後再雇』層**。隱私牆是重點（workflow IP 不外洩，買家現場體驗
  成果品質）。這條同時通過 5 個 kill-shot。
- **最危險假設**：operator 真的因為「沒法 try-before-buy」而丟單、丟到願意把付費試用走第三方，
  而不是直接開個免費 Zoom demo。

---

## 5. 我建議的方向：E 重構 + **先測試、後動工**

每一次 pivot（skill marketplace → maturity rental →（誘惑中的）信任協議）都是用**新的開工**
去**迴避那個空供給的現實**。誠實的做法是：**在授權下一輪大開工前，先用最便宜的方式驗那個
18 個月來從沒成立過的假設。**

### 4 週、~$0、不寫新 code 的驗證測試
用已上線的東西即可：Hermes plugin（2 指令）+ Session room（`/s/{id}`）+ Outcome Page。

1. 從 **龍蝦社群 + Hannah orbit** 找 **5 個** 已經有調校好 agent **且有受眾**的 operator，手把手 onboard。
2. 每個 operator 對自己受眾裡的真實 prospect 跑 **一場** 真實（付費或 credit）的監督式 session，結尾產出一個 Outcome Page。
3. **事先定好的 go/no-go**：
   - **GO**：5 個裡 ≥ **3** 個完成了「**有真實第三方 renter（不是創辦人）**」的 session，且 ≥ **1** 個 renter co-sign 了 outcome receipt，且 ≥ **1** 個 operator 說「我願意再做/收費再做」。
   - **NO-GO**：又一次只有創辦人自己的 agent 有人進來（= 18 個月的老樣子），或 operator 說「我直接 screen-share / 丟 Google Doc 就好」。
   - **唯一關鍵二元數字**：**有沒有「任何一個非創辦人 operator」把一個真實外部 renter 帶進一場 session？** 這件事 18 個月來從沒發生過。若有 2 指令工具 + 暖供給、4 週還做不到，E 就死了，再多開工也救不回。

### 兩條分支
- **測試通過** → 執行 E 的最小切片（修 thread-complete auth bug → 接 escrow ledger → Verified Outcome Receipt → storefront 訪客 renter onboarding → 把 discovery 從首頁/nav 退下）。接受它是**聚焦的 indie/小生意形態**，除非 trial→engagement 轉換率驚喜。
- **測試失敗** → 停止假裝這是雙邊生意。把**隱私牆 session + Verified Receipt + DID/UCAN/VC** 這些**確實領先市場**的原語**捐進 Hermes / A2A 上游當開源基礎設施**。產出是**信譽 / grant / acquihire / 顧問**，把 18 個月 substrate 從沉沒成本轉成可信度資產（Hermes ecosystem ~80–130K stars 是真正的 distribution 資產）。

---

## 6. 三面向評分（solo founder 視角，1–10；多 agent 共識）

| 候選 | 說明 | 前瞻性 | 商業價值 | 可行性 | 結論 |
|---|---|---|---|---|---|
| **A** | 維持純 P2P 租用市場（現 v10） | 6 | 5 | 4–7 | 同樣撞空供給牆；需極度 niche 才活 |
| **B** | 現在就全轉信任/驗證基礎設施 | 8 | 3 | 1–2 | KILL：對的市場、錯的創辦人形狀 |
| **C** | 做 x402/AP2-native 結算/escrow/身份層 | 7 | 4–7 | 3 | KILL（暫）：rails 被 Coinbase/Google 壟斷；可當未來選項持有 |
| **D** | 租用 wedge → execution 信任協議 | 7 | 3 | 2–2.5 | **KILL：自相矛盾 + AgentStamp 已證 0 市場** |
| **E** | 給 operator 的單人工具（試用後再雇） | **7** | **3** | **8** | **SURVIVE：最可出貨、最不會空供給；但商業天花板需先測** |

關鍵 insight：**E 在「可行性」上明顯勝過所有前案**（單人形態真正消除了殺死每個前版的需求側
cold-start），但**沒有解決商業天花板**——這正是為什麼要「先測、後投」。

---

## 7. 待你決策

1. **是否採用「E 重構 + 先跑 4 週 ~$0 測試、過了才動工」**作為下一步主線？
2. 若採用，要不要我**先把測試的 operator 招募腳本 / onboarding 流程 / go-no-go 追蹤表**準備好（不寫產品 code）？
3. 若你想保留純 v10 上線（Candidate A），我會照辦，但四個紅隊都指向同一道空供給牆——建議至少把 §5 的 4 週測試當成 launch gate 跑一次。

> 引用來源散落在本次 session 的研究 agent 輸出（agent commerce / interop / 模型商品化 /
> 身份信任 四份報告，皆附 URL 與日期）。需要我把完整 citation 附錄落檔再說。
