# Kth Smallest Element in a Sorted Matrix：互動式演算法報告

高等演算法期末報告。題目是 [LeetCode 378. Kth Smallest Element in a Sorted Matrix](https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/)（Medium）：
給一個列、欄都由小到大排序的 n × n 矩陣，回傳第 k 小的元素，空間複雜度要優於 O(n²)。

核心想法：把矩陣當成 **3D 地形再往裡面放水**，「第 k 小」就是「讓淹沒格數 ≥ k 的最低水位」。

| 方法 | 想法 | 時間 | 空間 | LeetCode |
| :--- | :--- | :---: | :---: | :---: |
| 方法 1 | 二分搜尋水位 + 沿階梯數淹沒格數 | O(n log R) | O(1) | 3 ms |
| 方法 2 | Min-Heap 合併 n 條排序串列 | O(n + k log n) | O(n) | 26 ms |

---

## 簡報架構

網站只有一個 `docs/index.html`，17 頁投影片依頂部橫條顏色分成三段：

| 階段與頂條顏色 | 頁數 | 內容 |
| :--- | :---: | :--- |
| 🟣 紫色 (`#59317b`) | 1–6 | 封面、題目、8×8 範例、3D 地形與水位、問題轉換、階梯觀察 |
| 🔴 桃紅 (`#8b2d58`) | 7–10 | 方法 1：走階梯動畫、程式碼、二分搜尋追蹤、正確性與複雜度 |
| 🟢 綠色 (`#38602a`) | 11–17 | 方法 2：Heap 想法與模擬、複雜度、LeetCode 成績、瀏覽器實測、結論、參考文獻 |

| 檔案 | 用途 |
| :--- | :--- |
| `docs/slides.js` | 每一頁投影片的內容與互動元件（改文字從這裡改） |
| `docs/labs.js` | Learning Lab 延伸教材（點有 ⓘ 的卡片會開啟） |
| `docs/algo.js` | 8×8 範例矩陣、count()、二分搜尋、min-heap 的 JavaScript 實作 |
| `docs/app.js` | 換頁、縮放、頁面總覽、抽屜 |
| `docs/styles.css`、`docs/slides.css` | 外框與投影片樣式（1280×720 畫布） |
| `implementation/solution.py` | 兩種方法的 Python 程式、隨機測試與計時 |

## 互動內容

- **8×8 範例**：拖動 k，看第 k 小在矩陣與排序後序列中的位置（含重複值）。
- **3D 地形**：調整水位、拖曳旋轉，淹沒的格子就是 ≤ v 的數。
- **count(v) 階梯函數**：看出 count 單調，所以可以二分。
- **走階梯動畫**：逐步顯示從左下角往右／往上走、累加 i + 1 的過程。
- **二分搜尋追蹤**：每輪 low / high / mid / count(mid) 與數線。
- **Heap 模擬**：heap 樹、已取出序列、矩陣上的取出順序。
- **瀏覽器實測**：n = 50…300、三種 k，現場比較兩種方法的執行時間。

## 預覽

直接用瀏覽器開啟 `docs/index.html` 即可；或在專案根目錄執行：

```bash
node serve.mjs   # http://127.0.0.1:4173
```

鍵盤：`←` / `→` 換頁、`Home` / `End` 跳到首／末頁、`Esc` 關閉抽屜。網址後加 `#頁碼`（例如 `#9`）可直接開到該頁。

## Python 實作

```bash
python implementation/solution.py
```

會先跑範例與 300 組隨機矩陣的對拍測試（與攤平排序的結果比較），再印出 n = 50…300、k = n 與 k = n² 的執行時間。
