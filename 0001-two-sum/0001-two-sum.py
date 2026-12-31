class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        pos = {}
        for index, num in enumerate(nums):
            if num not in pos:
                pos[num] = [index]
            else:
                pos[num].append(index)
        
        i = 0
        while i < len(nums):
            remain = target - nums[i]
            if remain == nums[i]:
                if len(pos[remain])>1:
                    return [pos[remain][0], pos[remain][1]]
                i+=1
            elif remain not in pos:
                i+=1
            else:
                return [i, pos[remain][0]]


        return []