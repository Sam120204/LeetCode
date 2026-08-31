class Solution:
    def topKFrequent(self, nums: List[int], k: int) -> List[int]:
        freq = {}
        for i in nums:
            if i  not in freq:
                freq[i] = 1
            else:
                freq[i] += 1

        top_freq_map = {}
        count = []
        for key in freq:
            if freq[key] not in top_freq_map:
                top_freq_map[freq[key]] = [key]
                count.append(-freq[key])
            else:
                top_freq_map[freq[key]].append(key)

        res = []
        heapq.heapify(count)
        while k > 0:
            cur = heapq.heappop(count)
            for i in top_freq_map[-cur]:
                k-=1
                res.append(i)
        return res