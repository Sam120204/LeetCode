class Solution:
    def maxProfit(self, prices: list[int]) -> int:
        dp = [float("inf") for i in prices] # let dp[i] be the min value it checks so far
        dp[0] = prices[0]
        profit = 0
        for i in range(1, len(prices)):
            dp[i] = min(dp[i-1], prices[i])
            profit = max(profit, prices[i]-dp[i])


        return profit