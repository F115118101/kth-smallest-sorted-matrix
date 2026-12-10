"""LeetCode 378. Kth Smallest Element in a Sorted Matrix

兩種解法與簡單的測試、計時：
    python implementation/solution.py
"""
import heapq
import random
import time
from typing import List


class BinarySearchSolution:
    """思路二：二元搜尋水位 + 爬樓梯。時間 O(n log R)，空間 O(1)。"""

    def kthSmallest(self, matrix: List[List[int]], k: int) -> int:
        n = len(matrix)

        def count(val):              # 爬樓梯：算 ≤ val 的個數
            c = 0
            i, j = n - 1, 0          # 從左下角出發
            while i >= 0 and j < n:
                if val >= matrix[i][j]:
                    c += i + 1       # 這一欄 0..i 都淹了
                    j += 1           # 往右
                else:
                    i -= 1           # 往上
            return c

        low, high = matrix[0][0], matrix[-1][-1]
        while low < high:            # 二分搜尋水位
            mid = (low + high) // 2
            if count(mid) >= k:
                high = mid
            else:
                low = mid + 1
        return low


class HeapSolution:
    """思路一：Min-Heap，每一列從最左邊取。時間最壞 O(n² log n)（k = n²），空間 O(n)。"""

    def kthSmallest(self, matrix: List[List[int]], k: int) -> int:
        n = len(matrix)
        minHeap = [(lst[0], (i, 0)) for i, lst in enumerate(matrix)]
        heapq.heapify(minHeap)
        for _ in range(k):
            val, (i, j) = heapq.heappop(minHeap)
            j += 1
            if j < n:
                heapq.heappush(minHeap, (matrix[i][j], (i, j)))
        return val


EXAMPLE_8x8 = [
    [1, 3, 5, 7, 9, 11, 13, 15],
    [4, 6, 8, 10, 12, 15, 17, 19],
    [7, 9, 11, 14, 16, 19, 21, 23],
    [10, 12, 15, 17, 20, 23, 25, 28],
    [13, 15, 18, 21, 24, 27, 29, 32],
    [16, 19, 22, 25, 28, 31, 34, 37],
    [19, 22, 25, 28, 31, 35, 38, 41],
    [22, 25, 28, 32, 35, 39, 42, 45],
]


def random_sorted_matrix(n: int, max_step: int = 10**6) -> List[List[int]]:
    """隨機產生列、欄都遞增的 n×n 矩陣，值落在題目範圍 [-1e9, 1e9]。"""
    m = [[0] * n for _ in range(n)]
    for i in range(n):
        for j in range(n):
            if i == 0 and j == 0:
                base = -10**9 + random.randrange(1000)
            else:
                base = max(m[i - 1][j] if i else -10**9, m[i][j - 1] if j else -10**9)
            m[i][j] = base + random.randrange(max_step)
    return m


def test() -> None:
    sols = [BinarySearchSolution(), HeapSolution()]
    cases = [([[1, 5, 9], [10, 11, 13], [12, 13, 15]], 8, 13), ([[-5]], 1, -5), (EXAMPLE_8x8, 20, 15)]
    for mat, k, want in cases:
        for s in sols:
            assert s.kthSmallest(mat, k) == want, (type(s).__name__, k)
    for _ in range(300):
        n = random.randint(1, 12)
        mat = random_sorted_matrix(n, random.choice([1, 3, 10**6]))
        flat = sorted(x for row in mat for x in row)
        k = random.randint(1, n * n)
        for s in sols:
            assert s.kthSmallest(mat, k) == flat[k - 1]
    print("all tests passed")


def bench() -> None:
    print(f"{'n':>4} {'k':>7} {'二元搜尋 (ms)':>11} {'Min-Heap (ms)':>11}")
    for n in (50, 100, 200, 300):
        mat = random_sorted_matrix(n)
        for k in (n, n * n):
            row = []
            for s in (BinarySearchSolution(), HeapSolution()):
                t0 = time.perf_counter()
                s.kthSmallest(mat, k)
                row.append((time.perf_counter() - t0) * 1000)
            print(f"{n:>4} {k:>7} {row[0]:>11.2f} {row[1]:>11.2f}")


if __name__ == "__main__":
    test()
    bench()
