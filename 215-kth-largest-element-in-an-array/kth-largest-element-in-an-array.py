import heapq
class Solution:
    def findKthLargest(self, nums: List[int], k: int) -> int:

        max_heap = [-x for x in nums]
        heapq.heapify(max_heap)
        cur = 0
        for i in range(k):
            cur = heapq.heappop(max_heap)
        return -cur