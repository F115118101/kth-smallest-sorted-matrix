# Kth Smallest Element in a Sorted Matrix：互動式演算法報告

高等演算法期末報告。題目是 [LeetCode 378. Kth Smallest Element in a Sorted Matrix](https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/)（Medium）：
給一個列、欄都由小到大排序的 n × n 矩陣，回傳第 k 小的元素，空間複雜度要優於 O(n²)。

兩種思路：

| 思路 | 想法 | 時間 | 空間 | LeetCode |
| :--- | :--- | :---: | :---: | :---: |
| 一：Min-Heap | 從最小的開始數，每一列從最左邊取 | O(n + k log n) | O(n) | 26 ms |
| 二：二元搜尋 + 爬樓梯 | 把數值當高度倒水，找淹沒 ≥ k 格的最低水位 | O(n log R) | O(1) | 0 ms |

R = 右下角 − 左上角（最大值 − 最小值），也就是水位的搜尋範圍。

---

## 簡報架構

網站只有一個 `docs/index.html`，16 頁投影片依頂部橫條顏色分成四段：

| 階段與頂條顏色 | 頁數 | 內容 |
| :--- | :---: | :--- |
| 🟣 紫色 (`#59317b`) | 1–2 | 封面、LeetCode 題目 |
| 🔴 桃紅 (`#8b2d58`) | 3–6 | 思路一：分隔頁（正向思考）、每列一個指針逐步取數（可操作）、Min-Heap 介紹（可 push / pop）、程式碼與複雜度 |
| 🟢 綠色 (`#38602a`) | 7–12 | 思路二：分隔頁（逆向思考）、用數值 v 反推 k（可操作）、爬樓梯數 ≤ v 的個數（可操作）、3D 放水、二元搜尋追蹤、程式碼與複雜度 |
| 🔵 藍色 (`#1f5f8b`) | 13–16 | LeetCode 成績、n = 100…1000 執行時間圖、結論與心得、參考文獻 |

| 檔案 | 用途 |
| :--- | :--- |
| `docs/slides.js` | 每一頁投影片的內容與互動元件（改文字從這裡改） |
| `docs/labs.js` | Learning Lab 延伸教材（點有 ⓘ 的卡片會開啟） |
| `docs/algo.js` | 8×8 範例矩陣、count()、二分搜尋、Min-Heap 的 JavaScript 實作 |
| `docs/app.js` | 換頁、縮放、頁面總覽、抽屜 |
| `docs/styles.css`、`docs/slides.css` | 外框與投影片樣式（1280×720 畫布） |
| `implementation/solution.py` | 兩種方法的 Python 程式、隨機測試與計時 |

## 操作

- 換頁：`←` / `→`、滑鼠滾輪、點擊或拖曳下方進度條；網址加 `#頁碼` 可直接開到該頁。
- 點有 ⓘ 的卡片會開啟右側 Learning Lab（概念拆解／動態演算／來源）。
- 所有頁面共用同一個範例矩陣，k 滑桿也互相連動；按下方工具列的「重新生成矩陣」會換一個新的矩陣（可能有重複元素）。

## 預覽

直接用瀏覽器開啟 `docs/index.html` 即可；或在專案根目錄執行：

```bash
node serve.mjs   # http://127.0.0.1:4173
```


## Python 實作

```bash
python implementation/solution.py
```

會先跑範例與 300 組隨機矩陣的對拍測試（與攤平排序的結果比較），再印出 n = 50…300、k = n 與 k = n² 的執行時間。
